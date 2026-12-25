"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useMutation } from "@tanstack/react-query";
import { shoppingListClientService } from "@/lib/shopping-list-client-service";
import {
  EMPTY_STATE,
  isShoppingListStorageKey,
  shoppingListStore,
  type ShoppingListState,
} from "@/lib/shopping-list-store";

/** How often an open list picks up changes made by a partner or the agent. */
export const SHOPPING_LIST_REFRESH_MS = 5_000;
/** How often waiting changes are tried again on the other pages. */
const RETRY_MS = 30_000;

function useShoppingListState(): ShoppingListState {
  return useSyncExternalStore(
    shoppingListStore.subscribe,
    shoppingListStore.getState,
    () => EMPTY_STATE,
  );
}

function useSyncInterval(milliseconds: number, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void shoppingListStore.sync();
    }, milliseconds);
    return () => clearInterval(timer);
  }, [milliseconds, enabled]);
}

/** The list for the shopping list page; stays up to date while it is visible. */
export function useShoppingList(): ShoppingListState {
  useEffect(() => void shoppingListStore.sync(), []);
  useSyncInterval(SHOPPING_LIST_REFRESH_MS);
  return useShoppingListState();
}

/** The number of open items, for the badge in the navigation. */
export function useShoppingListCount(): number | undefined {
  return useShoppingListState().items?.filter((item) => !item.checked).length;
}

/** Opens the list of this user and sends waiting changes from any page. */
export function useShoppingListSync(userId: string | null) {
  useEffect(() => shoppingListStore.open(userId), [userId]);

  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "visible") void shoppingListStore.sync();
    };
    const handleStorage = (event: StorageEvent) => {
      if (isShoppingListStorageKey(event.key)) shoppingListStore.reload();
    };
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useSyncInterval(RETRY_MS, useShoppingListState().pendingCount > 0);
}

/** Needs a connection: the server merges ingredients with items on the list. */
export function useAddFromRecipeMutation() {
  return useMutation({
    mutationFn: shoppingListClientService.addFromRecipe,
    onSettled: () => void shoppingListStore.sync(),
  });
}
