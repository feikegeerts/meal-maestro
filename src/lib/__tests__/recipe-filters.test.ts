import {
  countFacetOptions,
  countSelectedFilters,
  matchesRecipeFilters,
  toggleRecipeFilter,
  type RecipeFilters,
} from "@/lib/recipe-filters";
import {
  CharacteristicType,
  DishType,
  ProteinType,
  RecipeCategory,
  type Recipe,
} from "@/types/recipe";

const recipe = (overrides: Partial<Recipe>): Recipe => ({
  id: "recipe",
  title: "Recipe",
  ingredients: [],
  servings: 4,
  description: "",
  category: RecipeCategory.MAIN_COURSE,
  user_id: "user",
  ...overrides,
});

const quickPasta = recipe({
  id: "quick-pasta",
  dish_types: [DishType.PASTA],
  characteristics: [CharacteristicType.QUICK],
  proteins: [ProteinType.FISH],
});
const slowRice = recipe({ id: "slow-rice", dish_types: [DishType.RICE] });
const dessert = recipe({ id: "dessert", category: RecipeCategory.DESSERT });
const recipes = [quickPasta, slowRice, dessert];

const idsFor = (filters: RecipeFilters) =>
  recipes.filter((r) => matchesRecipeFilters(r, filters)).map((r) => r.id);

describe("recipe filters", () => {
  it("matches everything without filters and ignores unknown ones", () => {
    expect(idsFor([])).toHaveLength(3);
    expect(idsFor([{ id: "removed-facet", value: ["x"] }])).toHaveLength(3);
    expect(idsFor([{ id: "category", value: undefined }])).toHaveLength(3);
  });

  it("widens within a facet and narrows across facets", () => {
    const pastaOrRice = [{ id: "dish_types", value: ["pasta", "rice"] }];
    expect(idsFor(pastaOrRice)).toEqual(["quick-pasta", "slow-rice"]);
    expect(
      idsFor([...pastaOrRice, { id: "characteristics", value: ["quick"] }])
    ).toEqual(["quick-pasta"]);
  });

  it("handles recipes without tags", () => {
    expect(
      matchesRecipeFilters(recipe({ cuisine: undefined }), [
        { id: "cuisine", value: ["italian"] },
      ])
    ).toBe(false);
  });

  it("adds, combines and removes options without leaving empty filters", () => {
    const one = toggleRecipeFilter([], "dish_types", "pasta");
    const two = toggleRecipeFilter(one, "dish_types", "rice");
    expect(two).toEqual([{ id: "dish_types", value: ["pasta", "rice"] }]);
    expect(countSelectedFilters(two)).toBe(2);
    expect(
      toggleRecipeFilter(one, "dish_types", "pasta")
    ).toEqual([]);
  });

  it("counts options against the other facets, not their own", () => {
    const filters = [
      { id: "dish_types", value: ["pasta"] },
      { id: "category", value: ["main-course"] },
    ];
    const dishes = countFacetOptions(recipes, filters, "dish_types");
    expect(dishes.get("pasta")).toBe(1);
    expect(dishes.get("rice")).toBe(1);
    expect(dishes.has("soup")).toBe(false);
    const categories = countFacetOptions(recipes, filters, "category");
    expect(categories.has("dessert")).toBe(false);
  });
});
