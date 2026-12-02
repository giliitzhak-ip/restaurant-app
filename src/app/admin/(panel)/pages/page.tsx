import Link from "next/link";
import { query } from "@/lib/db";
import { formatDate } from "@/lib/format";

export default async function PagesAdmin() {
  const pages = await query<{ slug: string; title: string; needs_review: boolean; updated_at: string; updated_by: string | null }>(`SELECT slug, title, needs_review, updated_at, updated_by FROM content_pages ORDER BY slug`);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy-900">דפי מדיניות</h1>
      <p className="text-sm text-slate-600">טיוטות אלו הוכנו כנקודת פתיחה ואינן ייעוץ משפטי. כל עוד דף מסומן &quot;לבדיקה&quot; יוצג בו באנר טיוטה ללקוחות.</p>
      <ul className="card divide-y divide-slate-100">
        {pages.map((p) => (
          <li key={p.slug} className="flex flex-wrap items-center gap-3 p-3">
            <Link href={`/admin/pages/${p.slug}`} className="font-semibold text-teal-600 underline">{p.title}</Link>
            {p.needs_review ? <span className="badge bg-amber-100 text-amber-800">טיוטה — לבדיקה</span> : <span className="badge bg-green-50 text-green-700">נבדק</span>}
            <span className="ms-auto text-xs text-slate-400">{formatDate(p.updated_at)} {p.updated_by && `· ${p.updated_by}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
