"use client";

import { useEffect, useMemo, useState } from "react";
import { ShoppingCart, ChevronDown, ChevronRight, CloudOff } from "lucide-react";
import {
  DndContext,
  closestCenter,
  DragEndEvent,
  useSensor,
  useSensors,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";

import { ShoppingListItemRow } from "@/components/shopping-list/shopping-list-item";
import { AddItemBar } from "@/components/shopping-list/add-item-bar";
import { ClearAllButton } from "@/components/shopping-list/clear-all-button";
import { Button } from "@/components/ui/button";
import { useShoppingList } from "@/lib/hooks/use-shopping-list";
import { shoppingListStore } from "@/lib/shopping-list-store";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "@/app/i18n/routing";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

export function ShoppingListPage() {
  const { knownUserId, loading } = useAuth();
  const { items: savedItems, pendingCount, connection } = useShoppingList();
  const router = useRouter();

  const t = useTranslations("shoppingList");
  const items = useMemo(() => savedItems ?? [], [savedItems]);
  const isLoading = !savedItems && connection === "ok";
  const [checkedSectionOpen, setCheckedSectionOpen] = useState(true);

  useEffect(() => {
    if (!loading && !knownUserId) {
      router.replace("/login?redirectTo=/shopping-list");
    }
  }, [loading, knownUserId, router]);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 300, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const { uncheckedItems, checkedItems } = useMemo(() => {
    const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
    return {
      uncheckedItems: sorted.filter((item) => !item.checked),
      checkedItems: sorted.filter((item) => item.checked),
    };
  }, [items]);

  const uncheckedIds = useMemo(
    () => uncheckedItems.map((item) => item.id),
    [uncheckedItems]
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = uncheckedItems.findIndex((item) => item.id === active.id);
    const newIndex = uncheckedItems.findIndex((item) => item.id === over.id);

    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(uncheckedItems, oldIndex, newIndex);
    const newIds = [
      ...reordered.map((item) => item.id),
      ...checkedItems.map((item) => item.id),
    ];

    shoppingListStore.change({ type: "reorder", ids: newIds });
  };

  const handleAdd = (item: {
    name: string;
    amount: number | null;
    unit: string | null;
  }) => {
    shoppingListStore.change({ type: "add", id: crypto.randomUUID(), ...item });
  };

  const handleToggle = (id: string, checked: boolean) => {
    shoppingListStore.change({ type: "check", id, checked });
  };

  const handleDelete = (ids: string[]) => {
    shoppingListStore.change({ type: "delete", ids });
  };

  const hasItems = items.length > 0;
  const hasChecked = checkedItems.length > 0;

  return (
    <div className="container mx-auto px-4 py-5 sm:py-8 max-w-2xl">
      {/* Header */}
      <div className="flex min-h-11 items-center justify-between gap-3 mb-4 sm:mb-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <ShoppingCart className="hidden size-7 shrink-0 text-primary min-[360px]:block sm:size-8" />
          <h1 className="min-w-0 text-xl font-bold text-foreground min-[360px]:text-2xl sm:text-3xl">
            {t("title")}
          </h1>
        </div>
        {hasItems && <ClearAllButton onClearAll={() => handleDelete(items.map((item) => item.id))} />}
      </div>

      {/* Add item bar */}
      <div className="mb-4 sm:mb-6">
        <AddItemBar onAdd={handleAdd} />
      </div>

      {connection !== "ok" && (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 text-sm text-muted-foreground"
        >
          <CloudOff className="size-4 shrink-0" />
          {!savedItems
            ? t("notLoaded")
            : pendingCount > 0
              ? t("changesWaiting", { count: pendingCount })
              : t("offline")}
        </p>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-12 rounded-lg border bg-muted/40 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Empty state */}
      {savedItems && !hasItems && (
        <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
          <ShoppingCart className="h-12 w-12 mb-4 opacity-30" />
          <p className="text-lg font-medium">{t("emptyTitle")}</p>
          <p className="text-sm mt-1">
            {t("emptyDescription")}
          </p>
        </div>
      )}

      {/* Unchecked items — sortable */}
      {!isLoading && uncheckedItems.length > 0 && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={uncheckedIds}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-2">
              {uncheckedItems.map((item) => (
                <ShoppingListItemRow
                  key={item.id}
                  item={item}
                  onToggle={handleToggle}
                  onDelete={(id) => handleDelete([id])}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Checked / Done section */}
      {!isLoading && hasChecked && (
        <div className={cn(uncheckedItems.length > 0 && "mt-6")}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              onClick={() => setCheckedSectionOpen((prev) => !prev)}
              className="flex items-center min-h-11 flex-1 gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors text-left"
              aria-expanded={checkedSectionOpen}
            >
              {checkedSectionOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
              {t("done")} ({checkedItems.length})
            </button>
            <Button
              variant="outline"
              className="h-11 sm:h-9"
              onClick={() => handleDelete(checkedItems.map((item) => item.id))}
            >
              {t("clearDone")}
            </Button>
          </div>

          {checkedSectionOpen && (
            <div className="space-y-2">
              {checkedItems.map((item) => (
                <ShoppingListItemRow
                  key={item.id}
                  item={item}
                  onToggle={handleToggle}
                  onDelete={(id) => handleDelete([id])}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
