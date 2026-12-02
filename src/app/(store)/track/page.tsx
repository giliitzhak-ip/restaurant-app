import type { Metadata } from "next";
import { TrackForm } from "./TrackForm";

export const metadata: Metadata = { title: "מעקב הזמנה" };

export default function TrackPage() {
  return (
    <div className="container-page max-w-lg py-8">
      <h1 className="mb-2 text-2xl font-extrabold text-navy-900">מעקב הזמנה</h1>
      <p className="mb-5 text-slate-600">הזינו את מספר ההזמנה (למשל SM-10001) ואת הדוא״ל או הטלפון שהזנתם בהזמנה.</p>
      <TrackForm />
    </div>
  );
}
