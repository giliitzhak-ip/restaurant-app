"use server";

import crypto from "node:crypto";
import { redirect } from "next/navigation";
import { appUrl, storeMode } from "@/lib/config";
import { queryOne } from "@/lib/db";
import { signDemo } from "@/lib/payments/demo";

/**
 * מדמה את מה שספק סליקה אמיתי עושה: שולח אירוע חתום לשרת שלנו ואז מחזיר את הלקוח לאתר.
 * האתר מאשר תשלום רק לפי האירוע המאומת — לא לפי החזרת הלקוח.
 */
export async function demoPay(sessionId: string, outcome: "success" | "fail" | "success_duplicate") {
  if (storeMode() === "live" || (process.env.PAYMENT_PROVIDER || "demo") !== "demo") throw new Error("Demo gateway disabled");
  const order = await queryOne<{ total_agorot: number; public_token: string }>(
    `SELECT total_agorot, public_token FROM orders WHERE payment_session_id = $1`,
    [sessionId],
  );
  if (!order) throw new Error("session not found");
  const event = {
    id: "evt_" + crypto.randomBytes(10).toString("hex"),
    type: outcome === "fail" ? "payment.failed" : "payment.succeeded",
    session_id: sessionId,
    transaction_id: outcome === "fail" ? undefined : "demo_tx_" + crypto.randomBytes(8).toString("hex"),
    amount_agorot: order.total_agorot,
    created: new Date().toISOString(),
  };
  const body = JSON.stringify(event);
  const send = () =>
    fetch(`${appUrl()}/api/webhooks/payments/demo`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Signature": signDemo(body) },
      body,
    });
  const res = await send();
  if (!res.ok) throw new Error(`webhook failed: ${res.status}`);
  if (outcome === "success_duplicate") {
    // אותו אירוע נשלח שוב (כמו ניסיון חוזר של ספק) — חייב להיות מטופל ללא כפילות
    await Promise.all([send(), send()]);
  }
  redirect(`/order/${order.public_token}?from=payment`);
}

export async function demoCancel(sessionId: string) {
  const order = await queryOne<{ public_token: string }>(`SELECT public_token FROM orders WHERE payment_session_id = $1`, [sessionId]);
  if (!order) throw new Error("session not found");
  redirect(`/order/${order.public_token}?from=cancel`);
}
