import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { isDemoMode } from "@/lib/config";
import { queryOne } from "@/lib/db";
import { releaseExpiredReservations } from "@/lib/orders";
import { logoutAction } from "../actions";

const NAV = [
  { href: "/admin", label: "לוח בקרה" },
  { href: "/admin/fulfillment", label: "הזמנות להכנה" },
  { href: "/admin/orders", label: "כל ההזמנות" },
  { href: "/admin/products", label: "מוצרים ומלאי" },
  { href: "/admin/compatibility", label: "תאימות" },
  { href: "/admin/service", label: "פניות" },
  { href: "/admin/pages", label: "דפי מדיניות" },
  { href: "/admin/emails", label: "מיילים" },
  { href: "/admin/integrations", label: "חיבורים והגדרות" },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  await releaseExpiredReservations();
  const counts = await queryOne<{ to_prepare: number; attention: number; requests: number }>(
    `SELECT (SELECT count(*)::int FROM orders WHERE status IN ('paid','picking','packed','ready_for_pickup')) AS to_prepare,
            (SELECT count(*)::int FROM orders WHERE needs_attention OR invoice_status = 'failed' OR shipment_status = 'failed') AS attention,
            (SELECT count(*)::int FROM service_requests WHERE status = 'new') + (SELECT count(*)::int FROM compat_inquiries WHERE status = 'new') AS requests`,
  );
  const badge: Record<string, number> = { "/admin/fulfillment": counts?.to_prepare ?? 0, "/admin": counts?.attention ?? 0, "/admin/service": counts?.requests ?? 0 };
  return (
    <div className="flex min-h-full flex-1 flex-col bg-slate-50">
      <header className="no-print sticky top-0 z-30 bg-navy-900 text-white">
        <div className="flex h-14 items-center gap-3 px-4">
          <Link href="/admin" className="font-bold">ניהול · מבט חכם</Link>
          {isDemoMode() && <span className="badge bg-amber-300 text-amber-950">מצב הדגמה</span>}
          <span className="ms-auto hidden text-sm text-white/70 sm:inline" dir="ltr">{admin.email}</span>
          <Link href="/" className="text-sm text-white/80 hover:text-white" target="_blank">לחנות ↗</Link>
          <form action={logoutAction}>
            <button className="rounded-lg px-2 py-1 text-sm text-white/80 hover:bg-white/10">יציאה</button>
          </form>
        </div>
        <nav className="overflow-x-auto border-t border-white/10" aria-label="ניווט ניהול">
          <ul className="flex gap-1 px-2 py-1.5 text-sm whitespace-nowrap">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-white/85 hover:bg-white/10 hover:text-white">
                  {n.label}
                  {badge[n.href] > 0 && <span className="badge bg-teal-500 px-1.5 text-navy-950">{badge[n.href]}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
