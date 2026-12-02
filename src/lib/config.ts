import "server-only";

/**
 * מצב החנות:
 *  - demo: ספקי הדגמה פעילים ומסומנים, נתוני תאימות של הדגמה מוצגים עם סימון.
 *  - live: נתוני הדגמה לתאימות אינם מוצגים, ורכישה חסומה עד שמוגדר ספק סליקה אמיתי.
 * ברירת מחדל בטוחה: בסביבת production ללא הגדרה מפורשת — live.
 */
export type StoreMode = "demo" | "live";

function envInt(name: string, fallback: number) {
  const v = process.env[name];
  if (!v) return fallback;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function storeMode(): StoreMode {
  const m = process.env.STORE_MODE;
  if (m === "demo" || m === "live") return m;
  return process.env.NODE_ENV === "production" ? "live" : "demo";
}

export const isDemoMode = () => storeMode() === "demo";

export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export const shippingConfig = () => ({
  courierAgorot: envInt("SHIPPING_COURIER_AGOROT", 3900),
  pickupPointAgorot: envInt("SHIPPING_PICKUP_POINT_AGOROT", 2500),
  freeThresholdAgorot: envInt("FREE_SHIPPING_THRESHOLD_AGOROT", 50000),
  courierDays: process.env.SHIPPING_COURIER_DAYS || "2–4 ימי עסקים",
  pickupDays: process.env.SHIPPING_PICKUP_DAYS || "2–5 ימי עסקים",
});

export const reservationMinutes = () => envInt("RESERVATION_MINUTES", 15);

export const business = () => ({
  storeName: "מבט חכם | SMART MABAT",
  ownerName: "יצחק פרוייקטים",
  phone: process.env.BUSINESS_PHONE || "050-0000000",
  whatsapp: process.env.BUSINESS_WHATSAPP || "",
  email: process.env.BUSINESS_EMAIL || "service@example.com",
  address: process.env.BUSINESS_ADDRESS || "כתובת העסק — להשלמה",
  businessId: process.env.BUSINESS_ID || "ח.פ/ע.מ — להשלמה",
  hours: process.env.BUSINESS_HOURS || "א׳–ה׳ 09:00–17:00",
});
