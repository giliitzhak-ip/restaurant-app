import { saveProduct } from "@/app/admin/actions";

export type ProductEdit = {
  id: number;
  name: string;
  slug: string;
  category_id: number;
  kind: string;
  brand: string | null;
  model: string | null;
  short_description: string;
  description: string;
  includes: string[];
  specs: { label: string; value: string }[];
  warranty: string;
  images: string[];
  variant_label: string | null;
  status: string;
  is_demo: boolean;
  featured: boolean;
  is_camera: boolean;
  compat_features: string[];
  reg_number: string | null;
  reg_expiry: string | null;
  reg_label_url: string | null;
  reg_public_use_approved: boolean;
  reg_storage_shipping_ok: boolean;
  reg_notes: string | null;
};

const FEATURES = [
  ["live_record", "צפייה והקלטה"],
  ["motion", "זיהוי תנועה"],
  ["analytics", "אנליטיקה"],
  ["ptz", "PTZ"],
];

export function ProductForm({ p, categories }: { p?: ProductEdit; categories: { id: number; name: string; regulated: boolean }[] }) {
  const regulated = p ? categories.find((c) => c.id === p.category_id)?.regulated : false;
  const expiry = p?.reg_expiry ? new Date(p.reg_expiry).toISOString().slice(0, 10) : "";
  return (
    <form action={saveProduct} className="card space-y-4 p-4" encType="multipart/form-data">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-3 md:grid-cols-2">
        <div><label className="label" htmlFor="p-name">שם המוצר</label><input id="p-name" name="name" defaultValue={p?.name} required className="input" /></div>
        <div><label className="label" htmlFor="p-slug">כתובת (slug, באנגלית)</label><input id="p-slug" name="slug" defaultValue={p?.slug} required className="input" dir="ltr" pattern="[a-z0-9-]+" /></div>
        <div>
          <label className="label" htmlFor="p-cat">קטגוריה</label>
          <select id="p-cat" name="category_id" defaultValue={p?.category_id} className="input">
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.regulated ? " (מפוקחת)" : ""}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="p-kind">סוג</label>
          <select id="p-kind" name="kind" defaultValue={p?.kind ?? "simple"} className="input">
            <option value="simple">מוצר רגיל (מלאי משלו)</option>
            <option value="kit">ערכה (מלאי לפי רכיבים)</option>
          </select>
        </div>
        <div><label className="label" htmlFor="p-brand">מותג</label><input id="p-brand" name="brand" defaultValue={p?.brand ?? ""} className="input" /></div>
        <div><label className="label" htmlFor="p-model">דגם</label><input id="p-model" name="model" defaultValue={p?.model ?? ""} className="input" dir="ltr" /></div>
      </div>
      <div><label className="label" htmlFor="p-short">תיאור קצר</label><input id="p-short" name="short_description" defaultValue={p?.short_description} className="input" /></div>
      <div><label className="label" htmlFor="p-desc">תיאור מלא</label><textarea id="p-desc" name="description" defaultValue={p?.description} rows={4} className="input" /></div>
      <div className="grid gap-3 md:grid-cols-2">
        <div><label className="label" htmlFor="p-inc">מה כלול (שורה לכל פריט)</label><textarea id="p-inc" name="includes" defaultValue={p?.includes.join("\n")} rows={5} className="input" /></div>
        <div><label className="label" htmlFor="p-specs">מפרט (שורה לכל נתון בפורמט &quot;שם: ערך&quot;)</label><textarea id="p-specs" name="specs" defaultValue={p?.specs.map((s) => `${s.label}: ${s.value}`).join("\n")} rows={5} className="input" /></div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div><label className="label" htmlFor="p-war">אחריות</label><input id="p-war" name="warranty" defaultValue={p?.warranty} className="input" /></div>
        <div><label className="label" htmlFor="p-vl">שם בחירת הווריאנט (למשל &quot;אורך כבל&quot;)</label><input id="p-vl" name="variant_label" defaultValue={p?.variant_label ?? ""} className="input" /></div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div><label className="label" htmlFor="p-img">תמונות (כתובת לכל שורה — הראשונה ראשית)</label><textarea id="p-img" name="images" defaultValue={p?.images.join("\n")} rows={3} className="input" dir="ltr" /></div>
        <div>
          <label className="label" htmlFor="p-up">העלאת תמונה (PNG/JPG/WEBP עד 5MB)</label>
          <input id="p-up" name="upload" type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm" />
          {p && p.images.length > 0 && (
            <div className="mt-2 flex gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.images.map((src) => <img key={src} src={src} alt="" className="h-16 w-16 rounded border object-cover" />)}
            </div>
          )}
        </div>
      </div>
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="label">מאפיינים</legend>
        <label className="flex items-center gap-1"><input type="checkbox" name="featured" defaultChecked={p?.featured} className="h-4 w-4" /> מוצג בדף הבית</label>
        <label className="flex items-center gap-1"><input type="checkbox" name="is_demo" defaultChecked={p?.is_demo ?? false} className="h-4 w-4" /> נתוני הדגמה (מציג אזהרה ללקוח)</label>
        <label className="flex items-center gap-1"><input type="checkbox" name="is_camera" defaultChecked={p?.is_camera} className="h-4 w-4" /> מצלמה — כלול בבורר התאימות</label>
      </fieldset>
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="label">יכולות שרלוונטיות לבדיקת תאימות</legend>
        {FEATURES.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1"><input type="checkbox" name="compat_features" value={k} defaultChecked={p?.compat_features.includes(k)} className="h-4 w-4" /> {l}</label>
        ))}
      </fieldset>

      <fieldset className={`rounded-xl border p-3 ${regulated ? "border-red-300 bg-red-50/50" : "border-slate-200"}`}>
        <legend className="px-1 text-sm font-bold text-navy-900">מוצר מפוקח (תכשירי הדברה) {regulated ? "— חובה לפני פרסום" : "— רלוונטי רק לקטגוריה מפוקחת"}</legend>
        <div className="grid gap-3 md:grid-cols-3">
          <div><label className="label" htmlFor="r-num">מספר רישום</label><input id="r-num" name="reg_number" defaultValue={p?.reg_number ?? ""} className="input" dir="ltr" /></div>
          <div><label className="label" htmlFor="r-exp">תוקף רישום</label><input id="r-exp" name="reg_expiry" type="date" defaultValue={expiry} className="input" dir="ltr" /></div>
          <div><label className="label" htmlFor="r-label">קישור לתווית מאושרת</label><input id="r-label" name="reg_label_url" defaultValue={p?.reg_label_url ?? ""} className="input" dir="ltr" /></div>
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-1"><input type="checkbox" name="reg_public_use_approved" defaultChecked={p?.reg_public_use_approved} className="h-4 w-4" /> אושר כמתאים לשימוש הקהל הרחב</label>
          <label className="flex items-center gap-1"><input type="checkbox" name="reg_storage_shipping_ok" defaultChecked={p?.reg_storage_shipping_ok} className="h-4 w-4" /> נבדקו דרישות האחסון והמשלוח</label>
        </div>
        <div className="mt-2"><label className="label" htmlFor="r-notes">הערות רגולציה</label><input id="r-notes" name="reg_notes" defaultValue={p?.reg_notes ?? ""} className="input" /></div>
      </fieldset>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="p-status">סטטוס</label>
          <select id="p-status" name="status" defaultValue={p?.status ?? "draft"} className="input">
            <option value="draft">טיוטה (לא מוצג)</option>
            <option value="active">פעיל (מוצג בחנות)</option>
            <option value="archived">בארכיון</option>
          </select>
        </div>
        <button className="btn-primary">שמירת מוצר</button>
      </div>
    </form>
  );
}
