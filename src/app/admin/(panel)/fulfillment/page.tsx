import { Fragment } from "react";
import Link from "next/link";
import { query } from "@/lib/db";
import { formatDate, ORDER_STATUS_LABELS, SHIP_METHOD_LABELS } from "@/lib/format";
import { nextStatus } from "@/lib/orders";
import { getShippingProvider } from "@/lib/shipping";
import { orderAction } from "../../actions";
import { Flash } from "@/components/admin/Flash";
import { OrderStatusBadge } from "@/components/admin/StatusBadge";
import { PrintButton } from "@/components/admin/PrintButton";

type Order = { id: string; order_number: string; status: string; customer_name: string; ship_city: string; ship_method: string; paid_at: string; tracking_number: string | null; carrier_name: string | null; internal_notes: string; ship_notes: string };
type Line = { order_id: string; sku: string; product_name: string; variant_name: string; qty: number; is_kit: boolean; variant_id: number; shelf_location: string };
type Comp = { kit_variant_id: number; sku: string; name: string; variant_name: string; qty: number; shelf_location: string };

const ACTION_LABEL: Record<string, string> = { picking: "התחלת ליקוט", packed: "סימון כנארזה", ready_for_pickup: "מוכנה לאיסוף", handed_to_courier: "נמסרה לשליח" };

export default async function Fulfillment({ searchParams }: PageProps<"/admin/fulfillment">) {
  const sp = await searchParams;
  const orders = await query<Order>(
    `SELECT id, order_number, status, customer_name, ship_city, ship_method, paid_at, tracking_number, carrier_name, internal_notes, ship_notes
     FROM orders WHERE status IN ('paid','picking','packed','ready_for_pickup') AND payment_status = 'paid' ORDER BY paid_at`,
  );
  const ids = orders.map((o) => o.id);
  const [lines, comps, pickTotals] = ids.length
    ? await Promise.all([
        query<Line>(
          `SELECT oi.order_id, oi.sku, oi.product_name, oi.variant_name, oi.qty, oi.is_kit, oi.variant_id, v.shelf_location
           FROM order_items oi JOIN variants v ON v.id = oi.variant_id WHERE oi.order_id = ANY($1::uuid[]) ORDER BY v.shelf_location, oi.id`,
          [ids],
        ),
        query<Comp>(
          `SELECT kc.kit_variant_id, cv.sku, cp.name, cv.name AS variant_name, kc.qty, cv.shelf_location
           FROM kit_components kc JOIN variants cv ON cv.id = kc.component_variant_id JOIN products cp ON cp.id = cv.product_id
           WHERE kc.kit_variant_id IN (SELECT variant_id FROM order_items WHERE order_id = ANY($1::uuid[]) AND is_kit) ORDER BY cv.shelf_location`,
          [ids],
        ),
        // ליקוט מרוכז לפי מק״ט פיזי — מתוך המלאי שנגרע בפועל להזמנות שטרם נארזו
        query<{ sku: string; name: string; variant_name: string; shelf_location: string; qty: number; orders: string[] }>(
          `SELECT v.sku, p.name, v.name AS variant_name, v.shelf_location, sum(r.qty)::int AS qty, array_agg(DISTINCT o.order_number) AS orders
           FROM stock_reservations r JOIN orders o ON o.id = r.order_id JOIN variants v ON v.id = r.variant_id JOIN products p ON p.id = v.product_id
           WHERE r.status = 'consumed' AND o.status IN ('paid','picking') AND o.id = ANY($1::uuid[])
           GROUP BY v.sku, p.name, v.name, v.shelf_location ORDER BY v.shelf_location, v.sku`,
          [ids],
        ),
      ])
    : [[], [], []];
  const automated = getShippingProvider().automated;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-navy-900">הזמנות להכנה ({orders.length})</h1>
        <PrintButton />
      </div>
      <Flash sp={sp} />

      <section className="card p-4">
        <h2 className="mb-2 text-lg font-bold text-navy-900">רשימת ליקוט מרוכזת (שולמו / בליקוט)</h2>
        {pickTotals.length === 0 ? (
          <p className="text-sm text-slate-500">אין פריטים לליקוט.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm" data-testid="pick-totals">
              <thead className="bg-slate-50 text-right text-slate-600">
                <tr><th className="p-2">מיקום</th><th className="p-2">כמות</th><th className="p-2">מק״ט</th><th className="p-2">פריט</th><th className="p-2">הזמנות</th></tr>
              </thead>
              <tbody>
                {pickTotals.map((t) => (
                  <tr key={t.sku} className="border-t border-slate-100">
                    <td className="p-2 font-mono font-bold whitespace-nowrap">{t.shelf_location || "—"}</td>
                    <td className="p-2 text-lg font-bold">{t.qty}</td>
                    <td className="p-2 font-mono" dir="ltr">{t.sku}</td>
                    <td className="p-2">{t.name}{t.variant_name ? ` — ${t.variant_name}` : ""}</td>
                    <td className="p-2 text-xs" dir="ltr">{t.orders.join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {orders.map((o) => {
          const next = nextStatus(o.status);
          const my = lines.filter((l) => l.order_id === o.id);
          return (
            <article key={o.id} className="card break-inside-avoid p-4" data-testid="fulfillment-order">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/admin/orders/${o.id}`} className="text-lg font-bold text-navy-900 underline" dir="ltr">{o.order_number}</Link>
                <OrderStatusBadge status={o.status} />
              </div>
              <p className="text-sm text-slate-600">{o.customer_name} · {o.ship_city} · {SHIP_METHOD_LABELS[o.ship_method]} · שולמה {formatDate(o.paid_at)}</p>
              {o.ship_notes && <p className="mt-1 text-sm text-amber-800">הערת לקוח: {o.ship_notes}</p>}
              <table className="mt-3 w-full text-sm">
                <thead className="text-right text-slate-500"><tr><th>מיקום</th><th>מק״ט</th><th>פריט</th><th>כמות</th></tr></thead>
                <tbody>
                  {my.map((l) => (
                    <Fragment key={l.sku}>
                      <tr className="border-t border-slate-100 align-top">
                        <td className="py-1.5 font-mono">{l.is_kit ? "ערכה" : l.shelf_location || "—"}</td>
                        <td className="font-mono" dir="ltr">{l.sku}</td>
                        <td>{l.product_name}{l.variant_name ? ` — ${l.variant_name}` : ""}</td>
                        <td className="font-bold">{l.qty}</td>
                      </tr>
                      {l.is_kit &&
                        comps.filter((c) => c.kit_variant_id === l.variant_id).map((c) => (
                          <tr key={`${l.sku}-${c.sku}`} className="text-slate-600">
                            <td className="ps-3 font-mono">↳ {c.shelf_location || "—"}</td>
                            <td className="font-mono" dir="ltr">{c.sku}</td>
                            <td>{c.name}{c.variant_name ? ` — ${c.variant_name}` : ""}</td>
                            <td>{c.qty * l.qty}</td>
                          </tr>
                        ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
              {o.tracking_number && <p className="mt-2 text-sm">מעקב: <span className="font-mono" dir="ltr">{o.tracking_number}</span> ({o.carrier_name})</p>}
              <div className="no-print mt-3 flex flex-wrap gap-2">
                {next && (next !== "handed_to_courier" || o.tracking_number) && (
                  <form action={orderAction}>
                    <input type="hidden" name="order_id" value={o.id} />
                    <input type="hidden" name="op" value="advance" />
                    <input type="hidden" name="to" value={next} />
                    <input type="hidden" name="return_to" value="/admin/fulfillment" />
                    <button className="btn-primary btn-sm">{ACTION_LABEL[next]} ←</button>
                  </form>
                )}
                {(o.status === "packed" || o.status === "ready_for_pickup") && !o.tracking_number && (
                  automated ? (
                    <form action={orderAction}>
                      <input type="hidden" name="order_id" value={o.id} />
                      <input type="hidden" name="op" value="create_shipment" />
                      <input type="hidden" name="return_to" value="/admin/fulfillment" />
                      <button className="btn-navy btn-sm">הפקת תווית משלוח</button>
                    </form>
                  ) : (
                    <Link href={`/admin/orders/${o.id}#shipping`} className="btn-outline btn-sm">הזנת מספר מעקב</Link>
                  )
                )}
                <span className="self-center text-xs text-slate-400">{ORDER_STATUS_LABELS[o.status]}</span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
