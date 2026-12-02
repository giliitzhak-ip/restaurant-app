import Link from "next/link";
import { Logo } from "./Logo";
import { CartButton } from "./CartButton";
import { MobileMenu } from "./MobileMenu";

const LINKS = [
  { href: "/category/cameras", label: "מצלמות" },
  { href: "/category/kits", label: "ערכות" },
  { href: "/category/nvr", label: "מקליטים" },
  { href: "/search?intent=accessories", label: "אביזרי התקנה" },
  { href: "/search?intent=pest", label: "מניעת מזיקים" },
  { href: "/compatibility", label: "בדיקת תאימות" },
];

const MOBILE_LINKS = [...LINKS, { href: "/track", label: "מעקב הזמנה" }, { href: "/service", label: "שירות לקוחות" }];

export function Header() {
  return (
    <header className="sticky top-0 z-30 bg-navy-900 pt-[env(safe-area-inset-top)] text-white shadow-md">
      <div className="container-page relative flex h-16 items-center gap-3">
        <MobileMenu links={MOBILE_LINKS} />
        <Logo />
        <nav className="ms-6 hidden flex-1 md:block" aria-label="ניווט ראשי">
          <ul className="flex gap-1 text-[15px]">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="rounded-lg px-3 py-2 text-white/90 hover:bg-white/10 hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <Link href="/search" className="inline-flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/10" aria-label="חיפוש">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
            </svg>
          </Link>
          <Link href="/track" className="hidden h-11 items-center rounded-xl px-3 text-sm hover:bg-white/10 md:inline-flex">
            מעקב הזמנה
          </Link>
          <CartButton />
        </div>
      </div>
    </header>
  );
}
