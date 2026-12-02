import "server-only";
import { pool, query, queryOne, tx, type Tx } from "./db";
import { appUrl, isDemoMode, reservationMinutes, shippingConfig } from "./config";
import { AVAILABLE_SQL, VISIBLE_SQL } from "./catalog";
import { checkoutAvailability, getPaymentProvider } from "./payments";
import type { NormalizedPaymentEvent } from "./payments/types";
import { getInvoiceProvider } from "./invoices";
import { getShippingProvider } from "./shipping";
import { sendEmailOnce } from "./email";
import { formatILS, ORDER_STATUS_LABELS, SHIP_METHOD_LABELS } from "./format";

export class CheckoutError extends Error {
  constructor(
    public code: "OUT_OF_STOCK" | "INVALID_ITEMS" | "BLOCKED" | "PAYMENT_PROVIDER",
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export type CartLineInput = { variantId: number; qty: number };

type PricedVariant = {
  variant_id: number;
  product_id: number;
  sku: string;
  product_name: string;
  variant_name: string;
  slug: string;
  image: string | null;
  kind: "simple" | "kit";
  price_agorot: number;
  available: number;
  weight_grams: number;
};

export type QuoteLine = PricedVariant & { qty: number; line_total: number; problem: string | null };

export type Quote = {
  lines: QuoteLine[];
  subtotal: number;
  shipping: { courier: number; pickup_point: number; freeThreshold: number; courierDays: string; pickupDays: string };
  problems: string[];
};

function normalizeLines(lines: CartLineInput[]) {
  const m = new Map<number, number>();
  for (const l of lines) {
    if (!Number.isInteger(l.variantId) || !Number.isInteger(l.qty) || l.qty <= 0) continue;
    m.set(l.variantId, Math.min((m.get(l.variantId) ?? 0) + l.qty, 99));
  }
  return [...m].map(([variantId, qty]) => ({ variantId, qty }));
}

/** תמחור בצד השרת — המחירים מהדפדפן לעולם לא משמשים לחישוב */
export async function quoteCart(input: CartLineInput[], client?: Tx): Promise<Quote> {
  const lines = normalizeLines(input);
  const ids = lines.map((l) => l.variantId);
  const db = client ?? pool();
  const { rows } = ids.length
    ? await db.query<PricedVariant>(
        `SELECT v.id AS variant_id, p.id AS product_id, v.sku, p.name AS product_name, v.name AS variant_name, p.slug,
                p.images[1] AS image, p.kind, v.price_agorot, (${AVAILABLE_SQL})::int AS available, v.weight_grams
         FROM variants v JOIN products p ON p.id = v.product_id JOIN categories c ON c.id = p.category_id
         WHERE v.id = ANY($1::int[]) AND v.active AND ${VISIBLE_SQL}`,
        [ids],
      )
    : { rows: [] as PricedVariant[] };
  const byId = new Map(rows.map((r) => [r.variant_id, r]));
  const problems: string[] = [];
  const out: QuoteLine[] = [];
  for (const l of lines) {
    const v = byId.get(l.variantId);
    if (!v) {
      problems.push("מוצר שהיה בסל אינו זמין עוד והוסר");
      continue;
    }
    let problem: string | null = null;
    if (v.available <= 0) problem = "אזל מהמלאי";
    else if (v.available < l.qty) problem = `נותרו ${v.available} יחידות בלבד`;
    if (problem) problems.push(`${v.product_name}${v.variant_name ? ` (${v.variant_name})` : ""}: ${problem}`);
    out.push({ ...v, qty: l.qty, line_total: v.price_agorot * l.qty, problem });
  }
  const subtotal = out.reduce((s, l) => s + l.line_total, 0);
  const cfg = shippingConfig();
  const free = subtotal >= cfg.freeThresholdAgorot;
  return {
    lines: out,
    subtotal,
    shipping: {
      courier: free ? 0 : cfg.courierAgorot,
      pickup_point: free ? 0 : cfg.pickupPointAgorot,
      freeThreshold: cfg.freeThresholdAgorot,
      courierDays: cfg.courierDays,
      pickupDays: cfg.pickupDays,
    },
    problems,
  };
}

/** פירוק שורות הזמנה לדרישות מלאי פיזיות (ערכה → רכיביה) */
async function physicalRequirements(client: Tx, lines: { variantId: number; qty: number; kind: string }[]) {
  const req = new Map<number, number>();
  const kitIds = lines.filter((l) => l.kind === "kit").map((l) => l.variantId);
  const comps = kitIds.length
    ? (
        await client.query<{ kit_variant_id: number; component_variant_id: number; qty: number }>(
          `SELECT kit_variant_id, component_variant_id, qty FROM kit_components WHERE kit_variant_id = ANY($1::int[])`,
          [kitIds],
        )
      ).rows
    : [];
  for (const l of lines) {
    if (l.kind === "kit") {
      const parts = comps.filter((c) => c.kit_variant_id === l.variantId);
      if (!parts.length) throw new CheckoutError("INVALID_ITEMS", "ערכה ללא רכיבים אינה ניתנת להזמנה");
      for (const c of parts) req.set(c.component_variant_id, (req.get(c.component_variant_id) ?? 0) + c.qty * l.qty);
    } else {
      req.set(l.variantId, (req.get(l.variantId) ?? 0) + l.qty);
    }
  }
  return req;
}

/** נעילת שורות מלאי לפי סדר מזהים (מונע deadlock) ובדיקת זמינות */
async function lockAndCheck(client: Tx, req: Map<number, number>) {
  const ids = [...req.keys()].sort((a, b) => a - b);
  const { rows } = await client.query<{ id: number; sku: string; stock: number; reserved: number; active: boolean }>(
    `SELECT id, sku, stock, reserved, active FROM variants WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`,
    [ids],
  );
  const short: { sku: string; needed: number; available: number }[] = [];
  for (const r of rows) {
    const need = req.get(r.id)!;
    const avail = r.active ? r.stock - r.reserved : 0;
    if (avail < need) short.push({ sku: r.sku, needed: need, available: Math.max(avail, 0) });
  }
  if (rows.length !== ids.length) short.push({ sku: "?", needed: 1, available: 0 });
  return short;
}

export type CheckoutInput = {
  checkoutKey: string;
  items: CartLineInput[];
  customer: { name: string; email: string; phone: string };
  shipping: { method: "courier" | "pickup_point"; city: string; street: string; house: string; apartment: string; zip: string; notes: string };
  business: { name: string; id: string };
  marketingOptIn: boolean;
};

/**
 * יצירת הזמנה ממתינה לתשלום: תמחור בשרת, שריון מלאי לזמן מוגבל ויצירת דף תשלום אצל הספק.
 * אידמפוטנטי לפי checkoutKey — לחיצה כפולה מחזירה את אותה הזמנה.
 */
export async function createCheckout(input: CheckoutInput) {
  const availability = checkoutAvailability();
  if (!availability.allowed) throw new CheckoutError("BLOCKED", availability.reason);
  await releaseExpiredReservations();

  const existing = await existingCheckout(input.checkoutKey);
  if (existing) return existing;

  const provider = getPaymentProvider();
  const minutes = reservationMinutes();

  const order = await tx(async (client) => {
    // נעילה לפי מפתח האידמפוטנטיות: בקשה כפולה במקביל ממתינה לראשונה במקום ליצור הזמנה נוספת
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [input.checkoutKey]);
    const dup = await client.query(`SELECT 1 FROM orders WHERE checkout_key = $1`, [input.checkoutKey]);
    if (dup.rowCount) return null;
    const quote = await quoteCart(input.items, client);
    if (!quote.lines.length) throw new CheckoutError("INVALID_ITEMS", "הסל ריק");
    if (quote.problems.length) throw new CheckoutError("OUT_OF_STOCK", "חלק מהמוצרים אינם זמינים בכמות שביקשתם", quote.problems);

    const req = await physicalRequirements(
      client,
      quote.lines.map((l) => ({ variantId: l.variant_id, qty: l.qty, kind: l.kind })),
    );
    const short = await lockAndCheck(client, req);
    if (short.length) throw new CheckoutError("OUT_OF_STOCK", "המלאי השתנה — חלק מהמוצרים אזלו", short);

    const shippingAgorot = input.shipping.method === "courier" ? quote.shipping.courier : quote.shipping.pickup_point;
    const total = quote.subtotal + shippingAgorot;
    const { rows } = await client.query<{ id: string; order_number: string; public_token: string; reservation_expires_at: string }>(
      `INSERT INTO orders(checkout_key, customer_name, customer_email, customer_phone, ship_method, ship_city, ship_street,
         ship_house, ship_apartment, ship_zip, ship_notes, business_name, business_id, marketing_opt_in, terms_accepted_at,
         subtotal_agorot, shipping_agorot, total_agorot, payment_provider, reservation_expires_at, is_demo)
       VALUES ($1,$2,lower($3),$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,now(),$15,$16,$17,$18, now() + ($19 || ' minutes')::interval, $20)
       RETURNING id, order_number, public_token, reservation_expires_at`,
      [input.checkoutKey, input.customer.name, input.customer.email, input.customer.phone, input.shipping.method,
        input.shipping.city, input.shipping.street, input.shipping.house, input.shipping.apartment, input.shipping.zip,
        input.shipping.notes, input.business.name, input.business.id, input.marketingOptIn, quote.subtotal, shippingAgorot,
        total, provider.id, String(minutes), provider.isDemo || isDemoMode()],
    );
    const o = rows[0];
    for (const l of quote.lines) {
      await client.query(
        `INSERT INTO order_items(order_id, variant_id, product_id, sku, product_name, variant_name, is_kit, unit_price_agorot, qty, line_total_agorot)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [o.id, l.variant_id, l.product_id, l.sku, l.product_name, l.variant_name, l.kind === "kit", l.price_agorot, l.qty, l.line_total],
      );
    }
    for (const [variantId, qty] of req) {
      await client.query(`UPDATE variants SET reserved = reserved + $2 WHERE id = $1`, [variantId, qty]);
      await client.query(
        `INSERT INTO stock_reservations(order_id, variant_id, qty, expires_at) VALUES ($1,$2,$3,$4)`,
        [o.id, variantId, qty, o.reservation_expires_at],
      );
    }
    await logEvent(client, o.id, "created", `ההזמנה נוצרה. המלאי שוריין ל-${minutes} דקות עד להשלמת התשלום.`, "customer", true);
    return { ...o, total };
  });
  if (!order) {
    const again = await existingCheckout(input.checkoutKey);
    if (again) return again;
    throw new CheckoutError("PAYMENT_PROVIDER", "נסו שוב בעוד רגע.");
  }

  try {
    const session = await provider.createSession({
      orderId: order.id,
      orderNumber: order.order_number,
      amountAgorot: order.total,
      description: `הזמנה ${order.order_number} — מבט חכם`,
      customer: input.customer,
      successUrl: `${appUrl()}/order/${order.public_token}?from=payment`,
      cancelUrl: `${appUrl()}/order/${order.public_token}?from=cancel`,
      webhookUrl: `${appUrl()}/api/webhooks/payments/${provider.id}`,
    });
    await query(`UPDATE orders SET payment_session_id = $2, updated_at = now() WHERE id = $1`, [order.id, session.sessionId]);
    return { orderId: order.id, redirectUrl: session.redirectUrl };
  } catch (e) {
    await tx(async (client) => {
      await client.query(`SELECT id FROM orders WHERE id = $1 FOR UPDATE`, [order.id]);
      await releaseReservations(client, order.id);
      await client.query(`UPDATE orders SET status='payment_failed', payment_status='failed', updated_at=now() WHERE id=$1`, [order.id]);
      await logEvent(client, order.id, "payment_session_failed", `יצירת דף תשלום נכשלה: ${(e as Error).message}`);
    });
    throw new CheckoutError("PAYMENT_PROVIDER", "לא הצלחנו לפתוח את דף התשלום. נסו שוב בעוד רגע.");
  }
}

async function existingCheckout(checkoutKey: string) {
  const existing = await queryOne<{ id: string; status: string; payment_session_id: string | null; public_token: string }>(
    `SELECT id, status, payment_session_id, public_token FROM orders WHERE checkout_key = $1`,
    [checkoutKey],
  );
  if (!existing) return null;
  if (existing.status === "pending_payment" && existing.payment_session_id) {
    return { orderId: existing.id, redirectUrl: await redirectForSession(existing.payment_session_id) };
  }
  return { orderId: existing.id, redirectUrl: `${appUrl()}/order/${existing.public_token}` };
}

async function redirectForSession(sessionId: string) {
  const provider = getPaymentProvider();
  if (provider.isDemo) return `${appUrl()}/demo-gateway/${sessionId}`;
  // לספקים אמיתיים — יש לשמור/לשחזר את כתובת הדף לפי ה-API של הספק
  return `${appUrl()}/checkout`;
}

export async function logEvent(client: Tx | null, orderId: string, type: string, message: string, actor = "system", visible = false) {
  const db = client ?? pool();
  await db.query(
    `INSERT INTO order_events(order_id, type, message, actor, visible_to_customer) VALUES ($1,$2,$3,$4,$5)`,
    [orderId, type, message, actor, visible],
  );
}

/** שחרור שריונות פעילים של הזמנה (תשלום נכשל / פג / בוטל לפני תשלום) */
async function releaseReservations(client: Tx, orderId: string) {
  const { rows } = await client.query<{ id: number; variant_id: number; qty: number }>(
    `SELECT id, variant_id, qty FROM stock_reservations WHERE order_id = $1 AND status = 'active' ORDER BY variant_id FOR UPDATE`,
    [orderId],
  );
  for (const r of rows) {
    await client.query(`UPDATE variants SET reserved = reserved - $2 WHERE id = $1`, [r.variant_id, r.qty]);
    await client.query(`UPDATE stock_reservations SET status = 'released' WHERE id = $1`, [r.id]);
  }
  return rows.length;
}

/** הפיכת שריון למכירה: הורדת מלאי פיזי ושחרור השריון */
async function consumeReservations(client: Tx, orderId: string) {
  const { rows } = await client.query<{ id: number; variant_id: number; qty: number }>(
    `SELECT id, variant_id, qty FROM stock_reservations WHERE order_id = $1 AND status = 'active' ORDER BY variant_id FOR UPDATE`,
    [orderId],
  );
  for (const r of rows) {
    await client.query(`UPDATE variants SET stock = stock - $2, reserved = reserved - $2 WHERE id = $1`, [r.variant_id, r.qty]);
    await client.query(`UPDATE stock_reservations SET status = 'consumed' WHERE id = $1`, [r.id]);
    await client.query(`INSERT INTO stock_movements(variant_id, delta, reason, order_id) VALUES ($1,$2,'sale',$3)`, [r.variant_id, -r.qty, orderId]);
  }
}

/**
 * תשלום שהגיע אחרי שהשריון שוחרר (פג תוקף / כשל קודם): ננסה להוריד מלאי ישירות.
 * מחזיר false אם אין מספיק מלאי — ההזמנה תסומן לטיפול ידני (החזר או השלמת מלאי).
 */
async function consumeAfterRelease(client: Tx, orderId: string) {
  const { rows } = await client.query<{ id: number; variant_id: number; qty: number }>(
    `SELECT id, variant_id, qty FROM stock_reservations WHERE order_id = $1 AND status = 'released' ORDER BY variant_id`,
    [orderId],
  );
  const req = new Map(rows.map((r) => [r.variant_id, r.qty]));
  if (!req.size) return false;
  const short = await lockAndCheck(client, req);
  if (short.length) return false;
  for (const r of rows) {
    await client.query(`UPDATE variants SET stock = stock - $2 WHERE id = $1`, [r.variant_id, r.qty]);
    await client.query(`UPDATE stock_reservations SET status = 'consumed' WHERE id = $1`, [r.id]);
    await client.query(`INSERT INTO stock_movements(variant_id, delta, reason, order_id, note) VALUES ($1,$2,'sale',$3,'תשלום מאוחר')`, [r.variant_id, -r.qty, orderId]);
  }
  return true;
}

/** שחרור שריונות שפג תוקפם. נקרא בכל קופה, בפאנל הניהול ובמשימה מתוזמנת. */
export async function releaseExpiredReservations() {
  const expired = await query<{ id: string }>(
    `SELECT id FROM orders WHERE status = 'pending_payment' AND reservation_expires_at < now() LIMIT 200`,
  );
  let count = 0;
  for (const { id } of expired) {
    await tx(async (client) => {
      const { rows } = await client.query<{ status: string }>(`SELECT status FROM orders WHERE id = $1 FOR UPDATE SKIP LOCKED`, [id]);
      if (rows[0]?.status !== "pending_payment") return;
      await releaseReservations(client, id);
      await client.query(`UPDATE orders SET status = 'expired', payment_status = 'expired', updated_at = now() WHERE id = $1`, [id]);
      await logEvent(client, id, "expired", "זמן התשלום הסתיים — שריון המלאי שוחרר.", "system", true);
      count++;
    });
  }
  return count;
}

/**
 * עיבוד אירוע מאומת מספק הסליקה.
 * - מזהה אירוע ייחודי (provider, event_id) נרשם לפני העיבוד: אירוע כפול לא יעובד שוב.
 * - ההזמנה ננעלת (FOR UPDATE) כך ששני אירועים שונים לאותו תשלום לא יורידו מלאי פעמיים.
 */
export async function handlePaymentEvent(providerId: string, ev: NormalizedPaymentEvent) {
  const outcome = await tx(async (client) => {
    const ins = await client.query(
      `INSERT INTO payment_events(provider, event_id, type, amount_agorot, payload) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (provider, event_id) DO NOTHING RETURNING id`,
      [providerId, ev.eventId, ev.type, ev.amountAgorot, JSON.stringify(ev.raw ?? {})],
    );
    if (!ins.rowCount) return { result: "duplicate_event" as const, orderId: null };
    const eventRowId = ins.rows[0].id as number;
    const setResult = (r: string, orderId: string | null) =>
      client.query(`UPDATE payment_events SET result = $2, order_id = $3 WHERE id = $1`, [eventRowId, r, orderId]);

    const { rows } = await client.query<{ id: string; status: string; payment_status: string; total_agorot: number; payment_provider: string }>(
      `SELECT id, status, payment_status, total_agorot, payment_provider FROM orders WHERE payment_session_id = $1 FOR UPDATE`,
      [ev.sessionId],
    );
    const order = rows[0];
    if (!order || order.payment_provider !== providerId) {
      await setResult("unknown_session", null);
      return { result: "unknown_session" as const, orderId: null };
    }

    if (ev.type === "failed") {
      if (order.status === "pending_payment") {
        await releaseReservations(client, order.id);
        await client.query(`UPDATE orders SET status='payment_failed', payment_status='failed', updated_at=now() WHERE id=$1`, [order.id]);
        await logEvent(client, order.id, "payment_failed", "התשלום נדחה על ידי ספק הסליקה. שריון המלאי שוחרר.", "payment", true);
        await setResult("marked_failed", order.id);
        return { result: "marked_failed" as const, orderId: order.id };
      }
      await setResult("ignored_failed", order.id);
      return { result: "ignored" as const, orderId: order.id };
    }

    // succeeded
    if (order.payment_status === "paid" || order.payment_status === "refunded" || order.payment_status === "partially_refunded") {
      await setResult("already_paid", order.id);
      return { result: "already_paid" as const, orderId: order.id };
    }
    const amountMismatch = ev.amountAgorot != null && ev.amountAgorot !== order.total_agorot;
    let attention: string | null = null;

    if (order.status === "pending_payment") {
      await consumeReservations(client, order.id);
    } else if (order.status === "expired" || order.status === "payment_failed") {
      const ok = await consumeAfterRelease(client, order.id);
      if (!ok) attention = "התשלום התקבל לאחר שפג זמן השריון והמלאי אינו מספיק — נדרש להשלים מלאי או לבצע החזר.";
    } else if (order.status === "cancelled") {
      attention = "התקבל תשלום להזמנה שבוטלה — נדרש החזר כספי.";
    }
    if (amountMismatch) attention = `סכום התשלום (${formatILS(ev.amountAgorot!)}) שונה מסכום ההזמנה (${formatILS(order.total_agorot)}) — נדרשת בדיקה.`;

    const newStatus = order.status === "cancelled" ? "cancelled" : "paid";
    await client.query(
      `UPDATE orders SET status = $2, payment_status = 'paid', payment_transaction_id = $3, paid_at = now(),
         invoice_status = CASE WHEN invoice_status = 'not_required' THEN 'pending' ELSE invoice_status END,
         needs_attention = needs_attention OR $4, attention_reason = coalesce($5, attention_reason), updated_at = now()
       WHERE id = $1`,
      [order.id, newStatus, ev.transactionId, attention != null, attention],
    );
    await logEvent(client, order.id, "paid", "התשלום אושר על ידי ספק הסליקה.", "payment", true);
    if (attention) await logEvent(client, order.id, "attention", attention, "system");
    await setResult(attention ? "paid_needs_attention" : "marked_paid", order.id);
    return { result: "marked_paid" as const, orderId: order.id };
  });

  if (outcome.result === "marked_paid" && outcome.orderId) {
    await runPostPaymentTasks(outcome.orderId);
  }
  return outcome;
}

/** משימות אחרי תשלום: מסמך עסקה ומייל אישור. כשל לא משנה את סטטוס התשלום. */
export async function runPostPaymentTasks(orderId: string) {
  await issueInvoice(orderId).catch(() => {});
  const o = await queryOne<{ status: string }>(`SELECT status FROM orders WHERE id = $1`, [orderId]);
  if (o?.status === "paid") await sendOrderEmail(orderId, "confirmation").catch(() => {});
}

export async function issueInvoice(orderId: string, actor = "system") {
  // "תפיסה" אטומית של המשימה: רק תהליך אחד יפיק את המסמך גם בניסיונות מקבילים
  const order = await queryOne<OrderRow>(
    `UPDATE orders SET invoice_status = 'processing', invoice_attempts = invoice_attempts + 1, updated_at = now()
     WHERE id = $1 AND payment_status IN ('paid','partially_refunded')
       AND (invoice_status IN ('pending','failed') OR (invoice_status = 'processing' AND updated_at < now() - interval '5 minutes'))
     RETURNING *`,
    [orderId],
  );
  if (!order) return { ok: false, skipped: true };
  const provider = getInvoiceProvider();
  const items = await orderItems(orderId);
  try {
    if (!provider.isConfigured()) throw new Error(`מערכת המסמכים (${provider.displayName}) אינה מוגדרת`);
    const doc = await provider.createDocument({
      idempotencyKey: order.id,
      orderNumber: order.order_number,
      customer: { name: order.customer_name, email: order.customer_email, phone: order.customer_phone, businessName: order.business_name, businessId: order.business_id },
      items: items.map((i) => ({ sku: i.sku, description: `${i.product_name}${i.variant_name ? ` — ${i.variant_name}` : ""}`, qty: i.qty, unitPriceAgorot: i.unit_price_agorot })),
      shippingAgorot: order.shipping_agorot,
      totalAgorot: order.total_agorot,
      paymentTransactionId: order.payment_transaction_id,
    });
    await query(
      `UPDATE orders SET invoice_status='issued', invoice_number=$2, invoice_url=$3, invoice_provider=$4, invoice_error=NULL, updated_at=now() WHERE id=$1`,
      [orderId, doc.number, doc.url, provider.id],
    );
    await logEvent(null, orderId, "invoice_issued", `הופק מסמך עסקה ${doc.number}${provider.isDemo ? " (הדגמה)" : ""}`, actor);
    return { ok: true };
  } catch (e) {
    const msg = (e as Error).message;
    await query(`UPDATE orders SET invoice_status='failed', invoice_error=$2, updated_at=now() WHERE id=$1`, [orderId, msg]);
    await logEvent(null, orderId, "invoice_failed", `הפקת מסמך נכשלה: ${msg}`, actor);
    return { ok: false, error: msg };
  }
}

export async function createShipment(orderId: string, actor: string) {
  const provider = getShippingProvider();
  if (!provider.automated) return { ok: false, error: "חברת השליחויות אינה מחוברת — הזינו מספר מעקב ידנית." };
  const order = await queryOne<OrderRow>(
    `UPDATE orders SET shipment_status = 'processing', shipment_attempts = shipment_attempts + 1, updated_at = now()
     WHERE id = $1 AND payment_status = 'paid' AND status IN ('paid','picking','packed','ready_for_pickup')
       AND (shipment_status IN ('none','failed') OR (shipment_status = 'processing' AND updated_at < now() - interval '5 minutes'))
     RETURNING *`,
    [orderId],
  );
  if (!order) return { ok: false, error: "לא ניתן ליצור משלוח להזמנה זו כעת (כבר נוצר או שהסטטוס אינו מתאים)." };
  try {
    if (!provider.isConfigured()) throw new Error(`חברת השליחויות (${provider.displayName}) אינה מוגדרת`);
    const items = await orderItems(orderId);
    const r = await provider.createShipment({
      orderId,
      orderNumber: order.order_number,
      idempotencyKey: order.id,
      recipient: { name: order.customer_name, phone: order.customer_phone, email: order.customer_email, city: order.ship_city, street: order.ship_street, house: order.ship_house, apartment: order.ship_apartment, zip: order.ship_zip, notes: order.ship_notes },
      method: order.ship_method,
      parcels: 1,
      weightGrams: items.reduce((s, i) => s + i.qty * (i.weight_grams || 0), 0),
    });
    await query(
      `UPDATE orders SET shipment_status='created', shipping_provider=$2, carrier_name=$3, tracking_number=$4, tracking_url=$5, label_url=$6,
         shipment_error=NULL, updated_at=now() WHERE id=$1`,
      [orderId, provider.id, r.carrier, r.trackingNumber, r.trackingUrl, r.labelUrl],
    );
    await logEvent(null, orderId, "shipment_created", `נוצר משלוח ${r.trackingNumber} (${r.carrier})`, actor, true);
    return { ok: true };
  } catch (e) {
    const msg = (e as Error).message;
    await query(`UPDATE orders SET shipment_status='failed', shipment_error=$2, updated_at=now() WHERE id=$1`, [orderId, msg]);
    await logEvent(null, orderId, "shipment_failed", `יצירת משלוח נכשלה: ${msg}`, actor);
    return { ok: false, error: msg };
  }
}

export async function setManualTracking(orderId: string, carrier: string, trackingNumber: string, trackingUrl: string | null, actor: string) {
  const r = await queryOne<{ id: string }>(
    `UPDATE orders SET shipment_status='created', shipping_provider='manual', carrier_name=$2, tracking_number=$3, tracking_url=$4,
       shipment_error=NULL, updated_at=now()
     WHERE id=$1 AND payment_status IN ('paid','partially_refunded') AND status NOT IN ('cancelled','returned') RETURNING id`,
    [orderId, carrier, trackingNumber, trackingUrl],
  );
  if (!r) return { ok: false, error: "לא ניתן לעדכן מעקב להזמנה זו" };
  await logEvent(null, orderId, "tracking_set", `עודכן מספר מעקב ${trackingNumber} (${carrier})`, actor, true);
  return { ok: true };
}

// ───────────── מחזור חיי הזמנה בפאנל ─────────────

const NEXT_STATUS: Record<string, string> = {
  paid: "picking",
  picking: "packed",
  packed: "ready_for_pickup",
  ready_for_pickup: "handed_to_courier",
  handed_to_courier: "delivered",
};

export function nextStatus(status: string) {
  return NEXT_STATUS[status] ?? null;
}

export async function advanceStatus(orderId: string, to: string, actor: string) {
  const res = await tx(async (client) => {
    const { rows } = await client.query<OrderRow>(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [orderId]);
    const o = rows[0];
    if (!o) return { ok: false, error: "הזמנה לא נמצאה" };
    if (NEXT_STATUS[o.status] !== to) return { ok: false, error: `לא ניתן לעבור מ"${ORDER_STATUS_LABELS[o.status]}" ל"${ORDER_STATUS_LABELS[to] ?? to}"` };
    if (o.payment_status !== "paid") return { ok: false, error: "ההזמנה אינה במצב 'שולם'" };
    if (to === "handed_to_courier" && !o.tracking_number) return { ok: false, error: "יש להזין מספר מעקב או להפיק תווית לפני מסירה לשליח" };
    await client.query(`UPDATE orders SET status = $2, updated_at = now() WHERE id = $1`, [orderId, to]);
    await logEvent(client, orderId, "status", `סטטוס עודכן: ${ORDER_STATUS_LABELS[to]}`, actor, true);
    return { ok: true, order: o };
  });
  if (res.ok && to === "handed_to_courier") await sendOrderEmail(orderId, "shipped").catch(() => {});
  if (res.ok && to === "delivered") await sendOrderEmail(orderId, "delivered").catch(() => {});
  return res;
}

/** החזרת מלאי שנמכר (ביטול אחרי תשלום / החזרה) */
async function restockConsumed(client: Tx, orderId: string, reason: string, actor: string) {
  const { rows } = await client.query<{ id: number; variant_id: number; qty: number }>(
    `SELECT id, variant_id, qty FROM stock_reservations WHERE order_id = $1 AND status = 'consumed' ORDER BY variant_id FOR UPDATE`,
    [orderId],
  );
  for (const r of rows) {
    await client.query(`UPDATE variants SET stock = stock + $2 WHERE id = $1`, [r.variant_id, r.qty]);
    await client.query(`UPDATE stock_reservations SET status = 'released' WHERE id = $1`, [r.id]);
    await client.query(`INSERT INTO stock_movements(variant_id, delta, reason, order_id, actor) VALUES ($1,$2,$3,$4,$5)`, [r.variant_id, r.qty, reason, orderId, actor]);
  }
}

export async function cancelOrder(orderId: string, reason: string, actor: string) {
  return tx(async (client) => {
    const { rows } = await client.query<OrderRow>(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [orderId]);
    const o = rows[0];
    if (!o) return { ok: false, error: "הזמנה לא נמצאה" };
    const cancellable = ["pending_payment", "payment_failed", "expired", "paid", "picking", "packed", "ready_for_pickup"];
    if (!cancellable.includes(o.status)) return { ok: false, error: "לא ניתן לבטל הזמנה בסטטוס זה — השתמשו בתהליך החזרה" };
    if (o.status === "pending_payment") await releaseReservations(client, orderId);
    if (o.payment_status === "paid" || o.payment_status === "partially_refunded") await restockConsumed(client, orderId, "cancel", actor);
    const needsRefund = o.payment_status === "paid" || o.payment_status === "partially_refunded";
    await client.query(
      `UPDATE orders SET status='cancelled', cancel_reason=$2,
         payment_status = CASE WHEN payment_status = 'pending' THEN 'failed' ELSE payment_status END,
         needs_attention = $3, attention_reason = CASE WHEN $3 THEN 'ההזמנה בוטלה — יש לבצע החזר כספי' ELSE attention_reason END,
         updated_at=now() WHERE id=$1`,
      [orderId, reason, needsRefund],
    );
    await logEvent(client, orderId, "cancelled", `ההזמנה בוטלה${reason ? `: ${reason}` : ""}${needsRefund ? " — המלאי הוחזר; נדרש החזר כספי" : ""}`, actor, true);
    return { ok: true };
  });
}

export async function markReturnRequested(orderId: string, actor: string) {
  const r = await queryOne<{ id: string }>(
    `UPDATE orders SET status='return_requested', updated_at=now() WHERE id=$1 AND status IN ('handed_to_courier','delivered') RETURNING id`,
    [orderId],
  );
  if (!r) return { ok: false, error: "ניתן לפתוח החזרה רק להזמנה שנשלחה" };
  await logEvent(null, orderId, "return_requested", "נפתחה בקשת החזרה", actor, true);
  return { ok: true };
}

export async function markReturned(orderId: string, restock: boolean, actor: string) {
  return tx(async (client) => {
    const { rows } = await client.query<OrderRow>(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [orderId]);
    if (rows[0]?.status !== "return_requested") return { ok: false, error: "ההזמנה אינה בסטטוס 'התבקשה החזרה'" };
    if (restock) await restockConsumed(client, orderId, "return", actor);
    await client.query(
      `UPDATE orders SET status='returned', needs_attention = payment_status = 'paid',
         attention_reason = CASE WHEN payment_status = 'paid' THEN 'המוצר הוחזר — יש לבצע החזר כספי' ELSE attention_reason END, updated_at=now() WHERE id=$1`,
      [orderId],
    );
    await logEvent(client, orderId, "returned", `המוצרים התקבלו בחזרה${restock ? " והוחזרו למלאי" : " (לא הוחזרו למלאי)"}`, actor, true);
    return { ok: true };
  });
}

export async function refundOrder(orderId: string, amountAgorot: number, reason: string, actor: string) {
  // שלב 1: נעילה ובדיקה, רישום החזר "ממתין"
  const prep = await tx(async (client) => {
    const { rows } = await client.query<OrderRow>(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [orderId]);
    const o = rows[0];
    if (!o) return { ok: false as const, error: "הזמנה לא נמצאה" };
    if (!["paid", "partially_refunded"].includes(o.payment_status)) return { ok: false as const, error: "אין תשלום פעיל להחזרה" };
    const remaining = o.total_agorot - o.refunded_agorot;
    if (amountAgorot <= 0 || amountAgorot > remaining) return { ok: false as const, error: `סכום ההחזר חייב להיות בין ₪0.01 ל-${formatILS(remaining)}` };
    const pending = await client.query(`SELECT 1 FROM refunds WHERE order_id = $1 AND status = 'pending'`, [orderId]);
    if (pending.rowCount) return { ok: false as const, error: "קיים החזר בתהליך" };
    const r = await client.query<{ id: number }>(
      `INSERT INTO refunds(order_id, amount_agorot, reason, created_by) VALUES ($1,$2,$3,$4) RETURNING id`,
      [orderId, amountAgorot, reason, actor],
    );
    return { ok: true as const, order: o, refundId: r.rows[0].id };
  });
  if (!prep.ok) return prep;
  const provider = getPaymentProvider(prep.order.payment_provider);
  let status: "succeeded" | "manual" | "failed" = "manual";
  let ref: string | null = null;
  let error: string | null = null;
  if (provider.refund && prep.order.payment_transaction_id) {
    try {
      ref = (await provider.refund({ transactionId: prep.order.payment_transaction_id, amountAgorot, orderNumber: prep.order.order_number })).reference;
      status = "succeeded";
    } catch (e) {
      status = "failed";
      error = (e as Error).message;
    }
  }
  await tx(async (client) => {
    await client.query(`UPDATE refunds SET status=$2, provider_ref=$3, error=$4 WHERE id=$1`, [prep.refundId, status, ref, error]);
    if (status !== "failed") {
      await client.query(
        `UPDATE orders SET refunded_agorot = refunded_agorot + $2,
           payment_status = CASE WHEN refunded_agorot + $2 >= total_agorot THEN 'refunded' ELSE 'partially_refunded' END,
           needs_attention = CASE WHEN refunded_agorot + $2 >= total_agorot THEN false ELSE needs_attention END,
           attention_reason = CASE WHEN refunded_agorot + $2 >= total_agorot THEN NULL ELSE attention_reason END,
           updated_at = now() WHERE id = $1`,
        [orderId, amountAgorot],
      );
      await logEvent(client, orderId, "refund", `בוצע החזר כספי של ${formatILS(amountAgorot)}${status === "manual" ? " (נרשם ידנית — יש לבצע בממשק הספק)" : ""}`, actor, true);
    } else {
      await logEvent(client, orderId, "refund_failed", `החזר כספי נכשל: ${error}`, actor);
    }
  });
  if (status !== "failed") await sendOrderEmail(orderId, "refunded", String(prep.refundId)).catch(() => {});
  return status === "failed" ? { ok: false, error: `ההחזר נכשל אצל ספק הסליקה: ${error}` } : { ok: true };
}

// ───────────── שאילתות ─────────────

export type OrderRow = {
  id: string;
  order_number: string;
  public_token: string;
  status: string;
  payment_status: string;
  needs_attention: boolean;
  attention_reason: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  ship_method: "courier" | "pickup_point";
  ship_city: string;
  ship_street: string;
  ship_house: string;
  ship_apartment: string;
  ship_zip: string;
  ship_notes: string;
  business_name: string;
  business_id: string;
  subtotal_agorot: number;
  shipping_agorot: number;
  total_agorot: number;
  refunded_agorot: number;
  payment_provider: string;
  payment_session_id: string | null;
  payment_transaction_id: string | null;
  paid_at: string | null;
  reservation_expires_at: string | null;
  invoice_status: string;
  invoice_number: string | null;
  invoice_url: string | null;
  invoice_error: string | null;
  invoice_attempts: number;
  shipment_status: string;
  shipping_provider: string | null;
  carrier_name: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  label_url: string | null;
  shipment_error: string | null;
  cancel_reason: string | null;
  internal_notes: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
};

export type OrderItemRow = {
  id: number;
  variant_id: number;
  sku: string;
  product_name: string;
  variant_name: string;
  is_kit: boolean;
  unit_price_agorot: number;
  qty: number;
  line_total_agorot: number;
  weight_grams: number;
  slug: string;
  image: string | null;
};

export async function orderItems(orderId: string) {
  return query<OrderItemRow>(
    `SELECT oi.id, oi.variant_id, oi.sku, oi.product_name, oi.variant_name, oi.is_kit, oi.unit_price_agorot, oi.qty, oi.line_total_agorot,
            v.weight_grams, p.slug, p.images[1] AS image
     FROM order_items oi JOIN variants v ON v.id = oi.variant_id JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1 ORDER BY oi.id`,
    [orderId],
  );
}

export async function getOrderByToken(token: string) {
  if (!/^[a-f0-9]{36}$/.test(token)) return null;
  return queryOne<OrderRow>(`SELECT * FROM orders WHERE public_token = $1`, [token]);
}

export async function customerEvents(orderId: string) {
  return query<{ type: string; message: string; created_at: string }>(
    `SELECT type, message, created_at FROM order_events WHERE order_id = $1 AND visible_to_customer ORDER BY id`,
    [orderId],
  );
}

// ───────────── מיילים ─────────────

function trackingLine(o: OrderRow) {
  if (!o.tracking_number) return "";
  return `\nחברת שילוח: ${o.carrier_name ?? "—"}\nמספר מעקב: ${o.tracking_number}${o.tracking_url ? `\nקישור למעקב: ${o.tracking_url}` : ""}`;
}

export async function sendOrderEmail(orderId: string, kind: "confirmation" | "shipped" | "delivered" | "refunded", suffix = "") {
  const o = await queryOne<OrderRow>(`SELECT * FROM orders WHERE id = $1`, [orderId]);
  if (!o) return;
  const items = await orderItems(orderId);
  const link = `${appUrl()}/order/${o.public_token}`;
  const demo = o.is_demo ? "\n\n[הודעה זו נשלחה במצב הדגמה]" : "";
  const list = items.map((i) => `• ${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ""} × ${i.qty} — ${formatILS(i.line_total_agorot)}`).join("\n");
  const templates = {
    confirmation: {
      subject: `אישור הזמנה ${o.order_number} — מבט חכם`,
      text: `שלום ${o.customer_name},\n\nתודה על הזמנתך! התשלום התקבל וההזמנה עוברת להכנה במחסן.\n\n${list}\nמשלוח (${SHIP_METHOD_LABELS[o.ship_method]}): ${formatILS(o.shipping_agorot)}\nסה"כ ששולם: ${formatILS(o.total_agorot)}\n\nלמעקב אחר ההזמנה: ${link}\n\nלשאלות, ביטול או החזרה: ${appUrl()}/service${demo}`,
    },
    shipped: {
      subject: `ההזמנה ${o.order_number} יצאה לדרך`,
      text: `שלום ${o.customer_name},\n\nההזמנה נמסרה לחברת השליחויות.${trackingLine(o)}\n\nמעקב אחר ההזמנה באתר: ${link}${demo}`,
    },
    delivered: {
      subject: `ההזמנה ${o.order_number} נמסרה`,
      text: `שלום ${o.customer_name},\n\nההזמנה סומנה כנמסרה. נשמח לעזור בהתקנה או בכל שאלה: ${appUrl()}/service\n\nפרטי ההזמנה: ${link}${demo}`,
    },
    refunded: {
      subject: `עדכון החזר כספי להזמנה ${o.order_number}`,
      text: `שלום ${o.customer_name},\n\nבוצע החזר כספי להזמנה. סה"כ הוחזר עד כה: ${formatILS(o.refunded_agorot)}.\nזמן הופעת הזיכוי תלוי בחברת האשראי.\n\nפרטי ההזמנה: ${link}${demo}`,
    },
  } as const;
  const t = templates[kind];
  const dedupe = kind === "shipped" ? `${kind}:${o.id}:${o.tracking_number ?? ""}` : `${kind}:${o.id}${suffix ? `:${suffix}` : ""}`;
  return sendEmailOnce({ orderId: o.id, kind, dedupeKey: dedupe, to: o.customer_email, subject: t.subject, text: t.text });
}
