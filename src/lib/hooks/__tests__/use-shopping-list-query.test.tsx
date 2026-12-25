import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";

vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ user: { id: "user-a" } }) }));
vi.mock("@/lib/shopping-list-client-service", () => ({
  shoppingListClientService: {
    getList: vi.fn(),
    addFreeformItem: vi.fn(),
    reorderItems: vi.fn(),
    setItemChecked: vi.fn(),
  },
}));

import type { ShoppingListItem } from "@/lib/shopping-list-types";
import { shoppingListClientService } from "@/lib/shopping-list-client-service";
import {
  SHOPPING_LIST_KEY,
  SHOPPING_LIST_REFRESH_MS,
  isPendingItemId,
  useAddFreeformItemMutation,
  useReorderItemsMutation,
  useShoppingListQuery,
  useToggleItemMutation,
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

describe("keeping an open list up to date", () => {
  const item = (id: string, checked = false) =>
    ({ id, name: id, checked, sort_order: 0 }) as ShoppingListItem;
  const usePage = () => ({
    list: useShoppingListQuery(),
    toggle: useToggleItemMutation(),
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(shoppingListClientService.getList).mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("shows an item added by the partner without a reload", async () => {
    vi.mocked(shoppingListClientService.getList).mockResolvedValue([item("a")]);
    const { ids } = setup(usePage);
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(ids()).toEqual(["a"]);

    vi.mocked(shoppingListClientService.getList).mockResolvedValue([item("a"), item("b")]);
    await act(() => vi.advanceTimersByTimeAsync(SHOPPING_LIST_REFRESH_MS + 10));
    expect(ids()).toEqual(["a", "b"]);
  });

  it("sends quick changes in order and refreshes only after the last one", async () => {
    vi.mocked(shoppingListClientService.getList).mockResolvedValue([item("a"), item("b")]);
    const save: Array<() => void> = [];
    vi.mocked(shoppingListClientService.setItemChecked).mockImplementation(
      (id) => new Promise((resolve) => save.push(() => resolve(item(id, true)))),
    );
    const { result } = setup(usePage);
    await act(() => vi.advanceTimersByTimeAsync(10));
    vi.mocked(shoppingListClientService.getList).mockClear();

    await act(async () => {
      result.current.toggle.mutate({ itemId: "a", checked: true });
      result.current.toggle.mutate({ itemId: "b", checked: true });
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(save).toHaveLength(1);
    expect(result.current.list.data?.every((i) => i.checked)).toBe(true);

    await act(async () => {
      save[0]();
      await vi.advanceTimersByTimeAsync(SHOPPING_LIST_REFRESH_MS * 2);
    });
    expect(save).toHaveLength(2);
    expect(shoppingListClientService.getList).not.toHaveBeenCalled();
    expect(result.current.list.data?.every((i) => i.checked)).toBe(true);

    await act(async () => {
      save[1]();
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(shoppingListClientService.getList).toHaveBeenCalledTimes(1);
  });
});
