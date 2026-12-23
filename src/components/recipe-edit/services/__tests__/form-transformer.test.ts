import type { RecipeInput } from "@/types/recipe";
import { FormTransformerService } from "../form-transformer";

const form: RecipeInput = {
  title: "Soup",
  ingredients: [],
  servings: 4,
  description: "Boil.",
  category: "main-course",
  cuisine: "dutch",
  prep_time: 5,
  total_time: 10,
};

describe("FormTransformerService", () => {
  it("sends an explicit null when the cuisine is unchecked", () => {
    const payload = FormTransformerService.createUpdatePayload({ ...form, cuisine: undefined });

    // JSON.stringify drops undefined, which would leave the old value in place
    expect(JSON.parse(JSON.stringify(payload))).toHaveProperty("cuisine", null);
  });

  it("takes over the times from the AI and keeps existing ones when absent", () => {
    expect(
      FormTransformerService.transformAIRecipeData({ prep_time: 15, total_time: 50 }, form),
    ).toMatchObject({ prep_time: 15, total_time: 50 });
    expect(
      FormTransformerService.transformAIRecipeData({ title: "Stew" }, form),
    ).toMatchObject({ prep_time: 5, total_time: 10 });
  });
});
