"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type CartItem = { variantId: number; qty: number };
type Ctx = {
  items: CartItem[];
  count: number;
  ready: boolean;
  add: (variantId: number, qty: number) => void;
  setQty: (variantId: number, qty: number) => void;
  remove: (variantId: number) => void;
  clear: () => void;
};

const CartContext = createContext<Ctx | null>(null);
const KEY = "sm_cart_v1";

function read(): CartItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
    return Array.isArray(parsed) ? parsed.filter((i) => Number.isInteger(i.variantId) && Number.isInteger(i.qty) && i.qty > 0) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- טעינה ראשונית מ-localStorage אחרי hydration
    setItems(read());
    setReady(true);
    const onStorage = (e: StorageEvent) => e.key === KEY && setItems(read());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const persist = useCallback((next: CartItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* מצב גלישה פרטית */
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      items,
      ready,
      count: items.reduce((s, i) => s + i.qty, 0),
      add: (variantId, qty) => {
        const cur = read();
        const found = cur.find((i) => i.variantId === variantId);
        persist(found ? cur.map((i) => (i.variantId === variantId ? { ...i, qty: Math.min(i.qty + qty, 99) } : i)) : [...cur, { variantId, qty }]);
      },
      setQty: (variantId, qty) => persist(read().map((i) => (i.variantId === variantId ? { ...i, qty: Math.max(1, Math.min(qty, 99)) } : i))),
      remove: (variantId) => persist(read().filter((i) => i.variantId !== variantId)),
      clear: () => persist([]),
    }),
    [items, ready, persist],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const c = useContext(CartContext);
  if (!c) throw new Error("useCart must be used within CartProvider");
  return c;
}
