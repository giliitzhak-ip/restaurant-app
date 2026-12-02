"use client";

import Link from "next/link";
import { useEffect } from "react";
import { formatILS } from "@/lib/format";
import { useCart } from "@/components/store/CartProvider";
import { useQuote } from "@/components/store/useQuote";

export function CartView() {
  const { items, ready, setQty, remove } = useCart();
  const { quote, error } = useQuote(items, ready);

  // הסרת פריטים שאינם זמינים עוד בשרת
  useEffect(() => {
    if (!quote) return;
    const known = new Set(quote.lines.map((l) => l.variant_id));
    items.filter((i) => !known.has(i.variantId)).forEach((i) => remove(i.variantId));
  }, [quote, items, remove]);

  if (!ready || (!quote && !error)) return <p className="text-slate-500">טוען את הסל...</p>;
  if (error) return <p role="alert" className="text-red-700">{error}</p>;
  if (!quote || !quote.lines.length) {
    return (
      <div className="card p-8 text-center">
        <p className="mb-4 text-slate-600">הסל ריק.</p>
        <Link href="/" className="btn-primary">להתחלת קנייה</Link>
      </div>
    );
  }
  const hasProblems = quote.lines.some((l) => l.problem);
  const freeLeft = quote.shipping.freeThreshold - quote.subtotal;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <ul className="space-y-3" aria-label="פריטים בסל">
        {quote.lines.map((l) => (
          <li key={l.variant_id} className="card flex gap-3 p-3" data-testid="cart-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.image ?? "/images/demo/regulated.svg"} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Link href={`/product/${l.slug}`} className="font-bold text-navy-900 hover:text-teal-600">{l.product_name}</Link>
              {l.variant_name && <span className="text-sm text-slate-600">{l.variant_name}</span>}
              <span className="text-xs text-slate-400" dir="ltr">{l.sku}</span>
              {l.problem && <span className="text-sm font-semibold text-red-700">{l.problem}</span>}
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center rounded-lg border border-slate-300">
                  <button type="button" className="h-10 w-10" onClick={() => (l.qty > 1 ? setQty(l.variant_id, l.qty - 1) : remove(l.variant_id))} aria-label={`הפחתת כמות ${l.product_name}`}>−</button>
                  <span className="w-8 text-center" aria-live="polite">{l.qty}</span>
                  <button type="button" className="h-10 w-10 disabled:opacity-30" disabled={l.qty >= l.available} onClick={() => setQty(l.variant_id, l.qty + 1)} aria-label={`הוספת כמות ${l.product_name}`}>+</button>
                </div>
                <span className="font-bold">{formatILS(l.line_total)}</span>
                <button type="button" onClick={() => remove(l.variant_id)} className="text-sm text-slate-500 underline hover:text-red-700">הסרה</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <aside className="card h-fit space-y-3 p-4 lg:sticky lg:top-24">
        <h2 className="text-lg font-bold text-navy-900">סיכום</h2>
        <div className="flex justify-between"><span>סכום ביניים</span><span className="font-semibold">{formatILS(quote.subtotal)}</span></div>
        <div className="space-y-1 text-sm text-slate-600">
          <div className="flex justify-between"><span>שליח עד הבית ({quote.shipping.courierDays})</span><span>{quote.shipping.courier ? formatILS(quote.shipping.courier) : "חינם"}</span></div>
          <div className="flex justify-between"><span>נקודת איסוף ({quote.shipping.pickupDays})</span><span>{quote.shipping.pickup_point ? formatILS(quote.shipping.pickup_point) : "חינם"}</span></div>
        </div>
        {freeLeft > 0 && <p className="rounded-lg bg-teal-50 p-2 text-sm text-teal-600">חסרים {formatILS(freeLeft)} למשלוח חינם</p>}
        <p className="text-xs text-slate-500">המחירים כוללים מע״מ. בחירת שיטת המשלוח והסכום הסופי יוצגו בדף התשלום.</p>
        {hasProblems ? (
          <p role="alert" className="text-sm font-semibold text-red-700">יש לעדכן את הכמויות המסומנות לפני המשך.</p>
        ) : (
          <Link href="/checkout" className="btn-primary w-full">המשך לתשלום</Link>
        )}
      </aside>
    </div>
  );
}
