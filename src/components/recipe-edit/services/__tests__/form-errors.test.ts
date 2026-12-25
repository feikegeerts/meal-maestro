import { validateRecipeInput } from "@/lib/recipe-utils";
import type { RecipeInput } from "@/types/recipe";
import { describeFormErrors, prepareForSaving } from "../form-errors";

const t = (key: string) => key;
const ingredient = (name: string, amount: number | null = null) => ({
  id: name,
  name,
  amount,
  unit: null,
});
const form: RecipeInput = {
  title: "Soup",
  ingredients: [ingredient("tomato", 4)],
  servings: 4,
  description: "Boil.",
  category: "main-course",
};
const describeErrors = (overrides: Partial<RecipeInput>) =>
  describeFormErrors(
    validateRecipeInput({ ...form, ...overrides }).errors,
    t
  );

describe("describeFormErrors", () => {
  it("names every problem once", () => {
    expect(
      describeErrors({
        title: "",
        description: "",
        ingredients: [ingredient(""), ingredient("")],
      })
    ).toEqual([
      "validationErrors.titleMissing",
      "validationErrors.descriptionMissing",
      "validationErrors.ingredientNameMissing",
    ]);
  });

  it("does not mistake a section title for the recipe title", () => {
    expect(
      describeErrors({
        sections: [
          {
            id: "s",
            title: "",
            instructions: "",
            ingredients: [ingredient("tomato")],
          },
        ],
      })
    ).toEqual([
      "validationErrors.sectionTitleMissing",
      "validationErrors.sectionInstructionsMissing",
    ]);
  });

  it("covers amounts and servings and passes on unknown errors", () => {
    expect(
      describeErrors({ ingredients: [ingredient("salt", -1)], servings: 0 })
    ).toEqual(["validationErrors.ingredientIssue", "invalidServings"]);
    expect(describeFormErrors(["Something else"], t)).toEqual([
      "Something else",
    ]);
  });
});

describe("prepareForSaving", () => {
  it("drops blank rows but keeps the last one, so an empty list is reported", () => {
    const blank = ingredient(" ");
    expect(
      prepareForSaving({
        ...form,
        ingredients: [ingredient("tomato"), blank],
        sections: [
          { id: "s", title: "S", instructions: "x", ingredients: [blank] },
        ],
      })
    ).toMatchObject({
      ingredients: [{ name: "tomato" }],
      sections: [{ ingredients: [blank] }],
    });
  });

  it("keeps a row with an amount, because its name is missing", () => {
    const rows = [ingredient("tomato"), ingredient("", 2)];
    expect(prepareForSaving({ ...form, ingredients: rows }).ingredients).toEqual(
      rows
    );
  });

  it("uses the preparation time as the total when there is none", () => {
    expect(prepareForSaving({ ...form, prep_time: 15 }).total_time).toBe(15);
    expect(
      prepareForSaving({ ...form, prep_time: 15, total_time: 40 }).total_time
    ).toBe(40);
  });
});
