import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { customerEvents, getOrderByToken, orderItems } from "@/lib/orders";
import { FULFILLMENT_FLOW, formatDate, formatILS, ORDER_STATUS_LABELS, SHIP_METHOD_LABELS } from "@/lib/format";
import { ClearCartOnPaid, PendingRefresher, ResetCheckoutKey } from "./OrderClient";

export const metadata: Metadata = { title: "פרטי הזמנה", robots: { index: false } };

const CUSTOMER_STEPS: Record<string, string> = {
  paid: "התקבלה",
  picking: "בהכנה",
  packed: "נארזה",
  ready_for_pickup: "ממתינה לשליח",
  handed_to_courier: "בדרך אליכם",
  delivered: "נמסרה",
};

export default async function OrderPage({ params, searchParams }: PageProps<"/order/[token]">) {
  const { token } = await params;
  const order = await getOrderByToken(token);
  if (!order) notFound();
  const sp = await searchParams;
  const [items, events] = await Promise.all([orderItems(order.id), customerEvents(order.id)]);
  const paid = ["paid", "partially_refunded", "refunded"].includes(order.payment_status);
  const stepIdx = FULFILLMENT_FLOW.indexOf(order.status as (typeof FULFILLMENT_FLOW)[number]);

  return (
    <div className="container-page max-w-3xl py-6">
      {order.status === "pending_payment" && <PendingRefresher />}
      {paid && <ClearCartOnPaid />}
      {(order.status === "payment_failed" || order.status === "expired") && <ResetCheckoutKey />}

      {order.status === "pending_payment" && (
        <div role="status" className="card mb-5 border-amber-200 bg-amber-50 p-5" data-testid="order-pending">
          <h1 className="text-xl font-bold text-amber-900">{sp.from === "cancel" ? "התשלום לא הושלם" : "ממתינים לאישור התשלום..."}</h1>
          <p className="mt-1 text-amber-900">
            {sp.from === "cancel"
              ? "חזרתם מדף התשלום בלי להשלים אותו. המלאי שמור עבורכם עד "
              : "ההזמנה תאושר ברגע שנקבל אישור מחברת הסליקה. המלאי שמור עבורכם עד "}
            {formatDate(order.reservation_expires_at)}.
          </p>
        </div>
      )}
      {paid && (
        <div className="card mb-5 border-teal-200 bg-teal-50 p-5" data-testid="order-confirmed">
          <h1 className="text-2xl font-extrabold text-navy-900">תודה! ההזמנה התקבלה ✓</h1>
          <p className="mt-1 text-slate-700">אישור נשלח ל-<span dir="ltr">{order.customer_email}</span>. שמרו את הקישור לדף זה למעקב.</p>
        </div>
      )}
      {(order.status === "payment_failed" || order.status === "expired") && (
        <div role="alert" className="card mb-5 border-red-200 bg-red-50 p-5" data-testid="order-failed">
          <h1 className="text-xl font-bold text-red-800">{order.status === "expired" ? "זמן התשלום הסתיים" : "התשלום לא אושר"}</h1>
          <p className="mt-1 text-red-800">לא בוצע חיוב. המוצרים נשארו בסל — אפשר לנסות שוב.</p>
          <Link href="/checkout" className="btn-primary mt-3">ניסיון תשלום נוסף</Link>
        </div>
      )}
      {order.status === "cancelled" && (
        <div className="card mb-5 border-slate-200 bg-slate-50 p-5">
          <h1 className="text-xl font-bold text-navy-900">ההזמנה בוטלה</h1>
          {order.payment_status === "refunded" && <p className="mt-1">ההחזר הכספי בוצע.</p>}
        </div>
      )}

      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-navy-900">
            הזמנה <span dir="ltr" data-testid="order-number">{order.order_number}</span>
          </h2>
          <span className="badge bg-navy-100 text-navy-900" data-testid="order-status">{ORDER_STATUS_LABELS[order.status]}</span>
        </div>
        <p className="text-sm text-slate-500">בוצעה ב-{formatDate(order.created_at)}</p>

        {stepIdx >= 0 && (
          <ol className="mt-5 grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-6" aria-label="שלבי ההזמנה">
            {FULFILLMENT_FLOW.map((s, i) => (
              <li key={s} className={`rounded-lg px-1 py-2 ${i <= stepIdx ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-500"}`} aria-current={i === stepIdx ? "step" : undefined}>
                {CUSTOMER_STEPS[s]}
              </li>
            ))}
          </ol>
        )}

        {order.tracking_number && (
          <div className="mt-5 rounded-xl bg-navy-50 p-4" data-testid="tracking-info">
            <p className="font-semibold text-navy-900">משלוח: {order.carrier_name}</p>
            <p>מספר מעקב: <span dir="ltr" className="font-mono">{order.tracking_number}</span></p>
            {order.tracking_url && (
              <a href={order.tracking_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-semibold text-teal-600 underline">מעקב באתר חברת השליחויות</a>
            )}
          </div>
        )}

        <h3 className="mt-6 mb-2 font-bold text-navy-900">פריטים</h3>
        <ul className="divide-y divide-slate-100 text-sm">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between gap-2 py-2">
              <span>{i.product_name}{i.variant_name ? ` (${i.variant_name})` : ""} × {i.qty}</span>
              <span className="shrink-0">{formatILS(i.line_total_agorot)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between"><dt>משלוח ({SHIP_METHOD_LABELS[order.ship_method]})</dt><dd>{order.shipping_agorot ? formatILS(order.shipping_agorot) : "חינם"}</dd></div>
          <div className="flex justify-between text-base font-bold"><dt>סה״כ</dt><dd>{formatILS(order.total_agorot)}</dd></div>
          {order.refunded_agorot > 0 && <div className="flex justify-between text-teal-600"><dt>הוחזר</dt><dd>{formatILS(order.refunded_agorot)}</dd></div>}
        </dl>

        <h3 className="mt-6 mb-2 font-bold text-navy-900">כתובת למשלוח</h3>
        <p className="text-sm text-slate-700">
          {order.customer_name} · {order.ship_street} {order.ship_house}{order.ship_apartment ? `/${order.ship_apartment}` : ""}, {order.ship_city}
        </p>

        {events.length > 0 && (
          <>
            <h3 className="mt-6 mb-2 font-bold text-navy-900">היסטוריה</h3>
            <ul className="space-y-1 text-sm text-slate-600">
              {events.map((e, i) => (
                <li key={i}><span className="text-slate-400">{formatDate(e.created_at)}</span> — {e.message}</li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link href={`/service?type=question&order=${order.order_number}`} className="btn-outline">שאלה על ההזמנה</Link>
        {["paid", "picking", "packed", "ready_for_pickup"].includes(order.status) && (
          <Link href={`/service?type=cancel&order=${order.order_number}`} className="btn-outline">בקשת ביטול</Link>
        )}
        {["handed_to_courier", "delivered"].includes(order.status) && (
          <Link href={`/service?type=return&order=${order.order_number}`} className="btn-outline">בקשת החזרה</Link>
        )}
      </div>
    </div>
  );
}
