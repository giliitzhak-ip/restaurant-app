"use client";

import { useActionState, useState } from "react";
import { submitServiceRequest, type FormState } from "../actions";
import { Field } from "@/components/store/Field";

const TYPES = [
  { v: "question", l: "שאלה כללית / על מוצר" },
  { v: "cancel", l: "ביטול הזמנה" },
  { v: "return", l: "החזרת מוצר" },
  { v: "warranty", l: "תקלה / אחריות" },
];

export function ServiceForm({ defaultType, defaultOrder }: { defaultType: string; defaultOrder: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitServiceRequest, null);
  const [type, setType] = useState(defaultType);
  if (state?.ok) return <p role="status" className="card bg-teal-50 p-5 text-teal-600" data-testid="service-success">{state.message}</p>;
  return (
    <form action={action} className="card space-y-4 p-5" noValidate>
      <fieldset>
        <legend className="label">נושא הפנייה</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {TYPES.map((t) => (
            <label key={t.v} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 p-3 text-sm has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50">
              <input type="radio" name="type" value={t.v} checked={type === t.v} onChange={() => setType(t.v)} className="h-5 w-5 accent-teal-600" />
              {t.l}
            </label>
          ))}
        </div>
      </fieldset>
      <Field name="order_number" label="מספר הזמנה" defaultValue={defaultOrder} errors={state?.errors} required={type !== "question"} dir="ltr" placeholder="SM-10001" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="name" label="שם מלא" errors={state?.errors} required autoComplete="name" />
        <Field name="phone" label="טלפון" type="tel" errors={state?.errors} autoComplete="tel" dir="ltr" hint="טלפון או דוא״ל — לפחות אחד" />
        <Field name="email" label="דוא״ל" type="email" errors={state?.errors} autoComplete="email" dir="ltr" className="sm:col-span-2" />
      </div>
      <div>
        <label htmlFor="s-msg" className="label">פירוט<span className="text-red-600" aria-hidden> *</span></label>
        <textarea id="s-msg" name="message" rows={4} className={`input ${state?.errors?.message ? "border-red-500" : ""}`} placeholder={type === "return" ? "איזה מוצר תרצו להחזיר ומה הסיבה?" : ""} />
        {state?.errors?.message && <p className="mt-1 text-sm text-red-700">{state.errors.message}</p>}
      </div>
      {state && !state.ok && <p role="alert" className="text-sm text-red-700">{state.message}</p>}
      <button className="btn-primary w-full sm:w-auto" disabled={pending}>{pending ? "שולח..." : "שליחת הפנייה"}</button>
    </form>
  );
}
