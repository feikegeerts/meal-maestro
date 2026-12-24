import { useTranslations } from "next-intl";
import type { RecipeFacet } from "@/lib/recipe-filters";
import { useRecipeTranslations } from "@/messages";
import type { RecipeCategory, RecipeSeason } from "@/types/recipe";

const TAG_TYPES: Record<
  Exclude<RecipeFacet, "category" | "season">,
  { type: string; header: string }
> = {
  dish_types: { type: "dishType", header: "dishTypes" },
  proteins: { type: "protein", header: "proteinTypes" },
  diet_types: { type: "dietType", header: "dietTypes" },
  characteristics: { type: "characteristic", header: "characteristicTypes" },
  cuisine: { type: "cuisine", header: "cuisine" },
  cooking_methods: { type: "cookingMethod", header: "cookingMethods" },
  occasions: { type: "occasion", header: "occasionTypes" },
};

/** Translated names for the filter groups and their options. */
export function useFacetLabels() {
  const tTable = useTranslations("recipeTable");
  const tHeaders = useTranslations("tagCategoryHeaders");
  const { translateCategory, translateSeason, translateTag } =
    useRecipeTranslations();

  return {
    facetLabel: (facet: RecipeFacet): string =>
      facet === "category" || facet === "season"
        ? tTable(facet)
        : tHeaders(TAG_TYPES[facet].header),
    optionLabel: (facet: RecipeFacet, value: string): string => {
      if (facet === "category") return translateCategory(value as RecipeCategory);
      if (facet === "season") return translateSeason(value as RecipeSeason);
      return translateTag(TAG_TYPES[facet].type, value);
    },
  };
}
