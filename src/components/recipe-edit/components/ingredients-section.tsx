"use client";

import { RecipeIngredient } from "@/types/recipe";
import { Card, CardContent } from "@/components/ui/card";
import { StructuredIngredientInput } from "@/components/ingredient-input";
import { useTranslations } from "next-intl";

interface IngredientsSectionProps {
  ingredients: RecipeIngredient[];
  onIngredientsChange: (ingredients: RecipeIngredient[]) => void;
  loading?: boolean;
}

export function IngredientsSection({
  ingredients,
  onIngredientsChange,
  loading = false,
}: IngredientsSectionProps) {
  const t = useTranslations("recipeForm");

  return (
    <Card className="max-sm:py-4">
      <CardContent className="max-sm:px-4">
        <h2 className="mb-3 text-lg font-semibold">{t("ingredients")}</h2>
        <StructuredIngredientInput
          key="ingredients-input"
          ingredients={ingredients}
          onChange={onIngredientsChange}
          disabled={loading}
        />
      </CardContent>
    </Card>
  );
}