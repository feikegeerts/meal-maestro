import {
  DishType,
  ProteinType,
  RecipeCategory,
  type Recipe,
} from "@/types/recipe";

/** Total time in minutes, or the preparation time when no total is known. */
export function getRecipeMinutes(
  recipe: Pick<Recipe, "prep_time" | "total_time">
): number | null {
  return recipe.total_time || recipe.prep_time || null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** "3 dgn geleden"; compares calendar days in the reader's time zone. */
export function formatDaysAgo(
  date: string | null | undefined,
  locale: string,
  now: Date = new Date()
): string | null {
  if (!date) return null;
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return null;

  const startOfDay = (value: Date) =>
    Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
  const days = Math.max(
    0,
    Math.round((startOfDay(now) - startOfDay(parsed)) / DAY_MS)
  );

  const formatter = new Intl.RelativeTimeFormat(locale, {
    numeric: "auto",
    style: "short",
  });
  if (days < 14) return formatter.format(-days, "day");
  if (days < 60) return formatter.format(-Math.round(days / 7), "week");
  if (days < 365) return formatter.format(-Math.round(days / 30.4), "month");
  return formatter.format(-Math.floor(days / 365), "year");
}

export type RecipeCoverKind =
  | "soup"
  | "salad"
  | "grain"
  | "bread"
  | "pot"
  | "sweet"
  | "pastry"
  | "breakfast"
  | "snack"
  | "fish"
  | "shellfish"
  | "poultry"
  | "meat"
  | "plant"
  | "default";

const DISH_COVERS: Partial<Record<DishType, RecipeCoverKind>> = {
  [DishType.SOUP]: "soup",
  [DishType.SALAD]: "salad",
  [DishType.PASTA]: "grain",
  [DishType.RICE]: "grain",
  [DishType.BREAD_SANDWICHES]: "bread",
  [DishType.WRAP]: "bread",
  [DishType.STAMPPOT]: "pot",
  [DishType.QUICHE]: "pastry",
};

const PROTEIN_COVERS: Record<ProteinType, RecipeCoverKind> = {
  [ProteinType.FISH]: "fish",
  [ProteinType.SHELLFISH]: "shellfish",
  [ProteinType.POULTRY]: "poultry",
  [ProteinType.MEAT]: "meat",
  [ProteinType.MEAT_SUBSTITUTE]: "plant",
};

const CATEGORY_COVERS: Partial<Record<RecipeCategory, RecipeCoverKind>> = {
  [RecipeCategory.DESSERT]: "sweet",
  [RecipeCategory.PASTRY]: "pastry",
  [RecipeCategory.BREAKFAST]: "breakfast",
  [RecipeCategory.BRUNCH]: "breakfast",
  [RecipeCategory.SNACK]: "snack",
};

/** Which illustration stands in for a missing photo. */
export function getRecipeCoverKind(
  recipe: Pick<Recipe, "category" | "dish_types" | "proteins">
): RecipeCoverKind {
  const byCategory = CATEGORY_COVERS[recipe.category];
  if (byCategory) return byCategory;

  for (const dish of recipe.dish_types ?? []) {
    const cover = DISH_COVERS[dish];
    if (cover) return cover;
  }

  const protein = recipe.proteins?.[0];
  return (protein && PROTEIN_COVERS[protein]) || "default";
}
