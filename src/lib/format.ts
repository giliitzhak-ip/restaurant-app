// פונקציות עזר לתצוגה — בטוחות לשימוש גם בצד הלקוח

export function formatILS(agorot: number) {
  return new Intl.NumberFormat("he-IL", {
    style: "currency",
    currency: "ILS",
    minimumFractionDigits: agorot % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(agorot / 100);
}

export function formatDate(d: string | Date | null | undefined, withTime = true) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("he-IL", {
    dateStyle: "short",
    ...(withTime ? { timeStyle: "short" } : {}),
    timeZone: "Asia/Jerusalem",
  }).format(date);
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_payment: "ממתינה לתשלום",
  payment_failed: "התשלום נכשל",
  expired: "פג תוקף התשלום",
  paid: "שולמה",
  picking: "בליקוט",
  packed: "נארזה",
  ready_for_pickup: "מוכנה לאיסוף",
  handed_to_courier: "נמסרה לשליח",
  delivered: "נמסרה ללקוח",
  cancelled: "בוטלה",
  return_requested: "התבקשה החזרה",
  returned: "הוחזרה",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "ממתין",
  paid: "שולם",
  failed: "נכשל",
  expired: "פג תוקף",
  refunded: "הוחזר במלואו",
  partially_refunded: "הוחזר חלקית",
};

export const FULFILLMENT_FLOW = [
  "paid",
  "picking",
  "packed",
  "ready_for_pickup",
  "handed_to_courier",
  "delivered",
] as const;

export const COMPAT_FEATURE_LABELS: Record<string, string> = {
  live_record: "צפייה והקלטה",
  motion: "זיהוי תנועה",
  analytics: "אנליטיקה (קו/אזור/אדם-רכב)",
  ptz: "שליטת PTZ",
};

export const COMPAT_STATUS_LABELS: Record<string, string> = {
  compatible: "נבדק ותואם",
  partial: "תאימות חלקית",
  incompatible: "נבדק ואינו תואם",
  untested: "טרם נבדק",
};

export const SHIP_METHOD_LABELS: Record<string, string> = {
  courier: "שליח עד הבית",
  pickup_point: "איסוף מנקודת חלוקה",
};
