import type { ShoppingListItem } from "@/lib/shopping-list-types";

/** One edit made on this device, in a form that can be stored and sent later. */
export type ShoppingListChange =
  | {
      type: "add";
      // The device picks the id, so sending the same change twice adds one item
      id: string;
      name: string;
      amount: number | null;
      unit: string | null;
    }
  | { type: "check"; id: string; checked: boolean }
  // Lists ids instead of "all": items added elsewhere meanwhile are kept
  | { type: "delete"; ids: string[] }
  | { type: "reorder"; ids: string[] };

function nextSortOrder(items: ShoppingListItem[], checked: boolean): number {
  const section = items.filter((item) => item.checked === checked);
  return Math.max(-1, ...section.map((item) => item.sort_order)) + 1;
}

/**
 * Shows what the list looks like after a change, following the same rules as
 * the server. Items that no longer exist are ignored.
 */
export function applyChange(
  items: ShoppingListItem[],
  change: ShoppingListChange,
): ShoppingListItem[] {
  switch (change.type) {
    case "add": {
      if (items.some((item) => item.id === change.id)) return items;
      const now = new Date().toISOString();
      return [
        ...items,
        {
          id: change.id,
          user_id: "",
          name: change.name,
          amount: change.amount,
          unit: change.unit,
          notes: null,
          recipe_id: null,
          checked: false,
          sort_order: nextSortOrder(items, false),
          created_at: now,
          updated_at: now,
        },
      ];
    }
    case "check": {
      const sort_order = nextSortOrder(items, change.checked);
      return items.map((item) =>
        item.id === change.id && item.checked !== change.checked
          ? { ...item, checked: change.checked, sort_order }
          : item,
      );
    }
    case "delete":
      return items.filter((item) => !change.ids.includes(item.id));
    case "reorder": {
      const position = new Map(change.ids.map((id, index) => [id, index]));
      return items.map((item) => ({
        ...item,
        sort_order: position.get(item.id) ?? item.sort_order,
      }));
    }
  }
}
