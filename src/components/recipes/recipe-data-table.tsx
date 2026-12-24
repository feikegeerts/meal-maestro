"use client";

import * as React from "react";
import {
  useTable,
  type ColumnDef,
  type ColumnVisibilityState,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { Calendar, SearchX, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useRouter } from "@/app/i18n/routing";
import { Button } from "@/components/ui/button";
import { DateSelectionDialog } from "@/components/ui/date-selection-dialog";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useAuth } from "@/lib/auth-context";
import {
  useDeleteRecipesMutation,
  useMarkRecipesAsEatenMutation,
} from "@/lib/hooks/use-recipes-query";
import { matchesRecipeFilters, type RecipeFilters } from "@/lib/recipe-filters";
import { matchesRecipeSearch } from "@/lib/recipe-search";
import {
  clearRecipeTableFilters,
  loadRecipeTableFilters,
  loadRecipeTablePreferences,
  saveRecipeTableFilters,
  saveRecipeTablePreferences,
} from "@/lib/recipe-table-state";
import { useRecipeTranslations } from "@/messages";
import type { Recipe } from "@/types/recipe";
import { RecipeGridView } from "./recipe-grid-view";
import { RecipeListView } from "./recipe-list-view";
import { recipeTableFeatures } from "./recipe-table-config";
import type { RecipeTableFeatures } from "./recipe-table-config";
import { RecipeTableToolbar, type RecipeViewMode } from "./recipe-table-toolbar";
import { RecipeTableView } from "./recipe-table-view";

const VIEW_MODE_KEY = "recipeViewMode";

// Nearly every recipe is for the whole year, so the column starts hidden
const DEFAULT_COLUMN_VISIBILITY: ColumnVisibilityState = { season: false };

interface DataTableProps {
  columns: ColumnDef<RecipeTableFeatures, Recipe, unknown>[];
  data: Recipe[];
  loading?: boolean;
  onRefresh?: () => void;
}

export function RecipeDataTable({
  columns,
  data,
  loading = false,
  onRefresh,
}: DataTableProps) {
  const { user } = useAuth();
  const userId = user?.id;
  const router = useRouter();
  const t = useTranslations("recipeTable");
  const tToast = useTranslations("toast");
  const { translateTag, translateCategory, translateSeason } =
    useRecipeTranslations();
  const deleteRecipesMutation = useDeleteRecipesMutation();
  const markAsEatenMutation = useMarkRecipesAsEatenMutation();
  const fitsTable = useMediaQuery("(min-width: 1024px)");

  const [sorting, setSorting] = React.useState<SortingState>(() => {
    const stored = loadRecipeTablePreferences()?.sorting;
    return stored?.length ? stored : [{ id: "created_at", desc: true }];
  });
  const [columnVisibility, setColumnVisibility] =
    React.useState<ColumnVisibilityState>(
      () =>
        loadRecipeTablePreferences()?.columnVisibility ??
        DEFAULT_COLUMN_VISIBILITY
    );
  const [storedFilters] = React.useState(() => loadRecipeTableFilters(userId));
  const [filters, setFilters] = React.useState<RecipeFilters>(
    storedFilters?.columnFilters ?? []
  );
  const [searchInput, setSearchInput] = React.useState(
    storedFilters?.searchInput ?? ""
  );
  const [viewMode, setViewMode] = React.useState<RecipeViewMode>(() => {
    if (typeof window === "undefined") return "grid";
    return window.localStorage.getItem(VIEW_MODE_KEY) === "table"
      ? "table"
      : "grid";
  });
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const [isSelecting, setIsSelecting] = React.useState(false);
  const [dateDialogOpen, setDateDialogOpen] = React.useState(false);

  React.useEffect(() => {
    window.localStorage.setItem(VIEW_MODE_KEY, viewMode);
  }, [viewMode]);

  React.useEffect(() => {
    saveRecipeTablePreferences(sorting, columnVisibility);
  }, [sorting, columnVisibility]);

  React.useEffect(() => {
    saveRecipeTableFilters(userId, { searchInput, columnFilters: filters });
  }, [filters, searchInput, userId]);

  const query = React.useDeferredValue(searchInput);
  const foundRecipes = React.useMemo(
    () =>
      data.filter((recipe) =>
        matchesRecipeSearch(recipe, query, {
          category: translateCategory,
          season: translateSeason,
          tag: translateTag,
        })
      ),
    // The translate functions are new on every render but only depend on the
    // locale, and changing that reloads the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, query]
  );
  const visibleRecipes = React.useMemo(
    () => foundRecipes.filter((recipe) => matchesRecipeFilters(recipe, filters)),
    [foundRecipes, filters]
  );

  const table = useTable({
    features: recipeTableFeatures,
    data: visibleRecipes,
    columns,
    // Selections must follow the recipe, not its position in the list
    getRowId: (recipe) => recipe.id,
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    state: { sorting, columnVisibility, rowSelection },
  });

  const rows = table.getRowModel().rows;
  const selectedIds = rows
    .filter((row) => row.getIsSelected())
    .map((row) => row.id);
  const selecting = isSelecting || selectedIds.length > 0;
  const isBusy =
    deleteRecipesMutation.isPending || markAsEatenMutation.isPending;

  const stopSelecting = () => {
    setRowSelection({});
    setIsSelecting(false);
  };

  const clearFilters = () => {
    setSearchInput("");
    setFilters([]);
    clearRecipeTableFilters(userId);
  };

  const prefetchRecipe = (recipeId: string) =>
    router.prefetch(`/recipes/${recipeId}`);

  const handleDeleteSelected = async () => {
    const confirmed = window.confirm(
      t("confirmDelete", { count: selectedIds.length })
    );
    if (!confirmed) return;

    try {
      const { deletedCount } =
        await deleteRecipesMutation.mutateAsync(selectedIds);
      stopSelecting();
      toast.success(
        tToast(deletedCount === 1 ? "recipeDeleted" : "recipesDeleted", {
          count: deletedCount,
        })
      );
    } catch (error) {
      console.error("Error deleting recipes:", error);
      toast.error(tToast("deleteRecipeError"));
    }
  };

  const handleMarkAsEaten = async (date: Date) => {
    try {
      const { updatedCount } = await markAsEatenMutation.mutateAsync({
        ids: selectedIds,
        date,
      });
      stopSelecting();
      toast.success(
        tToast(updatedCount === 1 ? "recipeMarkedEaten" : "recipesMarkedEaten", {
          count: updatedCount,
        })
      );
    } catch (error) {
      console.error("Error marking recipes as eaten:", error);
      toast.error(tToast("markEatenError"));
    }
  };

  const showTable = viewMode === "table" && fitsTable;

  return (
    <div className={selecting ? "space-y-4 pb-24" : "space-y-4"}>
      <RecipeTableToolbar
        table={showTable ? table : undefined}
        recipes={foundRecipes}
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        filters={filters}
        onFiltersChange={setFilters}
        onClear={clearFilters}
        resultCount={visibleRecipes.length}
        totalCount={data.length}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        sorting={sorting}
        onSortingChange={setSorting}
        onStartSelecting={() => setIsSelecting(true)}
        onRefresh={onRefresh}
      />

      {!loading && rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-12 text-center">
          <SearchX
            className="size-8 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="font-medium">{t("noRecipesFound")}</p>
          <Button variant="outline" className="bg-card" onClick={clearFilters}>
            {t("clearAll")}
          </Button>
        </div>
      ) : viewMode === "grid" ? (
        <RecipeGridView
          rows={rows}
          loading={loading}
          selecting={selecting}
          onPrefetch={prefetchRecipe}
        />
      ) : showTable ? (
        <RecipeTableView
          table={table}
          loading={loading}
          onPrefetch={prefetchRecipe}
          onOpen={(id) => router.push(`/recipes/${id}`)}
        />
      ) : (
        <RecipeListView rows={rows} loading={loading} selecting={selecting} />
      )}

      {selecting && (
        <div
          role="region"
          aria-label={t("selection")}
          className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] text-card-foreground shadow-[0_-4px_16px_oklch(0_0_0/0.12)]"
        >
          <div className="container mx-auto flex items-center gap-2 px-4 py-3">
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={t("stopSelecting")}
              onClick={stopSelecting}
            >
              <X aria-hidden="true" />
            </Button>
            <p
              className="mr-auto text-sm font-medium tabular-nums"
              aria-live="polite"
            >
              {t("selectedCount", { count: selectedIds.length })}
            </p>
            <Button
              className="h-11"
              disabled={isBusy || selectedIds.length === 0}
              onClick={() => setDateDialogOpen(true)}
            >
              <Calendar aria-hidden="true" />
              {t("eatenOn")}
            </Button>
            <Button
              variant="outline"
              className="h-11 text-destructive hover:text-destructive"
              disabled={isBusy || selectedIds.length === 0}
              onClick={handleDeleteSelected}
              aria-label={t("deleteSelected")}
            >
              <Trash2 aria-hidden="true" />
              <span className="hidden sm:inline">{t("deleteSelected")}</span>
            </Button>
          </div>
        </div>
      )}

      <DateSelectionDialog
        open={dateDialogOpen}
        onOpenChange={setDateDialogOpen}
        onDateSelect={handleMarkAsEaten}
        title={t("selectBulkEatenDate")}
        description={t("selectBulkDateDescription", {
          count: selectedIds.length,
        })}
      />
    </div>
  );
}
