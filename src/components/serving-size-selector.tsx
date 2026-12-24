"use client";

import { useState, useMemo } from "react";
import { Recipe } from "@/types/recipe";
import { scaleRecipe } from "@/lib/recipe-utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Minus, Plus, Users, Calculator } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  IngredientFormatterService,
  createTranslationAdapter,
} from "@/utils/ingredient-pluralization";

interface ServingSizeSelectorProps {
  recipe: Recipe;
  onServingChange?: (newServings: number, scaledRecipe: Recipe) => void;
  showPreview?: boolean;
  disabled?: boolean;
}

export function ServingSizeSelector({
  recipe,
  onServingChange,
  showPreview = true,
  disabled = false,
}: ServingSizeSelectorProps) {
  const t = useTranslations("servingSelector");
  const tUnits = useTranslations("units");
  const tIngredientPlurals = useTranslations("ingredientPlurals");

  // Create ingredient formatter service with proper dependency injection
  const ingredientFormatter = useMemo(() => {
    const translationAdapter = createTranslationAdapter(
      tUnits,
      tIngredientPlurals
    );
    return new IngredientFormatterService(translationAdapter);
  }, [tUnits, tIngredientPlurals]);
  const [currentServings, setCurrentServings] = useState(recipe.servings);

  const scaledRecipe = scaleRecipe(recipe, currentServings);
  const scalingRatio = currentServings / recipe.servings;

  const handleServingChange = (newServings: number) => {
    if (newServings < 1 || newServings > 100) return;

    setCurrentServings(newServings);
    const newScaledRecipe = scaleRecipe(recipe, newServings);
    onServingChange?.(newServings, newScaledRecipe);
  };

  const incrementServing = () => {
    if (currentServings < 100) {
      handleServingChange(currentServings + 1);
    }
  };

  const decrementServing = () => {
    if (currentServings > 1) {
      handleServingChange(currentServings - 1);
    }
  };

  const resetToOriginal = () => {
    handleServingChange(recipe.servings);
  };

  const isScaled = currentServings !== recipe.servings;

  return (
    <div className="space-y-3">
      {/* Compact Serving Size Controls */}
      <div className="flex justify-center">
        <div className="inline-flex items-center gap-2 bg-background rounded-full py-2 px-3 border shadow-sm">
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex items-center border rounded-md">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={decrementServing}
                aria-label={t("decrease")}
                disabled={disabled || currentServings <= 1}
                className="h-6 w-6 p-0 rounded-r-none border-r hover:bg-muted"
              >
                <Minus className="h-2.5 w-2.5" />
              </Button>
              <div className="px-2 py-0.5 text-xs font-medium min-w-[2.5rem] text-center">
                {currentServings}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={incrementServing}
                aria-label={t("increase")}
                disabled={disabled || currentServings >= 24}
                className="h-6 w-6 p-0 rounded-l-none border-l hover:bg-muted"
              >
                <Plus className="h-2.5 w-2.5" />
              </Button>
            </div>
            <span className="text-xs text-muted-foreground">{t("people")}</span>
          </div>
        </div>
      </div>

      {/* Compact Scaling Info */}
      {isScaled && (
        <div className="flex items-center justify-between text-xs bg-muted/50 rounded px-3 py-2">
          <div className="flex items-center gap-1">
            <Calculator className="h-3 w-3 text-muted-foreground" />
            <span>
              {t("scalingBy")} <strong>{recipe.servings}</strong> →{" "}
              <strong>{currentServings}</strong> {t("people")}
              {scalingRatio !== 1 && (
                <span className="text-muted-foreground ml-1">
                  (×{scalingRatio.toFixed(2)})
                </span>
              )}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={resetToOriginal}
            disabled={disabled}
            className="h-5 px-2 text-xs"
          >
            Reset
          </Button>
        </div>
      )}

      {/* Scaled Ingredients Preview */}
      {showPreview && isScaled && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Scaled Ingredients</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Original Ingredients */}
                <div>
                  <h4 className="font-medium text-sm text-muted-foreground mb-2">
                    {t("originalServes")} ({recipe.servings} {t("people")})
                  </h4>
                  <ul className="space-y-1">
                    {recipe.ingredients.map((ingredient, index) => (
                      <li key={index} className="text-sm flex items-start">
                        <span className="inline-block w-1.5 h-1.5 bg-muted-foreground rounded-full mt-2 mr-2 flex-shrink-0" />
                        <span className="opacity-60">
                          {ingredientFormatter.formatIngredient(ingredient)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Scaled Ingredients */}
                <div>
                  <h4 className="font-medium text-sm text-primary mb-2">
                    {t("scalingBy")} ({currentServings} {t("people")})
                  </h4>
                  <ul className="space-y-1">
                    {scaledRecipe.ingredients.map((ingredient, index) => (
                      <li key={index} className="text-sm flex items-start">
                        <span className="inline-block w-1.5 h-1.5 bg-primary rounded-full mt-2 mr-2 flex-shrink-0" />
                        <span className="font-medium">
                          {ingredientFormatter.formatIngredient(ingredient)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
