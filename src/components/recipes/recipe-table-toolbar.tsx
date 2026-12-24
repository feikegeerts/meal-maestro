"use client";

import {
  Ellipsis,
  LayoutGrid,
  List,
  ListChecks,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import type { SortingState, Table } from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  countFacetOptions,
  getFacetValues,
  getSelectedValues,
  QUICK_FILTERS,
  toggleRecipeFilter,
  type RecipeFilters,
} from "@/lib/recipe-filters";
import { cn } from "@/lib/utils";
import type { Recipe } from "@/types/recipe";
import { FilterChip } from "./filter-chip";
import { RecipeFilterPanel } from "./recipe-filter-panel";
import type { RecipeTableFeatures } from "./recipe-table-config";
import { useFacetLabels } from "./use-facet-labels";

export type RecipeViewMode = "table" | "grid";

const SORT_OPTIONS = [
  { key: "sortNewest", id: "created_at", desc: true },
  { key: "sortOldest", id: "created_at", desc: false },
  { key: "sortTitleAZ", id: "title", desc: false },
  { key: "sortTitleZA", id: "title", desc: true },
  { key: "sortLastEaten", id: "last_eaten", desc: true },
  { key: "sortLongAgo", id: "last_eaten", desc: false },
] as const;

const COLUMN_LABELS: Record<string, string> = {
  category: "category",
  season: "season",
  tags: "tags",
  last_eaten: "lastEaten",
  created_at: "created",
};

function getSortKey(sorting: SortingState): string {
  const [first] = sorting;
  return (
    SORT_OPTIONS.find((o) => o.id === first?.id && o.desc === first?.desc)
      ?.key ?? ""
  );
}

interface RecipeTableToolbarProps {
  /** Pass the table to offer its column options. */
  table?: Table<RecipeTableFeatures, Recipe>;
  /** Every recipe that matches the search, before filtering. */
  recipes: Recipe[];
  searchInput: string;
  onSearchChange: (value: string) => void;
  filters: RecipeFilters;
  onFiltersChange: (filters: RecipeFilters) => void;
  onClear: () => void;
  resultCount: number;
  totalCount: number;
  viewMode: RecipeViewMode;
  onViewModeChange: (mode: RecipeViewMode) => void;
  sorting: SortingState;
  onSortingChange: (sorting: SortingState) => void;
  onStartSelecting: () => void;
  onRefresh?: () => void;
}

export function RecipeTableToolbar({
  table,
  recipes,
  searchInput,
  onSearchChange,
  filters,
  onFiltersChange,
  onClear,
  resultCount,
  totalCount,
  viewMode,
  onViewModeChange,
  sorting,
  onSortingChange,
  onStartSelecting,
  onRefresh,
}: RecipeTableToolbarProps) {
  const t = useTranslations("recipeTable");
  const { optionLabel } = useFacetLabels();
  const isNarrowed = searchInput.trim().length > 0 || filters.length > 0;

  const quickFilters = QUICK_FILTERS.filter(
    ({ facet, value }) =>
      getSelectedValues(filters, facet).includes(value) ||
      recipes.some((recipe) => getFacetValues(recipe, facet).includes(value))
  );

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            name="recipe-search"
            autoComplete="off"
            enterKeyHint="search"
            aria-label={t("searchLabel")}
            placeholder={t("searchPlaceholder")}
            value={searchInput}
            onChange={(event) => onSearchChange(event.target.value)}
            className="h-11 bg-card pl-10 pr-11 text-base dark:bg-card md:text-base [&::-webkit-search-cancel-button]:hidden"
          />
          {searchInput && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1"
              aria-label={t("clearSearch")}
              onClick={() => onSearchChange("")}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </div>
        <RecipeFilterPanel
          recipes={recipes}
          filters={filters}
          onFiltersChange={onFiltersChange}
          resultCount={resultCount}
        />
      </div>

      {quickFilters.length > 0 && (
        <div
          role="group"
          aria-label={t("quickFilters")}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {quickFilters.map(({ facet, value }) => (
            <FilterChip
              key={`${facet}-${value}`}
              label={optionLabel(facet, value)}
              count={countFacetOptions(recipes, filters, facet).get(value) ?? 0}
              pressed={getSelectedValues(filters, facet).includes(value)}
              onToggle={() =>
                onFiltersChange(toggleRecipeFilter(filters, facet, value))
              }
            />
          ))}
        </div>
      )}

      <div className="flex items-center gap-1">
        <div className="mr-auto flex shrink-0 items-center">
          <p role="status" className="text-sm tabular-nums">
            {isNarrowed
              ? t("resultCount", { count: resultCount, total: totalCount })
              : t("recipeCount", { count: totalCount })}
          </p>
          {isNarrowed && (
            <Button
              variant="ghost"
              className="h-9 px-0 text-primary hover:text-primary max-sm:w-8 sm:ml-1 sm:px-2"
              aria-label={t("clearAll")}
              onClick={onClear}
            >
              <X aria-hidden="true" />
              <span className="hidden sm:inline">{t("clear")}</span>
            </Button>
          )}
        </div>

        <Select
          value={getSortKey(sorting)}
          onValueChange={(key) => {
            const option = SORT_OPTIONS.find((o) => o.key === key);
            if (option) onSortingChange([{ id: option.id, desc: option.desc }]);
          }}
        >
          <SelectTrigger
            aria-label={t("sortBy")}
            className="min-w-0 cursor-pointer border-transparent bg-transparent px-2 shadow-none hover:bg-accent dark:bg-transparent dark:hover:bg-accent"
          >
            <SelectValue placeholder={t("sortBy")} />
          </SelectTrigger>
          <SelectContent align="end">
            {SORT_OPTIONS.map(({ key }) => (
              <SelectItem key={key} value={key}>
                {t(key)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div
          role="group"
          aria-label={t("viewOptions")}
          className="flex shrink-0 rounded-lg border bg-card p-0.5"
        >
          <ViewButton
            label={t("tileView")}
            icon={LayoutGrid}
            pressed={viewMode === "grid"}
            onClick={() => onViewModeChange("grid")}
          />
          <ViewButton
            label={t("listView")}
            icon={List}
            pressed={viewMode === "table"}
            onClick={() => onViewModeChange("table")}
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t("moreOptions")}>
              <Ellipsis aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onSelect={onStartSelecting}>
              <ListChecks aria-hidden="true" />
              {t("select")}
            </DropdownMenuItem>
            {onRefresh && (
              <DropdownMenuItem onSelect={onRefresh}>
                <RefreshCw aria-hidden="true" />
                {t("refresh")}
              </DropdownMenuItem>
            )}
            {table && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{t("columns")}</DropdownMenuLabel>
                {table
                  .getAllColumns()
                  .filter((column) => column.getCanHide())
                  .map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      checked={column.getIsVisible()}
                      onCheckedChange={(value) =>
                        column.toggleVisibility(!!value)
                      }
                      onSelect={(event) => event.preventDefault()}
                    >
                      {t(COLUMN_LABELS[column.id] ?? column.id)}
                    </DropdownMenuCheckboxItem>
                  ))}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function ViewButton({
  label,
  icon: Icon,
  pressed,
  onClick,
}: {
  label: string;
  icon: typeof List;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-slot="view-toggle"
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "grid size-8 cursor-pointer place-items-center rounded-md outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/60",
        pressed
          ? "bg-primary/15 text-primary"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}
