"use client";

import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { parseIngredientString } from "@/lib/recipe-utils";
import { useTranslations } from "next-intl";

interface AddItemBarProps {
  onAdd: (item: { name: string; amount: number | null; unit: string | null }) => void;
}

export function AddItemBar({ onAdd }: AddItemBarProps) {
  const t = useTranslations("shoppingList");
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;

    const parsed = parseIngredientString(trimmed);
    onAdd({
      name: parsed.name,
      amount: parsed.amount,
      unit: parsed.unit,
    });
    setValue("");
    // iOS only keeps the keyboard open when this runs directly in the tap
    inputRef.current?.focus();
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t("addPlaceholder")}
        className="h-11 flex-1"
        autoComplete="off"
        enterKeyHint="done"
        aria-label="New shopping list item"
      />
      <Button
        type="submit"
        disabled={!value.trim()}
        // Keep the focus in the text field, so the phone keyboard stays open
        onMouseDown={(e) => e.preventDefault()}
        size="icon"
        className="size-11"
        aria-label="Add item"
      >
        <Plus className="size-5" />
      </Button>
    </form>
  );
}
