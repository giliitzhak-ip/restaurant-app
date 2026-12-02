import { isDemoMode } from "@/lib/config";

export function DemoBanner() {
  if (!isDemoMode()) return null;
  return (
    <div role="note" className="bg-amber-100 px-4 py-1.5 text-center text-xs sm:py-2 sm:text-sm text-amber-900">
      <strong>תצוגת בדיקה (הדגמה):</strong>
      <span className="hidden sm:inline"> מחירים, דגמים, מפרטים ונתוני תאימות הם להדגמה ודורשים אישור.</span> התשלום מדומה — לא יחויב כרטיס.
    </div>
  );
}
