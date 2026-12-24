import type { RecipeIngredient, RecipeInput } from "@/types/recipe";

const ERROR_KEYS: ReadonlyArray<[RegExp, string]> = [
  [/^Recipe title/, "validationErrors.titleMissing"],
  [/^Recipe description/, "validationErrors.descriptionMissing"],
  [/^Section \d+ title/, "validationErrors.sectionTitleMissing"],
  [/^Section \d+ instructions/, "validationErrors.sectionInstructionsMissing"],
  [/name is required$/, "validationErrors.ingredientNameMissing"],
  [/ingredient/i, "validationErrors.ingredientIssue"],
  [/^Servings/, "invalidServings"],
];

/** Turns validator output into unique messages in the user's language. */
export function describeFormErrors(
  errors: string[],
  t: (key: string) => string
): string[] {
  const messages = errors.map((error) => {
    const match = ERROR_KEYS.find(([pattern]) => pattern.test(error));
    return match ? t(match[1]) : error;
  });
  return [...new Set(messages)];
}

const isBlank = (ingredient: RecipeIngredient) =>
  !ingredient.name?.trim() && !ingredient.amount && !ingredient.notes?.trim();

/** An unused row says nothing, so it must not block saving. */
const dropBlankRows = (ingredients: RecipeIngredient[]) => {
  const filled = ingredients.filter((ingredient) => !isBlank(ingredient));
  return filled.length > 0 ? filled : ingredients;
};

export function prepareForSaving(formData: RecipeInput): RecipeInput {
  return {
    ...formData,
    ingredients: dropBlankRows(formData.ingredients),
    sections: formData.sections?.map((section) => ({
      ...section,
      ingredients: dropBlankRows(section.ingredients),
    })),
    total_time: formData.total_time ?? formData.prep_time ?? null,
  };
}
