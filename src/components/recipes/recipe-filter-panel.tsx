"use client";

import { SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  countFacetOptions,
  countSelectedFilters,
  getSelectedValues,
  RECIPE_FACETS,
  toggleRecipeFilter,
  type RecipeFilters,
} from "@/lib/recipe-filters";
import { cn } from "@/lib/utils";
import type { Recipe } from "@/types/recipe";
import { FilterChip } from "./filter-chip";
import { useFacetLabels } from "./use-facet-labels";

interface RecipeFilterPanelProps {
  recipes: Recipe[];
  filters: RecipeFilters;
  onFiltersChange: (filters: RecipeFilters) => void;
  resultCount: number;
}

export function RecipeFilterPanel({
  recipes,
  filters,
  onFiltersChange,
  resultCount,
}: RecipeFilterPanelProps) {
  const t = useTranslations("recipeTable");
  const { facetLabel, optionLabel } = useFacetLabels();
  const isWide = useMediaQuery("(min-width: 640px)");
  const activeCount = countSelectedFilters(filters);

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className="h-11 shrink-0 bg-card px-3.5"
          aria-label={
            activeCount > 0
              ? t("filtersActive", { count: activeCount })
              : t("filters")
          }
        >
          <SlidersHorizontal aria-hidden="true" />
          <span className="hidden sm:inline">{t("filters")}</span>
          {activeCount > 0 && (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-xs tabular-nums text-primary-foreground">
              {activeCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        side={isWide ? "right" : "bottom"}
        className={cn(
          "flex flex-col gap-0 p-0",
          isWide ? "sm:max-w-md" : "max-h-[88dvh] rounded-t-2xl"
        )}
      >
        <div className="border-b px-5 py-4">
          <SheetTitle>{t("filters")}</SheetTitle>
          <SheetDescription className="sr-only">
            {t("filtersDescription")}
          </SheetDescription>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5">
          {RECIPE_FACETS.map(({ id, options }) => {
            const selected = getSelectedValues(filters, id);
            const available = countFacetOptions(recipes, [], id);
            const visible = options.filter(
              (option) => available.has(option) || selected.includes(option)
            );
            // Options that every recipe shares cannot narrow the list
            const canNarrow = visible.some(
              (option) => (available.get(option) ?? 0) < recipes.length
            );
            if (!canNarrow && selected.length === 0) return null;
            const counts = countFacetOptions(recipes, filters, id);

            return (
              <fieldset key={id}>
                <legend className="mb-2.5 text-sm font-semibold">
                  {facetLabel(id)}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {visible.map((option) => (
                    <FilterChip
                      key={option}
                      label={optionLabel(id, option)}
                      count={counts.get(option) ?? 0}
                      pressed={selected.includes(option)}
                      onToggle={() =>
                        onFiltersChange(toggleRecipeFilter(filters, id, option))
                      }
                    />
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>

        <div className="flex gap-3 border-t px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button
            variant="outline"
            className="h-11"
            disabled={activeCount === 0}
            onClick={() => onFiltersChange([])}
          >
            {t("clearAll")}
          </Button>
          <SheetClose asChild>
            <Button className="h-11 flex-1">
              {t("showResults", { count: resultCount })}
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
