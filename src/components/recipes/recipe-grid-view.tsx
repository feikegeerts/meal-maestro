"use client";

import { Check, Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Row } from "@tanstack/react-table";
import { Link } from "@/app/i18n/routing";
import { Skeleton } from "@/components/ui/skeleton";
import { getRecipeMinutes } from "@/lib/recipe-display";
import { cn } from "@/lib/utils";
import type { Recipe } from "@/types/recipe";
import { RecipeCover } from "./recipe-cover";
import { RecipeMeta } from "./recipe-meta";
import type { RecipeTableFeatures } from "./recipe-table-config";

interface RecipeGridViewProps {
  rows: Row<RecipeTableFeatures, Recipe>[];
  loading?: boolean;
  selecting?: boolean;
  onPrefetch: (recipeId: string) => void;
}

const GRID =
  "grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-7 lg:grid-cols-4 xl:grid-cols-5";
// Follows the columns of GRID
const COVER_SIZES =
  "(min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw";

export function RecipeGridView({
  rows,
  loading = false,
  selecting = false,
  onPrefetch,
}: RecipeGridViewProps) {
  if (loading) {
    return (
      <div className={GRID} aria-hidden="true">
        {Array.from({ length: 10 }).map((_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="aspect-[4/3] w-full rounded-xl" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <ul className={GRID}>
      {rows.map((row) => (
        <li key={row.id} className="mb-0 min-w-0">
          <RecipeTile
            recipe={row.original}
            selecting={selecting}
            selected={row.getIsSelected()}
            onToggleSelected={() => row.toggleSelected()}
            onPrefetch={onPrefetch}
          />
        </li>
      ))}
    </ul>
  );
}

interface RecipeTileProps {
  recipe: Recipe;
  selecting: boolean;
  selected: boolean;
  onToggleSelected: () => void;
  onPrefetch: (recipeId: string) => void;
}

function RecipeTile({
  recipe,
  selecting,
  selected,
  onToggleSelected,
  onPrefetch,
}: RecipeTileProps) {
  const t = useTranslations("recipes");
  const minutes = getRecipeMinutes(recipe);

  const className =
    "group block h-full w-full rounded-xl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background";
  const content = (
    <>
      <div
        className={cn(
          "relative aspect-[4/3] overflow-hidden rounded-xl shadow-sm ring-1 ring-foreground/10",
          selected && "ring-[3px] ring-primary"
        )}
      >
        <RecipeCover
          recipe={recipe}
          sizes={COVER_SIZES}
          className="transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
        />
        {minutes && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-card/90 px-1.5 py-0.5 text-xs font-medium tabular-nums text-card-foreground">
            <Clock className="size-3" aria-hidden="true" />
            {minutes}&nbsp;{t("minutesShort")}
          </span>
        )}
        {selecting && <SelectionMark selected={selected} />}
      </div>
      <h2 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug tracking-normal text-foreground group-hover:text-primary sm:text-base sm:leading-snug">
        {recipe.title}
      </h2>
      <RecipeMeta recipe={recipe} className="mt-0.5" />
    </>
  );

  if (selecting) {
    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label={recipe.title}
        data-slot="recipe-tile"
        className={className}
        onClick={onToggleSelected}
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      href={`/recipes/${recipe.id}`}
      prefetch={false}
      data-slot="recipe-tile"
      className={className}
      onMouseEnter={() => onPrefetch(recipe.id)}
    >
      {content}
    </Link>
  );
}

function SelectionMark({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute right-2 top-2 grid size-6 place-items-center rounded-full border-2 shadow-sm",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-muted-foreground bg-card/90"
      )}
    >
      {selected && <Check className="size-4" strokeWidth={3} />}
    </span>
  );
}
