"use client";

import { useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui/checkbox";

interface SectionsToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function SectionsToggle({
  checked,
  onCheckedChange,
  disabled = false,
}: SectionsToggleProps) {
  const t = useTranslations("recipeForm");

  return (
    <label
      htmlFor="use-sections"
      className="flex cursor-pointer items-center gap-3 px-1 py-1.5 text-sm"
    >
      <Checkbox
        id="use-sections"
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        disabled={disabled}
        className="size-5 bg-card"
      />
      {t("useSectionsLabel")}
    </label>
  );
}
