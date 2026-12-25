import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UnitSelect } from "@/components/ui/unit-select";
import { Grip, MessageSquarePlus, X } from "lucide-react";
import { RecipeIngredient } from "@/types/recipe";
import { useNumericInput } from "../hooks/use-numeric-input";

interface MobileIngredientItemProps {
  ingredient: RecipeIngredient;
  index: number;
  disabled?: boolean;
  onAmountChange: (id: string, value: string) => void;
  onUnitSelect: (id: string, unit: string) => void;
  onUpdate: (id: string, updates: Partial<RecipeIngredient>) => void;
  onRemove: (id: string) => void;
  ingredientsLength: number;
  t: (key: string) => string;
  getStepSizeForUnit: (unit: string | null) => number;
}

export function MobileIngredientItem({
  ingredient,
  index,
  disabled = false,
  onAmountChange,
  onUnitSelect,
  onUpdate,
  onRemove,
  ingredientsLength,
  t,
  getStepSizeForUnit,
}: MobileIngredientItemProps) {
  // Most ingredients have no note, so the field only appears when it is wanted
  const [notesOpen, setNotesOpen] = useState(false);
  const showNotes = notesOpen || Boolean(ingredient.notes);
  const numericInput = useNumericInput({
    value: ingredient.amount,
    onChange: (value) => onAmountChange(ingredient.id, value),
    min: 0,
    step: getStepSizeForUnit(ingredient.unit),
  });
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: ingredient.id,
    transition: {
      duration: 150,
      easing: "cubic-bezier(0.25, 1, 0.5, 1)",
    },
    data: {
      type: "ingredient",
      ingredient,
      index,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  // Only log when transform starts (avoids spam)
  const windowDebug = window as unknown as Window & { [key: string]: boolean };
  if (
    transform &&
    (transform.x !== 0 || transform.y !== 0) &&
    !windowDebug[`logged-mobile-${ingredient.id}`]
  ) {
    console.log(
      "📱 MOBILE:",
      ingredient.name,
      "transform:",
      transform,
      "isDragging:",
      isDragging
    );
    windowDebug[`logged-mobile-${ingredient.id}`] = true;
  } else if (!transform || (transform.x === 0 && transform.y === 0)) {
    windowDebug[`logged-mobile-${ingredient.id}`] = false;
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="space-y-2 rounded-lg bg-muted/40 p-2.5"
    >
      <div className="flex items-center gap-2">
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          disabled={disabled}
          data-slot="drag-handle"
          aria-label={t("moveIngredient")}
          className="grid h-11 w-7 shrink-0 cursor-grab touch-none select-none place-items-center rounded text-muted-foreground active:cursor-grabbing disabled:cursor-default"
          style={{
            touchAction: "none",
            WebkitUserSelect: "none",
            WebkitTouchCallout: "none",
          }}
          type="button"
        >
          <Grip className="size-4" aria-hidden="true" />
        </button>
        <Input
          type="number"
          step={getStepSizeForUnit(ingredient.unit).toString()}
          min="0"
          placeholder="0"
          aria-label={t("amountHeader")}
          value={numericInput.value}
          onChange={numericInput.onChange}
          onKeyDown={numericInput.onKeyDown}
          onBlur={numericInput.onBlur}
          disabled={disabled}
          className="h-11 w-20 text-center"
          pattern="[0-9]*[.,]?[0-9]*"
          inputMode="decimal"
        />
        <UnitSelect
          aria-label={t("unitHeader")}
          value={ingredient.unit}
          onValueChange={(value) => onUnitSelect(ingredient.id, value)}
          disabled={disabled}
          className="min-w-20 text-base data-[size=default]:h-11"
          placeholder="–"
        />
        <div className="ml-auto flex shrink-0">
          {!showNotes && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-9 text-muted-foreground"
              disabled={disabled}
              onClick={() => setNotesOpen(true)}
              aria-label={t("addNote")}
            >
              <MessageSquarePlus aria-hidden="true" />
            </Button>
          )}
          {ingredientsLength > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              disabled={disabled}
              onClick={() => onRemove(ingredient.id)}
              aria-label={t("removeIngredient")}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      <Input
        data-required
        aria-label={`${t("ingredientHeader")} ${index + 1}`}
        autoComplete="off"
        placeholder={t("ingredientNamePlaceholder")}
        value={ingredient.name}
        onChange={(e) => onUpdate(ingredient.id, { name: e.target.value })}
        disabled={disabled}
        className="h-11"
      />

      {showNotes && (
        <Input
          autoFocus={notesOpen}
          aria-label={t("notesHeader")}
          autoComplete="off"
          placeholder={t("notesPlaceholder")}
          value={ingredient.notes || ""}
          onChange={(e) => onUpdate(ingredient.id, { notes: e.target.value })}
          disabled={disabled}
          className="h-11"
        />
      )}
    </div>
  );
}
