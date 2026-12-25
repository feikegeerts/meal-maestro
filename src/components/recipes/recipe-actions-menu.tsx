"use client";

import { useState } from "react";
import {
  Calendar,
  Copy,
  Edit,
  MoreHorizontal,
  Trash2,
  Utensils,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link } from "@/app/i18n/routing";
import { Button } from "@/components/ui/button";
import { DateSelectionDialog } from "@/components/ui/date-selection-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useDeleteRecipeMutation,
  useUpdateRecipeMutation,
} from "@/lib/hooks/use-recipes-query";
import { cn, toDateOnlyISOString } from "@/lib/utils";
import type { Recipe } from "@/types/recipe";

interface RecipeActionsMenuProps {
  recipe: Recipe;
  className?: string;
}

export function RecipeActionsMenu({
  recipe,
  className,
}: RecipeActionsMenuProps) {
  const t = useTranslations("recipeTable");
  const tRecipes = useTranslations("recipes");
  const tToast = useTranslations("toast");
  const updateMutation = useUpdateRecipeMutation();
  const deleteMutation = useDeleteRecipeMutation();
  const [dateDialogOpen, setDateDialogOpen] = useState(false);

  const markAsEaten = async (date?: Date) => {
    try {
      await updateMutation.mutateAsync({
        id: recipe.id,
        data: { last_eaten: toDateOnlyISOString(date) },
      });
      toast.success(tToast("recipeMarkedEaten", { count: 1 }));
    } catch (error) {
      console.error("Error marking recipe as eaten:", error);
      toast.error(tToast("markEatenError"));
    }
  };

  const deleteRecipe = async () => {
    if (!window.confirm(t("confirmDelete", { count: 1 }))) return;

    try {
      await deleteMutation.mutateAsync(recipe.id);
      toast.success(tToast("recipeDeleted", { count: 1 }));
    } catch (error) {
      console.error("Error deleting recipe:", error);
      toast.error(tToast("deleteRecipeError"));
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={cn("text-muted-foreground", className)}
            aria-label={t("actionsFor", { title: recipe.title })}
          >
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem onSelect={() => markAsEaten()}>
            <Utensils aria-hidden="true" />
            {t("markAsEatenToday")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDateDialogOpen(true)}>
            <Calendar aria-hidden="true" />
            {t("markAsEatenOnDate")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={`/recipes/${recipe.id}/edit`}>
              <Edit aria-hidden="true" />
              {t("editRecipe")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => navigator.clipboard.writeText(recipe.id)}
          >
            <Copy aria-hidden="true" />
            {t("copyId")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={deleteRecipe}>
            <Trash2 aria-hidden="true" />
            {t("deleteRecipe")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DateSelectionDialog
        open={dateDialogOpen}
        onOpenChange={setDateDialogOpen}
        onDateSelect={markAsEaten}
        title={tRecipes("selectEatenDate")}
        description={tRecipes("selectDateDescription")}
      />
    </>
  );
}
