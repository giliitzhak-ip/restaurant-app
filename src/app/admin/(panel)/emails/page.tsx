import Link from "next/link";
import { query } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { retryEmailAction } from "../../actions";
import { Flash } from "@/components/admin/Flash";

export default async function EmailsAdmin({ searchParams }: PageProps<"/admin/emails">) {
  const emails = await query<{ id: number; order_id: string | null; kind: string; to_address: string; subject: string; body_text: string; provider: string; status: string; error: string | null; created_at: string }>(
    `SELECT * FROM email_log ORDER BY id DESC LIMIT 100`,
  );
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy-900">יומן מיילים תפעוליים</h1>
      <Flash sp={await searchParams} />
      <p className="text-sm text-slate-600">במצב הדגמה המיילים נשמרים כאן בלבד (סטטוס demo) ואינם נשלחים בפועל.</p>
      {emails.map((e) => (
        <details key={e.id} className="card p-3 text-sm" data-testid="email-row">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2">
            <span className={`badge ${e.status === "failed" ? "bg-red-50 text-red-700" : e.status === "demo" ? "bg-amber-100 text-amber-800" : "bg-green-50 text-green-700"}`}>{e.status}</span>
            <strong>{e.subject}</strong>
            <span dir="ltr">{e.to_address}</span>
            <span className="ms-auto text-slate-400">{formatDate(e.created_at)}</span>
          </summary>
          <pre className="mt-2 font-sans whitespace-pre-wrap text-slate-700">{e.body_text}</pre>
          {e.error && <p className="text-red-700">{e.error}</p>}
          <div className="mt-2 flex gap-3">
            {e.order_id && <Link href={`/admin/orders/${e.order_id}`} className="text-teal-600 underline">להזמנה</Link>}
            {e.status === "failed" && (
              <form action={retryEmailAction}><input type="hidden" name="id" value={e.id} /><button className="btn-outline btn-sm">שליחה חוזרת</button></form>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
