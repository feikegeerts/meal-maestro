"use client";

import { useId } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { isPendingItemId } from "@/lib/hooks/use-shopping-list-query";
import { cn } from "@/lib/utils";
import type { ShoppingListItem } from "@/lib/shopping-list-types";

interface ShoppingListItemRowProps {
  item: ShoppingListItem;
  onToggle: (id: string, checked: boolean) => void;
  onDelete: (id: string) => void;
}

export function ShoppingListItemRow({
  item,
  onToggle,
  onDelete,
}: ShoppingListItemRowProps) {
  const checkboxId = useId();
  const isPending = isPendingItemId(item.id);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: isPending });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex min-h-12 items-stretch rounded-lg border bg-card transition-opacity",
        isDragging && "opacity-50",
        item.checked && "opacity-60"
      )}
    >
      {/* Drag handle: done items have no order to change */}
      {!item.checked && (
        <button
          {...attributes}
          {...listeners}
          className="flex w-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-l-lg text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing"
          aria-label="Drag to reorder"
          tabIndex={0}
        >
          <GripVertical className="size-4" />
        </button>
      )}

      {/* Checkbox and text form one large tap target */}
      <label
        htmlFor={checkboxId}
        className={cn(
          "flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2",
          item.checked && "pl-3"
        )}
      >
        <Checkbox
          id={checkboxId}
          className="size-5"
          checked={item.checked}
          disabled={isPending}
          onCheckedChange={() => onToggle(item.id, !item.checked)}
          aria-label={`Mark ${item.name} as ${item.checked ? "unchecked" : "done"}`}
        />

        <span className="flex flex-1 flex-col gap-0.5 min-w-0">
          <span
            className={cn(
              "text-base leading-tight wrap-anywhere sm:text-sm",
              item.checked && "line-through text-muted-foreground"
            )}
          >
            {(item.amount !== null || item.unit) && (
              <span className="text-primary font-medium mr-1">
                {item.amount !== null ? item.amount : ""}
                {item.unit ? ` ${item.unit}` : ""}
              </span>
            )}
            <span>{item.name}</span>
          </span>
          {item.notes && (
            <span className="text-xs text-muted-foreground truncate">
              {item.notes}
            </span>
          )}
        </span>
      </label>

      {/* Delete button */}
      <Button
        variant="ghost"
        size="icon"
        className="h-auto w-11 rounded-l-none text-muted-foreground hover:text-destructive"
        disabled={isPending}
        onClick={() => onDelete(item.id)}
        aria-label={`Delete ${item.name}`}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}
