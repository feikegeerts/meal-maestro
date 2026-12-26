import { and, asc, desc, eq, ilike, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { recipes, recipeCategoryEnum } from "@/db/schema";
import { recipeAccessCondition } from "@/lib/partnership-service";
import { toRecipeResponse } from "@/lib/recipe-response-mapper";
import { RecipeValidator } from "@/lib/recipe-validator";
import { RecipePutBodySchema } from "@/lib/request-schemas";
import type { RecipeIngredient, RecipeSection } from "@/types/recipe";

export const agentRecipeIdSchema = z.uuid();
export const agentEatenBodySchema = z.object({ date: z.iso.date().optional() }).strict();
export const agentRecipeQuerySchema = z.object({
  query: z.string().trim().min(1).max(200).optional(),
  category: z.enum(recipeCategoryEnum.enumValues).optional(),
  eaten_status: z.enum(["all", "recorded", "unrecorded"]).default("all"),
  last_eaten_before: z.iso.date().optional(),
  sort: z.enum(["last_eaten_asc", "last_eaten_desc", "title", "newest"]).default("last_eaten_asc"),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
}).strict().refine(
  (data) => !(data.eaten_status === "unrecorded" && data.last_eaten_before),
  { message: "last_eaten_before requires a recorded date" },
);

export const AGENT_EDIT_MAX_BYTES = 256 * 1024;
const MAX_INGREDIENTS = 200;
const MAX_SECTIONS = 50;
const MAX_INSTRUCTIONS_LENGTH = 50_000;

const PIECE_UNITS = ["stuk", "stuks", "units.stuk", "pieces"];

/** The app stores a unit it does not know as null. An agent has to hear about that. */
function losesUnit(ingredient: { unit?: string | null }) {
  const unit = ingredient.unit?.trim();
  return !!unit && !PIECE_UNITS.includes(unit.toLowerCase()) &&
    RecipeValidator.normalizeIngredient(ingredient as RecipeIngredient).unit === null;
}

/** The app's own field rules, limited to the fields an agent may replace. */
export const agentRecipeEditSchema = RecipePutBodySchema
  .pick({ ingredients: true, description: true, sections: true })
  .extend({
    // Exactly what GET returned as updated_at; null when the recipe has none.
    expected_updated_at: z.iso.datetime({ precision: 3 }).nullable(),
  })
  .strict()
  .refine(
    ({ ingredients, description, sections }) =>
      ingredients !== undefined || description !== undefined || sections !== undefined,
    { message: "Provide at least one of ingredients, description and sections" },
  )
  // Replacing a field with nothing would silently wipe the recipe.
  .refine(({ ingredients }) => ingredients?.length !== 0, {
    message: "The ingredient list cannot be empty",
  })
  .refine(({ description }) => description === undefined || description.trim() !== "", {
    message: "The instructions cannot be empty",
  })
  .refine(
    ({ ingredients = [], sections = [] }) =>
      ![...ingredients, ...sections.flatMap((section) => section.ingredients)].some(losesUnit),
    { message: "Unknown unit: use g, kg, ml, l, tbsp, tsp, clove, 'naar smaak' or null, and put any other unit in the name" },
  )
  .refine(
    ({ ingredients = [], sections = [] }) =>
      ingredients.length <= MAX_INGREDIENTS &&
      sections.flatMap((section) => section.ingredients).length <= MAX_INGREDIENTS,
    { message: `A recipe can have at most ${MAX_INGREDIENTS} ingredients` },
  )
  .refine(({ sections = [] }) => sections.length <= MAX_SECTIONS, {
    message: `A recipe can have at most ${MAX_SECTIONS} sections`,
  })
  .refine(
    ({ description = "", sections = [] }) =>
      [description, ...sections.map((section) => section.instructions)]
        .every((text) => text.length <= MAX_INSTRUCTIONS_LENGTH),
    { message: `Instructions must be ${MAX_INSTRUCTIONS_LENGTH} characters or fewer` },
  );

type RecipeQuery = z.infer<typeof agentRecipeQuerySchema>;
type RecipeEdit = z.infer<typeof agentRecipeEditSchema>;

/** Dates are explicit nulls here, so an agent can tell "none" from "missing". */
function toAgentRecipe(row: typeof recipes.$inferSelect) {
  return {
    ...toRecipeResponse(row),
    last_eaten: row.lastEaten?.toISOString() ?? null,
    updated_at: row.updatedAt?.toISOString() ?? null,
  };
}

export async function listAgentRecipes(userId: string, query: RecipeQuery) {
  const conditions = [await recipeAccessCondition(userId)];
  if (query.category) conditions.push(eq(recipes.category, query.category));
  if (query.eaten_status === "recorded") conditions.push(isNotNull(recipes.lastEaten));
  if (query.eaten_status === "unrecorded") conditions.push(isNull(recipes.lastEaten));
  if (query.last_eaten_before) {
    conditions.push(lt(recipes.lastEaten, new Date(`${query.last_eaten_before}T00:00:00.000Z`)));
  }
  if (query.query) {
    // Each word must match, in any order. Treat SQL wildcard characters literally.
    for (const word of query.query.split(/\s+/)) {
      const pattern = `%${word.replace(/[\\%_]/g, "\\$&")}%`;
      conditions.push(or(
        ilike(recipes.title, pattern),
        ilike(recipes.description, pattern),
        sql`${recipes.ingredients}::text ILIKE ${pattern}`,
      )!);
    }
  }
  const sort = {
    last_eaten_asc: sql`${recipes.lastEaten} asc nulls last`,
    last_eaten_desc: sql`${recipes.lastEaten} desc nulls last`,
    title: asc(recipes.title),
    newest: desc(recipes.createdAt),
  }[query.sort];

  const rows = await db.select({
    id: recipes.id, title: recipes.title, category: recipes.category,
    cuisine: recipes.cuisine, season: recipes.season, lastEaten: recipes.lastEaten,
    totalTime: recipes.totalTime, servings: recipes.servings,
  }).from(recipes).where(and(...conditions))
    .orderBy(sort, asc(recipes.id)).limit(query.limit + 1).offset(query.offset);

  const hasMore = rows.length > query.limit;
  return {
    recipes: rows.slice(0, query.limit).map((row) => ({
      id: row.id, title: row.title, category: row.category,
      cuisine: row.cuisine, season: row.season, servings: row.servings,
      total_time: row.totalTime, last_eaten: row.lastEaten?.toISOString() ?? null,
    })),
    has_more: hasMore,
    next_offset: hasMore ? query.offset + query.limit : null,
  };
}

export async function getAgentRecipe(userId: string, id: string) {
  const access = await recipeAccessCondition(userId);
  const [row] = await db.select().from(recipes)
    .where(and(eq(recipes.id, id), access)).limit(1);
  return row ? toAgentRecipe(row) : null;
}

/** Replaces the supplied fields, only while the recipe is still the version the agent read. */
export async function editAgentRecipe(userId: string, id: string, edit: RecipeEdit) {
  const content = RecipeValidator.normalizeIngredientsAndSections({
    ingredients: edit.ingredients as RecipeIngredient[] | undefined,
    sections: edit.sections as RecipeSection[] | undefined,
  });
  if (content.error !== null) return { status: "invalid" as const, error: content.error };

  const accessible = and(eq(recipes.id, id), await recipeAccessCondition(userId));
  // The column has microseconds (DEFAULT now()), the API returns milliseconds.
  const storedVersion = sql`date_trunc('milliseconds', ${recipes.updatedAt})`;
  const unchanged = edit.expected_updated_at === null
    ? isNull(recipes.updatedAt)
    : sql`${storedVersion} = ${edit.expected_updated_at}::timestamp`;

  // Nutrition stays as it is, like when a recipe is edited in the app: its cache
  // key no longer matches, so the next estimate is recalculated.
  const [row] = await db.update(recipes)
    .set({
      ...content.data,
      ...(edit.description !== undefined && { description: edit.description }),
      // Always a later millisecond than the replaced version, even when clocks
      // differ or two edits arrive together. GREATEST ignores a NULL version.
      updatedAt: sql`greatest(${new Date().toISOString()}::timestamp, ${storedVersion} + interval '1 millisecond')`,
    })
    .where(and(accessible, unchanged))
    .returning();
  if (row) return { status: "updated" as const, recipe: toAgentRecipe(row) };

  // Nothing was written. This read only decides which error to report.
  const [existing] = await db.select({ id: recipes.id }).from(recipes).where(accessible).limit(1);
  return { status: existing ? "conflict" as const : "not_found" as const };
}

export async function markAgentRecipeEaten(userId: string, id: string, date: string) {
  const access = await recipeAccessCondition(userId);
  // Calendar dates use UTC midnight, matching the app's ISO last_eaten field.
  // A repeated PUT stores the same date; it does not append duplicate events.
  const [row] = await db.update(recipes)
    .set({ lastEaten: new Date(`${date}T00:00:00.000Z`) })
    .where(and(eq(recipes.id, id), access))
    .returning({ id: recipes.id, title: recipes.title, lastEaten: recipes.lastEaten });
  return row ? { id: row.id, title: row.title, last_eaten: row.lastEaten!.toISOString() } : null;
}
