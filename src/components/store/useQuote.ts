"use client";

import { useEffect, useState } from "react";
import type { CartItem } from "./CartProvider";

export type QuoteLine = {
  variant_id: number;
  sku: string;
  product_name: string;
  variant_name: string;
  slug: string;
  image: string | null;
  kind: "simple" | "kit";
  price_agorot: number;
  available: number;
  qty: number;
  line_total: number;
  problem: string | null;
};
export type Quote = {
  lines: QuoteLine[];
  subtotal: number;
  shipping: { courier: number; pickup_point: number; freeThreshold: number; courierDays: string; pickupDays: string };
  problems: string[];
};

/** מחירים, זמינות ועלויות משלוח מחושבים תמיד בשרת */
export function useQuote(items: CartItem[], ready: boolean) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(items);
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    fetch("/api/cart/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: key === "[]" ? '{"items":[]}' : JSON.stringify({ items: JSON.parse(key) }) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("quote failed"))))
      .then((q: Quote) => {
        if (!cancelled) {
          setQuote(q);
          setError(null);
        }
      })
      .catch(() => !cancelled && setError("לא הצלחנו לטעון את הסל. רעננו את הדף."));
    return () => {
      cancelled = true;
    };
  }, [key, ready]);
  return { quote, error };
}
