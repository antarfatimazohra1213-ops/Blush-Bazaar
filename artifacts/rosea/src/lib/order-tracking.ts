export type SavedOrderTrackingLink = {
  reference: string;
  token: string;
  savedAt: string;
};

type StorageLike = Pick<Storage, "getItem" | "setItem">;
const STORAGE_KEY = "celestia-order-tracking-v1";
const MAX_SAVED_ORDERS = 30;
const REFERENCE_PATTERN = /^CEL-[A-F0-9]{16,20}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,64}$/;

function validEntry(value: unknown): value is SavedOrderTrackingLink {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<SavedOrderTrackingLink>;
  return typeof entry.reference === "string"
    && REFERENCE_PATTERN.test(entry.reference)
    && typeof entry.token === "string"
    && TOKEN_PATTERN.test(entry.token)
    && typeof entry.savedAt === "string"
    && Number.isFinite(Date.parse(entry.savedAt));
}

function getStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readSavedOrderTrackingLinks(storage = getStorage()): SavedOrderTrackingLink[] {
  if (!storage) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(validEntry).slice(0, MAX_SAVED_ORDERS);
  } catch {
    return [];
  }
}

export function saveOrderTrackingLink(
  reference: string,
  token: string,
  storage = getStorage(),
): SavedOrderTrackingLink[] {
  if (!storage || !REFERENCE_PATTERN.test(reference) || !TOKEN_PATTERN.test(token)) {
    return readSavedOrderTrackingLinks(storage);
  }
  const entry: SavedOrderTrackingLink = {
    reference,
    token,
    savedAt: new Date().toISOString(),
  };
  const next = [
    entry,
    ...readSavedOrderTrackingLinks(storage).filter((item) => item.reference !== reference),
  ].slice(0, MAX_SAVED_ORDERS);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return readSavedOrderTrackingLinks(storage);
  }
  return next;
}

export function removeSavedOrderTrackingLink(
  reference: string,
  storage = getStorage(),
): SavedOrderTrackingLink[] {
  if (!storage) return [];
  const next = readSavedOrderTrackingLinks(storage).filter((item) => item.reference !== reference);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return readSavedOrderTrackingLinks(storage);
  }
  return next;
}
