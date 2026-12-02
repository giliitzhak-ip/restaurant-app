"use client";

import { useActionState } from "react";
import { trackOrder, type FormState } from "../actions";

export function TrackForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(trackOrder, null);
  return (
    <form action={action} className="card space-y-4 p-5">
      <div>
        <label htmlFor="t-num" className="label">מספר הזמנה</label>
        <input id="t-num" name="order_number" className="input" dir="ltr" placeholder="SM-10001" required autoCapitalize="characters" />
      </div>
      <div>
        <label htmlFor="t-contact" className="label">דוא״ל או טלפון</label>
        <input id="t-contact" name="contact" className="input" dir="ltr" required autoComplete="email" />
      </div>
      {state && !state.ok && <p role="alert" className="text-sm text-red-700">{state.message}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "מחפש..." : "הצגת סטטוס"}</button>
    </form>
  );
}
