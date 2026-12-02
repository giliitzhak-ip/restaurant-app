import Link from "next/link";
import { query } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { compatAction, serviceAction } from "../../actions";
import { Flash } from "@/components/admin/Flash";

const TYPE: Record<string, string> = { question: "שאלה", cancel: "ביטול", return: "החזרה", warranty: "אחריות" };
const STATUS: Record<string, string> = { new: "חדשה", in_progress: "בטיפול", closed: "סגורה", answered: "נענתה" };

export default async function ServiceAdmin({ searchParams }: PageProps<"/admin/service">) {
  const [requests, inquiries] = await Promise.all([
    query<{ id: number; type: string; order_number: string; order_id: string | null; name: string; email: string; phone: string; message: string; status: string; admin_notes: string; created_at: string }>(
      `SELECT * FROM service_requests ORDER BY status = 'closed', created_at DESC LIMIT 200`,
    ),
    query<{ id: number; name: string; phone: string; email: string; nvr_brand: string; nvr_model: string; camera_model: string; message: string; status: string; created_at: string }>(
      `SELECT * FROM compat_inquiries ORDER BY status = 'answered', created_at DESC LIMIT 200`,
    ),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-navy-900">פניות לקוחות</h1>
      <Flash sp={await searchParams} />
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-navy-900">שירות, ביטולים והחזרות</h2>
        {requests.length === 0 && <p className="text-sm text-slate-500">אין פניות.</p>}
        {requests.map((r) => (
          <article key={r.id} className="card p-4 text-sm" data-testid="service-request">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`badge ${r.type === "cancel" || r.type === "return" ? "bg-red-50 text-red-700" : "bg-slate-100"}`}>{TYPE[r.type]}</span>
              <strong>{r.name}</strong>
              <span dir="ltr">{r.phone}</span>
              <span>{r.email}</span>
              {r.order_number && (r.order_id ? <Link href={`/admin/orders/${r.order_id}`} className="text-teal-600 underline" dir="ltr">{r.order_number}</Link> : <span dir="ltr">{r.order_number} (לא אומת)</span>)}
              <span className="ms-auto text-slate-400">{formatDate(r.created_at)}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap">{r.message}</p>
            <form action={serviceAction} className="mt-2 flex flex-wrap gap-2">
              <input type="hidden" name="id" value={r.id} />
              <select name="status" defaultValue={r.status} className="input max-w-[140px]" aria-label="סטטוס">
                {["new", "in_progress", "closed"].map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
              </select>
              <input name="admin_notes" defaultValue={r.admin_notes} placeholder="הערות טיפול" className="input max-w-md" aria-label="הערות" />
              <button className="btn-outline btn-sm">עדכון</button>
            </form>
          </article>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-navy-900">בירורי תאימות</h2>
        {inquiries.length === 0 && <p className="text-sm text-slate-500">אין בירורים.</p>}
        {inquiries.map((q) => (
          <article key={q.id} className="card p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <strong>{q.name}</strong> <span dir="ltr">{q.phone}</span> <span>{q.email}</span>
              <span className="ms-auto text-slate-400">{formatDate(q.created_at)}</span>
            </div>
            <p className="mt-1">מקליט: <span dir="ltr">{q.nvr_brand} {q.nvr_model}</span> · מצלמה: <span dir="ltr">{q.camera_model}</span></p>
            {q.message && <p className="mt-1 text-slate-600">{q.message}</p>}
            <form action={compatAction} className="mt-2 flex gap-2">
              <input type="hidden" name="op" value="inquiry_status" />
              <input type="hidden" name="id" value={q.id} />
              <input type="hidden" name="return_to" value="/admin/service" />
              <select name="status" defaultValue={q.status} className="input max-w-[140px]" aria-label="סטטוס">
                {["new", "in_progress", "answered"].map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
              </select>
              <button className="btn-outline btn-sm">עדכון</button>
            </form>
          </article>
        ))}
      </section>
    </div>
  );
}
