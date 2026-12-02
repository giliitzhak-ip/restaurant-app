import "server-only";
import { storeMode } from "../config";
import { demoPaymentProvider } from "./demo";
import { notConnectedProvider } from "./not-connected";
import type { PaymentProvider } from "./types";

const KNOWN: Record<string, string> = {
  cardcom: "Cardcom",
  tranzila: "Tranzila",
  payplus: "PayPlus",
  grow: "Grow (Meshulam)",
  hyp: "Hyp",
};

export function getPaymentProvider(id = process.env.PAYMENT_PROVIDER || "demo"): PaymentProvider {
  if (id === "demo") return demoPaymentProvider;
  return notConnectedProvider(id, KNOWN[id] ?? id);
}

/** האם מותר לבצע רכישה בתשלום כעת */
export function checkoutAvailability(): { allowed: true } | { allowed: false; reason: string } {
  const p = getPaymentProvider();
  if (p.isDemo && storeMode() === "live") {
    return { allowed: false, reason: "החנות במצב חי וטרם הוגדר ספק סליקה אמיתי — לא ניתן לבצע רכישה כרגע." };
  }
  if (!p.isConfigured()) {
    return { allowed: false, reason: `ספק הסליקה (${p.displayName}) טרם הוגדר — לא ניתן לבצע רכישה כרגע.` };
  }
  return { allowed: true };
}
