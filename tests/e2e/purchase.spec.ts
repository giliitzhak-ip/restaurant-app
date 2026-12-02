import { expect, test, type Page } from "@playwright/test";
import { adminLogin, customer, sql, stockOf } from "./helpers";

async function fillCheckout(page: Page) {
  await page.getByLabel("שם מלא").fill(customer.name);
  await page.getByLabel("טלפון נייד").fill(customer.phone);
  await page.getByLabel("דוא״ל (לאישור ומעקב)").fill(customer.email);
  await page.getByLabel("עיר / יישוב").fill(customer.city);
  await page.getByLabel(/^רחוב/).fill(customer.street);
  await page.getByLabel("מס׳ בית").fill(customer.house);
  await page.getByRole("checkbox", { name: /קראתי ואני מסכים/ }).check();
}

async function buy(page: Page, slug: string, variant: string | null, qty: number) {
  await page.goto(`/product/${slug}`);
  if (variant) await page.locator("label", { hasText: variant }).first().click();
  for (let i = 1; i < qty; i++) await page.getByRole("button", { name: "הוספת כמות" }).click();
  await page.getByRole("button", { name: "הוספה לסל" }).click();
  await page.getByRole("link", { name: "מעבר לסל ולתשלום" }).click();
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await page.getByRole("link", { name: "המשך לתשלום" }).click();
  await fillCheckout(page);
  await page.getByRole("button", { name: /מעבר לתשלום מאובטח/ }).click();
  await expect(page).toHaveURL(/demo-gateway/);
}

test("רכישה מלאה: מוצר → סל → תשלום הדגמה → מלאי → ליקוט ואריזה → מעקב", async ({ page }) => {
  const before = await stockOf("CBL6-20");
  await buy(page, "cat6-outdoor-cable", "20 מ'", 2);
  await expect(page.getByTestId("gateway-amount")).toContainText("217"); // 2×89 + משלוח 39
  await page.getByRole("button", { name: "אישור תשלום (הדגמה)" }).click();
  await expect(page.getByTestId("order-confirmed")).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveCount(0);
  const orderNumber = (await page.getByTestId("order-number").textContent())!.trim();
  const orderUrl = page.url();

  const after = await stockOf("CBL6-20");
  expect(after.stock).toBe(before.stock - 2);
  expect(after.reserved).toBe(before.reserved);
  const [o] = await sql<{ invoice_status: string; id: string }>(`SELECT id, invoice_status FROM orders WHERE order_number = $1`, [orderNumber]);
  expect(o.invoice_status).toBe("issued");
  const mails = await sql(`SELECT 1 FROM email_log WHERE order_id = $1 AND kind = 'confirmation'`, [o.id]);
  expect(mails).toHaveLength(1);

  // מחסן
  await adminLogin(page);
  await page.goto("/admin/fulfillment");
  const card = () => page.getByTestId("fulfillment-order").filter({ hasText: orderNumber });
  await expect(card()).toContainText("CBL6-20");
  await expect(card()).toContainText("C-02-3");
  await expect(page.getByTestId("pick-totals")).toContainText("CBL6-20");
  await card().getByRole("button", { name: /התחלת ליקוט/ }).click();
  await card().getByRole("button", { name: /סימון כנארזה/ }).click();
  await card().getByRole("button", { name: "הפקת תווית משלוח" }).click();
  await expect(card()).toContainText("DEMO");
  await card().getByRole("button", { name: /מוכנה לאיסוף/ }).click();
  await card().getByRole("button", { name: /נמסרה לשליח/ }).click();
  await expect(card()).toHaveCount(0);

  const [done] = await sql<{ status: string; tracking_number: string }>(`SELECT status, tracking_number FROM orders WHERE order_number = $1`, [orderNumber]);
  expect(done.status).toBe("handed_to_courier");
  expect((await sql(`SELECT 1 FROM email_log WHERE order_id = $1 AND kind = 'shipped'`, [o.id])).length).toBe(1);

  await page.goto(orderUrl);
  await expect(page.getByTestId("tracking-info")).toContainText(done.tracking_number);
  await expect(page.getByTestId("order-status")).toHaveText("נמסרה לשליח");
});

test("רכישת ערכה מורידה את מלאי הרכיבים + מעקב ידני", async ({ page }) => {
  const skus = ["CAM-DM4", "CBL6-10", "JB-IP66"];
  const before = await Promise.all(skus.map(stockOf));
  await buy(page, "kit-add-one-camera", "כבל 10 מ'", 1);
  await page.getByRole("button", { name: "אישור תשלום (הדגמה)" }).click();
  await expect(page.getByTestId("order-confirmed")).toBeVisible();
  const orderNumber = (await page.getByTestId("order-number").textContent())!.trim();
  const after = await Promise.all(skus.map(stockOf));
  after.forEach((a, i) => expect(a.stock, skus[i]).toBe(before[i].stock - 1));

  await adminLogin(page);
  const [o] = await sql<{ id: string }>(`SELECT id FROM orders WHERE order_number = $1`, [orderNumber]);
  await page.goto("/admin/fulfillment");
  const card = page.getByTestId("fulfillment-order").filter({ hasText: orderNumber });
  await expect(card).toContainText("CAM-DM4"); // רכיבי ערכה ברשימת הליקוט
  await page.goto(`/admin/orders/${o.id}`);
  await page.locator("summary", { hasText: "הזנת מספר מעקב ידנית" }).click();
  await page.getByLabel("חברת שילוח").fill("שליחויות בדיקה");
  await page.getByLabel("מספר מעקב").fill("MAN-123456");
  await page.getByLabel("קישור מעקב").fill("https://example.com/track/MAN-123456");
  await page.getByRole("button", { name: "שמירת מעקב" }).click();
  await expect(page.getByTestId("admin-tracking")).toContainText("MAN-123456");
});

test("כשל תשלום משחרר את שריון המלאי", async ({ page }) => {
  const before = await stockOf("TRAP-M2");
  await buy(page, "mechanical-mouse-trap", null, 3);
  expect((await stockOf("TRAP-M2")).reserved).toBe(before.reserved + 3);
  await page.getByRole("button", { name: "דחיית תשלום (הדגמה)" }).click();
  await expect(page.getByTestId("order-failed")).toBeVisible();
  const after = await stockOf("TRAP-M2");
  expect(after).toEqual(before);
  // הסל נשמר לניסיון חוזר
  await page.goto("/cart");
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
});

test("מוצר שאזל מוצג כלא זמין", async ({ page }) => {
  await page.goto("/product/cat6-outdoor-cable");
  await page.locator("label", { hasText: "30 מ'" }).click();
  await expect(page.getByTestId("availability")).toContainText("אזל מהמלאי");
  await expect(page.getByRole("button", { name: "הוספה לסל" })).toHaveCount(0);
});

test("בורר תאימות, טרם נבדק ובירור", async ({ page }) => {
  await page.goto("/compatibility");
  await page.getByLabel("יצרן המקליט", { exact: true }).selectOption({ label: "Hikvision" });
  await page.getByLabel("דגם המקליט", { exact: true }).selectOption({ label: "DS-7604NI-K1/4P" });
  const dome = page.getByTestId("compat-camera").filter({ hasText: "מצלמת כיפה" });
  await expect(dome).toContainText("נבדק ותואם");
  await expect(dome).toContainText("תאימות חלקית");
  const turret = page.getByTestId("compat-camera").filter({ hasText: "Turret" });
  await expect(turret).toContainText("טרם נבדק");

  await page.goto("/product/turret-camera-8mp-4k");
  await page.getByLabel("יצרן המקליט", { exact: true }).selectOption({ label: "Dahua" });
  await page.getByLabel("דגם המקליט", { exact: true }).selectOption({ label: "NVR4208-8P-4KS2" });
  await expect(page.getByTestId("compat-results")).toContainText("טרם נבדק");
  await page.getByLabel(/^שם/).fill("בודק תאימות");
  await page.getByLabel("טלפון").fill("0521234567");
  await page.getByRole("button", { name: "שליחת בירור תאימות" }).click();
  await expect(page.getByText("הבירור נשלח")).toBeVisible();
});

test("שירות לקוחות: בקשת ביטול ומדיניות בטיוטה", async ({ page }) => {
  await page.goto("/service?type=cancel");
  await page.getByLabel("מספר הזמנה").fill("SM-10001");
  await page.getByLabel("שם מלא").fill(customer.name);
  await page.getByLabel("טלפון").fill(customer.phone);
  await page.getByLabel("פירוט").fill("ברצוני לבטל את ההזמנה");
  await page.getByRole("button", { name: "שליחת הפנייה" }).click();
  await expect(page.getByTestId("service-success")).toBeVisible();
  await page.goto("/policies/returns");
  await expect(page.getByTestId("policy-draft")).toBeVisible();
  await page.goto("/category/pesticides");
  await expect(page.getByRole("heading", { name: "הדף לא נמצא" })).toBeVisible();
});
