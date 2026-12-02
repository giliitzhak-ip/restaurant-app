"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, null);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="a-email" className="label">דוא״ל</label>
        <input id="a-email" name="email" type="email" autoComplete="username" required className="input" dir="ltr" />
      </div>
      <div>
        <label htmlFor="a-pass" className="label">סיסמה</label>
        <input id="a-pass" name="password" type="password" autoComplete="current-password" required className="input" dir="ltr" />
      </div>
      {state?.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button className="btn-navy w-full" disabled={pending}>{pending ? "מתחבר..." : "כניסה"}</button>
    </form>
  );
}
