import Link from "next/link";
import { listBrands, listCategories, searchProducts, type SearchParams } from "@/lib/catalog";
import { ProductCard } from "./ProductCard";

const INTENT_LABELS: Record<string, string> = {
  add_camera: "הוספת מצלמה",
  full_system: "מערכת מלאה",
  accessories: "אביזרי התקנה",
  pest: "מניעת מזיקים",
};

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export function parseSearch(raw: Raw, fixedCategory?: string): SearchParams {
  const shekel = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) * 100 : undefined);
  const sort = one(raw.sort);
  return {
    q: one(raw.q)?.slice(0, 100),
    category: fixedCategory ?? one(raw.category),
    brand: one(raw.brand),
    intent: one(raw.intent),
    minPrice: shekel(one(raw.min)),
    maxPrice: shekel(one(raw.max)),
    inStock: one(raw.instock) === "1",
    kind: one(raw.kind) === "kit" ? "kit" : one(raw.kind) === "simple" ? "simple" : undefined,
    sort: sort === "price_asc" || sort === "price_desc" || sort === "name" ? sort : "relevance",
  };
}

export async function ProductListing({ raw, fixedCategory, basePath }: { raw: Raw; fixedCategory?: string; basePath: string }) {
  const sp = parseSearch(raw, fixedCategory);
  const [products, categories, brands] = await Promise.all([searchProducts(sp), listCategories(), listBrands()]);
  const activeFilters = [sp.q, sp.brand, sp.minPrice, sp.maxPrice, sp.inStock, sp.kind, !fixedCategory && sp.category, sp.intent].filter(Boolean).length;
  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <aside>
        <details className="card group p-4 lg:open:block" open={activeFilters > 0 ? true : undefined}>
          <summary className="flex cursor-pointer list-none items-center justify-between font-bold text-navy-900">
            סינון ומיון {activeFilters > 0 && <span className="badge bg-teal-600 text-white">{activeFilters}</span>}
            <span className="text-slate-400 group-open:rotate-180" aria-hidden>▾</span>
          </summary>
          <form action={basePath} className="mt-4 space-y-4">
            <div>
              <label className="label" htmlFor="f-q">חיפוש</label>
              <input id="f-q" name="q" defaultValue={sp.q} className="input" placeholder="שם, דגם או מק״ט" />
            </div>
            {!fixedCategory && (
              <div>
                <label className="label" htmlFor="f-cat">קטגוריה</label>
                <select id="f-cat" name="category" defaultValue={sp.category ?? ""} className="input">
                  <option value="">הכול</option>
                  {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
              </div>
            )}
            {!fixedCategory && (
              <div>
                <label className="label" htmlFor="f-intent">מטרה</label>
                <select id="f-intent" name="intent" defaultValue={sp.intent ?? ""} className="input">
                  <option value="">הכול</option>
                  {Object.entries(INTENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            )}
            {brands.length > 1 && (
              <div>
                <label className="label" htmlFor="f-brand">מותג</label>
                <select id="f-brand" name="brand" defaultValue={sp.brand ?? ""} className="input">
                  <option value="">הכול</option>
                  {brands.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
            )}
            <fieldset>
              <legend className="label">טווח מחיר (₪)</legend>
              <div className="flex gap-2">
                <input name="min" inputMode="numeric" pattern="[0-9]*" defaultValue={sp.minPrice ? sp.minPrice / 100 : ""} className="input" placeholder="מ־" aria-label="מחיר מינימלי" />
                <input name="max" inputMode="numeric" pattern="[0-9]*" defaultValue={sp.maxPrice ? sp.maxPrice / 100 : ""} className="input" placeholder="עד" aria-label="מחיר מקסימלי" />
              </div>
            </fieldset>
            <div>
              <label className="label" htmlFor="f-kind">סוג</label>
              <select id="f-kind" name="kind" defaultValue={sp.kind ?? ""} className="input">
                <option value="">מוצרים וערכות</option>
                <option value="simple">מוצרים בודדים</option>
                <option value="kit">ערכות בלבד</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="instock" value="1" defaultChecked={sp.inStock} className="h-5 w-5 accent-teal-600" />
              במלאי בלבד
            </label>
            <div>
              <label className="label" htmlFor="f-sort">מיון</label>
              <select id="f-sort" name="sort" defaultValue={sp.sort} className="input">
                <option value="relevance">מומלץ</option>
                <option value="price_asc">מחיר: מהנמוך לגבוה</option>
                <option value="price_desc">מחיר: מהגבוה לנמוך</option>
                <option value="name">שם</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary flex-1">הצגת תוצאות</button>
              <Link href={basePath} className="btn-outline">ניקוי</Link>
            </div>
          </form>
        </details>
      </aside>
      <section aria-live="polite">
        <p className="mb-3 text-sm text-slate-600" data-testid="result-count">{products.length} מוצרים</p>
        {products.length ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
            {products.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        ) : (
          <div className="card p-8 text-center text-slate-600">
            לא נמצאו מוצרים מתאימים. נסו לשנות את הסינון או <Link href="/service" className="text-teal-600 underline">שאלו אותנו</Link>.
          </div>
        )}
      </section>
    </div>
  );
}
