import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { queryOne } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { RichText } from "@/components/store/RichText";

type Page = { title: string; body: string; needs_review: boolean; updated_at: string };

async function load(slug: string) {
  return queryOne<Page>(`SELECT title, body, needs_review, updated_at FROM content_pages WHERE slug = $1`, [slug]);
}

export async function generateMetadata({ params }: PageProps<"/policies/[slug]">): Promise<Metadata> {
  const p = await load((await params).slug);
  return { title: p?.title ?? "מדיניות" };
}

export default async function PolicyPage({ params }: PageProps<"/policies/[slug]">) {
  const p = await load((await params).slug);
  if (!p) notFound();
  return (
    <article className="container-page max-w-3xl py-8">
      {p.needs_review && (
        <p role="note" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="policy-draft">
          <strong>טיוטה — לבדיקה לפני פרסום.</strong> נוסח זה הוכן כנקודת פתיחה ואינו ייעוץ משפטי. יש לעבור עליו עם עורך/ת דין ולסמן &quot;נבדק&quot; בפאנל הניהול.
        </p>
      )}
      <h1 className="mb-1 text-3xl font-extrabold text-navy-900">{p.title}</h1>
      <p className="mb-6 text-sm text-slate-500">עודכן: {formatDate(p.updated_at, false)}</p>
      <RichText text={p.body} />
    </article>
  );
}
