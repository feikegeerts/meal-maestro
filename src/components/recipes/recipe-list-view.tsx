"use client";

import type { Row } from "@tanstack/react-table";
import { Link } from "@/app/i18n/routing";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import type { Recipe } from "@/types/recipe";
import { RecipeActionsMenu } from "./recipe-actions-menu";
import { RecipeCover } from "./recipe-cover";
import { RecipeMeta } from "./recipe-meta";
import type { RecipeTableFeatures } from "./recipe-table-config";

interface RecipeListViewProps {
  rows: Row<RecipeTableFeatures, Recipe>[];
  loading?: boolean;
  selecting?: boolean;
}

/** The list view for narrow screens, where the table does not fit. */
export function RecipeListView({
  rows,
  loading = false,
  selecting = false,
}: RecipeListViewProps) {
  if (loading) {
    return (
      <div
        className="divide-y overflow-hidden rounded-xl border bg-card"
        aria-hidden="true"
      >
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3 p-2.5">
            <Skeleton className="size-14 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {rows.map((row) => (
        <li key={row.id} className="mb-0">
          <RecipeListItem
            recipe={row.original}
            selecting={selecting}
            selected={row.getIsSelected()}
            onSelectedChange={(value) => row.toggleSelected(value)}
          />
        </li>
      ))}
    </ul>
  );
}

interface RecipeListItemProps {
  recipe: Recipe;
  selecting: boolean;
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
}

function RecipeListItem({
  recipe,
  selecting,
  selected,
  onSelectedChange,
}: RecipeListItemProps) {
  const rowClass =
    "flex min-w-0 flex-1 items-center gap-3 p-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring";

  const content = (
    <>
      <div className="size-14 shrink-0 overflow-hidden rounded-lg">
        <RecipeCover recipe={recipe} sizes="56px" iconClassName="size-7" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="line-clamp-2 text-[0.9375rem] font-semibold leading-snug tracking-normal">
          {recipe.title}
        </h2>
        <RecipeMeta recipe={recipe} detailed />
      </div>
    </>
  );

  if (selecting) {
    return (
      <label
        className={`flex cursor-pointer items-center ${
          selected ? "bg-primary/10" : ""
        }`}
      >
        <span className={rowClass}>{content}</span>
        <Checkbox
          checked={selected}
          onCheckedChange={(value) => onSelectedChange(value === true)}
          aria-label={recipe.title}
          className="mr-4 size-5"
        />
      </label>
    );
  }

  return (
    <div className="flex items-center">
      <Link
        href={`/recipes/${recipe.id}`}
        prefetch={false}
        data-slot="recipe-row"
        className={rowClass}
      >
        {content}
      </Link>
      <RecipeActionsMenu recipe={recipe} className="mr-1 size-11" />
    </div>
  );
}
