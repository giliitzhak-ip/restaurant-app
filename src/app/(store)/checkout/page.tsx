import type { Metadata } from "next";
import { checkoutAvailability, getPaymentProvider } from "@/lib/payments";
import { reservationMinutes } from "@/lib/config";
import { CheckoutForm } from "./CheckoutForm";

export const metadata: Metadata = { title: "תשלום" };

export default function CheckoutPage() {
  const availability = checkoutAvailability();
  const provider = getPaymentProvider();
  return (
    <div className="container-page py-6">
      <h1 className="mb-1 text-2xl font-extrabold text-navy-900 sm:text-3xl">פרטים ותשלום</h1>
      <p className="mb-5 text-sm text-slate-600">רכישה כאורח — ללא צורך בהרשמה. התשלום מתבצע בדף מאובטח של חברת הסליקה; אנחנו לא רואים ולא שומרים את פרטי הכרטיס.</p>
      {!availability.allowed ? (
        <div role="alert" className="card border-red-200 bg-red-50 p-5 text-red-800" data-testid="checkout-blocked">
          <strong>לא ניתן להשלים רכישה כרגע.</strong> {availability.reason}
        </div>
      ) : (
        <CheckoutForm demo={provider.isDemo} reservationMinutes={reservationMinutes()} />
      )}
    </div>
  );
}
