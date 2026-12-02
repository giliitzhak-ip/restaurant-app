"use server";

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { login, logout, requireAdmin } from "@/lib/auth";
import { query, queryOne, tx } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { setSetting } from "@/lib/settings";
import { retryEmail } from "@/lib/email";
import {
  advanceStatus,
  cancelOrder,
  createShipment,
  issueInvoice,
  logEvent,
  markReturned,
  markReturnRequested,
  refundOrder,
  sendOrderEmail,
  setManualTracking,
} from "@/lib/orders";
import { headers } from "next/headers";

const back = (url: string, msg?: { ok?: string; err?: string }): never => {
  const u = new URL(url, "http://x");
  u.searchParams.delete("ok");
  u.searchParams.delete("err");
  if (msg?.ok) u.searchParams.set("ok", msg.ok);
  if (msg?.err) u.searchParams.set("err", msg.err);
  redirect(u.pathname + u.search);
};

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const shekelsToAgorot = (v: string) => {
  const n = Number(v.replace(/[,₪\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

// ───────────── כניסה ─────────────

export type LoginState = { error?: string } | null;

export async function loginAction(_: LoginState, form: FormData): Promise<LoginState> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimit(`login:${ip}`, 10, 15 * 60_000)) return { error: "יותר מדי ניסיונות. נסו שוב בעוד רבע שעה." };
  const r = await login(str(form, "email"), String(form.get("password") ?? ""));
  if (!r.ok) return { error: r.error };
  redirect("/admin");
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

// ───────────── הזמנות ─────────────

export async function orderAction(form: FormData) {
  const admin = await requireAdmin();
  const id = str(form, "order_id");
  const op = str(form, "op");
  const returnTo = str(form, "return_to") || `/admin/orders/${id}`;
  const actor = admin.email;
  let r: { ok: boolean; error?: string } = { ok: true };
  switch (op) {
    case "advance":
      r = await advanceStatus(id, str(form, "to"), actor);
      break;
    case "retry_invoice":
      r = await issueInvoice(id, actor);
      if (!r.ok && !r.error) r = { ok: false, error: "לא ניתן להפיק מסמך כעת (כבר הופק או שההזמנה לא שולמה)" };
      break;
    case "create_shipment":
      r = await createShipment(id, actor);
      break;
    case "manual_tracking": {
      const carrier = str(form, "carrier");
      const num = str(form, "tracking_number");
      const url = str(form, "tracking_url");
      if (!carrier || !num) {
        r = { ok: false, error: "יש להזין חברת שילוח ומספר מעקב" };
        break;
      }
      if (url && !/^https:\/\/[^\s]+$/.test(url)) {
        r = { ok: false, error: "קישור מעקב חייב להתחיל ב-https://" };
        break;
      }
      r = await setManualTracking(id, carrier, num, url || null, actor);
      break;
    }
    case "cancel":
      r = await cancelOrder(id, str(form, "reason"), actor);
      break;
    case "return_requested":
      r = await markReturnRequested(id, actor);
      break;
    case "returned":
      r = await markReturned(id, form.get("restock") === "on", actor);
      break;
    case "refund": {
      const amount = shekelsToAgorot(str(form, "amount"));
      if (!Number.isFinite(amount) || amount <= 0) {
        r = { ok: false, error: "סכום החזר לא תקין" };
        break;
      }
      r = await refundOrder(id, amount, str(form, "reason"), actor);
      break;
    }
    case "resend_confirmation":
      await sendOrderEmail(id, "confirmation", `manual-${Date.now()}`);
      break;
    case "resolve_attention":
      await query(`UPDATE orders SET needs_attention = false, attention_reason = NULL, updated_at = now() WHERE id = $1`, [id]);
      await logEvent(null, id, "attention_resolved", "סומן כטופל", actor);
      break;
    case "notes":
      await query(`UPDATE orders SET internal_notes = $2, updated_at = now() WHERE id = $1`, [id, str(form, "notes").slice(0, 5000)]);
      break;
    default:
      r = { ok: false, error: "פעולה לא מוכרת" };
  }
  revalidatePath("/admin", "layout");
  back(returnTo, r.ok ? { ok: "הפעולה בוצעה" } : { err: r.error ?? "הפעולה נכשלה" });
}

export async function retryEmailAction(form: FormData) {
  await requireAdmin();
  await retryEmail(Number(form.get("id")));
  back("/admin/emails", { ok: "נוסתה שליחה חוזרת" });
}

// ───────────── מוצרים ─────────────

const productSchema = z.object({
  name: z.string().trim().min(2, "שם קצר מדי"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "כתובת (slug) באותיות אנגליות קטנות, ספרות ומקפים בלבד"),
  category_id: z.coerce.number().int().positive("יש לבחור קטגוריה"),
  kind: z.enum(["simple", "kit"]),
  brand: z.string().trim().max(100),
  model: z.string().trim().max(100),
  short_description: z.string().trim().max(300),
  description: z.string().trim().max(5000),
  includes: z.string(),
  specs: z.string(),
  warranty: z.string().trim().max(300),
  images: z.string(),
  variant_label: z.string().trim().max(50),
  status: z.enum(["draft", "active", "archived"]),
});

function parseLines(s: string) {
  return s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

async function saveUpload(file: File) {
  const allowed: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
  const ext = allowed[file.type];
  if (!ext) throw new Error("ניתן להעלות PNG, JPG או WEBP בלבד");
  if (file.size > 5 * 1024 * 1024) throw new Error("גודל קובץ מקסימלי 5MB");
  const buf = Buffer.from(await file.arrayBuffer());
  // בדיקת חתימת קובץ בסיסית
  const sig = buf.subarray(0, 4).toString("hex");
  const okSig = (ext === "png" && sig === "89504e47") || (ext === "jpg" && sig.startsWith("ffd8")) || (ext === "webp" && buf.subarray(8, 12).toString() === "WEBP");
  if (!okSig) throw new Error("קובץ התמונה אינו תקין");
  const dir = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "uploads");
  await fs.mkdir(dir, { recursive: true });
  const name = `${crypto.randomBytes(12).toString("hex")}.${ext}`;
  await fs.writeFile(path.join(/*turbopackIgnore: true*/ dir, name), buf);
  return `/uploads/${name}`;
}

function dbError(e: unknown) {
  const err = e as { message?: string; code?: string; constraint?: string; hint?: string };
  if (err.message?.includes("REGULATED_PRODUCT_INCOMPLETE")) return "לא ניתן לפרסם מוצר מפוקח: יש להזין מספר רישום, תוקף עתידי, קישור לתווית, ולסמן אישור לקהל הרחב ובדיקת אחסון ומשלוח.";
  if (err.code === "23505") return "ערך כפול — הכתובת (slug) או המק״ט כבר קיימים";
  if (err.code === "23514") return "ערך לא תקין (למשל מלאי קטן מהכמות השמורה להזמנות פתוחות)";
  return err.message ?? "שגיאה";
}

export async function saveProduct(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const target = id ? `/admin/products/${id}` : "/admin/products/new";
  const parsed = productSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back(target, { err: parsed.error!.issues[0].message });
  const d = parsed.data!;
  const specs = parseLines(d.specs).map((l) => {
    const i = l.indexOf(":");
    return i > 0 ? { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() } : { label: l, value: "" };
  });
  let images = parseLines(d.images).filter((u) => /^(\/|https:\/\/)/.test(u));
  const upload = form.get("upload");
  try {
    if (upload instanceof File && upload.size > 0) images = [...images, await saveUpload(upload)];
  } catch (e) {
    back(target, { err: (e as Error).message });
  }
  const features = form.getAll("compat_features").map(String).filter((f) => ["live_record", "motion", "analytics", "ptz"].includes(f));
  const regExpiry = str(form, "reg_expiry");
  const params = [
    d.name, d.slug, d.category_id, d.kind, d.brand || null, d.model || null, d.short_description, d.description,
    parseLines(d.includes), JSON.stringify(specs), d.warranty, images, d.variant_label || null, d.status,
    form.get("is_demo") === "on", form.get("featured") === "on", form.get("is_camera") === "on", features,
    str(form, "reg_number") || null, /^\d{4}-\d{2}-\d{2}$/.test(regExpiry) ? regExpiry : null, str(form, "reg_label_url") || null,
    form.get("reg_public_use_approved") === "on", form.get("reg_storage_shipping_ok") === "on", str(form, "reg_notes") || null,
  ];
  let newId = id;
  try {
    if (id) {
      await query(
        `UPDATE products SET name=$1, slug=$2, category_id=$3, kind=$4, brand=$5, model=$6, short_description=$7, description=$8,
           includes=$9, specs=$10, warranty=$11, images=$12, variant_label=$13, status=$14, is_demo=$15, featured=$16, is_camera=$17,
           compat_features=$18, reg_number=$19, reg_expiry=$20, reg_label_url=$21, reg_public_use_approved=$22, reg_storage_shipping_ok=$23,
           reg_notes=$24, updated_at=now() WHERE id=$25`,
        [...params, Number(id)],
      );
    } else {
      const r = await queryOne<{ id: number }>(
        `INSERT INTO products(name, slug, category_id, kind, brand, model, short_description, description, includes, specs, warranty, images,
           variant_label, status, is_demo, featured, is_camera, compat_features, reg_number, reg_expiry, reg_label_url, reg_public_use_approved,
           reg_storage_shipping_ok, reg_notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24) RETURNING id`,
        params,
      );
      newId = String(r!.id);
    }
  } catch (e) {
    back(target, { err: dbError(e) });
  }
  revalidatePath("/", "layout");
  back(`/admin/products/${newId}`, { ok: "המוצר נשמר" });
}

export async function saveVariant(form: FormData) {
  const admin = await requireAdmin();
  const productId = Number(form.get("product_id"));
  const id = str(form, "id");
  const target = `/admin/products/${productId}#variants`;
  const price = shekelsToAgorot(str(form, "price"));
  const compare = str(form, "compare_at") ? shekelsToAgorot(str(form, "compare_at")) : null;
  const stock = Number(str(form, "stock") || 0);
  const sku = str(form, "sku").toUpperCase();
  if (!sku || !/^[A-Z0-9._-]+$/.test(sku)) back(target, { err: "מק״ט חייב להכיל אותיות באנגלית, ספרות, נקודה, מקף או קו תחתון" });
  if (!Number.isFinite(price)) back(target, { err: "מחיר לא תקין" });
  if (!Number.isInteger(stock) || stock < 0) back(target, { err: "מלאי חייב להיות מספר שלם אי-שלילי" });
  try {
    await tx(async (c) => {
      const vals = [str(form, "name"), price, compare, str(form, "shelf_location"), Number(str(form, "weight_grams") || 0) || 0, form.get("active") === "on", Number(str(form, "sort_order") || 0) || 0, sku];
      if (id) {
        const cur = await c.query<{ stock: number }>(`SELECT stock FROM variants WHERE id = $1 AND product_id = $2 FOR UPDATE`, [Number(id), productId]);
        if (!cur.rowCount) throw new Error("וריאנט לא נמצא");
        await c.query(
          `UPDATE variants SET name=$1, price_agorot=$2, compare_at_agorot=$3, shelf_location=$4, weight_grams=$5, active=$6, sort_order=$7, sku=$8, stock=$9 WHERE id=$10`,
          [...vals, stock, Number(id)],
        );
        const delta = stock - cur.rows[0].stock;
        if (delta) await c.query(`INSERT INTO stock_movements(variant_id, delta, reason, actor, note) VALUES ($1,$2,'adjust',$3,$4)`, [Number(id), delta, admin.email, str(form, "stock_note")]);
      } else {
        const r = await c.query<{ id: number }>(
          `INSERT INTO variants(name, price_agorot, compare_at_agorot, shelf_location, weight_grams, active, sort_order, sku, stock, product_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
          [...vals, stock, productId],
        );
        if (stock) await c.query(`INSERT INTO stock_movements(variant_id, delta, reason, actor) VALUES ($1,$2,'restock',$3)`, [r.rows[0].id, stock, admin.email]);
      }
    });
  } catch (e) {
    back(target, { err: dbError(e) });
  }
  revalidatePath("/", "layout");
  back(target, { ok: "הווריאנט נשמר" });
}

export async function kitComponentAction(form: FormData) {
  await requireAdmin();
  const productId = Number(form.get("product_id"));
  const kitVariant = Number(form.get("kit_variant_id"));
  const comp = Number(form.get("component_variant_id"));
  const target = `/admin/products/${productId}#kit`;
  const owner = await queryOne(`SELECT 1 FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = $1 AND p.id = $2 AND p.kind = 'kit'`, [kitVariant, productId]);
  if (!owner) back(target, { err: "וריאנט ערכה לא תקין" });
  if (str(form, "op") === "remove") {
    await query(`DELETE FROM kit_components WHERE kit_variant_id = $1 AND component_variant_id = $2`, [kitVariant, comp]);
  } else {
    const qty = Number(form.get("qty"));
    if (!Number.isInteger(qty) || qty < 1) back(target, { err: "כמות לא תקינה" });
    const isSimple = await queryOne(`SELECT 1 FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = $1 AND p.kind = 'simple'`, [comp]);
    if (!isSimple) back(target, { err: "רכיב ערכה חייב להיות מוצר רגיל (לא ערכה)" });
    await query(
      `INSERT INTO kit_components(kit_variant_id, component_variant_id, qty) VALUES ($1,$2,$3)
       ON CONFLICT (kit_variant_id, component_variant_id) DO UPDATE SET qty = EXCLUDED.qty`,
      [kitVariant, comp, qty],
    );
  }
  revalidatePath("/", "layout");
  back(target, { ok: "רכיבי הערכה עודכנו" });
}

export async function categoryAction(form: FormData) {
  await requireAdmin();
  const id = Number(form.get("id"));
  await query(`UPDATE categories SET hidden = $2 WHERE id = $1`, [id, form.get("hidden") === "on"]);
  revalidatePath("/", "layout");
  back("/admin/products", { ok: "הקטגוריה עודכנה" });
}

// ───────────── תאימות ─────────────

export async function compatAction(form: FormData) {
  await requireAdmin();
  const op = str(form, "op");
  const returnTo = str(form, "return_to") || "/admin/compatibility";
  try {
    if (op === "add_brand") {
      await query(`INSERT INTO nvr_brands(name, priority) VALUES ($1, $2)`, [str(form, "name"), Number(form.get("priority") || 100)]);
    } else if (op === "add_model") {
      await query(`INSERT INTO nvr_models(brand_id, model, notes) VALUES ($1,$2,$3)`, [Number(form.get("brand_id")), str(form, "model"), str(form, "notes")]);
    } else if (op === "delete_model") {
      await query(`DELETE FROM nvr_models WHERE id = $1`, [Number(form.get("model_id"))]);
    } else if (op === "save_results") {
      const productId = Number(form.get("product_id"));
      const modelId = Number(form.get("nvr_model_id"));
      const firmware = str(form, "firmware");
      for (const f of ["live_record", "motion", "analytics", "ptz"]) {
        const status = str(form, `status_${f}`);
        if (!status) continue;
        if (status === "untested") {
          await query(`DELETE FROM compat_results WHERE product_id=$1 AND nvr_model_id=$2 AND feature=$3`, [productId, modelId, f]);
        } else if (["compatible", "partial", "incompatible"].includes(status)) {
          await query(
            `INSERT INTO compat_results(product_id, nvr_model_id, feature, status, notes, firmware, tested_at, is_demo)
             VALUES ($1,$2,$3,$4,$5,$6,current_date,false)
             ON CONFLICT (product_id, nvr_model_id, feature) DO UPDATE SET status=EXCLUDED.status, notes=EXCLUDED.notes,
               firmware=EXCLUDED.firmware, tested_at=current_date, is_demo=false, updated_at=now()`,
            [productId, modelId, f, status, str(form, `notes_${f}`), firmware],
          );
        }
      }
    } else if (op === "clear_demo") {
      await query(`DELETE FROM compat_results WHERE is_demo`);
    } else if (op === "inquiry_status") {
      await query(`UPDATE compat_inquiries SET status = $2 WHERE id = $1`, [Number(form.get("id")), str(form, "status")]);
    }
  } catch (e) {
    back(returnTo, { err: dbError(e) });
  }
  revalidatePath("/", "layout");
  back(returnTo, { ok: "נשמר" });
}

// ───────────── פניות, תוכן והגדרות ─────────────

export async function serviceAction(form: FormData) {
  await requireAdmin();
  await query(`UPDATE service_requests SET status = $2, admin_notes = $3 WHERE id = $1`, [Number(form.get("id")), str(form, "status"), str(form, "admin_notes")]);
  back("/admin/service", { ok: "הפנייה עודכנה" });
}

export async function savePage(form: FormData) {
  const admin = await requireAdmin();
  const slug = str(form, "slug");
  await query(`UPDATE content_pages SET title=$2, body=$3, needs_review=$4, updated_at=now(), updated_by=$5 WHERE slug=$1`, [
    slug,
    str(form, "title"),
    String(form.get("body") ?? ""),
    form.get("reviewed") !== "on",
    admin.email,
  ]);
  revalidatePath("/", "layout");
  back(`/admin/pages/${slug}`, { ok: "הדף נשמר" });
}

export async function demoSettingsAction(form: FormData) {
  await requireAdmin();
  await setSetting("demo_fail_invoice", form.get("demo_fail_invoice") === "on");
  await setSetting("demo_fail_shipment", form.get("demo_fail_shipment") === "on");
  back("/admin/integrations", { ok: "הגדרות ההדגמה נשמרו" });
}
