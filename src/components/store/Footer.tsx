import Link from "next/link";
import { business } from "@/lib/config";
import { Logo } from "./Logo";

export function Footer() {
  const b = business();
  return (
    <footer className="mt-16 bg-navy-950 pb-[env(safe-area-inset-bottom)] text-white/80">
      <div className="container-page grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo />
          <p className="mt-3 text-sm">מבית {b.ownerName}. מצלמות אבטחה, ערכות הרחבה, אביזרי התקנה ומוצרי מניעת מזיקים.</p>
        </div>
        <div>
          <h2 className="mb-3 font-bold text-white">שירות לקוחות</h2>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/service" className="hover:text-white">יצירת קשר ושאלות</Link>
            </li>
            <li>
              <Link href="/service?type=cancel" className="hover:text-white">ביטול הזמנה</Link>
            </li>
            <li>
              <Link href="/service?type=return" className="hover:text-white">החזרת מוצר</Link>
            </li>
            <li>
              <Link href="/track" className="hover:text-white">מעקב הזמנה</Link>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="mb-3 font-bold text-white">מידע ומדיניות</h2>
          <ul className="space-y-2 text-sm">
            <li><Link href="/policies/shipping" className="hover:text-white">משלוחים</Link></li>
            <li><Link href="/policies/returns" className="hover:text-white">ביטולים והחזרות</Link></li>
            <li><Link href="/policies/terms" className="hover:text-white">תנאי רכישה</Link></li>
            <li><Link href="/policies/privacy" className="hover:text-white">פרטיות</Link></li>
            <li><Link href="/policies/accessibility" className="hover:text-white">הצהרת נגישות</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <h2 className="mb-3 font-bold text-white">פרטי העסק</h2>
          <p>טלפון: <a href={`tel:${b.phone}`} className="hover:text-white" dir="ltr">{b.phone}</a></p>
          <p>דוא״ל: <a href={`mailto:${b.email}`} className="hover:text-white">{b.email}</a></p>
          <p>{b.hours}</p>
          <p>{b.address}</p>
          <p>{b.businessId}</p>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-white/50">© {new Date().getFullYear()} מבט חכם | SMART MABAT · {b.ownerName}</div>
    </footer>
  );
}
