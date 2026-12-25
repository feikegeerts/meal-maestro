import { applyChange } from "../shopping-list-changes";
import {
  ShoppingListRequestError,
  shoppingListClientService as api,
} from "../shopping-list-client-service";
import { ShoppingListStore } from "../shopping-list-store";
import type { ShoppingListItem } from "../shopping-list-types";

vi.mock("../shopping-list-client-service", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  shoppingListClientService: {
    getList: vi.fn(),
    addFreeformItem: vi.fn(),
    setItemChecked: vi.fn(),
    deleteItems: vi.fn(),
    reorderItems: vi.fn(),
  },
}));

const item = (id: string, sort_order = 0, checked = false): ShoppingListItem => ({
  id, name: id, checked, sort_order, user_id: "", amount: null, unit: null,
  notes: null, recipe_id: null, created_at: "", updated_at: "",
});
const add = (id: string) =>
  ({ type: "add", id, name: id, amount: null, unit: null }) as const;

/** A small server: the client calls change this list, unless it is offline. */
let server: ShoppingListItem[];
let failure: Error | null;
const offline = new TypeError("Failed to fetch");

function answer<T>(run: () => T): Promise<T> {
  return failure ? Promise.reject(failure) : Promise.resolve(run());
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  server = [item("a", 0), item("b", 1)];
  failure = null;
  vi.mocked(api.getList).mockImplementation(() => answer(() => server));
  vi.mocked(api.addFreeformItem).mockImplementation((data) =>
    answer(() => {
      server = applyChange(server, add(data.id!));
      return item(data.id!);
    }),
  );
  vi.mocked(api.setItemChecked).mockImplementation((id, checked) =>
    answer(() => {
      server = applyChange(server, { type: "check", id, checked });
      return item(id);
    }),
  );
  vi.mocked(api.deleteItems).mockImplementation((ids) =>
    answer(() => {
      server = applyChange(server, { type: "delete", ids });
      return { success: true };
    }),
  );
});

async function openStore(userId = "user-a") {
  const store = new ShoppingListStore();
  store.open(userId);
  await store.sync();
  return store;
}
const names = (store: ShoppingListStore) =>
  store.getState().items?.map(({ id, checked }) => id + (checked ? "*" : ""));

it("shows a change right away and sends it", async () => {
  const store = await openStore();
  store.change(add("c"));
  expect(names(store)).toEqual(["a", "b", "c"]);
  expect(store.getState().pendingCount).toBe(1);

  await store.sync();
  expect(server.map(({ id }) => id)).toEqual(["a", "b", "c"]);
  expect(store.getState()).toMatchObject({ pendingCount: 0, connection: "ok" });
});

it("keeps the list and the changes when the app is closed offline", async () => {
  const before = await openStore();
  failure = offline;
  before.change(add("c"));
  before.change({ type: "check", id: "a", checked: true });
  await before.sync();

  const reopened = await openStore();
  expect(names(reopened)).toEqual(["a*", "b", "c"]);
  expect(reopened.getState()).toMatchObject({ pendingCount: 2, connection: "offline" });

  failure = null;
  await reopened.sync();
  expect(names(reopened)).toEqual(["a*", "b", "c"]);
  expect(reopened.getState()).toMatchObject({ pendingCount: 0, connection: "ok" });
  expect(server.find(({ id }) => id === "a")?.checked).toBe(true);
});

it("sends changes one by one, in the order they were made", async () => {
  const store = await openStore();
  const sent: string[] = [];
  let release!: () => void;
  vi.mocked(api.setItemChecked).mockImplementation((id, checked) => {
    sent.push(`${id}:${checked}`);
    return new Promise((resolve) => (release = () => resolve(item(id))));
  });

  store.change({ type: "check", id: "a", checked: true });
  store.change({ type: "check", id: "a", checked: false });
  await vi.waitFor(() => expect(sent).toEqual(["a:true"]));
  release();
  await vi.waitFor(() => expect(sent).toEqual(["a:true", "a:false"]));
  release();
  await store.sync();
});

it("keeps what a partner added after the list was cleared offline", async () => {
  const store = await openStore();
  failure = offline;
  store.change({ type: "delete", ids: ["a", "b"] });
  await store.sync();
  expect(names(store)).toEqual([]);

  server = [...server, item("partner", 2)];
  failure = null;
  await store.sync();
  expect(names(store)).toEqual(["partner"]);
});

it("does not undo a change made while the list is being fetched", async () => {
  const store = await openStore();
  let release!: (items: ShoppingListItem[]) => void;
  vi.mocked(api.getList).mockImplementationOnce(
    () => new Promise((resolve) => (release = resolve)),
  );
  const syncing = store.sync();
  await vi.waitFor(() => expect(api.getList).toHaveBeenCalledTimes(3));

  store.change({ type: "check", id: "a", checked: true });
  const seen: unknown[] = [];
  store.subscribe(() => seen.push(names(store)));
  release([item("a", 0), item("b", 1)]);
  await syncing;

  expect(names(store)).toEqual(["a*", "b"]);
  expect(seen).not.toContainEqual(["a", "b"]);
});

it("drops a refused change, reports it and continues", async () => {
  const store = await openStore();
  const rejected = vi.fn();
  store.onRejected(rejected);
  vi.mocked(api.addFreeformItem).mockRejectedValueOnce(new ShoppingListRequestError(400, "x"));

  store.change(add("bad"));
  store.change(add("good"));
  await store.sync();
  expect(names(store)).toEqual(["a", "b", "good"]);
  expect(rejected).toHaveBeenCalledTimes(1);
});

it("silently skips an item that a partner already removed", async () => {
  const store = await openStore();
  const rejected = vi.fn();
  store.onRejected(rejected);
  vi.mocked(api.setItemChecked).mockRejectedValueOnce(new ShoppingListRequestError(404, "x"));
  server = [item("b", 1)];

  store.change({ type: "check", id: "a", checked: true });
  await store.sync();
  expect(names(store)).toEqual(["b"]);
  expect(rejected).not.toHaveBeenCalled();
});

it.each([401, 429, 500])("keeps changes after a temporary error %s", async (status) => {
  const store = await openStore();
  failure = new ShoppingListRequestError(status, "x");
  store.change(add("c"));
  await store.sync();
  expect(store.getState()).toMatchObject({ pendingCount: 1, connection: "error" });
});

it("keeps the lists of two users apart", async () => {
  const store = await openStore("user-a");
  failure = offline;
  store.change(add("only-a"));
  await store.sync();

  store.open("user-b");
  await store.sync();
  expect(store.getState()).toMatchObject({ items: undefined, pendingCount: 0 });
  store.open("user-a");
  expect(names(store)).toEqual(["a", "b", "only-a"]);
});

it("removes the list from the device after signing out", async () => {
  const store = await openStore();
  expect(localStorage.length).toBe(1);

  let release!: (items: ShoppingListItem[]) => void;
  vi.mocked(api.getList).mockImplementationOnce(
    () => new Promise((resolve) => (release = resolve)),
  );
  const syncing = store.sync();
  await vi.waitFor(() => expect(release).toBeDefined());
  store.forget("user-a");
  release([item("late")]);
  await syncing;
  expect(localStorage.length).toBe(0);
  expect(store.getState().items).toBeUndefined();
});

it("continues in memory when the storage is full", async () => {
  const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  const store = await openStore();
  failure = offline;
  store.change(add("c"));
  expect(names(store)).toEqual(["a", "b", "c"]);
  setItem.mockRestore();
});

it("recovers from unreadable stored data", async () => {
  localStorage.setItem("meal-maestro-shopping-list:user-a", "{oops");
  expect(names(await openStore())).toEqual(["a", "b"]);
});

describe("applyChange", () => {
  it("does not add the same item twice", () => {
    const once = applyChange([], add("a"));
    expect(applyChange(once, add("a"))).toBe(once);
  });

  it("moves a checked item to the end of the done items", () => {
    const result = applyChange([item("a", 0), item("b", 7, true)], {
      type: "check", id: "a", checked: true,
    });
    expect(result[0]).toMatchObject({ checked: true, sort_order: 8 });
  });

  it("reorders the given items and leaves others alone", () => {
    const result = applyChange([item("a", 0), item("b", 1), item("new", 5)], {
      type: "reorder", ids: ["b", "gone", "a"],
    });
    expect(result.map(({ id, sort_order }) => [id, sort_order])).toEqual([
      ["a", 2], ["b", 0], ["new", 5],
    ]);
  });
});
