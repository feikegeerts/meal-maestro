"use client";

import type { Column, ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/app/i18n/routing";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useLocalizedDateFormatter } from "@/lib/date-utils";
import { getRecipeMinutes } from "@/lib/recipe-display";
import { useRecipeTranslations } from "@/messages";
import type { Recipe, RecipeCategory, RecipeSeason } from "@/types/recipe";
import { RecipeActionsMenu } from "./recipe-actions-menu";
import { RecipeCover } from "./recipe-cover";
import type { RecipeTableFeatures } from "./recipe-table-config";
import { getTagLabels } from "./recipe-table-helpers";

type RecipeColumn = ColumnDef<RecipeTableFeatures, Recipe>;

const MAX_TAGS = 3;

function SortableHeader({
  column,
  label,
}: {
  column: Column<RecipeTableFeatures, Recipe>;
  label: string;
}) {
  const sorted = column.getIsSorted();
  const Icon =
    sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;

  return (
    <button
      type="button"
      data-slot="sort-header"
      className="-mx-1 inline-flex h-8 max-w-full cursor-pointer items-center gap-1.5 rounded px-1 font-semibold outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/60"
      onClick={() => column.toggleSorting(sorted === "asc")}
    >
      <span className="truncate">{label}</span>
      <Icon
        aria-hidden="true"
        className={`size-3.5 shrink-0 ${sorted ? "" : "text-muted-foreground"}`}
      />
    </button>
  );
}

export function useRecipeColumns(): { columns: RecipeColumn[] } {
  const t = useTranslations("recipeTable");
  const tRecipes = useTranslations("recipes");
  const tA11y = useTranslations("accessibility");
  const { translateCategory, translateSeason, translateTag } =
    useRecipeTranslations();
  const { formatDateWithFallback } = useLocalizedDateFormatter();

  const columns: RecipeColumn[] = [
    {
      id: "select",
      size: 44,
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllRowsSelected() ||
            (table.getIsSomeRowsSelected() && "indeterminate")
          }
          onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
          aria-label={tA11y("selectAll")}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label={tA11y("selectRow")}
        />
      ),
      enableSorting: false,
      enableHiding: false,
    },
    {
      accessorKey: "title",
      size: 340,
      enableHiding: false,
      header: ({ column }) => (
        <SortableHeader column={column} label={t("title")} />
      ),
      cell: ({ row }) => {
        const recipe = row.original;
        const minutes = getRecipeMinutes(recipe);
        return (
          <Link
            href={`/recipes/${recipe.id}`}
            prefetch={false}
            data-slot="recipe-link"
            className="flex min-w-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            <span className="size-11 shrink-0 overflow-hidden rounded-lg">
              <RecipeCover recipe={recipe} sizes="44px" iconClassName="size-6" />
            </span>
            <span className="min-w-0">
              <span className="line-clamp-2 whitespace-normal font-medium leading-snug group-hover:text-primary">
                {recipe.title}
              </span>
              {minutes && (
                <span className="text-xs text-muted-foreground">
                  {minutes}&nbsp;{tRecipes("minutesShort")}
                </span>
              )}
            </span>
          </Link>
        );
      },
    },
    {
      accessorKey: "category",
      size: 130,
      header: ({ column }) => (
        <SortableHeader column={column} label={t("category")} />
      ),
      cell: ({ row }) =>
        translateCategory(row.original.category as RecipeCategory),
    },
    {
      accessorKey: "season",
      size: 130,
      header: ({ column }) => (
        <SortableHeader column={column} label={t("season")} />
      ),
      cell: ({ row }) =>
        row.original.season
          ? translateSeason(row.original.season as RecipeSeason)
          : "–",
    },
    {
      id: "tags",
      size: 260,
      enableSorting: false,
      header: () => <span className="font-semibold">{t("tags")}</span>,
      cell: ({ row }) => {
        const tags = getTagLabels(row.original, translateTag);
        if (tags.length === 0) return "–";
        return (
          <div className="flex flex-wrap gap-1">
            {tags.slice(0, MAX_TAGS).map((tag) => (
              <Badge key={tag} variant="secondary" className="font-normal">
                {tag}
              </Badge>
            ))}
            {tags.length > MAX_TAGS && (
              <Badge
                variant="outline"
                className="font-normal"
                title={tags.slice(MAX_TAGS).join(", ")}
              >
                +{tags.length - MAX_TAGS}
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "last_eaten",
      accessorFn: (recipe) => recipe.last_eaten ?? undefined,
      size: 170,
      // Recipes that were never eaten stay at the end in both directions
      sortUndefined: "last",
      sortFn: (rowA, rowB) =>
        new Date(rowA.original.last_eaten!).getTime() -
        new Date(rowB.original.last_eaten!).getTime(),
      header: ({ column }) => (
        <SortableHeader column={column} label={t("lastEaten")} />
      ),
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatDateWithFallback(
            row.original.last_eaten ?? undefined,
            t("never")
          )}
        </span>
      ),
    },
    {
      accessorKey: "created_at",
      size: 140,
      header: ({ column }) => (
        <SortableHeader column={column} label={t("created")} />
      ),
      cell: ({ row }) => (
        <span className="tabular-nums text-muted-foreground">
          {formatDateWithFallback(row.original.created_at)}
        </span>
      ),
    },
    {
      id: "actions",
      size: 56,
      header: () => <span className="sr-only">{t("actions")}</span>,
      cell: ({ row }) => <RecipeActionsMenu recipe={row.original} />,
      enableSorting: false,
      enableHiding: false,
    },
  ];

  return { columns };
}
