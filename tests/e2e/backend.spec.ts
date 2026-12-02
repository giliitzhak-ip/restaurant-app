import { expect, test } from "@playwright/test";
import crypto from "node:crypto";
import { adminLogin, apiCheckout, orderBySession, sendWebhook, setStock, sql, stockOf, variantId } from "./helpers";

const success = (session: string, amount: number, id = "evt_" + crypto.randomUUID()) => ({
  id,
  type: "payment.succeeded",
  session_id: session,
  transaction_id: "tx_" + crypto.randomUUID(),
  amount_agorot: amount,
});

test("אירוע תשלום כפול לא מוריד מלאי פעמיים ולא יוצר מסמך כפול", async ({ request }) => {
  const sku = "HDD-1TB";
  const before = await stockOf(sku);
  const { res, session } = await apiCheckout(request, [{ variantId: await variantId(sku), qty: 2 }]);
  expect(res.status()).toBe(200);
  const order = await orderBySession(session!);
  const ev = success(session!, order.total_agorot);
  // אותו אירוע 3 פעמים במקביל + אירוע הצלחה נוסף עם מזהה אחר לאותו תשלום
  const results = await Promise.all([sendWebhook(request, ev), sendWebhook(request, ev), sendWebhook(request, ev), sendWebhook(request, success(session!, order.total_agorot))]);
  for (const r of results) expect(r.status()).toBe(200);
  const kinds = (await Promise.all(results.map((r) => r.json()))).map((b) => b.result).sort();
  expect(kinds.filter((k) => k === "marked_paid")).toHaveLength(1);

  const after = await stockOf(sku);
  expect(after.stock).toBe(before.stock - 2);
  expect(after.reserved).toBe(before.reserved);
  const o = await orderBySession(session!);
  expect(o.payment_status).toBe("paid");
  expect(o.invoice_status).toBe("issued");
  expect(o.invoice_attempts).toBe(1);
  expect(await sql(`SELECT 1 FROM email_log WHERE order_id = $1 AND kind = 'confirmation'`, [o.id])).toHaveLength(1);
  expect(await sql(`SELECT 1 FROM stock_movements WHERE order_id = $1`, [o.id])).toHaveLength(1);
});

test("webhook עם חתימה שגויה נדחה ולא משנה את ההזמנה", async ({ request }) => {
  const { session } = await apiCheckout(request, [{ variantId: await variantId("MESH-10"), qty: 1 }]);
  const res = await request.post("/api/webhooks/payments/demo", {
    data: JSON.stringify(success(session!, 1)),
    headers: { "Content-Type": "application/json", "X-Demo-Signature": "00".repeat(32) },
  });
  expect(res.status()).toBe(400);
  expect((await orderBySession(session!)).status).toBe("pending_payment");
});

test("אזילת מלאי: שתי קניות על היחידה האחרונה", async ({ request }) => {
  await setStock("CAM-PTZ425", 1);
  const id = await variantId("CAM-PTZ425");
  const first = await apiCheckout(request, [{ variantId: id, qty: 1 }]);
  expect(first.res.status()).toBe(200);
  const second = await apiCheckout(request, [{ variantId: id, qty: 1 }]);
  expect(second.res.status()).toBe(409);
  expect(second.body.code).toBe("OUT_OF_STOCK");
  // כמות גדולה מהמלאי
  const big = await apiCheckout(request, [{ variantId: await variantId("HDD-4TB"), qty: 50 }]);
  expect(big.res.status()).toBe(409);
  // כשל בתשלום הראשון משחרר את היחידה
  await sendWebhook(request, { id: "evt_" + crypto.randomUUID(), type: "payment.failed", session_id: first.session });
  expect((await stockOf("CAM-PTZ425")).reserved).toBe(0);
  const third = await apiCheckout(request, [{ variantId: id, qty: 1 }]);
  expect(third.res.status()).toBe(200);
});

test("ערכה לא נמכרת כשרכיב אזל", async ({ request }) => {
  const { res, body } = await apiCheckout(request, [{ variantId: await variantId("KIT-ADD1-30"), qty: 1 }]); // כבל 30 מ' אזל
  expect(res.status()).toBe(409);
  expect(body.code).toBe("OUT_OF_STOCK");
});

test("מחירים מחושבים בשרת ולחיצה כפולה לא יוצרת הזמנה כפולה", async ({ request }) => {
  const key = crypto.randomUUID();
  const vid = await variantId("SEAL-090");
  const body = { ...(await import("./helpers")).checkoutBody([{ variantId: vid, qty: 1 }], key), total: 1, price: 1 };
  const [a, b] = await Promise.all([request.post("/api/checkout", { data: body }), request.post("/api/checkout", { data: body })]);
  expect(a.status()).toBe(200);
  expect(b.status()).toBe(200);
  const orders = await sql<{ total_agorot: number }>(`SELECT total_agorot FROM orders WHERE checkout_key = $1`, [key]);
  expect(orders).toHaveLength(1);
  expect(orders[0].total_agorot).toBe(3900 + 3900);
});

test("שריון שפג משתחרר; תשלום מאוחר מאושר רק אם יש מלאי", async ({ request }) => {
  const sku = "SEAL-100";
  const before = await stockOf(sku);
  const { session } = await apiCheckout(request, [{ variantId: await variantId(sku), qty: 1 }]);
  await sql(`UPDATE orders SET reservation_expires_at = now() - interval '1 minute' WHERE payment_session_id = $1`, [session]);
  const cron = await request.post("/api/cron/expire-reservations", { headers: { Authorization: "Bearer e2e-cron" } });
  expect((await cron.json()).released).toBeGreaterThanOrEqual(1);
  expect((await orderBySession(session!)).status).toBe("expired");
  expect(await stockOf(sku)).toEqual(before);
  expect((await request.post("/api/cron/expire-reservations")).status()).toBe(401);

  const o = await orderBySession(session!);
  await sendWebhook(request, success(session!, o.total_agorot));
  expect((await orderBySession(session!)).payment_status).toBe("paid");
  expect((await stockOf(sku)).stock).toBe(before.stock - 1);
});

test("כשל בהפקת מסמך מוצג למנהל, ניסיון חוזר מצליח וסטטוס התשלום נשמר", async ({ page, request }) => {
  await sql(`INSERT INTO app_settings(key, value) VALUES ('demo_fail_invoice', 'true') ON CONFLICT (key) DO UPDATE SET value = 'true'`);
  const { session } = await apiCheckout(request, [{ variantId: await variantId("FILL-150"), qty: 1 }]);
  const o = await orderBySession(session!);
  await sendWebhook(request, success(session!, o.total_agorot));
  const failed = await orderBySession(session!);
  expect(failed.payment_status).toBe("paid");
  expect(failed.invoice_status).toBe("failed");
  await sql(`UPDATE app_settings SET value = 'false' WHERE key = 'demo_fail_invoice'`);

  await adminLogin(page);
  await expect(page.getByTestId("attention-list")).toContainText(failed.order_number);
  await page.goto(`/admin/orders/${failed.id}`);
  await page.getByRole("button", { name: "ניסיון חוזר להפקת מסמך" }).click();
  await expect(page.getByTestId("invoice-status")).toContainText(`DEMO-INV-${failed.order_number}`);
  expect((await orderBySession(session!)).payment_status).toBe("paid");
});

test("ביטול אחרי תשלום מחזיר מלאי והחזר כספי מעדכן סטטוס", async ({ page, request }) => {
  const sku = "MESH-15";
  const before = await stockOf(sku);
  const { session } = await apiCheckout(request, [{ variantId: await variantId(sku), qty: 2 }]);
  const o = await orderBySession(session!);
  await sendWebhook(request, success(session!, o.total_agorot));
  expect((await stockOf(sku)).stock).toBe(before.stock - 2);
  await adminLogin(page);
  await page.goto(`/admin/orders/${o.id}`);
  await page.getByLabel("סיבת ביטול").fill("בקשת לקוח");
  await page.getByRole("button", { name: /ביטול הזמנה/ }).click();
  await expect(page.getByTestId("flash-ok")).toBeVisible();
  expect((await stockOf(sku)).stock).toBe(before.stock);
  await page.getByRole("button", { name: "ביצוע החזר כספי" }).click();
  await expect(page.getByText(/בוצע החזר כספי של/)).toBeVisible();
  const final = await orderBySession(session!);
  expect(final.status).toBe("cancelled");
  expect(final.payment_status).toBe("refunded");
});

test("מוצר מפוקח לא מתפרסם בלי פרטי רישום", async ({ page }) => {
  await adminLogin(page);
  const [p] = await sql<{ id: number }>(`SELECT id FROM products WHERE slug = 'pesticide-placeholder'`);
  await page.goto(`/admin/products/${p.id}`);
  await page.getByLabel("סטטוס").selectOption("active");
  await page.getByRole("button", { name: "שמירת מוצר" }).click();
  await expect(page.getByTestId("flash-error")).toContainText("מוצר מפוקח");
  const [after] = await sql<{ status: string }>(`SELECT status FROM products WHERE id = $1`, [p.id]);
  expect(after.status).toBe("draft");
  // גם ברמת מסד הנתונים
  await expect(sql(`UPDATE products SET status = 'active' WHERE id = $1`, [p.id])).rejects.toThrow(/REGULATED_PRODUCT_INCOMPLETE/);
});

test("פאנל הניהול חסום ללא התחברות", async ({ page, request }) => {
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login/);
  const res = await request.get("/admin/products", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
});
