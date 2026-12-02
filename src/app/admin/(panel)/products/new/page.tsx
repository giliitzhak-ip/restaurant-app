import { query } from "@/lib/db";
import { ProductForm } from "@/components/admin/ProductForm";
import { Flash } from "@/components/admin/Flash";

export default async function NewProduct({ searchParams }: PageProps<"/admin/products/new">) {
  const categories = await query<{ id: number; name: string; regulated: boolean }>(`SELECT id, name, regulated FROM categories ORDER BY sort_order`);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy-900">מוצר חדש</h1>
      <Flash sp={await searchParams} />
      <p className="text-sm text-slate-600">שמרו את פרטי המוצר, ולאחר מכן הוסיפו וריאנטים (מק״ט, מחיר, מלאי ומיקום מדף){" "}ורכיבי ערכה.</p>
      <ProductForm categories={categories} />
    </div>
  );
}
