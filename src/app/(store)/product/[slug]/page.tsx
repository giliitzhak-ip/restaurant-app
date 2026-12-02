import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCompatibility, getProduct, listNvrModels } from "@/lib/catalog";
import { shippingConfig } from "@/lib/config";
import { formatILS } from "@/lib/format";
import { AddToCart } from "@/components/store/AddToCart";
import { Breadcrumbs } from "@/components/store/Breadcrumbs";
import { NvrSelect } from "@/components/store/NvrSelect";
import { CompatRows } from "@/components/store/CompatStatus";
import { CompatInquiryForm } from "@/components/store/CompatInquiryForm";

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  return { title: p?.name ?? "מוצר", description: p?.short_description };
}

export default async function ProductPage({ params, searchParams }: PageProps<"/product/[slug]">) {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) notFound();
  const sp = await searchParams;
  const ship = shippingConfig();
  const nvrId = typeof sp.nvr === "string" && /^\d+$/.test(sp.nvr) ? Number(sp.nvr) : null;
  const models = p.is_camera ? await listNvrModels() : [];
  const selectedModel = models.find((m) => m.id === nvrId) ?? null;
  const compat = selectedModel ? await getCompatibility(p.id, selectedModel.id, p.compat_features) : null;

  return (
    <div className="container-page py-6">
      <Breadcrumbs items={[{ href: "/", label: "ראשי" }, { href: `/category/${p.category_slug}`, label: p.category_name }, { label: p.name }]} />
      <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
        <div>
          <div className="card overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.images[0]} alt={p.name} className="aspect-[4/3] w-full object-contain sm:aspect-square" />
          </div>
          {p.images.length > 1 && (
            <div className="mt-2 flex gap-2 overflow-x-auto">
              {p.images.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={src} alt="" className="h-20 w-20 rounded-lg border object-cover" />
              ))}
            </div>
          )}
        </div>

        <div>
          {p.is_demo && (
            <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="demo-notice">
              ⚠️ מוצר הדגמה: הדגם, המחיר והמפרט הוזנו להדגמה ודורשים החלפה או אישור לפני מכירה.
            </p>
          )}
          <h1 className="text-2xl leading-tight font-extrabold text-navy-900 sm:text-3xl">{p.name}</h1>
          {(p.brand || p.model) && (
            <p className="mt-1 text-sm text-slate-500">
              {p.brand} {p.model && <span dir="ltr">· {p.model}</span>}
            </p>
          )}
          <p className="mt-3 text-slate-700">{p.short_description}</p>
          <div className="mt-5">
            <AddToCart variants={p.variants} variantLabel={p.variant_label} components={p.kit_components} />
          </div>
          <ul className="mt-5 space-y-2 rounded-xl border border-slate-200 p-4 text-sm">
            <li>
              <strong>משלוח:</strong> שליח עד הבית {formatILS(ship.courierAgorot)} ({ship.courierDays}) · נקודת איסוף {formatILS(ship.pickupPointAgorot)} · <span className="font-semibold text-teal-600">חינם מעל {formatILS(ship.freeThresholdAgorot)}</span>
            </li>
            <li><strong>אחריות:</strong> {p.warranty || "—"}</li>
            <li>
              <strong>ביטול והחזרה:</strong> לפי <Link className="underline" href="/policies/returns">מדיניות הביטולים</Link> וחוק הגנת הצרכן.
            </li>
          </ul>
        </div>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-3 text-xl font-bold text-navy-900">תיאור</h2>
          <p className="leading-7 text-slate-700">{p.description}</p>
          {p.includes.length > 0 && (
            <>
              <h3 className="mt-5 mb-2 font-bold text-navy-900">מה כלול באריזה</h3>
              <ul className="list-disc space-y-1 ps-6 text-slate-700">{p.includes.map((i) => <li key={i}>{i}</li>)}</ul>
            </>
          )}
        </section>
        {p.specs.length > 0 && (
          <section className="card p-5">
            <h2 className="mb-3 text-xl font-bold text-navy-900">מפרט טכני</h2>
            <dl className="divide-y divide-slate-100">
              {p.specs.map((s) => (
                <div key={s.label} className="grid grid-cols-[40%_1fr] gap-2 py-2 text-sm">
                  <dt className="text-slate-500">{s.label}</dt>
                  <dd className="font-medium text-navy-900">{s.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>

      {p.is_camera && (
        <section id="compat" className="card mt-6 scroll-mt-24 p-5" aria-labelledby="compat-title">
          <h2 id="compat-title" className="text-xl font-bold text-navy-900">תאימות למקליט שלכם</h2>
          <p className="mt-1 mb-4 text-sm text-slate-600">בחרו את יצרן ודגם המקליט. כל יכולת נבדקת בנפרד; &quot;טרם נבדק&quot; פירושו שאין לנו עדיין תוצאה.</p>
          <NvrSelect models={models} selected={selectedModel?.id ?? null} />
          {compat && selectedModel && (
            <div className="mt-4 space-y-4">
              <p className="text-sm font-semibold">
                {p.name} מול <span dir="ltr">{selectedModel.brand} {selectedModel.model}</span>:
              </p>
              <CompatRows results={compat} />
              {compat.some((r) => r.is_demo) && <p className="text-xs text-amber-800">תוצאות שסומנו &quot;הדגמה&quot; אינן הצהרת תאימות ואינן מוצגות בחנות חיה.</p>}
              {compat.some((r) => r.status === "untested") && (
                <div className="rounded-xl bg-navy-50 p-4">
                  <h3 className="mb-2 font-bold text-navy-900">רוצים שנבדוק בשבילכם?</h3>
                  <CompatInquiryForm productId={p.id} cameraModel={p.model ?? p.name} nvrBrand={selectedModel.brand} nvrModel={selectedModel.model} />
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
