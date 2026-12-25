import {
  applyChange,
  type ShoppingListChange,
} from "@/lib/shopping-list-changes";
import {
  ShoppingListRequestError,
  shoppingListClientService as api,
} from "@/lib/shopping-list-client-service";
import type { ShoppingListItem } from "@/lib/shopping-list-types";

/**
 * Keeps the shopping list usable without a connection.
 *
 * The device stores the last list from the server plus the changes that still
 * have to be sent. The screen shows both combined. Changes are sent one by one
 * in the order they were made, after which the list is fetched again. When two
 * people change the same item, the change that reaches the server last wins.
 */

const STORAGE_PREFIX = "meal-maestro-shopping-list:";

type QueuedChange = ShoppingListChange & { key: string };

interface SavedList {
  /** The last list from the server; null when it was never loaded here. */
  items: ShoppingListItem[] | null;
  changes: QueuedChange[];
}

export interface ShoppingListState {
  /** Undefined until the list has been loaded on this device. */
  items: ShoppingListItem[] | undefined;
  pendingCount: number;
  /** Result of the last sync: "offline" got no answer, "error" a refusal. */
  connection: "ok" | "offline" | "error";
}

const EMPTY_LIST: SavedList = { items: null, changes: [] };
export const EMPTY_STATE: ShoppingListState = {
  items: undefined,
  pendingCount: 0,
  connection: "ok",
};

function parseSavedList(raw: string | null): SavedList {
  try {
    const saved = JSON.parse(raw ?? "null");
    if (Array.isArray(saved?.changes)) return saved;
  } catch {
    // Unreadable data is replaced by the next sync
  }
  return EMPTY_LIST;
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** True when trying again cannot help. Signed out (401) can be solved. */
function isFinalRefusal(error: unknown): error is ShoppingListRequestError {
  return (
    error instanceof ShoppingListRequestError &&
    error.status >= 400 &&
    error.status < 500 &&
    ![401, 408, 429].includes(error.status)
  );
}

function send(change: ShoppingListChange): Promise<unknown> {
  switch (change.type) {
    case "add":
      return api.addFreeformItem({
        id: change.id,
        name: change.name,
        amount: change.amount,
        unit: change.unit,
      });
    case "check":
      return api.setItemChecked(change.id, change.checked);
    case "delete":
      return api.deleteItems(change.ids);
    case "reorder":
      return api.reorderItems(change.ids);
  }
}

/** Prevents two open tabs from sending the same change. */
async function withLock(run: () => Promise<void>): Promise<void> {
  if (navigator.locks) {
    await navigator.locks.request("meal-maestro-shopping-list", run);
  } else {
    await run();
  }
}

export class ShoppingListStore {
  private userId: string | null = null;
  private state = EMPTY_STATE;
  private listeners = new Set<() => void>();
  private rejectionListeners = new Set<() => void>();
  // Holds the list when storage is full or blocked
  private cache = { key: "", raw: null as string | null, saved: EMPTY_LIST };
  private syncing: Promise<void> | null = null;
  private syncAgain = false;

  getState = (): ShoppingListState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Called when the server refuses a change, which is then dropped. */
  onRejected = (listener: () => void): (() => void) => {
    this.rejectionListeners.add(listener);
    return () => this.rejectionListeners.delete(listener);
  };

  /** Switches to a user's list, or to no list with null. */
  open(userId: string | null): void {
    if (userId === this.userId) return;
    this.userId = userId;
    this.update("ok");
    void this.sync();
  }

  /** Removes a user's list from this device. */
  forget(userId: string): void {
    const key = STORAGE_PREFIX + userId;
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing was stored either
    }
    if (this.cache.key === key) {
      this.cache = { key: "", raw: null, saved: EMPTY_LIST };
    }
    if (this.userId === userId) this.open(null);
  }

  /** Shows a change right away and sends it as soon as possible. */
  change(change: ShoppingListChange): void {
    if (!this.userId) return;
    const saved = this.read(this.userId);
    this.write(this.userId, {
      ...saved,
      changes: [...saved.changes, { ...change, key: crypto.randomUUID() }],
    });
    this.update();
    void this.sync();
  }

  /** Sends waiting changes, then fetches the list. Never rejects. */
  sync(): Promise<void> {
    if (!this.userId) return Promise.resolve();
    if (this.syncing) {
      this.syncAgain = true;
      return this.syncing;
    }
    const userId = this.userId;
    this.syncing = withLock(() => this.run(userId)).then(() => {
      this.syncing = null;
      if (!this.syncAgain) return;
      this.syncAgain = false;
      return this.sync();
    });
    return this.syncing;
  }

  /** Picks up what another tab stored. */
  reload = (): void => this.update();

  private async run(userId: string): Promise<void> {
    try {
      while (this.userId === userId) {
        const [change] = this.read(userId).changes;
        if (change) {
          await this.sendQueued(userId, change);
          continue;
        }
        const items = await api.getList();
        // Signing out during the request must not bring the list back
        if (this.userId !== userId) return;
        const { changes } = this.read(userId);
        this.write(userId, { items, changes });
        this.update("ok");
        if (changes.length === 0) return;
      }
    } catch (error) {
      if (this.userId !== userId) return;
      this.update(
        error instanceof ShoppingListRequestError ? "error" : "offline",
      );
    }
  }

  private async sendQueued(userId: string, change: QueuedChange) {
    let accepted = true;
    try {
      await send(change);
    } catch (error) {
      if (!isFinalRefusal(error)) throw error;
      accepted = false;
      // 404: someone else already removed the item, so nothing went wrong
      if (error.status !== 404) this.rejectionListeners.forEach((l) => l());
    }
    if (this.userId !== userId) return;
    const saved = this.read(userId);
    this.write(userId, {
      items:
        accepted && saved.items
          ? applyChange(saved.items, change)
          : saved.items,
      changes: saved.changes.filter(({ key }) => key !== change.key),
    });
    this.update();
  }

  private read(userId: string): SavedList {
    const key = STORAGE_PREFIX + userId;
    const raw = readStorage(key);
    if (this.cache.key !== key || this.cache.raw !== raw) {
      this.cache = { key, raw, saved: parseSavedList(raw) };
    }
    return this.cache.saved;
  }

  private write(userId: string, saved: SavedList): void {
    const key = STORAGE_PREFIX + userId;
    try {
      localStorage.setItem(key, JSON.stringify(saved));
    } catch {
      // Full or blocked: continue with the copy in memory
    }
    this.cache = { key, raw: readStorage(key), saved };
  }

  private update(connection = this.state.connection): void {
    const { items, changes } = this.userId
      ? this.read(this.userId)
      : EMPTY_LIST;
    const next: ShoppingListState = {
      items:
        items || changes.length > 0
          ? changes.reduce<ShoppingListItem[]>(applyChange, items ?? [])
          : undefined,
      pendingCount: changes.length,
      connection,
    };
    // An unchanged list does not have to be drawn again every few seconds
    if (JSON.stringify(next) === JSON.stringify(this.state)) return;
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}

export const shoppingListStore = new ShoppingListStore();

export const isShoppingListStorageKey = (key: string | null): boolean =>
  key === null || key.startsWith(STORAGE_PREFIX);
