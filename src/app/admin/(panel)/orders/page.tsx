import Link from "next/link";
import { query } from "@/lib/db";
import { formatDate, formatILS, ORDER_STATUS_LABELS } from "@/lib/format";
import { OrderStatusBadge, PaymentBadge } from "@/components/admin/StatusBadge";

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" && ORDER_STATUS_LABELS[sp.status] ? sp.status : "";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const params: unknown[] = [];
  const where: string[] = [];
  if (status) {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(`(order_number ILIKE $${params.length} OR customer_name ILIKE $${params.length} OR customer_email ILIKE $${params.length} OR customer_phone ILIKE $${params.length} OR tracking_number ILIKE $${params.length})`);
  }
  const orders = await query<{ id: string; order_number: string; status: string; payment_status: string; customer_name: string; total_agorot: number; created_at: string; needs_attention: boolean; invoice_status: string; shipment_status: string; is_demo: boolean }>(
    `SELECT id, order_number, status, payment_status, customer_name, total_agorot, created_at, needs_attention, invoice_status, shipment_status, is_demo
     FROM orders ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT 200`,
    params,
  );
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy-900">כל ההזמנות</h1>
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="מספר הזמנה, שם, טלפון, מעקב..." className="input max-w-xs" />
        <select name="status" defaultValue={status} className="input max-w-[200px]">
          <option value="">כל הסטטוסים</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn-navy btn-sm">סינון</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-slate-50 text-right text-slate-600">
            <tr><th className="p-2">הזמנה</th><th className="p-2">תאריך</th><th className="p-2">לקוח</th><th className="p-2">סכום</th><th className="p-2">סטטוס</th><th className="p-2">תשלום</th><th className="p-2">התראות</th></tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="p-2"><Link href={`/admin/orders/${o.id}`} className="font-semibold text-teal-600 underline" dir="ltr">{o.order_number}</Link>{o.is_demo && <span className="badge ms-1 bg-amber-100 text-amber-800">הדגמה</span>}</td>
                <td className="p-2">{formatDate(o.created_at)}</td>
                <td className="p-2">{o.customer_name}</td>
                <td className="p-2">{formatILS(o.total_agorot)}</td>
                <td className="p-2"><OrderStatusBadge status={o.status} /></td>
                <td className="p-2"><PaymentBadge status={o.payment_status} /></td>
                <td className="p-2 text-xs text-red-700">
                  {o.needs_attention && "דורש טיפול "}
                  {o.invoice_status === "failed" && "מסמך נכשל "}
                  {o.shipment_status === "failed" && "משלוח נכשל"}
                </td>
              </tr>
            ))}
            {orders.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-slate-500">אין הזמנות</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
