"use client";

import { useState } from "react";
import Image from "next/image";
import {
  Beef,
  CakeSlice,
  CookingPot,
  Croissant,
  Drumstick,
  EggFried,
  Fish,
  Popcorn,
  Salad,
  Sandwich,
  Shrimp,
  Soup,
  Utensils,
  Vegan,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { getRecipeCoverKind, type RecipeCoverKind } from "@/lib/recipe-display";
import { cn } from "@/lib/utils";
import type { Recipe } from "@/types/recipe";

// Tints of the theme and logo colours, so they follow light and dark mode
const GREEN =
  "bg-[color-mix(in_oklab,var(--primary)_16%,var(--card))] text-primary";
const CORAL =
  "bg-[color-mix(in_oklab,var(--logo-ribbon)_18%,var(--card))] text-[var(--logo-fold)] dark:text-[var(--logo-ribbon)]";
const AMBER =
  "bg-[color-mix(in_oklab,var(--warning)_18%,var(--card))] text-warning";
const BLUE = "bg-[color-mix(in_oklab,var(--info)_16%,var(--card))] text-info";

const COVERS: Record<RecipeCoverKind, { icon: LucideIcon; tint: string }> = {
  soup: { icon: Soup, tint: CORAL },
  salad: { icon: Salad, tint: GREEN },
  grain: { icon: Wheat, tint: AMBER },
  bread: { icon: Sandwich, tint: AMBER },
  pot: { icon: CookingPot, tint: GREEN },
  sweet: { icon: CakeSlice, tint: CORAL },
  pastry: { icon: Croissant, tint: AMBER },
  breakfast: { icon: EggFried, tint: AMBER },
  snack: { icon: Popcorn, tint: CORAL },
  fish: { icon: Fish, tint: BLUE },
  shellfish: { icon: Shrimp, tint: BLUE },
  poultry: { icon: Drumstick, tint: AMBER },
  meat: { icon: Beef, tint: CORAL },
  plant: { icon: Vegan, tint: GREEN },
  default: { icon: Utensils, tint: GREEN },
};

interface RecipeCoverProps {
  recipe: Recipe;
  /** Displayed width, so the browser gets a small version of the photo */
  sizes: string;
  className?: string;
  iconClassName?: string;
}

/** The recipe photo, or an illustration of the dish when there is none. */
export function RecipeCover({
  recipe,
  sizes,
  className,
  iconClassName,
}: RecipeCoverProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (recipe.image_url && recipe.image_url !== failedUrl) {
    return (
      <Image
        src={recipe.image_url}
        alt=""
        width={640}
        height={480}
        sizes={sizes}
        // Draw a cached photo together with the page instead of just after it
        decoding="sync"
        className={cn("h-full w-full object-cover", className)}
        onError={() => setFailedUrl(recipe.image_url ?? null)}
      />
    );
  }

  const { icon: Icon, tint } = COVERS[getRecipeCoverKind(recipe)];
  return (
    <div
      aria-hidden="true"
      className={cn("grid h-full w-full place-items-center", tint, className)}
    >
      <Icon strokeWidth={1.5} className={cn("size-12", iconClassName)} />
    </div>
  );
}
