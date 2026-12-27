import type { z } from "zod";
import type { recipes } from "@/db/schema";
import { normalizeUtensils } from "@/lib/recipe-utils";
import { RecipeValidator } from "@/lib/recipe-validator";
import type { RecipePostBodySchema } from "@/lib/request-schemas";
import type { RecipeIngredient, RecipeSection } from "@/types/recipe";

type NewRecipe = z.infer<typeof RecipePostBodySchema>;

/**
 * Validates and normalizes a new recipe and builds the values to insert.
 * The caller adds the owner. Shared by the app and the agent API.
 */
export function buildNewRecipe(recipe: NewRecipe):
  | { error: string }
  | { error: null; values: Omit<typeof recipes.$inferInsert, "userId"> } {
  const { ingredients = [], sections = [], description } = recipe;
  const hasSections = sections.length > 0;
  const hasDescription = !!description && description.trim().length > 0;

  if (ingredients.length === 0 && !hasSections) {
    return { error: "At least one ingredient is required unless sections are provided" };
  }
  if (!hasDescription && !hasSections) {
    return { error: "Description is required unless sections are provided" };
  }

  const content = RecipeValidator.normalizeIngredientsAndSections({
    ingredients: ingredients as RecipeIngredient[],
    sections: sections as RecipeSection[],
  });
  if (content.error !== null) return { error: content.error };

  const errors: string[] = [];
  const reference = RecipeValidator.normalizeReference(recipe.reference, errors);
  const pairingWine = RecipeValidator.normalizePairingWine(recipe.pairing_wine, errors);
  const notes = RecipeValidator.normalizeNotes(recipe.notes, errors);
  const utensils = normalizeUtensils(recipe.utensils, errors) ?? [];
  const { prepTime, cookTime, totalTime } = RecipeValidator.normalizeTimes(recipe, errors);
  if (errors.length > 0) return { error: errors.join("; ") };

  return {
    error: null,
    values: {
      ...content.data,
      title: recipe.title,
      servings: parseInt(String(recipe.servings)),
      description: hasDescription
        ? description
        : (content.data.sections ?? [])
            .map(({ title, instructions }) => (title ? `${title}: ${instructions}` : instructions))
            .join("\n\n"),
      reference: reference || null,
      prepTime: prepTime ?? null,
      cookTime: cookTime ?? null,
      totalTime: totalTime ?? null,
      pairingWine: pairingWine || null,
      notes: notes?.trim() || null,
      utensils,
      category: recipe.category,
      cuisine: recipe.cuisine,
      dietTypes: recipe.diet_types ?? [],
      cookingMethods: recipe.cooking_methods ?? [],
      dishTypes: recipe.dish_types ?? [],
      proteins: recipe.proteins ?? [],
      occasions: recipe.occasions ?? [],
      characteristics: recipe.characteristics ?? [],
      season: recipe.season,
      nutrition: recipe.nutrition ?? null,
    },
  };
}
