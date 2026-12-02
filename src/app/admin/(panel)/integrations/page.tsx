import { appUrl, storeMode } from "@/lib/config";
import { checkoutAvailability, getPaymentProvider } from "@/lib/payments";
import { getInvoiceProvider } from "@/lib/invoices";
import { getShippingProvider } from "@/lib/shipping";
import { getEmailProvider } from "@/lib/email";
import { getSetting } from "@/lib/settings";
import { query } from "@/lib/db";
import { demoSettingsAction } from "../../actions";
import { Flash } from "@/components/admin/Flash";

function Status({ ok, demo, text }: { ok: boolean; demo?: boolean; text?: string }) {
  if (demo) return <span className="badge bg-amber-100 text-amber-800">{text ?? "מצב הדגמה"}</span>;
  return ok ? <span className="badge bg-green-50 text-green-700">{text ?? "מוגדר"}</span> : <span className="badge bg-red-50 text-red-700">{text ?? "לא מוגדר"}</span>;
}

export default async function Integrations({ searchParams }: PageProps<"/admin/integrations">) {
  const pay = getPaymentProvider();
  const inv = getInvoiceProvider();
  const ship = getShippingProvider();
  const mail = getEmailProvider();
  const checkout = checkoutAvailability();
  const [failInvoice, failShipment, counts] = await Promise.all([
    getSetting("demo_fail_invoice", false),
    getSetting("demo_fail_shipment", false),
    query<{ demo_products: number; demo_compat: number; draft_pages: number; admins: number }>(
      `SELECT (SELECT count(*)::int FROM products WHERE is_demo AND status = 'active') AS demo_products,
              (SELECT count(*)::int FROM compat_results WHERE is_demo) AS demo_compat,
              (SELECT count(*)::int FROM content_pages WHERE needs_review) AS draft_pages,
              (SELECT count(*)::int FROM admin_users WHERE active) AS admins`,
    ),
  ]);
  const c = counts[0];
  const checklist: [boolean, string][] = [
    [storeMode() === "live", "STORE_MODE=live (מסתיר נתוני תאימות של הדגמה וחוסם סליקת הדגמה)"],
    [!pay.isDemo && pay.isConfigured(), "ספק סליקה אמיתי מחובר, כולל אימות webhook ודף תשלום מאובטח"],
    [!inv.isDemo && inv.isConfigured(), "מערכת הפקת חשבוניות/קבלות מחוברת"],
    [!ship.isDemo, "חברת שליחויות מחוברת או עבודה במצב ידני (SHIPPING_PROVIDER=manual)"],
    [!mail.isDemo && mail.isConfigured(), "שליחת מיילים אמיתית (SMTP) עם כתובת שולח מאומתת"],
    [c.demo_products === 0, `החלפה/אישור של מוצרי הדגמה (${c.demo_products} פעילים מסומנים כהדגמה)`],
    [c.demo_compat === 0, `מחיקת תוצאות תאימות של הדגמה (${c.demo_compat})`],
    [c.draft_pages === 0, `בדיקה משפטית של דפי המדיניות (${c.draft_pages} בטיוטה)`],
    [appUrl().startsWith("https://"), `APP_URL בכתובת https (כרגע ${appUrl()})`],
    [true, "תמונות מוצר אמיתיות, פרטי העסק (BUSINESS_*) ומדיניות משלוחים סופית"],
    [true, "הסרת robots noindex מ-src/app/layout.tsx כשמוכנים לפרסום"],
    [true, "גיבוי יומי למסד הנתונים ומשימה מתוזמנת לשחרור שריונות (/api/cron/expire-reservations)"],
  ];
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-navy-900">חיבורים והגדרות</h1>
      <Flash sp={await searchParams} />
      <section className="card p-4">
        <p className="mb-3 text-sm">
          מצב חנות: <strong>{storeMode() === "demo" ? "הדגמה" : "חי"}</strong> · רכישה: {checkout.allowed ? <Status ok text="פתוחה" /> : <Status ok={false} text="חסומה" />}
          {!checkout.allowed && <span className="ms-2 text-red-700">{checkout.reason}</span>}
        </p>
        <table className="w-full text-sm">
          <thead className="text-right text-slate-500"><tr><th className="py-1">שירות</th><th>ספק</th><th>מצב</th><th>משתני סביבה</th></tr></thead>
          <tbody>
            <tr className="border-t"><td className="py-2">סליקה</td><td>{pay.displayName}</td><td><Status ok={pay.isConfigured()} demo={pay.isDemo} /></td><td className="font-mono text-xs" dir="ltr">PAYMENT_PROVIDER + פרטי ספק</td></tr>
            <tr className="border-t"><td className="py-2">מסמכי עסקה</td><td>{inv.displayName}</td><td><Status ok={inv.isConfigured()} demo={inv.isDemo} /></td><td className="font-mono text-xs" dir="ltr">INVOICE_PROVIDER</td></tr>
            <tr className="border-t"><td className="py-2">משלוחים</td><td>{ship.displayName}</td><td><Status ok={ship.isConfigured()} demo={ship.isDemo} text={ship.id === "manual" ? "ידני" : undefined} /></td><td className="font-mono text-xs" dir="ltr">SHIPPING_PROVIDER</td></tr>
            <tr className="border-t"><td className="py-2">מיילים</td><td>{mail.id}</td><td><Status ok={mail.isConfigured()} demo={mail.isDemo} /></td><td className="font-mono text-xs" dir="ltr">EMAIL_PROVIDER, SMTP_*</td></tr>
          </tbody>
        </table>
      </section>

      {(inv.isDemo || ship.isDemo) && (
        <section className="card p-4">
          <h2 className="mb-2 text-lg font-bold text-navy-900">הדמיית כשלים (לבדיקת תהליך ניסיון חוזר)</h2>
          <form action={demoSettingsAction} className="space-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="demo_fail_invoice" defaultChecked={failInvoice} className="h-5 w-5" /> הפקת מסמך עסקה תיכשל</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="demo_fail_shipment" defaultChecked={failShipment} className="h-5 w-5" /> יצירת משלוח תיכשל</label>
            <button className="btn-outline btn-sm">שמירה</button>
          </form>
        </section>
      )}

      <section className="card p-4">
        <h2 className="mb-2 text-lg font-bold text-navy-900">רשימת בדיקה לפני עלייה לאוויר</h2>
        <ul className="space-y-1.5 text-sm">
          {checklist.map(([ok, text], i) => (
            <li key={i} className="flex gap-2"><span aria-hidden className={ok ? "text-green-600" : "text-red-600"}>{ok ? "✓" : "○"}</span>{text}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
