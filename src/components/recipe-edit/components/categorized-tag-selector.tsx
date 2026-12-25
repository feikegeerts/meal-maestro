"use client";

import { useTranslations } from "next-intl";
import { FilterChip } from "@/components/recipes/filter-chip";
import { useFacetLabels } from "@/components/recipes/use-facet-labels";
import { RECIPE_FACETS, type RecipeFacet } from "@/lib/recipe-filters";
import type { RecipeInput } from "@/types/recipe";
import { CollapsibleSection } from "./collapsible-section";

interface CategorizedTagSelectorProps {
  formData: RecipeInput;
  onFormDataChange: (updates: Partial<RecipeInput>) => void;
  disabled?: boolean;
}

type TagFacet = Exclude<RecipeFacet, "category" | "season">;

const TAG_FACETS = RECIPE_FACETS.filter(
  (facet): facet is { id: TagFacet; options: readonly string[] } =>
    facet.id !== "category" && facet.id !== "season"
);

export function CategorizedTagSelector({
  formData,
  onFormDataChange,
  disabled = false,
}: CategorizedTagSelectorProps) {
  const t = useTranslations("recipeForm");
  const { facetLabel, optionLabel } = useFacetLabels();

  const getSelected = (facet: TagFacet): string[] => {
    const value = formData[facet];
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
  };

  const toggle = (facet: TagFacet, option: string) => {
    const selected = getSelected(facet);
    const isSelected = selected.includes(option);
    if (facet === "cuisine") {
      // A recipe has one cuisine
      onFormDataChange({ cuisine: isSelected ? undefined : option });
      return;
    }
    onFormDataChange({
      [facet]: isSelected
        ? selected.filter((value) => value !== option)
        : [...selected, option],
    });
  };

  const selectedLabels = TAG_FACETS.flatMap(({ id }) =>
    getSelected(id).map((option) => optionLabel(id, option))
  );

  return (
    <CollapsibleSection
      title={t("tags")}
      summary={
        selectedLabels.length > 0 ? selectedLabels.join(", ") : t("tagsSummary")
      }
    >
      {TAG_FACETS.map(({ id, options }) => (
        <fieldset key={id} disabled={disabled}>
          <legend className="mb-2 text-sm font-medium">{facetLabel(id)}</legend>
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <FilterChip
                key={option}
                label={optionLabel(id, option)}
                pressed={getSelected(id).includes(option)}
                onToggle={() => toggle(id, option)}
              />
            ))}
          </div>
        </fieldset>
      ))}
    </CollapsibleSection>
  );
}
