import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";

vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/lib/shopping-list-client-service", () => ({
  shoppingListClientService: { addFreeformItem: vi.fn(), reorderItems: vi.fn() },
}));

import { shoppingListClientService } from "@/lib/shopping-list-client-service";
import {
  SHOPPING_LIST_KEY,
  isPendingItemId,
  useAddFreeformItemMutation,
  useReorderItemsMutation,
} from "../use-shopping-list-query";

function setup<T>(hook: () => T) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(SHOPPING_LIST_KEY, []);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const ids = () =>
    queryClient
      .getQueryData<Array<{ id: string }>>(SHOPPING_LIST_KEY)!
      .map((item) => item.id);
  return { result: renderHook(hook, { wrapper }).result, ids };
}

it("gives a new item its real id as soon as it is saved", async () => {
  let save!: (item: unknown) => void;
  vi.mocked(shoppingListClientService.addFreeformItem).mockReturnValue(
    new Promise((resolve) => {
      save = resolve as typeof save;
    }),
  );
  const { result, ids } = setup(useAddFreeformItemMutation);

  await act(async () => result.current.mutate({ name: "melk" }));
  expect(ids()).toHaveLength(1);
  expect(isPendingItemId(ids()[0])).toBe(true);

  await act(async () => save({ id: "echt-id", name: "melk" }));
  expect(ids()).toEqual(["echt-id"]);
});

it("does not send an unsaved item to the server when reordering", async () => {
  vi.mocked(shoppingListClientService.reorderItems).mockResolvedValue([]);
  const { result } = setup(useReorderItemsMutation);

  await act(async () =>
    result.current.mutateAsync({ item_ids: ["b", "optimistic-1", "a"] }),
  );

  expect(shoppingListClientService.reorderItems).toHaveBeenCalledWith({
    item_ids: ["b", "a"],
  });
});
