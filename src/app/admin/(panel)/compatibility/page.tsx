import { query } from "@/lib/db";
import { COMPAT_FEATURE_LABELS, COMPAT_STATUS_LABELS, formatDate } from "@/lib/format";
import { isDemoMode } from "@/lib/config";
import { compatAction } from "../../actions";
import { Flash } from "@/components/admin/Flash";

export default async function CompatAdmin({ searchParams }: PageProps<"/admin/compatibility">) {
  const sp = await searchParams;
  const [brands, models, cams, results] = await Promise.all([
    query<{ id: number; name: string; priority: number }>(`SELECT id, name, priority FROM nvr_brands ORDER BY priority, name`),
    query<{ id: number; brand_id: number; model: string; brand: string }>(`SELECT m.id, m.brand_id, m.model, b.name AS brand FROM nvr_models m JOIN nvr_brands b ON b.id = m.brand_id ORDER BY b.priority, m.model`),
    query<{ id: number; name: string; compat_features: string[] }>(`SELECT id, name, compat_features FROM products WHERE is_camera ORDER BY sort_order`),
    query<{ product_id: number; nvr_model_id: number; feature: string; status: string; notes: string; firmware: string; tested_at: string; is_demo: boolean }>(
      `SELECT product_id, nvr_model_id, feature, status, notes, firmware, tested_at, is_demo FROM compat_results`,
    ),
  ]);
  const productId = typeof sp.product === "string" ? Number(sp.product) : cams[0]?.id;
  const modelId = typeof sp.model === "string" ? Number(sp.model) : models[0]?.id;
  const cam = cams.find((c) => c.id === productId);
  const current = results.filter((r) => r.product_id === productId && r.nvr_model_id === modelId);
  const demoCount = results.filter((r) => r.is_demo).length;
  const returnTo = `/admin/compatibility?product=${productId}&model=${modelId}`;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-navy-900">תאימות מצלמות למקליטים</h1>
      <Flash sp={sp} />
      {demoCount > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <span>קיימות {demoCount} תוצאות הדגמה. {isDemoMode() ? "הן מוצגות בחנות עם סימון \"הדגמה\"." : "במצב חי הן אינן מוצגות ללקוחות."}</span>
          <form action={compatAction}>
            <input type="hidden" name="op" value="clear_demo" />
            <button className="btn-outline btn-sm">מחיקת כל תוצאות ההדגמה</button>
          </form>
        </div>
      )}

      <section className="card p-4">
        <h2 className="mb-3 text-lg font-bold text-navy-900">הזנת תוצאות בדיקה</h2>
        <form className="mb-4 flex flex-wrap gap-2">
          <select name="product" defaultValue={productId} className="input max-w-sm" aria-label="מצלמה">
            {cams.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select name="model" defaultValue={modelId} className="input max-w-sm" aria-label="מקליט">
            {models.map((m) => <option key={m.id} value={m.id}>{m.brand} — {m.model}</option>)}
          </select>
          <button className="btn-navy btn-sm">בחירה</button>
        </form>
        {cam && modelId ? (
          <form action={compatAction} className="space-y-3">
            <input type="hidden" name="op" value="save_results" />
            <input type="hidden" name="product_id" value={cam.id} />
            <input type="hidden" name="nvr_model_id" value={modelId} />
            <input type="hidden" name="return_to" value={returnTo} />
            <div><label className="label" htmlFor="fw">גרסת קושחה שנבדקה</label><input id="fw" name="firmware" defaultValue={current[0]?.firmware} className="input max-w-xs" dir="ltr" /></div>
            {(cam.compat_features.length ? cam.compat_features : ["live_record"]).map((f) => {
              const r = current.find((x) => x.feature === f);
              return (
                <div key={f} className="grid gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-[180px_220px_1fr] md:items-center">
                  <span className="font-semibold">{COMPAT_FEATURE_LABELS[f]}</span>
                  <select name={`status_${f}`} defaultValue={r?.status ?? "untested"} className="input" aria-label={`סטטוס ${COMPAT_FEATURE_LABELS[f]}`}>
                    {Object.entries(COMPAT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <input name={`notes_${f}`} defaultValue={r?.notes} placeholder="הערה ללקוח (אופציונלי)" className="input" aria-label="הערה" />
                  {r?.is_demo && <span className="text-xs text-amber-800 md:col-span-3">תוצאה זו היא נתון הדגמה. שמירה תהפוך אותה לתוצאת בדיקה אמיתית.</span>}
                </div>
              );
            })}
            <button className="btn-primary btn-sm">שמירת תוצאות</button>
          </form>
        ) : (
          <p className="text-sm text-slate-500">הוסיפו מצלמה (סמנו &quot;מצלמה&quot; בעריכת מוצר) ודגם מקליט.</p>
        )}
      </section>

      <section className="card p-4">
        <h2 className="mb-3 text-lg font-bold text-navy-900">יצרנים ודגמי מקליטים</h2>
        <ul className="space-y-3 text-sm">
          {brands.map((b) => (
            <li key={b.id}>
              <strong>{b.name}</strong> <span className="text-xs text-slate-400">(סדר {b.priority})</span>
              <ul className="ms-4 mt-1 space-y-1">
                {models.filter((m) => m.brand_id === b.id).map((m) => (
                  <li key={m.id} className="flex items-center gap-2">
                    <span dir="ltr">{m.model}</span>
                    <span className="text-xs text-slate-400">{results.filter((r) => r.nvr_model_id === m.id).length} תוצאות</span>
                    <form action={compatAction}>
                      <input type="hidden" name="op" value="delete_model" />
                      <input type="hidden" name="model_id" value={m.id} />
                      <button className="text-xs text-red-700 underline">מחיקה</button>
                    </form>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <form action={compatAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="op" value="add_model" />
            <select name="brand_id" className="input max-w-[160px]" aria-label="יצרן">{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <input name="model" required placeholder="דגם מקליט" className="input max-w-[200px]" dir="ltr" aria-label="דגם" />
            <button className="btn-outline btn-sm">+ דגם</button>
          </form>
          <form action={compatAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="op" value="add_brand" />
            <input name="name" required placeholder="יצרן חדש" className="input max-w-[200px]" aria-label="יצרן חדש" />
            <input name="priority" defaultValue={50} className="input w-20" aria-label="סדר" />
            <button className="btn-outline btn-sm">+ יצרן</button>
          </form>
        </div>
      </section>

      <section className="card overflow-x-auto p-4">
        <h2 className="mb-3 text-lg font-bold text-navy-900">כל התוצאות</h2>
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-right text-slate-500"><tr><th>מצלמה</th><th>מקליט</th><th>יכולת</th><th>סטטוס</th><th>נבדק</th></tr></thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1">{cams.find((c) => c.id === r.product_id)?.name}</td>
                <td dir="ltr" className="text-right">{models.find((m) => m.id === r.nvr_model_id)?.model}</td>
                <td>{COMPAT_FEATURE_LABELS[r.feature]}</td>
                <td>{COMPAT_STATUS_LABELS[r.status]}{r.is_demo && <span className="badge ms-1 bg-amber-100 text-amber-800">הדגמה</span>}</td>
                <td>{formatDate(r.tested_at, false)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
