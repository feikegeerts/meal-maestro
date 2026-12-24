import { load } from "cheerio";
import { ScrapedRecipeData, ExtractionResult } from "@/lib/scraper/types";
import { safeJsonParse, sanitizeText } from "@/lib/scraper/sanitize";

interface RecipeJsonLd {
  name?: unknown;
  recipeIngredient?: unknown;
  recipeInstructions?: unknown;
  recipeYield?: unknown;
  recipeCuisine?: unknown;
  recipeCategory?: unknown;
  prepTime?: unknown;
  cookTime?: unknown;
  totalTime?: unknown;
  image?: unknown;
  [key: string]: unknown;
}

// Internal traversal helpers replicated from original class (pure versions)
function findRecipeInJsonLd(data: unknown): unknown {
  if (!data || typeof data !== "object") return null;
  if (Array.isArray(data)) {
    for (const item of data) {
      const recipe = findRecipeInJsonLd(item);
      if (recipe) return recipe;
    }
    return null;
  }
  const obj = data as Record<string, unknown>;
  if (
    obj["@type"] === "Recipe" ||
    (Array.isArray(obj["@type"]) && obj["@type"].includes("Recipe"))
  ) {
    return obj;
  }
  for (const value of Object.values(obj)) {
    const recipe = findRecipeInJsonLd(value);
    if (recipe) return recipe;
  }
  return null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Flattens recipeInstructions to one text per step. Sites use plain strings,
 * HowToStep objects, or HowToSection objects that hold the steps of one part of
 * the recipe ("For the sauce") in itemListElement.
 */
function collectInstructions(value: unknown): string[] {
  if (typeof value === "string") {
    const text = sanitizeText(value);
    return text ? [text] : [];
  }
  if (Array.isArray(value)) return value.flatMap(collectInstructions);
  if (!isObject(value)) return [];

  const name = typeof value.name === "string" ? sanitizeText(value.name) : "";
  const nested = collectInstructions(value.itemListElement);
  if (nested.length > 0) {
    const isSection = value["@type"] === "HowToSection";
    return isSection && name ? [`${name}:`, ...nested] : nested;
  }
  const text = collectInstructions(value.text);
  if (text.length > 0) return text;
  return name ? [name] : [];
}

const PEOPLE_YIELD = /person|people|serving|serves|portie|portion|eters/i;
const MAX_SERVINGS = 100;

/**
 * Reads the number of servings from recipeYield. Sites often list several
 * yields (["24 koekjes", "4 personen"]); one that counts people wins.
 */
function parseServings(recipeYield: unknown): number | undefined {
  const candidates = (Array.isArray(recipeYield) ? recipeYield : [recipeYield])
    .map((item) => (isObject(item) ? item.value : item))
    .filter((item) => typeof item === "string" || typeof item === "number")
    .map(String);
  const ordered = [
    ...candidates.filter((item) => PEOPLE_YIELD.test(item)),
    ...candidates,
  ];
  for (const candidate of ordered) {
    const servings = Number(candidate.match(/\d+/)?.[0]);
    if (servings > 0 && servings <= MAX_SERVINGS) return servings;
  }
  return undefined;
}

function normalizeJsonLdRecipe(recipe: RecipeJsonLd): ScrapedRecipeData {
  const result: ScrapedRecipeData = {};
  if (typeof recipe.name === "string") {
    result.title = sanitizeText(recipe.name);
  }
  if (Array.isArray(recipe.recipeIngredient)) {
    result.ingredients = (recipe.recipeIngredient as unknown[])
      .filter((ing: unknown): ing is string => typeof ing === "string")
      .map((ing: string) => sanitizeText(ing))
      .filter((ing: string) => ing.length > 0);
  }
  const instructions = collectInstructions(recipe.recipeInstructions);
  if (instructions.length > 0) result.description = instructions.join("\n\n");
  result.servings = parseServings(recipe.recipeYield);
  if (typeof recipe.recipeCuisine === "string") {
    result.cuisine = (recipe.recipeCuisine as string).trim().toLowerCase();
  } else if (Array.isArray(recipe.recipeCuisine) && recipe.recipeCuisine[0]) {
    result.cuisine = String((recipe.recipeCuisine as unknown[])[0])
      .trim()
      .toLowerCase();
  }
  if (typeof recipe.recipeCategory === "string") {
    result.category = (recipe.recipeCategory as string).trim().toLowerCase();
  } else if (Array.isArray(recipe.recipeCategory) && recipe.recipeCategory[0]) {
    result.category = String((recipe.recipeCategory as unknown[])[0])
      .trim()
      .toLowerCase();
  }
  if (typeof recipe.prepTime === "string")
    result.prepTime = recipe.prepTime as string;
  if (typeof recipe.cookTime === "string")
    result.cookTime = recipe.cookTime as string;
  if (typeof recipe.totalTime === "string")
    result.totalTime = recipe.totalTime as string;
  const image = Array.isArray(recipe.image) ? recipe.image[0] : recipe.image;
  const imageUrl = isObject(image) ? image.url : image;
  if (typeof imageUrl === "string") result.image = imageUrl;
  return result;
}

export function extractFromJsonLd(html: string): ExtractionResult {
  try {
    const $ = load(html);
    const jsonLdScripts = $('script[type="application/ld+json"]');
    for (let i = 0; i < jsonLdScripts.length; i++) {
      const scriptContent = $(jsonLdScripts[i]).html();
      if (!scriptContent) continue;
      try {
        const data = safeJsonParse(scriptContent);
        const recipe = findRecipeInJsonLd(data);
        if (recipe) {
          const normalized = normalizeJsonLdRecipe(
            recipe as Record<string, unknown>
          );
          return { success: true, data: normalized };
        }
      } catch {
        continue; // skip invalid script
      }
    }
    return { success: false, error: "No valid JSON-LD recipe data found" };
  } catch (error) {
    return {
      success: false,
      error: `JSON-LD extraction failed: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    };
  }
}
