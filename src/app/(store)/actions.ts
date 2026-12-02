"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { query, queryOne } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

export type FormState = { ok: boolean; message: string; errors?: Record<string, string> } | null;

async function clientKey(prefix: string) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  return `${prefix}:${ip}`;
}

const phoneRe = /^0\d{1,2}-?\d{7}$/;

function fieldErrors(err: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[String(i.path[0])] ??= i.message;
  return out;
}

const inquirySchema = z
  .object({
    name: z.string().trim().min(2, "נא להזין שם"),
    phone: z.string().trim().optional().default(""),
    email: z.string().trim().optional().default(""),
    nvr_brand: z.string().trim().min(1, "נא לבחור או להזין יצרן מקליט").max(100),
    nvr_model: z.string().trim().min(2, "נא להזין דגם מקליט").max(100),
    camera_model: z.string().trim().min(2, "נא להזין דגם מצלמה").max(100),
    product_id: z.coerce.number().int().positive().optional().catch(undefined),
    message: z.string().trim().max(2000).optional().default(""),
  })
  .refine((d) => phoneRe.test(d.phone.replace(/\s/g, "")) || z.email().safeParse(d.email).success, {
    message: "נא להזין טלפון או דוא״ל תקינים לחזרה",
    path: ["phone"],
  });

export async function submitCompatInquiry(_: FormState, form: FormData): Promise<FormState> {
  if (!rateLimit(await clientKey("inq"), 5, 10 * 60_000)) return { ok: false, message: "נשלחו פניות רבות. נסו שוב מאוחר יותר." };
  const parsed = inquirySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "נא לתקן את השדות המסומנים", errors: fieldErrors(parsed.error) };
  const d = parsed.data;
  await query(
    `INSERT INTO compat_inquiries(name, phone, email, nvr_brand, nvr_model, camera_model, product_id, message) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [d.name, d.phone, d.email, d.nvr_brand, d.nvr_model, d.camera_model, d.product_id ?? null, d.message],
  );
  return { ok: true, message: "הבירור נשלח. נבדוק את התאימות ונחזור אליכם." };
}

const serviceSchema = z
  .object({
    type: z.enum(["question", "cancel", "return", "warranty"], { message: "נא לבחור נושא" }),
    order_number: z.string().trim().max(30).optional().default(""),
    name: z.string().trim().min(2, "נא להזין שם"),
    email: z.string().trim().optional().default(""),
    phone: z.string().trim().optional().default(""),
    message: z.string().trim().min(5, "נא לפרט את הפנייה").max(3000),
  })
  .refine((d) => phoneRe.test(d.phone.replace(/\s/g, "")) || z.email().safeParse(d.email).success, {
    message: "נא להזין טלפון או דוא״ל תקינים לחזרה",
    path: ["phone"],
  })
  .refine((d) => d.type === "question" || d.order_number.length > 0, { message: "לביטול/החזרה יש להזין מספר הזמנה", path: ["order_number"] });

export async function submitServiceRequest(_: FormState, form: FormData): Promise<FormState> {
  if (!rateLimit(await clientKey("svc"), 5, 10 * 60_000)) return { ok: false, message: "נשלחו פניות רבות. נסו שוב מאוחר יותר." };
  const parsed = serviceSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "נא לתקן את השדות המסומנים", errors: fieldErrors(parsed.error) };
  const d = parsed.data;
  const orderNumber = d.order_number.toUpperCase().replace(/\s/g, "");
  // קישור להזמנה רק כשהפרטים תואמים (מונע ניחוש מספרי הזמנה)
  const order = orderNumber
    ? await queryOne<{ id: string }>(
        `SELECT id FROM orders WHERE order_number = $1 AND (lower(customer_email) = lower($2) OR regexp_replace(customer_phone,'\\D','','g') = regexp_replace($3,'\\D','','g'))`,
        [orderNumber, d.email, d.phone],
      )
    : null;
  await query(
    `INSERT INTO service_requests(type, order_number, order_id, name, email, phone, message) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [d.type, orderNumber, order?.id ?? null, d.name, d.email, d.phone, d.message],
  );
  if (order && (d.type === "cancel" || d.type === "return")) {
    await query(
      `INSERT INTO order_events(order_id, type, message, actor, visible_to_customer) VALUES ($1,'service_request',$2,'customer',true)`,
      [order.id, d.type === "cancel" ? "התקבלה בקשת ביטול — נטפל בה בהקדם" : "התקבלה בקשת החזרה — נחזור אליכם לתיאום"],
    );
    await query(`UPDATE orders SET needs_attention = true, attention_reason = $2, updated_at = now() WHERE id = $1`, [
      order.id,
      d.type === "cancel" ? "הלקוח ביקש לבטל את ההזמנה" : "הלקוח ביקש להחזיר מוצר",
    ]);
  }
  return {
    ok: true,
    message:
      d.type === "cancel" || d.type === "return"
        ? "הבקשה התקבלה. נחזור אליכם תוך יום עסקים אחד עם המשך הטיפול. שימו לב: ביטול נכנס לתוקף עם אישורנו בהתאם למדיניות הביטולים."
        : "הפנייה התקבלה. נחזור אליכם בהקדם.",
  };
}

export async function trackOrder(_: FormState, form: FormData): Promise<FormState> {
  if (!rateLimit(await clientKey("trk"), 10, 10 * 60_000)) return { ok: false, message: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." };
  const orderNumber = String(form.get("order_number") || "").toUpperCase().replace(/\s/g, "");
  const contact = String(form.get("contact") || "").trim();
  if (!orderNumber || !contact) return { ok: false, message: "נא להזין מספר הזמנה ודוא״ל או טלפון" };
  const o = await queryOne<{ public_token: string }>(
    `SELECT public_token FROM orders WHERE order_number = $1
       AND (lower(customer_email) = lower($2) OR (length(regexp_replace($2,'\\D','','g')) >= 9 AND regexp_replace(customer_phone,'\\D','','g') = regexp_replace($2,'\\D','','g')))`,
    [orderNumber, contact],
  );
  if (!o) return { ok: false, message: "לא נמצאה הזמנה עם הפרטים שהוזנו" };
  redirect(`/order/${o.public_token}`);
}
