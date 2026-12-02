import "server-only";
import crypto from "node:crypto";
import { appUrl } from "../config";
import type { PaymentProvider } from "./types";

/**
 * ספק סליקה להדגמה בלבד. מדמה דף סליקה חיצוני (/demo-gateway/…) ושולח webhook חתום ב-HMAC.
 * לעולם לא מקבל פרטי כרטיס. חסום אוטומטית כאשר STORE_MODE=live.
 */
export function demoSecret() {
  const s = process.env.DEMO_PAYMENT_WEBHOOK_SECRET;
  if (!s) throw new Error("DEMO_PAYMENT_WEBHOOK_SECRET אינו מוגדר");
  return s;
}

export function signDemo(body: string) {
  return crypto.createHmac("sha256", demoSecret()).update(body).digest("hex");
}

export const demoPaymentProvider: PaymentProvider = {
  id: "demo",
  displayName: "סליקת הדגמה",
  isDemo: true,
  isConfigured: () => Boolean(process.env.DEMO_PAYMENT_WEBHOOK_SECRET),
  async createSession() {
    const sessionId = "demo_cs_" + crypto.randomBytes(12).toString("hex");
    return { sessionId, redirectUrl: `${appUrl()}/demo-gateway/${sessionId}` };
  },
  async parseWebhook(rawBody, headers) {
    const sig = headers.get("x-demo-signature") || "";
    const expected = signDemo(rawBody);
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error("INVALID_SIGNATURE");
    const ev = JSON.parse(rawBody) as {
      id: string; type: string; session_id: string; transaction_id?: string; amount_agorot?: number;
    };
    if (!ev.id || !ev.session_id || !["payment.succeeded", "payment.failed"].includes(ev.type)) throw new Error("INVALID_EVENT");
    return {
      eventId: ev.id,
      type: ev.type === "payment.succeeded" ? "succeeded" : "failed",
      sessionId: ev.session_id,
      transactionId: ev.transaction_id ?? null,
      amountAgorot: typeof ev.amount_agorot === "number" ? ev.amount_agorot : null,
      raw: ev,
    };
  },
  async refund({ amountAgorot }) {
    return { reference: `demo_rf_${crypto.randomBytes(6).toString("hex")}_${amountAgorot}` };
  },
};
