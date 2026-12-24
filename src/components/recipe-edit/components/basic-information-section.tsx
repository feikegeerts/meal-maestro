"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RECIPE_CATEGORIES, type RecipeInput } from "@/types/recipe";
import { FORM_CONFIG, SPACING_CONFIG } from "../config/form-constants";

interface BasicInformationSectionProps {
  formData: RecipeInput;
  onFormDataChange: (updates: Partial<RecipeInput>) => void;
  loading?: boolean;
  photoField?: ReactNode;
}

export function BasicInformationSection({
  formData,
  onFormDataChange,
  loading = false,
  photoField,
}: BasicInformationSectionProps) {
  const t = useTranslations("recipeForm");
  const tCategories = useTranslations("categories");

  const handleServingsChange = (value: string) => {
    const servings = parseInt(value, 10);
    if (
      servings >= FORM_CONFIG.MIN_SERVINGS &&
      servings <= FORM_CONFIG.MAX_SERVINGS
    ) {
      onFormDataChange({ servings });
    }
  };

  const parseMinutes = (value: string) => {
    const minutes = parseInt(value, 10);
    return Number.isNaN(minutes) ? null : Math.max(0, minutes);
  };

  return (
    <Card data-form-start className="max-sm:py-4">
      <CardContent className="space-y-4 max-sm:px-4">
        {photoField}

        <div className={SPACING_CONFIG.INPUT_SPACING}>
          <Label htmlFor="title">{t("title")}</Label>
          <Input
            id="title"
            name="recipe-title"
            autoComplete="off"
            data-required
            value={formData.title}
            onChange={(e) => onFormDataChange({ title: e.target.value })}
            placeholder={t("titlePlaceholder")}
            disabled={loading}
            className="h-11"
          />
        </div>

        <div className="grid grid-cols-[3fr_2fr] gap-x-3 gap-y-4 sm:grid-cols-[1.6fr_1fr_1fr_1fr] sm:gap-4">
          <div className={SPACING_CONFIG.INPUT_SPACING}>
            <Label htmlFor="category">{t("category")}</Label>
            <Select
              value={formData.category}
              onValueChange={(category) => onFormDataChange({ category })}
              disabled={loading}
            >
              <SelectTrigger
                id="category"
                className="w-full max-md:text-base data-[size=default]:h-11"
              >
                <SelectValue placeholder={t("selectCategory")} />
              </SelectTrigger>
              <SelectContent>
                {RECIPE_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {tCategories(category)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className={SPACING_CONFIG.INPUT_SPACING}>
            <Label htmlFor="servings">{t("servings")}</Label>
            <Input
              id="servings"
              type="number"
              inputMode="numeric"
              min={FORM_CONFIG.MIN_SERVINGS}
              max={FORM_CONFIG.MAX_SERVINGS}
              value={formData.servings}
              onChange={(e) => handleServingsChange(e.target.value)}
              onFocus={(e) => e.target.select()}
              disabled={loading}
              className="h-11"
            />
          </div>

          <div className={SPACING_CONFIG.INPUT_SPACING}>
            <Label htmlFor="prep-time">{t("prepTime")}</Label>
            <Input
              id="prep-time"
              type="number"
              inputMode="numeric"
              min={0}
              value={formData.prep_time ?? ""}
              onChange={(e) =>
                onFormDataChange({ prep_time: parseMinutes(e.target.value) })
              }
              placeholder="–"
              disabled={loading}
              className="h-11"
            />
          </div>

          <div className={SPACING_CONFIG.INPUT_SPACING}>
            <Label htmlFor="total-time">{t("totalTime")}</Label>
            <Input
              id="total-time"
              type="number"
              inputMode="numeric"
              min={0}
              value={formData.total_time ?? ""}
              onChange={(e) =>
                onFormDataChange({ total_time: parseMinutes(e.target.value) })
              }
              placeholder="–"
              disabled={loading}
              className="h-11"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
