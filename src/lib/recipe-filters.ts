import {
  CHARACTERISTIC_TYPES,
  COOKING_METHOD_TYPES,
  CUISINE_TYPES,
  DIET_TYPES,
  DISH_TYPES,
  OCCASION_TYPES,
  PROTEIN_TYPES,
  RECIPE_CATEGORIES,
  RECIPE_SEASONS,
  type Recipe,
} from "@/types/recipe";

export type RecipeFacet =
  | "category"
  | "dish_types"
  | "proteins"
  | "diet_types"
  | "characteristics"
  | "cuisine"
  | "cooking_methods"
  | "occasions"
  | "season";

/** Same shape as TanStack's column filters, so the stored state stays valid. */
export type RecipeFilters = Array<{ id: string; value: unknown }>;

/** Every facet with its options, in the order the filter panel shows them. */
export const RECIPE_FACETS: ReadonlyArray<{
  id: RecipeFacet;
  options: readonly string[];
}> = [
  { id: "category", options: RECIPE_CATEGORIES },
  { id: "dish_types", options: DISH_TYPES },
  { id: "proteins", options: PROTEIN_TYPES },
  { id: "diet_types", options: DIET_TYPES },
  { id: "characteristics", options: CHARACTERISTIC_TYPES },
  { id: "cuisine", options: CUISINE_TYPES },
  { id: "cooking_methods", options: COOKING_METHOD_TYPES },
  { id: "occasions", options: OCCASION_TYPES },
  { id: "season", options: RECIPE_SEASONS },
];

/** The filters people pick from most when deciding what to cook. */
export const QUICK_FILTERS: ReadonlyArray<{
  facet: RecipeFacet;
  value: string;
}> = [
  { facet: "characteristics", value: "quick" },
  { facet: "diet_types", value: "vegetarian" },
  { facet: "proteins", value: "meat" },
  { facet: "proteins", value: "poultry" },
  { facet: "proteins", value: "fish" },
  { facet: "dish_types", value: "pasta" },
  { facet: "dish_types", value: "rice" },
  { facet: "dish_types", value: "salad" },
  { facet: "dish_types", value: "soup" },
  { facet: "category", value: "dessert" },
];

export function getFacetValues(recipe: Recipe, facet: RecipeFacet): string[] {
  const value = recipe[facet];
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

export function getSelectedValues(
  filters: RecipeFilters,
  facet: RecipeFacet
): string[] {
  const value = filters.find((filter) => filter.id === facet)?.value;
  return Array.isArray(value) ? value : [];
}

export function countSelectedFilters(filters: RecipeFilters): number {
  return RECIPE_FACETS.reduce(
    (total, { id }) => total + getSelectedValues(filters, id).length,
    0
  );
}

/** Options within a facet widen the result, different facets narrow it. */
export function matchesRecipeFilters(
  recipe: Recipe,
  filters: RecipeFilters
): boolean {
  return RECIPE_FACETS.every(({ id }) => {
    const selected = getSelectedValues(filters, id);
    if (selected.length === 0) return true;
    const values = getFacetValues(recipe, id);
    return selected.some((option) => values.includes(option));
  });
}

export function toggleRecipeFilter(
  filters: RecipeFilters,
  facet: RecipeFacet,
  option: string
): RecipeFilters {
  const selected = getSelectedValues(filters, facet);
  const next = selected.includes(option)
    ? selected.filter((value) => value !== option)
    : [...selected, option];
  const others = filters.filter((filter) => filter.id !== facet);
  return next.length > 0 ? [...others, { id: facet, value: next }] : others;
}

/**
 * Number of recipes per option of a facet, given the filters on the other
 * facets. Options without recipes are absent.
 */
export function countFacetOptions(
  recipes: Recipe[],
  filters: RecipeFilters,
  facet: RecipeFacet
): Map<string, number> {
  const otherFilters = filters.filter((filter) => filter.id !== facet);
  const counts = new Map<string, number>();
  for (const recipe of recipes) {
    if (!matchesRecipeFilters(recipe, otherFilters)) continue;
    for (const value of getFacetValues(recipe, facet)) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return counts;
}
