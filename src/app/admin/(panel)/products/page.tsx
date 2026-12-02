import Link from "next/link";
import { query } from "@/lib/db";
import { formatILS } from "@/lib/format";
import { AVAILABLE_SQL } from "@/lib/catalog";
import { categoryAction } from "../../actions";
import { Flash } from "@/components/admin/Flash";

export default async function ProductsAdmin({ searchParams }: PageProps<"/admin/products">) {
  const sp = await searchParams;
  const [products, categories] = await Promise.all([
    query<{ id: number; name: string; slug: string; kind: string; status: string; is_demo: boolean; category: string; min_price: number; available: number; stock: number; reserved: number; variants: number }>(
      `SELECT p.id, p.name, p.slug, p.kind, p.status, p.is_demo, c.name AS category,
              coalesce(min(v.price_agorot),0)::int AS min_price, coalesce(sum(${AVAILABLE_SQL}),0)::int AS available,
              coalesce(sum(v.stock),0)::int AS stock, coalesce(sum(v.reserved),0)::int AS reserved, count(v.id)::int AS variants
       FROM products p JOIN categories c ON c.id = p.category_id LEFT JOIN variants v ON v.product_id = p.id
       GROUP BY p.id, c.name, c.sort_order ORDER BY c.sort_order, p.sort_order, p.id`,
    ),
    query<{ id: number; name: string; hidden: boolean; regulated: boolean }>(`SELECT id, name, hidden, regulated FROM categories ORDER BY sort_order`),
  ]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-navy-900">מוצרים ומלאי</h1>
        <Link href="/admin/products/new" className="btn-primary btn-sm">+ מוצר חדש</Link>
      </div>
      <Flash sp={sp} />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-slate-50 text-right text-slate-600">
            <tr><th className="p-2">מוצר</th><th className="p-2">קטגוריה</th><th className="p-2">סוג</th><th className="p-2">מחיר מ־</th><th className="p-2">זמין למכירה</th><th className="p-2">מלאי / שמור</th><th className="p-2">סטטוס</th></tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="p-2">
                  <Link href={`/admin/products/${p.id}`} className="font-semibold text-teal-600 underline">{p.name}</Link>
                  {p.is_demo && <span className="badge ms-1 bg-amber-100 text-amber-800">הדגמה</span>}
                </td>
                <td className="p-2">{p.category}</td>
                <td className="p-2">{p.kind === "kit" ? "ערכה" : `${p.variants} וריאנטים`}</td>
                <td className="p-2">{formatILS(p.min_price)}</td>
                <td className={`p-2 ${p.available <= 0 ? "font-bold text-red-700" : ""}`}>{p.available}</td>
                <td className="p-2">{p.kind === "kit" ? "לפי רכיבים" : `${p.stock} / ${p.reserved}`}</td>
                <td className="p-2">{p.status === "active" ? "פעיל" : p.status === "draft" ? "טיוטה" : "בארכיון"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="card p-4">
        <h2 className="mb-2 text-lg font-bold text-navy-900">קטגוריות</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="font-semibold">{c.name}</span>
              {c.regulated && <span className="badge bg-red-50 text-red-700">מפוקחת — פרסום מוצר דורש פרטי רישום</span>}
              <form action={categoryAction} className="ms-auto flex items-center gap-2">
                <input type="hidden" name="id" value={c.id} />
                <label className="flex items-center gap-1"><input type="checkbox" name="hidden" defaultChecked={c.hidden} className="h-4 w-4" /> מוסתרת</label>
                <button className="btn-outline btn-sm">שמירה</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
