import Link from "next/link";
import { notFound } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { formatDate, formatILS, ORDER_STATUS_LABELS, SHIP_METHOD_LABELS } from "@/lib/format";
import { nextStatus, orderItems, type OrderRow } from "@/lib/orders";
import { getShippingProvider } from "@/lib/shipping";
import { getInvoiceProvider } from "@/lib/invoices";
import { orderAction } from "../../../actions";
import { Flash } from "@/components/admin/Flash";
import { OrderStatusBadge, PaymentBadge } from "@/components/admin/StatusBadge";

function Op({ id, op, children, extra, className = "btn-outline btn-sm", confirm }: { id: string; op: string; children: React.ReactNode; extra?: Record<string, string>; className?: string; confirm?: string }) {
  return (
    <form action={orderAction} className="inline">
      <input type="hidden" name="order_id" value={id} />
      <input type="hidden" name="op" value={op} />
      {Object.entries(extra ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className={className} title={confirm}>{children}</button>
    </form>
  );
}

export default async function OrderDetail({ params, searchParams }: PageProps<"/admin/orders/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const o = await queryOne<OrderRow>(`SELECT * FROM orders WHERE id = $1`, [id]);
  if (!o) notFound();
  const sp = await searchParams;
  const [items, events, payEvents, refunds, emails] = await Promise.all([
    orderItems(id),
    query<{ type: string; message: string; actor: string; created_at: string; visible_to_customer: boolean }>(`SELECT type, message, actor, created_at, visible_to_customer FROM order_events WHERE order_id = $1 ORDER BY id DESC`, [id]),
    query<{ event_id: string; type: string; result: string; received_at: string; amount_agorot: number | null }>(`SELECT event_id, type, result, received_at, amount_agorot FROM payment_events WHERE order_id = $1 ORDER BY id`, [id]),
    query<{ amount_agorot: number; status: string; reason: string; created_at: string; provider_ref: string | null }>(`SELECT amount_agorot, status, reason, created_at, provider_ref FROM refunds WHERE order_id = $1 ORDER BY id`, [id]),
    query<{ id: number; kind: string; status: string; subject: string; created_at: string }>(`SELECT id, kind, status, subject, created_at FROM email_log WHERE order_id = $1 ORDER BY id`, [id]),
  ]);
  const next = nextStatus(o.status);
  const ship = getShippingProvider();
  const inv = getInvoiceProvider();
  const paidLike = ["paid", "partially_refunded"].includes(o.payment_status);
  const remaining = o.total_agorot - o.refunded_agorot;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/orders" className="text-sm text-slate-500">→ כל ההזמנות</Link>
        <h1 className="text-2xl font-bold text-navy-900" dir="ltr">{o.order_number}</h1>
        <OrderStatusBadge status={o.status} />
        <PaymentBadge status={o.payment_status} />
        {o.is_demo && <span className="badge bg-amber-100 text-amber-800">הזמנת הדגמה</span>}
      </div>
      <Flash sp={sp} />
      {o.needs_attention && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 p-3 text-red-800">
          <span><strong>דורש טיפול:</strong> {o.attention_reason}</span>
          <Op id={id} op="resolve_attention">סימון כטופל</Op>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <section className="card p-4">
            <h2 className="mb-3 text-lg font-bold text-navy-900">זרימת עבודה</h2>
            <div className="flex flex-wrap items-center gap-2">
              {next ? (
                <Op id={id} op="advance" extra={{ to: next }} className="btn-primary btn-sm">העברה ל: {ORDER_STATUS_LABELS[next]} ←</Op>
              ) : (
                <span className="text-sm text-slate-500">אין שלב הבא בזרימה הרגילה.</span>
              )}
              {next === "handed_to_courier" && !o.tracking_number && <span className="text-sm text-amber-800">יש להזין מעקב או להפיק תווית לפני מסירה לשליח.</span>}
            </div>
          </section>

          <section className="card p-4">
            <h2 className="mb-3 text-lg font-bold text-navy-900">פריטים</h2>
            <table className="w-full text-sm">
              <thead className="text-right text-slate-500"><tr><th>מק״ט</th><th>פריט</th><th>כמות</th><th>מחיר</th><th>סה״כ</th></tr></thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="border-t border-slate-100">
                    <td className="py-1.5 font-mono" dir="ltr">{i.sku}</td>
                    <td>{i.product_name}{i.variant_name ? ` — ${i.variant_name}` : ""}{i.is_kit && <span className="badge ms-1 bg-teal-50 text-teal-600">ערכה</span>}</td>
                    <td>{i.qty}</td>
                    <td>{formatILS(i.unit_price_agorot)}</td>
                    <td>{formatILS(i.line_total_agorot)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="mt-3 space-y-1 border-t pt-2 text-sm">
              <div className="flex justify-between"><dt>סכום ביניים</dt><dd>{formatILS(o.subtotal_agorot)}</dd></div>
              <div className="flex justify-between"><dt>משלוח ({SHIP_METHOD_LABELS[o.ship_method]})</dt><dd>{formatILS(o.shipping_agorot)}</dd></div>
              <div className="flex justify-between font-bold"><dt>סה״כ</dt><dd>{formatILS(o.total_agorot)}</dd></div>
              {o.refunded_agorot > 0 && <div className="flex justify-between text-orange-700"><dt>הוחזר</dt><dd>{formatILS(o.refunded_agorot)}</dd></div>}
            </dl>
          </section>

          <section id="shipping" className="card scroll-mt-28 p-4">
            <h2 className="mb-3 text-lg font-bold text-navy-900">משלוח</h2>
            <p className="text-sm">ספק: {ship.displayName}{ship.isDemo && " (הדגמה)"} · סטטוס משלוח: {o.shipment_status}</p>
            {o.tracking_number ? (
              <div className="mt-2 rounded-lg bg-navy-50 p-3 text-sm" data-testid="admin-tracking">
                <p>{o.carrier_name} · <span className="font-mono" dir="ltr">{o.tracking_number}</span></p>
                {o.tracking_url && <a href={o.tracking_url} className="text-teal-600 underline" target="_blank" rel="noreferrer">קישור מעקב</a>}
                {o.label_url && <Link href={`/admin/orders/${id}/label`} className="ms-3 text-teal-600 underline" target="_blank">הדפסת תווית</Link>}
              </div>
            ) : (
              o.shipment_status === "failed" && <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-800">כשל ביצירת משלוח: {o.shipment_error}</p>
            )}
            {paidLike && !["cancelled", "returned", "delivered"].includes(o.status) && (
              <div className="mt-3 space-y-3">
                {ship.automated && !o.tracking_number && (
                  <Op id={id} op="create_shipment" className="btn-navy btn-sm">{o.shipment_status === "failed" ? "ניסיון חוזר — יצירת משלוח" : "הפקת תווית משלוח"}</Op>
                )}
                <details open={!ship.automated && !o.tracking_number}>
                  <summary className="cursor-pointer text-sm font-semibold text-navy-900">{o.tracking_number ? "עדכון מעקב ידני" : "הזנת מספר מעקב ידנית"}</summary>
                  <form action={orderAction} className="mt-2 grid gap-2 sm:grid-cols-3">
                    <input type="hidden" name="order_id" value={id} />
                    <input type="hidden" name="op" value="manual_tracking" />
                    <input name="carrier" placeholder="חברת שילוח" className="input" defaultValue={o.carrier_name ?? ""} aria-label="חברת שילוח" />
                    <input name="tracking_number" placeholder="מספר מעקב" className="input" dir="ltr" aria-label="מספר מעקב" />
                    <input name="tracking_url" placeholder="https://... (אופציונלי)" className="input" dir="ltr" aria-label="קישור מעקב" />
                    <button className="btn-outline btn-sm sm:col-span-3 sm:w-fit">שמירת מעקב</button>
                  </form>
                </details>
              </div>
            )}
          </section>

          <section className="card p-4">
            <h2 className="mb-3 text-lg font-bold text-navy-900">ביטול, החזרה והחזר כספי</h2>
            <div className="space-y-3">
              {["pending_payment", "payment_failed", "expired", "paid", "picking", "packed", "ready_for_pickup"].includes(o.status) && (
                <form action={orderAction} className="flex flex-wrap gap-2">
                  <input type="hidden" name="order_id" value={id} />
                  <input type="hidden" name="op" value="cancel" />
                  <input name="reason" placeholder="סיבת ביטול" className="input max-w-xs" aria-label="סיבת ביטול" />
                  <button className="btn-danger btn-sm">ביטול הזמנה{paidLike ? " (המלאי יוחזר)" : ""}</button>
                </form>
              )}
              {["handed_to_courier", "delivered"].includes(o.status) && <Op id={id} op="return_requested">פתיחת החזרה</Op>}
              {o.status === "return_requested" && (
                <form action={orderAction} className="flex flex-wrap items-center gap-3">
                  <input type="hidden" name="order_id" value={id} />
                  <input type="hidden" name="op" value="returned" />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="restock" defaultChecked className="h-5 w-5" /> החזרה למלאי (מוצר תקין)</label>
                  <button className="btn-outline btn-sm">סימון שהמוצר התקבל</button>
                </form>
              )}
              {paidLike && remaining > 0 && (
                <form action={orderAction} className="flex flex-wrap gap-2">
                  <input type="hidden" name="order_id" value={id} />
                  <input type="hidden" name="op" value="refund" />
                  <input name="amount" defaultValue={(remaining / 100).toFixed(2)} className="input w-32" inputMode="decimal" dir="ltr" aria-label="סכום החזר בש״ח" />
                  <input name="reason" placeholder="סיבה" className="input max-w-xs" aria-label="סיבת החזר" />
                  <button className="btn-outline btn-sm">ביצוע החזר כספי</button>
                </form>
              )}
              {refunds.length > 0 && (
                <ul className="text-sm">
                  {refunds.map((r, i) => <li key={i}>{formatDate(r.created_at)} — {formatILS(r.amount_agorot)} · {r.status} {r.reason && `· ${r.reason}`}</li>)}
                </ul>
              )}
            </div>
          </section>

          <section className="card p-4">
            <h2 className="mb-2 text-lg font-bold text-navy-900">היסטוריה</h2>
            <ul className="space-y-1 text-sm">
              {events.map((e, i) => (
                <li key={i}><span className="text-slate-400">{formatDate(e.created_at)}</span> · {e.message} <span className="text-xs text-slate-400">({e.actor}{e.visible_to_customer ? ", גלוי ללקוח" : ""})</span></li>
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-5">
          <section className="card p-4 text-sm">
            <h2 className="mb-2 text-lg font-bold text-navy-900">לקוח</h2>
            <p className="font-semibold">{o.customer_name}</p>
            <p><a href={`tel:${o.customer_phone}`} dir="ltr" className="text-teal-600">{o.customer_phone}</a></p>
            <p><a href={`mailto:${o.customer_email}`} className="text-teal-600">{o.customer_email}</a></p>
            <p className="mt-2">{o.ship_street} {o.ship_house}{o.ship_apartment && `/${o.ship_apartment}`}, {o.ship_city} {o.ship_zip}</p>
            {o.ship_notes && <p className="text-amber-800">הערה: {o.ship_notes}</p>}
            {o.business_name && <p className="mt-2">חשבונית לעסק: {o.business_name} ({o.business_id})</p>}
            <p className="mt-2 text-slate-500">נוצרה {formatDate(o.created_at)}{o.paid_at && ` · שולמה ${formatDate(o.paid_at)}`}</p>
          </section>

          <section className="card p-4 text-sm">
            <h2 className="mb-2 text-lg font-bold text-navy-900">תשלום</h2>
            <p>ספק: {o.payment_provider}</p>
            <p>מזהה סשן: <span className="font-mono text-xs" dir="ltr">{o.payment_session_id ?? "—"}</span></p>
            <p>מזהה עסקה: <span className="font-mono text-xs" dir="ltr">{o.payment_transaction_id ?? "—"}</span></p>
            {payEvents.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-slate-600" data-testid="payment-events">
                {payEvents.map((e) => <li key={e.event_id}>{formatDate(e.received_at)} · {e.type} → {e.result}</li>)}
              </ul>
            )}
          </section>

          <section className="card p-4 text-sm">
            <h2 className="mb-2 text-lg font-bold text-navy-900">מסמך עסקה</h2>
            <p>מערכת: {inv.displayName}</p>
            <p data-testid="invoice-status">סטטוס: {o.invoice_status === "issued" ? `הופק ${o.invoice_number}` : o.invoice_status} {o.invoice_attempts > 0 && `(ניסיונות: ${o.invoice_attempts})`}</p>
            {o.invoice_url && <a href={o.invoice_url} target="_blank" rel="noreferrer" className="text-teal-600 underline">צפייה במסמך</a>}
            {o.invoice_status === "failed" && (
              <div className="mt-2 space-y-2">
                <p className="rounded bg-red-50 p-2 text-red-800">{o.invoice_error}</p>
                <Op id={id} op="retry_invoice" className="btn-navy btn-sm">ניסיון חוזר להפקת מסמך</Op>
                <p className="text-xs text-slate-500">סטטוס התשלום אינו מושפע מכשל בהפקת המסמך.</p>
              </div>
            )}
          </section>

          <section className="card p-4 text-sm">
            <h2 className="mb-2 text-lg font-bold text-navy-900">מיילים</h2>
            <ul className="space-y-0.5">{emails.map((e) => <li key={e.id}>{e.kind} · {e.status}</li>)}</ul>
            {paidLike && <div className="mt-2"><Op id={id} op="resend_confirmation">שליחה חוזרת של אישור הזמנה</Op></div>}
          </section>

          <section className="card p-4 text-sm">
            <h2 className="mb-2 text-lg font-bold text-navy-900">הערות פנימיות</h2>
            <form action={orderAction} className="space-y-2">
              <input type="hidden" name="order_id" value={id} />
              <input type="hidden" name="op" value="notes" />
              <textarea name="notes" defaultValue={o.internal_notes} rows={3} className="input" aria-label="הערות פנימיות" />
              <button className="btn-outline btn-sm">שמירה</button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
