import { matchesRecipeSearch } from "@/lib/recipe-search";
import {
  CuisineType,
  RecipeCategory,
  RecipeSeason,
  type Recipe,
} from "@/types/recipe";

const labels = {
  category: () => "Hoofdgerecht",
  season: () => "Winter",
  tag: (_type: string, value: string) =>
    value === "italian" ? "Italiaans" : value,
};

const recipe: Recipe = {
  id: "recipe",
  title: "Lasagne van oma",
  ingredients: [
    { id: "1", name: "gehakt", amount: 500, unit: "g", notes: "half-om-half" },
  ],
  sections: [
    {
      id: "s",
      title: "Bechamel",
      instructions: "Smelt de boter",
      ingredients: [{ id: "2", name: "bloem", amount: 50, unit: "g" }],
    },
  ],
  servings: 4,
  description: "",
  category: RecipeCategory.MAIN_COURSE,
  season: RecipeSeason.WINTER,
  cuisine: CuisineType.ITALIAN,
  total_time: 90,
  notes: "Ook lekker de dag erna",
  user_id: "user",
};

describe("matchesRecipeSearch", () => {
  it.each([
    "lasagne",
    "  OMA ",
    "italiaans",
    "italian",
    "hoofdgerecht",
    "gehakt",
    "half-om",
    "bechamel",
    "boter",
    "bloem",
    "dag erna",
    "90",
    "",
  ])("finds the recipe by %j", (query) => {
    expect(matchesRecipeSearch(recipe, query, labels)).toBe(true);
  });

  it("does not match unrelated text or fail on missing fields", () => {
    expect(matchesRecipeSearch(recipe, "sushi", labels)).toBe(false);
    const bare = {
      ...recipe,
      sections: null,
      season: undefined,
      cuisine: undefined,
      notes: null,
    };
    expect(matchesRecipeSearch(bare, "bechamel", labels)).toBe(false);
  });
});
