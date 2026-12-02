import "server-only";
import type { PaymentProvider } from "./types";

/**
 * תבנית לספק סליקה ישראלי (למשל Cardcom, Tranzila, PayPlus, Grow/Meshulam, Hyp).
 * עד שהמתאם ימומש לפי התיעוד הרשמי של הספק ויוזנו פרטי הגישה — isConfigured() מחזיר false
 * והאתר חוסם רכישה בתשלום.
 *
 * מימוש נדרש:
 *  1. createSession — קריאה ל-API של הספק ליצירת דף תשלום מאובטח (Hosted Payment Page) עם
 *     סכום, מזהה הזמנה, כתובות חזרה וכתובת webhook. להחזיר את מזהה הסשן ואת כתובת הדף.
 *  2. parseWebhook — אימות חתימה/IPN לפי הספק, ואם הספק לא חותם — אימות חוזר מול API הספק
 *     (שאילתת סטטוס עסקה) לפני שמאשרים תשלום. להחזיר מזהה אירוע ייחודי.
 *  3. refund — זיכוי לפי מזהה עסקה.
 */
export function notConnectedProvider(id: string, displayName: string): PaymentProvider {
  return {
    id,
    displayName,
    isDemo: false,
    isConfigured: () => false,
    async createSession() {
      throw new Error(`ספק הסליקה ${displayName} טרם חובר`);
    },
    async parseWebhook() {
      throw new Error(`ספק הסליקה ${displayName} טרם חובר`);
    },
  };
}
