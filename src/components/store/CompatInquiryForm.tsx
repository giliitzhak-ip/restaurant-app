"use client";

import { useActionState } from "react";
import { submitCompatInquiry, type FormState } from "@/app/(store)/actions";
import { Field } from "./Field";

export function CompatInquiryForm({ productId, cameraModel, nvrBrand, nvrModel }: { productId?: number; cameraModel?: string; nvrBrand?: string; nvrModel?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitCompatInquiry, null);
  if (state?.ok) return <p role="status" className="rounded-xl bg-teal-50 p-3 text-teal-600">{state.message}</p>;
  return (
    <form action={action} className="space-y-3" noValidate>
      {productId && <input type="hidden" name="product_id" value={productId} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="nvr_brand" label="יצרן המקליט" defaultValue={nvrBrand} errors={state?.errors} required />
        <Field name="nvr_model" label="דגם המקליט" defaultValue={nvrModel} errors={state?.errors} required dir="ltr" />
        <Field name="camera_model" label="דגם המצלמה" defaultValue={cameraModel} errors={state?.errors} required dir="ltr" />
        <Field name="name" label="שם" errors={state?.errors} required autoComplete="name" />
        <Field name="phone" label="טלפון" type="tel" errors={state?.errors} autoComplete="tel" dir="ltr" />
        <Field name="email" label="דוא״ל" type="email" errors={state?.errors} autoComplete="email" dir="ltr" />
      </div>
      <div>
        <label className="label" htmlFor="inq-msg">הערות (גרסת קושחה, מה חשוב לכם שיעבוד)</label>
        <textarea id="inq-msg" name="message" rows={2} className="input" />
      </div>
      {state && !state.ok && <p role="alert" className="text-sm text-red-700">{state.message}</p>}
      <button className="btn-navy" disabled={pending}>{pending ? "שולח..." : "שליחת בירור תאימות"}</button>
    </form>
  );
}
