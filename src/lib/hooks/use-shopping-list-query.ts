"use client";

import {
  useQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { shoppingListClientService } from "@/lib/shopping-list-client-service";
import type {
  ShoppingListItem,
  AddFreeformItemRequest,
  AddFromRecipeRequest,
  UpdateItemRequest,
  ReorderItemsRequest,
} from "@/lib/shopping-list-types";

export const SHOPPING_LIST_KEY = ["shopping-list"] as const;

/** How often an open list picks up changes made by a partner or the agent. */
export const SHOPPING_LIST_REFRESH_MS = 5_000;

const PENDING_ID_PREFIX = "optimistic-";

/**
 * Shared by every mutation on the list. The scope sends changes one by one, in
 * the order they were made, so quick taps cannot overtake each other.
 */
const listMutationOptions = {
  mutationKey: SHOPPING_LIST_KEY,
  scope: { id: "shopping-list" },
};

/**
 * Refetches once the last change is saved. An earlier refetch returns a list
 * without the changes still waiting, which makes them flicker on screen.
 */
function refetchWhenSaved(queryClient: QueryClient) {
  // The mutation that calls this from onSettled still counts itself
  if (queryClient.isMutating({ mutationKey: SHOPPING_LIST_KEY }) <= 1) {
    queryClient.invalidateQueries({ queryKey: SHOPPING_LIST_KEY });
  }
}

/** True while a new item is still being saved; the server does not know this id. */
export function isPendingItemId(id: string): boolean {
  return id.startsWith(PENDING_ID_PREFIX);
}

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

/** The list for the shopping list page; stays up to date while it is visible. */
export function useShoppingListQuery() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: SHOPPING_LIST_KEY,
    queryFn: () => shoppingListClientService.getList(),
    enabled: !!user,
    staleTime: 60_000,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    // Pauses by itself while the app is in the background
    refetchInterval: () =>
      queryClient.isMutating({ mutationKey: SHOPPING_LIST_KEY }) > 0
        ? false
        : SHOPPING_LIST_REFRESH_MS,
  });
}

/**
 * Returns the count of unchecked items from the shopping list cache.
 * Uses useQuery with select to stay reactive (re-renders when cache updates)
 * but does not trigger a fetch if the cache is empty (enabled gated on auth).
 */
export function useShoppingListCount(): number | undefined {
  const { user } = useAuth();
  const { data: count } = useQuery({
    queryKey: SHOPPING_LIST_KEY,
    queryFn: () => shoppingListClientService.getList(),
    enabled: !!user,
    staleTime: 60_000,
    select: (items) => items.filter((item) => !item.checked).length,
    // Don't refetch just for the badge — piggyback on the main query's cache
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
  return count;
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export function useAddFreeformItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    ...listMutationOptions,
    mutationFn: (data: AddFreeformItemRequest) =>
      shoppingListClientService.addFreeformItem(data),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: SHOPPING_LIST_KEY });
      const previous = queryClient.getQueryData<ShoppingListItem[]>(SHOPPING_LIST_KEY);

      // Optimistically append a placeholder item at the end of the unchecked items
      const optimisticItem: ShoppingListItem = {
        id: `${PENDING_ID_PREFIX}${crypto.randomUUID()}`,
        user_id: "",
        name: vars.name,
        amount: vars.amount ?? null,
        unit: vars.unit ?? null,
        notes: vars.notes ?? null,
        recipe_id: null,
        checked: false,
        sort_order:
          Math.max(-1, ...(previous ?? []).map((item) => item.sort_order)) + 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      queryClient.setQueryData<ShoppingListItem[]>(
        SHOPPING_LIST_KEY,
        (old) => [...(old ?? []), optimisticItem],
      );

      return { previous, pendingId: optimisticItem.id };
    },
    onSuccess: (savedItem, _vars, context) => {
      // Do not wait for the refetch: the item can be checked off right away
      queryClient.setQueryData<ShoppingListItem[]>(
        SHOPPING_LIST_KEY,
        (old) =>
          old?.map((item) =>
            item.id === context.pendingId ? savedItem : item,
          ),
      );
    },
    onError: (_err, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(SHOPPING_LIST_KEY, context.previous);
      }
    },
    onSettled: () => refetchWhenSaved(queryClient),
  });
}

export function useAddFromRecipeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    ...listMutationOptions,
    mutationFn: (data: AddFromRecipeRequest) =>
      shoppingListClientService.addFromRecipe(data),
    onSettled: () => refetchWhenSaved(queryClient),
  });
}

export function useToggleItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    ...listMutationOptions,
    mutationFn: ({ itemId, checked }: { itemId: string; checked: boolean }) =>
      shoppingListClientService.setItemChecked(itemId, checked),
    onMutate: async ({ itemId, checked }) => {
      await queryClient.cancelQueries({ queryKey: SHOPPING_LIST_KEY });
      const previous = queryClient.getQueryData<ShoppingListItem[]>(SHOPPING_LIST_KEY);

      queryClient.setQueryData<ShoppingListItem[]>(
        SHOPPING_LIST_KEY,
        (old) =>
          old?.map((item) =>
            item.id === itemId ? { ...item, checked } : item,
          ),
      );

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(SHOPPING_LIST_KEY, context.previous);
      }
    },
    onSettled: () => refetchWhenSaved(queryClient),
  });
}

export function useReorderItemsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    ...listMutationOptions,
    mutationFn: ({ item_ids }: ReorderItemsRequest) =>
      shoppingListClientService.reorderItems({
        item_ids: item_ids.filter((id) => !isPendingItemId(id)),
      }),
    onMutate: async ({ item_ids }) => {
      await queryClient.cancelQueries({ queryKey: SHOPPING_LIST_KEY });
      const previous = queryClient.getQueryData<ShoppingListItem[]>(SHOPPING_LIST_KEY);

      queryClient.setQueryData<ShoppingListItem[]>(
        SHOPPING_LIST_KEY,
        (old) => {
          if (!old) return old;
          const itemMap = new Map(old.map((item) => [item.id, item]));
          const reordered = item_ids
            .map((id, index) => {
              const item = itemMap.get(id);
              return item ? { ...item, sort_order: index } : null;
            })
            .filter((item): item is ShoppingListItem => item !== null);
          // Append any items not included in the reorder (keep their order)
          const reorderedIds = new Set(item_ids);
          const remaining = old.filter((item) => !reorderedIds.has(item.id));
          return [...reordered, ...remaining];
        },
      );

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(SHOPPING_LIST_KEY, context.previous);
      }
    },
    onSettled: () => refetchWhenSaved(queryClient),
  });
}

export function useUpdateItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    ...listMutationOptions,
    mutationFn: ({ id, ...data }: { id: string } & UpdateItemRequest) =>
      shoppingListClientService.updateItem(id, data),
    onMutate: async ({ id, ...data }) => {
      await queryClient.cancelQueries({ queryKey: SHOPPING_LIST_KEY });
      const previous = queryClient.getQueryData<ShoppingListItem[]>(SHOPPING_LIST_KEY);

      queryClient.setQueryData<ShoppingListItem[]>(
        SHOPPING_LIST_KEY,
        (old) =>
          old?.map((item) =>
            item.id === id ? { ...item, ...data } : item,
          ),
      );

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(SHOPPING_LIST_KEY, context.previous);
      }
    },
    onSettled: () => refetchWhenSaved(queryClient),
  });
}

export function useDeleteItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    ...listMutationOptions,
    mutationFn: (id: string) => shoppingListClientService.deleteItem(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: SHOPPING_LIST_KEY });
      const previous = queryClient.getQueryData<ShoppingListItem[]>(SHOPPING_LIST_KEY);

      queryClient.setQueryData<ShoppingListItem[]>(
        SHOPPING_LIST_KEY,
        (old) => old?.filter((item) => item.id !== id),
      );

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(SHOPPING_LIST_KEY, context.previous);
      }
    },
    onSettled: () => refetchWhenSaved(queryClient),
  });
}

export function useClearCheckedMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    ...listMutationOptions,
    mutationFn: () => shoppingListClientService.clearChecked(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: SHOPPING_LIST_KEY });
      const previous = queryClient.getQueryData<ShoppingListItem[]>(SHOPPING_LIST_KEY);

      queryClient.setQueryData<ShoppingListItem[]>(
        SHOPPING_LIST_KEY,
        (old) => old?.filter((item) => !item.checked),
      );

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(SHOPPING_LIST_KEY, context.previous);
      }
    },
    onSettled: () => refetchWhenSaved(queryClient),
  });
}

export function useClearAllMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    ...listMutationOptions,
    mutationFn: () => shoppingListClientService.clearAll(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: SHOPPING_LIST_KEY });
      const previous = queryClient.getQueryData<ShoppingListItem[]>(SHOPPING_LIST_KEY);

      queryClient.setQueryData<ShoppingListItem[]>(SHOPPING_LIST_KEY, []);

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(SHOPPING_LIST_KEY, context.previous);
      }
    },
    onSettled: () => refetchWhenSaved(queryClient),
  });
}
