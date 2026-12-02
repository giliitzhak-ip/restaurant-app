import "server-only";
import crypto from "node:crypto";
import { appUrl } from "../config";
import { getSetting } from "../settings";

export type ShipmentInput = {
  orderId: string;
  orderNumber: string;
  idempotencyKey: string;
  recipient: { name: string; phone: string; email: string; city: string; street: string; house: string; apartment: string; zip: string; notes: string };
  method: "courier" | "pickup_point";
  parcels: number;
  weightGrams: number;
};

export type ShipmentResult = { carrier: string; trackingNumber: string; trackingUrl: string | null; labelUrl: string | null };

export interface ShippingProvider {
  id: string;
  displayName: string;
  isDemo: boolean;
  /** האם הספק מפיק תוויות אוטומטית (ידני = לא) */
  automated: boolean;
  isConfigured(): boolean;
  createShipment(input: ShipmentInput): Promise<ShipmentResult>;
}

/** ניהול ידני: המנהל מזין חברת שילוח ומספר מעקב בעצמו */
const manualProvider: ShippingProvider = {
  id: "manual",
  displayName: "משלוח ידני",
  isDemo: false,
  automated: false,
  isConfigured: () => true,
  async createShipment() {
    throw new Error("במצב ידני יש להזין מספר מעקב בטופס");
  },
};

const demoProvider: ShippingProvider = {
  id: "demo",
  displayName: "שליחויות הדגמה",
  isDemo: true,
  automated: true,
  isConfigured: () => true,
  async createShipment(input) {
    if (await getSetting("demo_fail_shipment", false)) {
      throw new Error("כשל מדומה ביצירת משלוח (הופעל בהגדרות ההדגמה)");
    }
    // מספר מעקב דטרמיניסטי לפי מפתח אידמפוטנטיות — ניסיון חוזר לא ייצור משלוח שני
    const digits = parseInt(crypto.createHash("sha256").update(input.idempotencyKey).digest("hex").slice(0, 10), 16)
      .toString()
      .padStart(10, "0")
      .slice(0, 10);
    const trackingNumber = `DEMO${digits}`;
    return {
      carrier: "שליחויות הדגמה",
      trackingNumber,
      trackingUrl: null, // ספק אמיתי מחזיר כאן קישור מעקב משלו
      labelUrl: `${appUrl()}/admin/orders/${input.orderId}/label`,
    };
  },
};

/** תבנית לחברת שליחויות (למשל HFD, צ'יטה, באלדר, דואר ישראל, Lionwheel) */
function notConnected(id: string, name: string): ShippingProvider {
  return {
    id,
    displayName: name,
    isDemo: false,
    automated: true,
    isConfigured: () => false,
    async createShipment() {
      throw new Error(`חברת השליחויות ${name} טרם חוברה`);
    },
  };
}

const KNOWN: Record<string, string> = { hfd: "HFD", cheetah: "צ'יטה", baldar: "באלדר", israelpost: "דואר ישראל", lionwheel: "Lionwheel" };

export function getShippingProvider(id = process.env.SHIPPING_PROVIDER || "manual"): ShippingProvider {
  if (id === "manual") return manualProvider;
  if (id === "demo") return demoProvider;
  return notConnected(id, KNOWN[id] ?? id);
}
