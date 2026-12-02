import Link from "next/link";
import { notFound } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { AVAILABLE_SQL } from "@/lib/catalog";
import { formatDate } from "@/lib/format";
import { kitComponentAction, saveVariant } from "../../../actions";
import { ProductForm, type ProductEdit } from "@/components/admin/ProductForm";
import { Flash } from "@/components/admin/Flash";

type V = { id: number; sku: string; name: string; price_agorot: number; compare_at_agorot: number | null; stock: number; reserved: number; shelf_location: string; weight_grams: number; active: boolean; sort_order: number; available: number };

function VariantRow({ productId, v, isKit }: { productId: number; v?: V; isKit: boolean }) {
  return (
    <form action={saveVariant} className="grid grid-cols-2 items-end gap-2 border-t border-slate-100 py-3 text-sm md:grid-cols-[1.2fr_1fr_.8fr_.8fr_.7fr_.9fr_.6fr_auto_auto]">
      <input type="hidden" name="product_id" value={productId} />
      {v && <input type="hidden" name="id" value={v.id} />}
      <div><label className="label">מק״ט</label><input name="sku" defaultValue={v?.sku} required className="input" dir="ltr" /></div>
      <div><label className="label">שם וריאנט</label><input name="name" defaultValue={v?.name} className="input" placeholder="למשל 20 מ'" /></div>
      <div><label className="label">מחיר ₪</label><input name="price" defaultValue={v ? (v.price_agorot / 100).toString() : ""} required inputMode="decimal" className="input" dir="ltr" /></div>
      <div><label className="label">מחיר לפני הנחה</label><input name="compare_at" defaultValue={v?.compare_at_agorot ? (v.compare_at_agorot / 100).toString() : ""} inputMode="decimal" className="input" dir="ltr" /></div>
      <div>
        <label className="label">{isKit ? "מלאי (לא בשימוש)" : "מלאי פיזי"}</label>
        <input name="stock" defaultValue={v?.stock ?? 0} inputMode="numeric" className="input" dir="ltr" disabled={isKit} />
        {isKit && <input type="hidden" name="stock" value="0" />}
      </div>
      <div><label className="label">מיקום מדף</label><input name="shelf_location" defaultValue={v?.shelf_location} className="input" dir="ltr" placeholder="A-01-1" /></div>
      <div><label className="label">משקל (גר׳)</label><input name="weight_grams" defaultValue={v?.weight_grams ?? 0} inputMode="numeric" className="input" dir="ltr" /></div>
      <label className="flex items-center gap-1 pb-3"><input type="checkbox" name="active" defaultChecked={v?.active ?? true} className="h-4 w-4" /> פעיל</label>
      <button className="btn-outline btn-sm mb-1">{v ? "שמירה" : "+ הוספה"}</button>
      {v && (
        <p className="col-span-full text-xs text-slate-500">
          {isKit ? `זמין למכירה לפי רכיבים: ${v.available}` : `שמור לתשלומים פתוחים: ${v.reserved} · זמין למכירה: ${v.available}`}
          <input type="hidden" name="sort_order" value={v.sort_order} />
        </p>
      )}
    </form>
  );
}

export default async function EditProduct({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const p = await queryOne<ProductEdit>(`SELECT * FROM products WHERE id = $1`, [id]);
  if (!p) notFound();
  const [categories, variants, components, simpleVariants, movements, slug] = await Promise.all([
    query<{ id: number; name: string; regulated: boolean }>(`SELECT id, name, regulated FROM categories ORDER BY sort_order`),
    query<V>(`SELECT v.*, (${AVAILABLE_SQL})::int AS available FROM variants v JOIN products p ON p.id = v.product_id WHERE v.product_id = $1 ORDER BY v.sort_order, v.id`, [id]),
    query<{ kit_variant_id: number; component_variant_id: number; qty: number; sku: string; name: string; variant_name: string; available: number }>(
      `SELECT kc.kit_variant_id, kc.component_variant_id, kc.qty, cv.sku, cp.name, cv.name AS variant_name, (cv.stock - cv.reserved) AS available
       FROM kit_components kc JOIN variants cv ON cv.id = kc.component_variant_id JOIN products cp ON cp.id = cv.product_id
       WHERE kc.kit_variant_id IN (SELECT id FROM variants WHERE product_id = $1) ORDER BY cp.name`,
      [id],
    ),
    p.kind === "kit"
      ? query<{ id: number; label: string }>(
          `SELECT v.id, p.name || CASE WHEN v.name <> '' THEN ' — ' || v.name ELSE '' END || ' (' || v.sku || ')' AS label
           FROM variants v JOIN products p ON p.id = v.product_id WHERE p.kind = 'simple' ORDER BY p.name, v.sort_order`,
        )
      : Promise.resolve([]),
    query<{ sku: string; delta: number; reason: string; actor: string; note: string; created_at: string }>(
      `SELECT v.sku, m.delta, m.reason, m.actor, m.note, m.created_at FROM stock_movements m JOIN variants v ON v.id = m.variant_id
       WHERE v.product_id = $1 ORDER BY m.id DESC LIMIT 20`,
      [id],
    ),
    queryOne<{ slug: string; visible: boolean }>(`SELECT p.slug, (p.status='active' AND NOT c.hidden) AS visible FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=$1`, [id]),
  ]);
  const isKit = p.kind === "kit";
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/products" className="text-sm text-slate-500">→ מוצרים</Link>
        <h1 className="text-2xl font-bold text-navy-900">{p.name}</h1>
        {slug?.visible && <Link href={`/product/${slug.slug}`} target="_blank" className="text-sm text-teal-600 underline">צפייה בחנות ↗</Link>}
      </div>
      <Flash sp={await searchParams} />
      <ProductForm p={p} categories={categories} />

      <section id="variants" className="card scroll-mt-28 p-4">
        <h2 className="text-lg font-bold text-navy-900">וריאנטים, מחירים ומלאי</h2>
        <p className="text-sm text-slate-500">שינוי מלאי נרשם ביומן תנועות. לא ניתן להוריד מלאי מתחת לכמות השמורה להזמנות שממתינות לתשלום.</p>
        {variants.map((v) => <VariantRow key={v.id} productId={id} v={v} isKit={isKit} />)}
        <VariantRow productId={id} isKit={isKit} />
      </section>

      {isKit && (
        <section id="kit" className="card scroll-mt-28 p-4">
          <h2 className="text-lg font-bold text-navy-900">רכיבי הערכה</h2>
          <p className="mb-3 text-sm text-slate-500">זמינות הערכה מחושבת לפי הרכיב המגביל. מכירת ערכה מורידה את מלאי הרכיבים.</p>
          {variants.map((kv) => (
            <div key={kv.id} className="mb-4 rounded-xl border border-slate-200 p-3">
              <h3 className="mb-2 font-semibold">{kv.name || kv.sku} <span className="text-xs text-slate-500">(זמין: {kv.available})</span></h3>
              <ul className="space-y-1 text-sm">
                {components.filter((c) => c.kit_variant_id === kv.id).map((c) => (
                  <li key={c.component_variant_id} className="flex flex-wrap items-center gap-2">
                    <span>{c.qty} × {c.name}{c.variant_name ? ` — ${c.variant_name}` : ""} <span className="font-mono text-xs" dir="ltr">({c.sku})</span> · זמין {c.available}</span>
                    <form action={kitComponentAction}>
                      <input type="hidden" name="product_id" value={id} />
                      <input type="hidden" name="kit_variant_id" value={kv.id} />
                      <input type="hidden" name="component_variant_id" value={c.component_variant_id} />
                      <input type="hidden" name="op" value="remove" />
                      <button className="text-xs text-red-700 underline">הסרה</button>
                    </form>
                  </li>
                ))}
              </ul>
              <form action={kitComponentAction} className="mt-2 flex flex-wrap gap-2">
                <input type="hidden" name="product_id" value={id} />
                <input type="hidden" name="kit_variant_id" value={kv.id} />
                <select name="component_variant_id" className="input max-w-md" aria-label="רכיב">
                  {simpleVariants.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
                <input name="qty" defaultValue={1} inputMode="numeric" className="input w-20" aria-label="כמות" />
                <button className="btn-outline btn-sm">הוספה / עדכון כמות</button>
              </form>
            </div>
          ))}
        </section>
      )}

      <section className="card p-4">
        <h2 className="mb-2 text-lg font-bold text-navy-900">תנועות מלאי אחרונות</h2>
        <ul className="space-y-0.5 text-sm">
          {movements.map((m, i) => (
            <li key={i}>{formatDate(m.created_at)} · <span className="font-mono" dir="ltr">{m.sku}</span> · <span dir="ltr">{m.delta > 0 ? `+${m.delta}` : m.delta}</span> · {m.reason} · {m.actor}{m.note && ` · ${m.note}`}</li>
          ))}
          {movements.length === 0 && <li className="text-slate-500">אין תנועות</li>}
        </ul>
      </section>
    </div>
  );
}
