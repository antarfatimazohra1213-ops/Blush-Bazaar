import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getGame, getPackage, isPriced, type Game, type Package } from "@/data/catalog";
import { STORE } from "@/config";

/** Celestia cart namespace. Only the immediately previous game cart is migrated, once. */
const KEY = "celestia-cart-v1";
const LEGACY_KEY = "lauren-cart-v1";
const MIGRATED_FLAG = "celestia-cart-migrated";

function migrateOnce() {
  try {
    const ls = window.localStorage;
    if (ls.getItem(MIGRATED_FLAG)) return;
    ls.setItem(MIGRATED_FLAG, "1");
    if (ls.getItem(KEY) !== null) return;
    const legacy = ls.getItem(LEGACY_KEY);
    if (legacy) ls.setItem(KEY, legacy); // validated item-by-item in load()
  } catch { /* storage unavailable */ }
}

export type CartLine = { game: string; pkg: string; qty: number };
export type ResolvedLine = { key: string; game: Game; pkg: Package; qty: number; unit: number | null; lineTotal: number | null };

export const lineKey = (game: string, pkg: string) => `${game}::${pkg}`;

export function removeCartLines(lines: CartLine[], submittedKeys: Iterable<string>): CartLine[] {
  const submitted = new Set(submittedKeys);
  if (submitted.size === 0) return lines;
  return lines.filter((line) => !submitted.has(lineKey(line.game, line.pkg)));
}

export function persistCartLines(lines: CartLine[], storage: Pick<Storage, "setItem">): void {
  try { storage.setItem(KEY, JSON.stringify(lines)); } catch { /* storage unavailable */ }
}

export const clampQty = (n: unknown) => {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v)) return 1;
  return Math.min(STORE.maxQty, Math.max(1, v));
};

const valid = (game: unknown, pkg: unknown): game is string => {
  if (typeof game !== "string" || typeof pkg !== "string") return false;
  const g = getGame(game);
  return !!g && !!getPackage(g, pkg);
};

function load(): CartLine[] {
  migrateOnce();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const map = new Map<string, CartLine>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const { game, pkg, qty } = item as Record<string, unknown>;
      if (!valid(game, pkg)) continue;
      const k = lineKey(game, pkg as string);
      const prev = map.get(k);
      map.set(k, { game, pkg: pkg as string, qty: clampQty((prev?.qty ?? 0) + clampQty(qty)) });
    }
    return [...map.values()];
  } catch {
    return [];
  }
}

type Ctx = {
  lines: ResolvedLine[];
  count: number;
  /** Sum of priced lines only. */
  knownSubtotal: number;
  unpricedCount: number;
  /** Exact total when every line is priced, otherwise null ("To be confirmed"). */
  total: number | null;
  add: (game: string, pkg: string, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  removeMany: (keys: string[]) => void;
  clear: () => void;
};

const CartContext = createContext<Ctx | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>(() => (typeof window === "undefined" ? [] : load()));
  const itemsRef = useRef(items);

  const commitItems = useCallback((next: CartLine[]) => {
    itemsRef.current = next;
    setItems(next);
    try { persistCartLines(next, window.localStorage); } catch { /* storage unavailable */ }
  }, []);

  useEffect(() => {
    try { window.localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage unavailable */ }
  }, [items]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      const next = load();
      itemsRef.current = next;
      setItems(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const add = useCallback((game: string, pkg: string, qty = 1) => {
    if (!valid(game, pkg)) return;
    const prev = itemsRef.current;
    const found = prev.find((l) => l.game === game && l.pkg === pkg);
    const next = found
      ? prev.map((l) => (l === found ? { ...l, qty: clampQty(l.qty + clampQty(qty)) } : l))
      : [...prev, { game, pkg, qty: clampQty(qty) }];
    commitItems(next);
  }, [commitItems]);
  const setQty = useCallback((key: string, qty: number) => {
    commitItems(itemsRef.current.map((l) => (lineKey(l.game, l.pkg) === key ? { ...l, qty: clampQty(qty) } : l)));
  }, [commitItems]);
  const remove = useCallback((key: string) => {
    commitItems(itemsRef.current.filter((l) => lineKey(l.game, l.pkg) !== key));
  }, [commitItems]);
  const removeMany = useCallback((keys: string[]) => {
    commitItems(removeCartLines(itemsRef.current, keys));
  }, [commitItems]);
  const clear = useCallback(() => commitItems([]), [commitItems]);

  const value = useMemo(() => {
    const lines: ResolvedLine[] = [];
    for (const l of items) {
      const game = getGame(l.game);
      const pkg = game && getPackage(game, l.pkg);
      if (!game || !pkg) continue;
      const unit = isPriced(pkg) ? pkg.priceDzd : null;
      lines.push({ key: lineKey(l.game, l.pkg), game, pkg, qty: l.qty, unit, lineTotal: unit === null ? null : unit * l.qty });
    }
    const knownSubtotal = lines.reduce((s, l) => s + (l.lineTotal ?? 0), 0);
    const unpricedCount = lines.filter((l) => l.lineTotal === null).length;
    return {
      lines,
      count: lines.reduce((s, l) => s + l.qty, 0),
      knownSubtotal,
      unpricedCount,
      total: unpricedCount === 0 && lines.length > 0 ? knownSubtotal : null,
      add, setQty, remove, removeMany, clear,
    };
  }, [items, add, setQty, remove, removeMany, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
