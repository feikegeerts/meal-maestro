const STORAGE_KEY = "meal-maestro-last-user";
const listeners = new Set<() => void>();

/**
 * The id of the user who signed in last on this device. Only for showing data
 * already stored here while the session cannot be checked; the server decides
 * what anyone may read or change.
 */
export function getLastUserId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setLastUserId(userId: string | null): void {
  if (userId === getLastUserId()) return;
  try {
    if (userId) localStorage.setItem(STORAGE_KEY, userId);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

export function subscribeToLastUserId(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
