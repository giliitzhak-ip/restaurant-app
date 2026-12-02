import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { queryOne } from "@/lib/db";
import { storeMode } from "@/lib/config";
import { formatILS } from "@/lib/format";
import { demoCancel, demoPay } from "./actions";

export const metadata: Metadata = { title: "דף סליקה להדגמה" };

export default async function DemoGateway({ params }: PageProps<"/demo-gateway/[session]">) {
  const { session } = await params;
  if (storeMode() === "live") notFound();
  const order = await queryOne<{ order_number: string; total_agorot: number; status: string; reservation_expires_at: string }>(
    `SELECT order_number, total_agorot, status, reservation_expires_at FROM orders WHERE payment_session_id = $1`,
    [session],
  );
  if (!order) notFound();
  const payable = order.status === "pending_payment" || order.status === "expired";
  return (
    <main className="flex min-h-full flex-1 items-start justify-center bg-slate-100 px-4 py-8">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="bg-slate-800 px-5 py-4 text-white">
          <p className="text-xs tracking-wider text-slate-300" dir="ltr">DEMO PAYMENT GATEWAY</p>
          <h1 className="text-lg font-bold">דף סליקה מדומה — לא מתבצע חיוב</h1>
        </div>
        <div className="space-y-4 p-5">
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            דף זה מחליף את דף התשלום המאובטח של ספק הסליקה עד לחיבור ספק אמיתי. אין להזין כאן פרטי כרטיס.
          </div>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt>בית עסק</dt><dd>מבט חכם | SMART MABAT</dd></div>
            <div className="flex justify-between"><dt>הזמנה</dt><dd dir="ltr">{order.order_number}</dd></div>
            <div className="flex justify-between text-lg font-bold"><dt>סכום</dt><dd data-testid="gateway-amount">{formatILS(order.total_agorot)}</dd></div>
          </dl>
          {payable ? (
            <div className="space-y-2">
              <form action={demoPay.bind(null, session, "success")}>
                <button className="btn w-full bg-green-600 text-white hover:bg-green-500">אישור תשלום (הדגמה)</button>
              </form>
              <form action={demoPay.bind(null, session, "fail")}>
                <button className="btn w-full bg-red-600 text-white hover:bg-red-500">דחיית תשלום (הדגמה)</button>
              </form>
              <details className="text-sm">
                <summary className="cursor-pointer text-slate-500">בדיקות מתקדמות</summary>
                <form action={demoPay.bind(null, session, "success_duplicate")} className="mt-2">
                  <button className="btn-outline btn-sm w-full">אישור + שליחת אותו אירוע 3 פעמים</button>
                </form>
              </details>
              <form action={demoCancel.bind(null, session)}>
                <button className="btn-outline w-full">חזרה לחנות ללא תשלום</button>
              </form>
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 p-3 text-sm">סשן התשלום אינו פעיל (סטטוס ההזמנה: {order.status}).</p>
          )}
        </div>
      </div>
    </main>
  );
}
