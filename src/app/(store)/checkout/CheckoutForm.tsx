"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatILS } from "@/lib/format";
import { useCart } from "@/components/store/CartProvider";
import { useQuote } from "@/components/store/useQuote";

function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** מפתח אידמפוטנטיות לניסיון תשלום — נשמר לאותו תוכן סל, כך שלחיצה כפולה/רענון לא יוצרים הזמנה שנייה */
function checkoutKeyFor(cartSig: string) {
  try {
    const stored = JSON.parse(sessionStorage.getItem("sm_checkout_key") || "null") as { sig: string; key: string } | null;
    if (stored?.sig === cartSig) return stored.key;
    const key = newKey();
    sessionStorage.setItem("sm_checkout_key", JSON.stringify({ sig: cartSig, key }));
    return key;
  } catch {
    return newKey();
  }
}

type CFieldProps = {
  errors: Record<string, string>;
  name: string;
  inputName?: string;
  label: string;
  type?: string;
  auto?: string;
  dir?: string;
  required?: boolean;
  className?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
};

/** שדה בטופס התשלום. name בפורמט "קבוצה.שדה" כדי להתאים לשגיאות מהשרת */
function CField({ errors, name, inputName, label, type = "text", auto, dir, required = true, className = "", inputMode }: CFieldProps) {
  const field = inputName ?? name.split(".").pop()!;
  const error = errors[name];
  return (
    <div className={className}>
      <label htmlFor={`c-${field}`} className="label">
        {label}
        {required && <span className="text-red-600" aria-hidden> *</span>}
      </label>
      <input
        id={`c-${field}`}
        name={field}
        type={type}
        autoComplete={auto}
        dir={dir}
        inputMode={inputMode}
        required={required}
        className={`input ${error ? "border-red-500" : ""}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `c-${field}-err` : undefined}
      />
      {error && <p id={`c-${field}-err`} className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function CheckoutForm({ demo, reservationMinutes }: { demo: boolean; reservationMinutes: number }) {
  const { items, ready } = useCart();
  const { quote, error: quoteError } = useQuote(items, ready);
  const [method, setMethod] = useState<"courier" | "pickup_point">("courier");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [business, setBusiness] = useState(false);
  const cartSig = useMemo(() => JSON.stringify(items), [items]);

  if (!ready || (!quote && !quoteError)) return <p className="text-slate-500">טוען...</p>;
  if (quoteError) return <p role="alert" className="text-red-700">{quoteError}</p>;
  if (!quote || !quote.lines.length) {
    return (
      <div className="card p-8 text-center">
        <p className="mb-4">הסל ריק.</p>
        <Link href="/" className="btn-primary">חזרה לחנות</Link>
      </div>
    );
  }
  const shipping = method === "courier" ? quote.shipping.courier : quote.shipping.pickup_point;
  const total = quote.subtotal + shipping;
  const err = (k: string) => errors[k];

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    setSubmitting(true);
    setFormError(null);
    setDetails([]);
    setErrors({});
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkoutKey: checkoutKeyFor(cartSig),
          items,
          customer: { name: s("name"), email: s("email"), phone: s("phone") },
          shipping: { method, city: s("city"), street: s("street"), house: s("house"), apartment: s("apartment"), zip: s("zip"), notes: s("notes") },
          business: { name: s("business_name"), id: s("business_id") },
          marketingOptIn: f.get("marketing") === "on",
          termsAccepted: f.get("terms") === "on",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors ?? {});
        setFormError(data.error ?? "אירעה שגיאה");
        if (Array.isArray(data.details)) setDetails(data.details.map((d: unknown) => (typeof d === "string" ? d : `מק״ט ${(d as { sku: string }).sku}: זמינות ${(d as { available: number }).available}`)));
        if (data.code === "OUT_OF_STOCK" || data.code === "PAYMENT_PROVIDER") sessionStorage.removeItem("sm_checkout_key");
        setSubmitting(false);
        document.getElementById("checkout-error")?.focus();
        return;
      }
      window.location.assign(data.redirectUrl);
    } catch {
      setFormError("בעיית תקשורת. בדקו את החיבור ונסו שוב.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <fieldset className="card space-y-3 p-4">
          <legend className="px-1 text-lg font-bold text-navy-900">פרטי התקשרות</legend>
          <CField errors={errors} name="customer.name" label="שם מלא" auto="name" />
          <div className="grid gap-3 sm:grid-cols-2">
            <CField errors={errors} name="customer.phone" label="טלפון נייד" type="tel" auto="tel" dir="ltr" inputMode="tel" />
            <CField errors={errors} name="customer.email" label="דוא״ל (לאישור ומעקב)" type="email" auto="email" dir="ltr" inputMode="email" />
          </div>
        </fieldset>

        <fieldset className="card space-y-3 p-4">
          <legend className="px-1 text-lg font-bold text-navy-900">משלוח</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["courier", "pickup_point"] as const).map((m) => (
              <label key={m} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-300 p-3 has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50">
                <input type="radio" name="ship_method" value={m} checked={method === m} onChange={() => setMethod(m)} className="mt-1 h-5 w-5 accent-teal-600" />
                <span>
                  <span className="block font-semibold">{m === "courier" ? "שליח עד הבית" : "איסוף מנקודת חלוקה"}</span>
                  <span className="block text-sm text-slate-600">
                    {(m === "courier" ? quote.shipping.courier : quote.shipping.pickup_point) ? formatILS(m === "courier" ? quote.shipping.courier : quote.shipping.pickup_point) : "חינם"} · {m === "courier" ? quote.shipping.courierDays : quote.shipping.pickupDays}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <CField errors={errors} name="shipping.city" label="עיר / יישוב" auto="address-level2" />
          {method === "courier" ? (
            <div className="grid grid-cols-6 gap-3">
              <CField errors={errors} name="shipping.street" label="רחוב" auto="address-line1" className="col-span-6 sm:col-span-3" />
              <CField errors={errors} name="shipping.house" label="מס׳ בית" className="col-span-2 sm:col-span-1" inputMode="numeric" />
              <CField errors={errors} name="shipping.apartment" label="דירה" required={false} className="col-span-2 sm:col-span-1" />
              <CField errors={errors} name="shipping.zip" label="מיקוד" required={false} auto="postal-code" inputMode="numeric" className="col-span-2 sm:col-span-1" />
            </div>
          ) : (
            <p className="text-sm text-slate-600">נקודת החלוקה הקרובה לעיר שבחרתם תישלח אליכם במייל עם יציאת המשלוח.</p>
          )}
          <div>
            <label htmlFor="c-notes" className="label">הערות לשליח</label>
            <textarea id="c-notes" name="notes" rows={2} className="input" placeholder="קומה, קוד כניסה, שעות נוחות..." />
          </div>
        </fieldset>

        <fieldset className="card space-y-3 p-4">
          <legend className="px-1 text-lg font-bold text-navy-900">חשבונית</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={business} onChange={(e) => setBusiness(e.target.checked)} className="h-5 w-5 accent-teal-600" />
            חשבונית על שם עסק
          </label>
          {business && (
            <div className="grid gap-3 sm:grid-cols-2">
              <CField errors={errors} name="business.name" inputName="business_name" label="שם העסק" required={false} />
              <CField errors={errors} name="business.id" inputName="business_id" label="ח.פ / עוסק מורשה" required={false} inputMode="numeric" dir="ltr" />
            </div>
          )}
        </fieldset>
      </div>

      <aside className="card h-fit space-y-3 p-4 lg:sticky lg:top-24">
        <h2 className="text-lg font-bold text-navy-900">ההזמנה שלך</h2>
        <ul className="space-y-2 text-sm">
          {quote.lines.map((l) => (
            <li key={l.variant_id} className="flex justify-between gap-2">
              <span>{l.product_name}{l.variant_name ? ` (${l.variant_name})` : ""} × {l.qty}{l.problem && <strong className="block text-red-700">{l.problem}</strong>}</span>
              <span className="shrink-0 font-semibold">{formatILS(l.line_total)}</span>
            </li>
          ))}
        </ul>
        <hr />
        <div className="flex justify-between text-sm"><span>סכום ביניים</span><span>{formatILS(quote.subtotal)}</span></div>
        <div className="flex justify-between text-sm"><span>משלוח</span><span data-testid="shipping-cost">{shipping ? formatILS(shipping) : "חינם"}</span></div>
        <div className="flex justify-between text-lg font-extrabold text-navy-900"><span>סה״כ לתשלום</span><span data-testid="total">{formatILS(total)}</span></div>
        <p className="text-xs text-slate-500">כולל מע״מ. המחיר הסופי מחושב מחדש בשרת בעת המעבר לתשלום.</p>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="terms" className="mt-0.5 h-5 w-5 shrink-0 accent-teal-600" aria-invalid={err("termsAccepted") ? true : undefined} />
          <span>
            קראתי ואני מסכים/ה ל<Link href="/policies/terms" target="_blank" className="underline">תנאי הרכישה</Link>, ל<Link href="/policies/returns" target="_blank" className="underline">מדיניות הביטולים</Link> ול<Link href="/policies/privacy" target="_blank" className="underline">מדיניות הפרטיות</Link>.
          </span>
        </label>
        {err("termsAccepted") && <p className="text-sm text-red-700">{err("termsAccepted")}</p>}
        <label className="flex items-start gap-2 text-sm text-slate-600">
          <input type="checkbox" name="marketing" className="mt-0.5 h-5 w-5 shrink-0 accent-teal-600" />
          <span>אשמח לקבל עדכונים ומבצעים בדוא״ל (לא חובה)</span>
        </label>

        {formError && (
          <div id="checkout-error" tabIndex={-1} role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800" data-testid="checkout-error">
            {formError}
            {details.length > 0 && <ul className="mt-1 list-disc ps-5">{details.map((d) => <li key={d}>{d}</li>)}</ul>}
            {details.length > 0 && <Link href="/cart" className="mt-2 inline-block font-semibold underline">חזרה לסל לעדכון</Link>}
          </div>
        )}
        <button type="submit" className="btn-primary w-full text-lg" disabled={submitting || quote.lines.some((l) => l.problem)}>
          {submitting ? "מעבירים לדף התשלום..." : `מעבר לתשלום מאובטח · ${formatILS(total)}`}
        </button>
        <p className="text-xs text-slate-500">
          לאחר המעבר נשריין עבורכם את המלאי ל-{reservationMinutes} דקות.
          {demo && <strong className="block text-amber-800">מצב הדגמה: יוצג דף סליקה מדומה, ללא חיוב.</strong>}
        </p>
      </aside>
    </form>
  );
}
