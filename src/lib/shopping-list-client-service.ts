import { authenticatedFetch } from "@/lib/recipe-service";
import type {
  ShoppingListItem,
  AddFreeformItemRequest,
  AddFromRecipeRequest,
  AddFromRecipeResponse,
} from "@/lib/shopping-list-types";

/** A weak connection can hang for minutes; treat that as offline instead. */
const REQUEST_TIMEOUT_MS = 15_000;

/** The server answered, but with an error. Other errors mean no connection. */
export class ShoppingListRequestError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ShoppingListRequestError";
  }
}

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await authenticatedFetch(`/api/shopping-list${path}`, {
    method,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    ...(body !== undefined && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ShoppingListRequestError(
      response.status,
      data.error || `Shopping list request failed (${response.status})`,
    );
  }
  return response.json();
}

export const shoppingListClientService = {
  getList: () => request<ShoppingListItem[]>(""),

  addFreeformItem: (data: AddFreeformItemRequest) =>
    request<ShoppingListItem>("", "POST", data),

  addFromRecipe: (data: AddFromRecipeRequest) =>
    request<AddFromRecipeResponse>("/from-recipe", "POST", data),

  setItemChecked: (id: string, checked: boolean) =>
    request<ShoppingListItem>(`/${id}`, "PATCH", { checked }),

  deleteItems: (ids: string[]) =>
    request<{ success: true }>("", "DELETE", { item_ids: ids }),

  reorderItems: (ids: string[]) =>
    request<{ success: true }>("/reorder", "PATCH", { item_ids: ids }),
};
