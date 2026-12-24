"use client";

import { Clock, Utensils } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatDaysAgo, getRecipeMinutes } from "@/lib/recipe-display";
import { cn } from "@/lib/utils";
import { useRecipeTranslations } from "@/messages";
import { RecipeCategory, type Recipe } from "@/types/recipe";

interface RecipeMetaProps {
  recipe: Recipe;
  /** For wide rows: adds the time and always shows the kind of dish. */
  detailed?: boolean;
  className?: string;
}

/**
 * One line that tells recipes apart: the kind of dish and when it was last
 * eaten. "Main course" and "never eaten" apply to most recipes, so they are
 * left out unless there is nothing else to say.
 */
export function RecipeMeta({
  recipe,
  detailed = false,
  className,
}: RecipeMetaProps) {
  const locale = useLocale();
  const t = useTranslations("recipeTable");
  const tRecipes = useTranslations("recipes");
  const { translateCategory, translateTag } = useRecipeTranslations();

  const dish = recipe.dish_types?.[0];
  let label = translateCategory(recipe.category);
  if (recipe.category === RecipeCategory.MAIN_COURSE) {
    if (dish) label = translateTag("dishType", dish);
    else if (recipe.cuisine) label = translateTag("cuisine", recipe.cuisine);
  }
  const lastEaten = formatDaysAgo(recipe.last_eaten, locale);
  const minutes = detailed ? getRecipeMinutes(recipe) : null;

  return (
    <p
      className={cn(
        "flex min-w-0 items-center gap-2.5 whitespace-nowrap text-xs leading-5 text-muted-foreground",
        className
      )}
    >
      {minutes && (
        <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
          <Clock className="size-3" aria-hidden="true" />
          {minutes} {tRecipes("minutesShort")}
        </span>
      )}
      <span
        className={cn(
          "truncate",
          // On a phone there is no room for all of it, so the label goes first
          lastEaten && (minutes || !detailed) && "max-sm:hidden"
        )}
      >
        {label}
      </span>
      {lastEaten && (
        <span
          className="inline-flex shrink-0 items-center gap-1"
          title={t("lastEaten")}
        >
          <Utensils className="size-3" aria-hidden="true" />
          <span className="sr-only">{t("lastEaten")}: </span>
          {lastEaten}
        </span>
      )}
    </p>
  );
}
