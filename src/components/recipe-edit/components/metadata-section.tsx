"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  RECIPE_SEASONS,
  RecipeSeason,
  type RecipeInput,
} from "@/types/recipe";
import { SPACING_CONFIG } from "../config/form-constants";
import { CollapsibleSection } from "./collapsible-section";

interface MetadataSectionProps {
  formData: RecipeInput;
  onFormDataChange: (updates: Partial<RecipeInput>) => void;
  loading?: boolean;
}

export function MetadataSection({
  formData,
  onFormDataChange,
  loading = false,
}: MetadataSectionProps) {
  const t = useTranslations("recipeForm");
  const tSeasons = useTranslations("seasons");

  const filledIn = [
    formData.season &&
      formData.season !== RecipeSeason.YEAR_ROUND &&
      tSeasons(formData.season),
    formData.reference?.trim() && t("reference"),
    formData.pairing_wine?.trim() && t("pairingWine"),
    formData.utensils?.length && t("utensils"),
    formData.notes?.trim() && t("notes"),
  ].filter(Boolean);

  return (
    <CollapsibleSection
      title={t("metadataSectionTitle")}
      summary={filledIn.length > 0 ? filledIn.join(", ") : t("metadataSummary")}
    >
      <div className={SPACING_CONFIG.INPUT_SPACING}>
        <Label htmlFor="season">{t("season")}</Label>
        <Select
          value={formData.season}
          onValueChange={(season) => onFormDataChange({ season })}
          disabled={loading}
        >
          <SelectTrigger
            id="season"
            className="w-full max-md:text-base sm:w-56 data-[size=default]:h-11"
          >
            <SelectValue placeholder={t("selectSeason")} />
          </SelectTrigger>
          <SelectContent>
            {RECIPE_SEASONS.map((season) => (
              <SelectItem key={season} value={season}>
                {tSeasons(season)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className={SPACING_CONFIG.INPUT_SPACING}>
        <Label htmlFor="reference">{t("reference")}</Label>
        <Input
          id="reference"
          autoComplete="off"
          value={formData.reference || ""}
          onChange={(e) => onFormDataChange({ reference: e.target.value })}
          placeholder={t("referencePlaceholder")}
          disabled={loading}
          className="h-11"
        />
      </div>

      <div className={SPACING_CONFIG.INPUT_SPACING}>
        <Label htmlFor="pairing-wine">{t("pairingWine")}</Label>
        <Input
          id="pairing-wine"
          autoComplete="off"
          value={formData.pairing_wine || ""}
          onChange={(e) => onFormDataChange({ pairing_wine: e.target.value })}
          placeholder={t("pairingWinePlaceholder")}
          disabled={loading}
          className="h-11"
        />
      </div>

      <UtensilsField
        utensils={formData.utensils ?? []}
        onChange={(utensils) => onFormDataChange({ utensils })}
        disabled={loading}
      />

      <div className={SPACING_CONFIG.INPUT_SPACING}>
        <Label htmlFor="notes">{t("notes")}</Label>
        <Textarea
          id="notes"
          value={formData.notes || ""}
          onChange={(e) => onFormDataChange({ notes: e.target.value })}
          placeholder={t("notesPlaceholder")}
          disabled={loading}
          className="min-h-24"
        />
      </div>
    </CollapsibleSection>
  );
}

/** Edits the list as free text, so commas can be typed without being eaten. */
function UtensilsField({
  utensils,
  onChange,
  disabled,
}: {
  utensils: string[];
  onChange: (utensils: string[]) => void;
  disabled: boolean;
}) {
  const t = useTranslations("recipeForm");
  const [input, setInput] = useState(utensils.join(", "));
  const isOwnEditRef = useRef(false);

  useEffect(() => {
    if (isOwnEditRef.current) {
      isOwnEditRef.current = false;
      return;
    }
    setInput(utensils.join(", "));
  }, [utensils]);

  return (
    <div className={SPACING_CONFIG.INPUT_SPACING}>
      <Label htmlFor="utensils">{t("utensils")}</Label>
      <Input
        id="utensils"
        autoComplete="off"
        value={input}
        onChange={(e) => {
          isOwnEditRef.current = true;
          setInput(e.target.value);
          onChange(
            e.target.value
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean)
          );
        }}
        placeholder={t("utensilsPlaceholder")}
        disabled={disabled}
        className="h-11"
      />
      <p className="text-xs text-muted-foreground">{t("utensilsHelper")}</p>
    </div>
  );
}
