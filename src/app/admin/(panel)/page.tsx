import Link from "next/link";
import { query } from "@/lib/db";
import { formatDate, formatILS, ORDER_STATUS_LABELS } from "@/lib/format";
import { OrderStatusBadge } from "@/components/admin/StatusBadge";

export default async function Dashboard() {
  const [attention, byStatus, lowStock, today, regulated] = await Promise.all([
    query<{ id: string; order_number: string; status: string; attention_reason: string | null; invoice_status: string; invoice_error: string | null; shipment_status: string; shipment_error: string | null; needs_attention: boolean }>(
      `SELECT id, order_number, status, attention_reason, invoice_status, invoice_error, shipment_status, shipment_error, needs_attention
       FROM orders WHERE needs_attention OR invoice_status = 'failed' OR shipment_status = 'failed' ORDER BY updated_at DESC LIMIT 50`,
    ),
    query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM orders GROUP BY status`),
    query<{ product_id: number; name: string; sku: string; variant_name: string; stock: number; reserved: number; shelf_location: string }>(
      `SELECT p.id AS product_id, p.name, v.sku, v.name AS variant_name, v.stock, v.reserved, v.shelf_location
       FROM variants v JOIN products p ON p.id = v.product_id
       WHERE p.kind = 'simple' AND p.status = 'active' AND v.active AND v.stock - v.reserved <= 3 ORDER BY v.stock - v.reserved, p.name LIMIT 30`,
    ),
    query<{ n: number; total: number }>(`SELECT count(*)::int AS n, coalesce(sum(total_agorot),0)::int AS total FROM orders WHERE paid_at >= date_trunc('day', now())`),
    query<{ id: number; name: string; status: string; reg_expiry: string | null }>(
      `SELECT p.id, p.name, p.status, p.reg_expiry FROM products p JOIN categories c ON c.id = p.category_id
       WHERE c.regulated AND (p.reg_expiry IS NULL OR p.reg_expiry < current_date + 60) ORDER BY p.reg_expiry NULLS FIRST`,
    ),
  ]);
  const count = (s: string) => byStatus.find((b) => b.status === s)?.n ?? 0;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-navy-900">לוח בקרה</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Link href="/admin/fulfillment" className="card p-4 hover:shadow">
          <p className="text-sm text-slate-500">ממתינות להכנה</p>
          <p className="text-3xl font-bold text-navy-900">{count("paid") + count("picking") + count("packed")}</p>
        </Link>
        <Link href="/admin/orders?status=ready_for_pickup" className="card p-4 hover:shadow">
          <p className="text-sm text-slate-500">מוכנות לאיסוף</p>
          <p className="text-3xl font-bold text-navy-900">{count("ready_for_pickup")}</p>
        </Link>
        <div className="card p-4">
          <p className="text-sm text-slate-500">שולמו היום</p>
          <p className="text-3xl font-bold text-navy-900">{today[0]?.n ?? 0}</p>
          <p className="text-sm text-slate-500">{formatILS(today[0]?.total ?? 0)}</p>
        </div>
        <Link href="/admin/orders?status=pending_payment" className="card p-4 hover:shadow">
          <p className="text-sm text-slate-500">ממתינות לתשלום</p>
          <p className="text-3xl font-bold text-navy-900">{count("pending_payment")}</p>
        </Link>
      </div>

      <section className="card p-4">
        <h2 className="mb-3 text-lg font-bold text-navy-900">דורש טיפול {attention.length > 0 && <span className="badge bg-red-600 text-white">{attention.length}</span>}</h2>
        {attention.length === 0 ? (
          <p className="text-sm text-slate-500">אין פריטים פתוחים.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm" data-testid="attention-list">
            {attention.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2 py-2">
                <Link href={`/admin/orders/${o.id}`} className="font-semibold text-teal-600 underline" dir="ltr">{o.order_number}</Link>
                <OrderStatusBadge status={o.status} />
                {o.needs_attention && <span>{o.attention_reason}</span>}
                {o.invoice_status === "failed" && <span className="text-red-700">כשל בהפקת מסמך: {o.invoice_error}</span>}
                {o.shipment_status === "failed" && <span className="text-red-700">כשל ביצירת משלוח: {o.shipment_error}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-4">
          <h2 className="mb-3 text-lg font-bold text-navy-900">מלאי נמוך (זמין ≤ 3)</h2>
          <table className="w-full text-sm">
            <thead className="text-right text-slate-500">
              <tr><th className="py-1">מוצר</th><th>מק״ט</th><th>זמין</th><th>מדף</th></tr>
            </thead>
            <tbody>
              {lowStock.map((v) => (
                <tr key={v.sku} className="border-t border-slate-100">
                  <td className="py-1.5"><Link href={`/admin/products/${v.product_id}`} className="hover:underline">{v.name}{v.variant_name ? ` (${v.variant_name})` : ""}</Link></td>
                  <td dir="ltr" className="text-right">{v.sku}</td>
                  <td className={v.stock - v.reserved <= 0 ? "font-bold text-red-700" : ""}>{v.stock - v.reserved}{v.reserved > 0 && <span className="text-xs text-slate-400"> ({v.reserved} שמורים)</span>}</td>
                  <td>{v.shelf_location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card p-4">
          <h2 className="mb-3 text-lg font-bold text-navy-900">מוצרים מפוקחים — רישום</h2>
          {regulated.length === 0 ? <p className="text-sm text-slate-500">אין התראות.</p> : (
            <ul className="space-y-1 text-sm">
              {regulated.map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/products/${r.id}`} className="underline">{r.name}</Link> — {r.reg_expiry ? `תוקף רישום: ${formatDate(r.reg_expiry, false)}` : "חסרים פרטי רישום"} ({r.status === "active" ? "פעיל" : "לא מפורסם"})
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-4 mb-1 font-semibold text-navy-900">התפלגות הזמנות</h3>
          <ul className="flex flex-wrap gap-2 text-xs">
            {byStatus.map((b) => <li key={b.status} className="badge bg-slate-100">{ORDER_STATUS_LABELS[b.status]}: {b.n}</li>)}
          </ul>
        </section>
      </div>
    </div>
  );
}
