import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getProduct, type Product } from "@/data/products";
import { STORE } from "@/config";

const KEY = "rosea-cart-v1";

export type CartLine = { slug: string; qty: number };
export type ResolvedLine = { product: Product; qty: number; lineTotal: number };

export const clampQty = (n: unknown) => {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v)) return 1;
  return Math.min(STORE.maxQty, Math.max(1, v));
};

function load(): CartLine[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const map = new Map<string, number>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const { slug, qty } = item as Record<string, unknown>;
      if (typeof slug !== "string" || !getProduct(slug)) continue;
      map.set(slug, clampQty((map.get(slug) ?? 0) + clampQty(qty)));
    }
    return [...map].map(([slug, qty]) => ({ slug, qty }));
  } catch {
    return [];
  }
}

type Ctx = {
  lines: ResolvedLine[];
  count: number;
  subtotal: number;
  add: (slug: string, qty?: number) => void;
  setQty: (slug: string, qty: number) => void;
  remove: (slug: string) => void;
  clear: () => void;
};

const CartContext = createContext<Ctx | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>(() => (typeof window === "undefined" ? [] : load()));

  useEffect(() => {
    try { window.localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage unavailable */ }
  }, [items]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setItems(load()); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const add = useCallback((slug: string, qty = 1) => {
    if (!getProduct(slug)) return;
    setItems((prev) => {
      const found = prev.find((l) => l.slug === slug);
      if (found) return prev.map((l) => (l.slug === slug ? { ...l, qty: clampQty(l.qty + clampQty(qty)) } : l));
      return [...prev, { slug, qty: clampQty(qty) }];
    });
  }, []);
  const setQty = useCallback((slug: string, qty: number) => {
    setItems((prev) => prev.map((l) => (l.slug === slug ? { ...l, qty: clampQty(qty) } : l)));
  }, []);
  const remove = useCallback((slug: string) => setItems((prev) => prev.filter((l) => l.slug !== slug)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(() => {
    const lines: ResolvedLine[] = [];
    for (const l of items) {
      const product = getProduct(l.slug);
      if (product) lines.push({ product, qty: l.qty, lineTotal: product.price * l.qty });
    }
    return {
      lines,
      count: lines.reduce((s, l) => s + l.qty, 0),
      subtotal: lines.reduce((s, l) => s + l.lineTotal, 0),
      add, setQty, remove, clear,
    };
  }, [items, add, setQty, remove, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
