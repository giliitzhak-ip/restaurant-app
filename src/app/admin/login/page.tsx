import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "כניסת מנהל" };

export default async function LoginPage() {
  if (await currentAdmin()) redirect("/admin");
  return (
    <main className="flex flex-1 items-center justify-center bg-navy-900 px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo-mark.svg" alt="" className="h-10 w-10" />
          <div>
            <h1 className="text-lg font-bold text-navy-900">ניהול החנות</h1>
            <p className="text-xs text-slate-500">מבט חכם | SMART MABAT</p>
          </div>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
