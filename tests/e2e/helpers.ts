import { expect, type APIRequestContext, type Page } from "@playwright/test";
import crypto from "node:crypto";
import { Client } from "pg";
import { TEST_DB } from "../../playwright.config";

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const c = new Client({ connectionString: TEST_DB });
  await c.connect();
  try {
    return (await c.query(text, params)).rows as T[];
  } finally {
    await c.end();
  }
}

export async function stockOf(sku: string) {
  const [r] = await sql<{ stock: number; reserved: number }>(`SELECT stock, reserved FROM variants WHERE sku = $1`, [sku]);
  return r;
}

export async function variantId(sku: string) {
  const [r] = await sql<{ id: number }>(`SELECT id FROM variants WHERE sku = $1`, [sku]);
  return r.id;
}

export async function setStock(sku: string, stock: number) {
  await sql(`UPDATE variants SET stock = $2 WHERE sku = $1`, [sku, stock]);
}

export const customer = {
  name: "ישראל ישראלי",
  phone: "0501234567",
  email: "buyer@example.com",
  city: "חיפה",
  street: "הרצל",
  house: "10",
};

export function checkoutBody(items: { variantId: number; qty: number }[], key = crypto.randomUUID()) {
  return {
    checkoutKey: key,
    items,
    customer: { name: customer.name, email: customer.email, phone: customer.phone },
    shipping: { method: "courier", city: customer.city, street: customer.street, house: customer.house, apartment: "", zip: "", notes: "" },
    business: { name: "", id: "" },
    marketingOptIn: false,
    termsAccepted: true,
  };
}

/** יצירת הזמנה דרך ה-API (כמו הדפדפן) ומחזיר את מזהה סשן התשלום */
export async function apiCheckout(request: APIRequestContext, items: { variantId: number; qty: number }[]) {
  const res = await request.post("/api/checkout", { data: checkoutBody(items) });
  const body = await res.json();
  return { res, body, session: typeof body.redirectUrl === "string" ? body.redirectUrl.split("/demo-gateway/")[1] : undefined };
}

export function signedEvent(event: Record<string, unknown>) {
  const body = JSON.stringify(event);
  return { body, sig: crypto.createHmac("sha256", "e2e-secret").update(body).digest("hex") };
}

export async function sendWebhook(request: APIRequestContext, event: Record<string, unknown>) {
  const { body, sig } = signedEvent(event);
  return request.post("/api/webhooks/payments/demo", { data: body, headers: { "Content-Type": "application/json", "X-Demo-Signature": sig } });
}

export async function orderBySession(session: string) {
  const [o] = await sql<{ id: string; order_number: string; status: string; payment_status: string; total_agorot: number; invoice_status: string; invoice_attempts: number; public_token: string }>(
    `SELECT * FROM orders WHERE payment_session_id = $1`,
    [session],
  );
  return o;
}

export async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("דוא״ל").fill("e2e@smartmabat.local");
  await page.getByLabel("סיסמה").fill("E2E-Admin-Pass-2026");
  await page.getByRole("button", { name: "כניסה" }).click();
  await expect(page.getByRole("heading", { name: "לוח בקרה" })).toBeVisible();
}
