import Link from "next/link";
import type { Metadata } from "next";
import { compatibilityForNvr, listNvrModels } from "@/lib/catalog";
import { isDemoMode } from "@/lib/config";
import { formatILS } from "@/lib/format";
import { NvrSelect } from "@/components/store/NvrSelect";
import { CompatRows } from "@/components/store/CompatStatus";
import { CompatInquiryForm } from "@/components/store/CompatInquiryForm";

export const metadata: Metadata = { title: "בדיקת תאימות למקליט" };

export default async function CompatibilityPage({ searchParams }: PageProps<"/compatibility">) {
  const sp = await searchParams;
  const models = await listNvrModels();
  const id = typeof sp.nvr === "string" && /^\d+$/.test(sp.nvr) ? Number(sp.nvr) : null;
  const selected = models.find((m) => m.id === id) ?? null;
  const cams = selected ? await compatibilityForNvr(selected.id) : [];
  return (
    <div className="container-page max-w-4xl py-8">
      <h1 className="text-2xl font-extrabold text-navy-900 sm:text-3xl">להוסיף מצלמה למערכת קיימת</h1>
      <p className="mt-2 mb-5 text-slate-600">
        בחרו את יצרן ודגם המקליט שלכם (מופיע במדבקה בתחתית המקליט או בתפריט המידע). נציג לכל מצלמה בנפרד מה נבדק: צפייה והקלטה, זיהוי תנועה, אנליטיקה ושליטת PTZ.
      </p>
      <div className="card p-5">
        <NvrSelect models={models} selected={selected?.id ?? null} />
      </div>
      {isDemoMode() && <p className="mt-3 text-sm text-amber-800">מצב הדגמה: תוצאות המסומנות &quot;הדגמה&quot; אינן הצהרת תאימות ולא יוצגו בחנות חיה.</p>}

      {selected && (
        <section className="mt-6 space-y-4" aria-live="polite">
          <h2 className="text-xl font-bold text-navy-900">
            מצלמות מול <span dir="ltr">{selected.brand} {selected.model}</span>
          </h2>
          {cams.map((c) => (
            <article key={c.id} className="card flex flex-col gap-4 p-4 sm:flex-row" data-testid="compat-camera">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.images[0]} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover" />
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/product/${c.slug}?nvr=${selected.id}#compat`} className="font-bold text-navy-900 hover:text-teal-600">{c.name}</Link>
                  <span className="font-bold">{formatILS(c.min_price)}</span>
                </div>
                <CompatRows results={c.results} />
              </div>
            </article>
          ))}
        </section>
      )}

      <section className="card mt-8 p-5">
        <h2 className="mb-1 text-lg font-bold text-navy-900">לא מצאתם את המקליט או שהתוצאה &quot;טרם נבדק&quot;?</h2>
        <p className="mb-4 text-sm text-slate-600">שלחו לנו את דגם המקליט ודגם המצלמה שמעניינת אתכם — נבדוק ונחזור אליכם.</p>
        <CompatInquiryForm nvrBrand={selected?.brand} nvrModel={selected?.model} />
      </section>
    </div>
  );
}
