import { z } from "zod";
import {
  addFromRecipe,
  getShoppingList,
  setItemChecked,
  ShoppingListError,
} from "@/lib/shopping-list-service";
import type { ShoppingListItem } from "@/lib/shopping-list-types";

export const agentShoppingItemIdSchema = z.uuid();
export const agentShoppingAddSchema = z.object({
  items: z.array(z.object({
    name: z.string().trim().min(1).max(200),
    // Upper bound of the decimal(8, 3) column
    amount: z.number().positive().max(99999).nullable().default(null),
    unit: z.string().trim().min(1).max(50).nullable().default(null),
  }).strict()).min(1).max(50),
}).strict();
export const agentShoppingCheckSchema = z.object({ checked: z.boolean() }).strict();

type NewItems = z.infer<typeof agentShoppingAddSchema>["items"];

function toAgentItem({ id, name, amount, unit, notes, checked }: ShoppingListItem) {
  return { id, name, amount, unit, notes, checked };
}

/** The shared household list: open items first, then the items already done. */
export async function listAgentShoppingItems(userId: string) {
  return (await getShoppingList(userId)).map(toAgentItem);
}

/** Merges with open items of the same name, like adding from a recipe does. */
export async function addAgentShoppingItems(userId: string, newItems: NewItems) {
  const { added, merged, items } = await addFromRecipe(userId, null, newItems);
  return {
    added,
    merged,
    already_listed: newItems.length - added - merged,
    open_items: items.map(toAgentItem),
  };
}

/** Returns null for items that are absent or belong to another household. */
export async function checkAgentShoppingItem(userId: string, id: string, checked: boolean) {
  try {
    return toAgentItem(await setItemChecked(userId, id, checked));
  } catch (error) {
    if (error instanceof ShoppingListError) return null;
    throw error;
  }
}
