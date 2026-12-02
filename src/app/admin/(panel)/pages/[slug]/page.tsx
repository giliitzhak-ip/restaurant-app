import Link from "next/link";
import { notFound } from "next/navigation";
import { queryOne } from "@/lib/db";
import { savePage } from "../../../actions";
import { Flash } from "@/components/admin/Flash";

export default async function EditPage({ params, searchParams }: PageProps<"/admin/pages/[slug]">) {
  const { slug } = await params;
  const p = await queryOne<{ slug: string; title: string; body: string; needs_review: boolean }>(`SELECT slug, title, body, needs_review FROM content_pages WHERE slug = $1`, [slug]);
  if (!p) notFound();
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/admin/pages" className="text-sm text-slate-500">→ דפי מדיניות</Link>
        <Link href={`/policies/${slug}`} target="_blank" className="text-sm text-teal-600 underline">צפייה באתר ↗</Link>
      </div>
      <Flash sp={await searchParams} />
      <form action={savePage} className="card space-y-3 p-4">
        <input type="hidden" name="slug" value={p.slug} />
        <div><label className="label" htmlFor="pg-title">כותרת</label><input id="pg-title" name="title" defaultValue={p.title} className="input" /></div>
        <div>
          <label className="label" htmlFor="pg-body">תוכן — &quot;## &quot; לכותרת, &quot;- &quot; לפריט ברשימה, שורה ריקה בין פסקאות</label>
          <textarea id="pg-body" name="body" defaultValue={p.body} rows={22} className="input font-mono text-sm leading-6" />
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="reviewed" defaultChecked={!p.needs_review} className="h-5 w-5" /> הנוסח נבדק ואושר לפרסום (מסיר את באנר הטיוטה)</label>
        <button className="btn-primary">שמירה</button>
      </form>
    </div>
  );
}
