import type { Recipe } from "@/types/recipe";

export interface RecipeSearchLabels {
  category: (category: Recipe["category"]) => string;
  season: (season: NonNullable<Recipe["season"]>) => string;
  tag: (type: string, value: string) => string;
}

/** Everything a recipe can be found by, including the translated tags. */
function getSearchableText(
  recipe: Recipe,
  labels: RecipeSearchLabels
): Array<string | null | undefined> {
  const tags: Array<[string, readonly string[]]> = [
    ["cuisine", recipe.cuisine ? [recipe.cuisine] : []],
    ["dietType", recipe.diet_types ?? []],
    ["cookingMethod", recipe.cooking_methods ?? []],
    ["dishType", recipe.dish_types ?? []],
    ["protein", recipe.proteins ?? []],
    ["occasion", recipe.occasions ?? []],
    ["characteristic", recipe.characteristics ?? []],
  ];
  const ingredients = [
    ...(recipe.ingredients ?? []),
    ...(recipe.sections ?? []).flatMap((section) => section.ingredients ?? []),
  ];

  return [
    recipe.title,
    recipe.category,
    labels.category(recipe.category),
    recipe.season,
    recipe.season && labels.season(recipe.season),
    ...tags.flatMap(([type, values]) =>
      values.flatMap((value) => [value, labels.tag(type, value)])
    ),
    recipe.description,
    recipe.reference,
    recipe.pairing_wine,
    recipe.notes,
    ...(recipe.utensils ?? []),
    ...[recipe.prep_time, recipe.cook_time, recipe.total_time].map((time) =>
      typeof time === "number" ? String(time) : null
    ),
    ...(recipe.sections ?? []).flatMap((section) => [
      section.title,
      section.instructions,
    ]),
    ...ingredients.flatMap((ingredient) => [ingredient.name, ingredient.notes]),
  ];
}

export function matchesRecipeSearch(
  recipe: Recipe,
  query: string,
  labels: RecipeSearchLabels
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return getSearchableText(recipe, labels).some((text) =>
    text?.toLowerCase().includes(needle)
  );
}
