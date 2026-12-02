"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useCart } from "@/components/store/CartProvider";

/** רענון אוטומטי בזמן שממתינים לאישור מספק הסליקה */
export function PendingRefresher() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => {
      n++;
      router.refresh();
      if (n > 20) clearInterval(t);
    }, 2000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}

export function ClearCartOnPaid() {
  const { clear, ready } = useCart();
  useEffect(() => {
    if (!ready) return;
    clear();
    try {
      sessionStorage.removeItem("sm_checkout_key");
    } catch {}
  }, [ready, clear]);
  return null;
}

export function ResetCheckoutKey() {
  useEffect(() => {
    try {
      sessionStorage.removeItem("sm_checkout_key");
    } catch {}
  }, []);
  return null;
}
