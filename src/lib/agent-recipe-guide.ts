import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { AGENT_RECIPE_UNITS } from "@/lib/agent-recipe-service";
import {
  getUnitPreferenceInstruction,
  RECIPE_GUIDE_PROMPT,
  URL_SCRAPING_GUIDELINES,
} from "@/lib/chat-prompts";
import { createRecipeFormFunction } from "@/lib/recipe-functions";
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
} from "@/types/recipe";
import enMessages from "../messages/en";
import nlMessages from "../messages/nl";

interface FieldSchema {
  description: string;
  enum?: string[];
  items?: { properties?: Record<string, FieldSchema> };
}

/**
 * What the app's own AI is told when it composes a recipe. Custom units are
 * left out, because saving a recipe drops them.
 */
export async function getAgentRecipeGuide(userId: string) {
  const [profile] = await db
    .select({
      language: userProfiles.languagePreference,
      unitPreference: userProfiles.unitSystemPreference,
    })
    .from(userProfiles)
    .where(eq(userProfiles.id, userId))
    .limit(1);
  // The same defaults as the chat and the database.
  const language = profile?.language === "en" ? "en" : "nl";
  const unitPreference = profile?.unitPreference ?? "traditional-metric";

  // The form function describes every field, partly based on the unit preference.
  const fields = createRecipeFormFunction(unitPreference).function
    .parameters!.properties as Record<string, FieldSchema>;
  const { amount, unit } = fields.ingredients.items!.properties!;
  const describe = (entries: Record<string, FieldSchema>) =>
    Object.fromEntries(Object.entries(entries).map(([name, field]) => [name, field.description]));

  return {
    account: {
      language,
      unit_preference: unitPreference,
      preferred_units: unit.enum!.filter((name) => AGENT_RECIPE_UNITS.includes(name)),
    },
    values: {
      category: RECIPE_CATEGORIES,
      season: RECIPE_SEASONS,
      cuisine: CUISINE_TYPES,
      diet_types: DIET_TYPES,
      cooking_methods: COOKING_METHOD_TYPES,
      dish_types: DISH_TYPES,
      proteins: PROTEIN_TYPES,
      occasions: OCCASION_TYPES,
      characteristics: CHARACTERISTIC_TYPES,
      unit: AGENT_RECIPE_UNITS,
    },
    fields: describe(fields),
    ingredient_fields: describe({ amount, unit }),
    guidance: {
      language: (language === "en" ? enMessages : nlMessages).chat.languageInstruction,
      quality: RECIPE_GUIDE_PROMPT,
      // Only this preference is not fully covered by the field descriptions. The
      // instructions for the others refer to the function or to units that are not stored.
      ...(unitPreference === "mixed" && {
        units: getUnitPreferenceInstruction(unitPreference).trim(),
      }),
      scraped_recipe: URL_SCRAPING_GUIDELINES,
    },
  };
}
