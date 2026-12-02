import { notFound } from "next/navigation";
import { queryOne } from "@/lib/db";
import { business } from "@/lib/config";
import { SHIP_METHOD_LABELS } from "@/lib/format";
import type { OrderRow } from "@/lib/orders";
import { PrintButton } from "@/components/admin/PrintButton";

/** תווית משלוח להדגמה. ספק שליחויות אמיתי מחזיר קובץ תווית (PDF/ZPL) משלו. */
export default async function LabelPage({ params }: PageProps<"/admin/orders/[id]/label">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const o = await queryOne<OrderRow>(`SELECT * FROM orders WHERE id = $1`, [id]);
  if (!o || !o.tracking_number) notFound();
  const b = business();
  return (
    <div className="mx-auto max-w-md space-y-3">
      <PrintButton label="הדפסת תווית" />
      <div className="border-4 border-black bg-white p-5 font-mono text-black">
        {o.shipping_provider === "demo" && <p className="mb-2 border border-black p-1 text-center text-sm font-bold">תווית הדגמה — לא לשימוש</p>}
        <p className="text-sm">שולח: {b.storeName} · {b.phone}</p>
        <hr className="my-2 border-black" />
        <p className="text-xl font-bold">{o.customer_name}</p>
        <p>{o.ship_street} {o.ship_house}{o.ship_apartment && `/${o.ship_apartment}`}</p>
        <p className="text-lg font-bold">{o.ship_city} {o.ship_zip}</p>
        <p dir="ltr" className="text-right">{o.customer_phone}</p>
        <hr className="my-2 border-black" />
        <p>{o.carrier_name} · {SHIP_METHOD_LABELS[o.ship_method]}</p>
        <p className="text-center text-3xl font-bold tracking-widest" dir="ltr">{o.tracking_number}</p>
        <p className="text-center text-sm" dir="ltr">{o.order_number}</p>
      </div>
    </div>
  );
}
