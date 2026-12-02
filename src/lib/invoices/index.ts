import "server-only";
import { getSetting } from "../settings";

export type InvoiceInput = {
  idempotencyKey: string; // מזהה ההזמנה — ספקים תומכים במזהה חיצוני למניעת מסמך כפול
  orderNumber: string;
  customer: { name: string; email: string; phone: string; businessName: string; businessId: string };
  items: { sku: string; description: string; qty: number; unitPriceAgorot: number }[];
  shippingAgorot: number;
  totalAgorot: number;
  paymentTransactionId: string | null;
};

export interface InvoiceProvider {
  id: string;
  displayName: string;
  isDemo: boolean;
  isConfigured(): boolean;
  /** הפקת חשבונית מס/קבלה. חייב להיות אידמפוטנטי לפי idempotencyKey. */
  createDocument(input: InvoiceInput): Promise<{ number: string; url: string | null }>;
}

const demoInvoiceProvider: InvoiceProvider = {
  id: "demo",
  displayName: "מסמכי הדגמה",
  isDemo: true,
  isConfigured: () => true,
  async createDocument(input) {
    if (await getSetting("demo_fail_invoice", false)) {
      throw new Error("כשל מדומה בהפקת מסמך (הופעל בהגדרות ההדגמה)");
    }
    return { number: `DEMO-INV-${input.orderNumber}`, url: null };
  },
};

/** תבנית לחיבור מערכת מסמכים (למשל Morning/חשבונית ירוקה, iCount, EZcount, Rivhit) */
function notConnected(id: string, name: string): InvoiceProvider {
  return {
    id,
    displayName: name,
    isDemo: false,
    isConfigured: () => false,
    async createDocument() {
      throw new Error(`מערכת המסמכים ${name} טרם חוברה`);
    },
  };
}

const KNOWN: Record<string, string> = { morning: "Morning (חשבונית ירוקה)", icount: "iCount", ezcount: "EZcount", rivhit: "רווחית" };

export function getInvoiceProvider(id = process.env.INVOICE_PROVIDER || "demo"): InvoiceProvider {
  if (id === "demo") return demoInvoiceProvider;
  return notConnected(id, KNOWN[id] ?? id);
}
