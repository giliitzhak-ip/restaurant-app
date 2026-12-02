import type { Metadata } from "next";
import Link from "next/link";
import { business } from "@/lib/config";
import { ServiceForm } from "./ServiceForm";

export const metadata: Metadata = { title: "שירות לקוחות" };

export default async function ServicePage({ searchParams }: PageProps<"/service">) {
  const sp = await searchParams;
  const type = typeof sp.type === "string" && ["question", "cancel", "return", "warranty"].includes(sp.type) ? sp.type : "question";
  const order = typeof sp.order === "string" ? sp.order.slice(0, 30) : "";
  const b = business();
  return (
    <div className="container-page grid max-w-5xl gap-6 py-8 lg:grid-cols-[1fr_320px]">
      <div>
        <h1 className="mb-2 text-2xl font-extrabold text-navy-900">שירות לקוחות</h1>
        <p className="mb-5 text-slate-600">שאלה על מוצר, בקשת ביטול, החזרת מוצר או אחריות — מלאו את הטופס ונחזור אליכם תוך יום עסקים.</p>
        <ServiceForm defaultType={type} defaultOrder={order} />
      </div>
      <aside className="space-y-4">
        <div className="card p-5 text-sm">
          <h2 className="mb-2 font-bold text-navy-900">דרכים נוספות</h2>
          <p>טלפון: <a href={`tel:${b.phone}`} className="font-semibold text-teal-600" dir="ltr">{b.phone}</a></p>
          {b.whatsapp && <p>וואטסאפ: <a href={`https://wa.me/${b.whatsapp}`} className="font-semibold text-teal-600" dir="ltr">{b.whatsapp}</a></p>}
          <p>דוא״ל: <a href={`mailto:${b.email}`} className="font-semibold text-teal-600">{b.email}</a></p>
          <p className="mt-2 text-slate-500">{b.hours}</p>
        </div>
        <div className="card p-5 text-sm">
          <h2 className="mb-2 font-bold text-navy-900">ביטול עסקה</h2>
          <p className="text-slate-700">ניתן לבטל עסקה תוך 14 יום מקבלת המוצר, בהתאם לחוק הגנת הצרכן. פרטים מלאים ב<Link href="/policies/returns" className="underline">מדיניות הביטולים וההחזרות</Link>.</p>
        </div>
      </aside>
    </div>
  );
}
