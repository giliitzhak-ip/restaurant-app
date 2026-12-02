import Link from "next/link";
import { searchProducts } from "@/lib/catalog";
import { shippingConfig } from "@/lib/config";
import { formatILS } from "@/lib/format";
import { ProductCard } from "@/components/store/ProductCard";

const INTENTS = [
  {
    title: "להוסיף מצלמה למערכת קיימת",
    text: "בדקו תאימות למקליט שלכם ובחרו מצלמה או ערכת הרחבה.",
    href: "/compatibility",
    cta: "לבדיקת תאימות",
    icon: "M4 8h11v8H4zM15 10l5-3v10l-5-3",
  },
  {
    title: "לקנות מערכת מלאה",
    text: "ערכות מוכנות עם מקליט, מצלמות, כבלים ואביזרים.",
    href: "/category/kits",
    cta: "לערכות המוכנות",
    icon: "M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7",
  },
  {
    title: "למצוא אביזר התקנה",
    text: "כבלים, מתגי PoE, קופסאות חיבורים ודיסקים.",
    href: "/search?intent=accessories",
    cta: "לאביזרים",
    icon: "M14 7l3-3 3 3-3 3M17 4v9a4 4 0 0 1-4 4H7M4 17l3 3 3-3",
  },
  {
    title: "למנוע כניסת מזיקים",
    text: "רשתות לפתחים, אטמים לדלתות ומלכודות מכניות — בלי חומרים.",
    href: "/search?intent=pest",
    cta: "למוצרי המניעה",
    icon: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z",
  },
];

export default async function HomePage() {
  const [kits, featured] = await Promise.all([
    searchProducts({ kind: "kit", limit: 3 }),
    searchProducts({ featured: true, kind: "simple", limit: 4 }),
  ]);
  const ship = shippingConfig();
  return (
    <>
      <section className="bg-gradient-to-b from-navy-900 to-navy-800 text-white">
        <div className="container-page py-10 sm:py-14">
          <p className="mb-2 text-sm font-semibold text-teal-500">מבית יצחק פרוייקטים</p>
          <h1 className="max-w-2xl text-3xl leading-tight font-extrabold sm:text-4xl">מה תרצו לעשות היום?</h1>
          <p className="mt-3 max-w-xl text-white/80">מצלמות אבטחה, ערכות מוכנות, אביזרי התקנה ומוצרים למניעת מזיקים — עם מחיר סופי ועלות משלוח לפני התשלום.</p>
          <form action="/search" className="mt-6 flex max-w-xl gap-2" role="search">
            <label htmlFor="home-q" className="sr-only">חיפוש מוצר</label>
            <input id="home-q" name="q" className="input flex-1" placeholder="חיפוש: מצלמה, כבל 20 מטר, רשת לפתח..." />
            <button className="btn-primary">חיפוש</button>
          </form>
        </div>
      </section>

      <section className="container-page -mt-6 sm:-mt-8" aria-labelledby="intents-title">
        <h2 id="intents-title" className="sr-only">בחרו לפי מה שאתם צריכים</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {INTENTS.map((i) => (
            <Link key={i.href} href={i.href} className="card group flex gap-4 p-4 shadow-sm transition hover:shadow-lg sm:flex-col sm:p-5" data-testid="intent-tile">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
                  <path d={i.icon} />
                </svg>
              </span>
              <span>
                <span className="block text-lg font-bold text-navy-900">{i.title}</span>
                <span className="mt-1 block text-sm text-slate-600">{i.text}</span>
                <span className="mt-2 inline-block text-sm font-semibold text-teal-600 group-hover:underline">{i.cta} ←</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="container-page mt-10" aria-label="יתרונות">
        <ul className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <li className="rounded-xl bg-navy-50 p-3"><strong className="block text-navy-900">משלוח לכל הארץ</strong>חינם מעל {formatILS(ship.freeThresholdAgorot)}</li>
          <li className="rounded-xl bg-navy-50 p-3"><strong className="block text-navy-900">מחיר סופי</strong>כולל מע״מ ומשלוח לפני התשלום</li>
          <li className="rounded-xl bg-navy-50 p-3"><strong className="block text-navy-900">בדיקת תאימות</strong>לפי יצרן ודגם המקליט</li>
          <li className="rounded-xl bg-navy-50 p-3"><strong className="block text-navy-900">ביטול והחזרה</strong>לפי חוק הגנת הצרכן</li>
        </ul>
      </section>

      <section className="container-page mt-12">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-2xl font-extrabold text-navy-900">ערכות מוכנות</h2>
          <Link href="/category/kits" className="text-sm font-semibold text-teal-600">לכל הערכות ←</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {kits.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      </section>

      <section className="container-page mt-12">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-2xl font-extrabold text-navy-900">מוצרים מובילים</h2>
          <Link href="/search" className="text-sm font-semibold text-teal-600">לכל המוצרים ←</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {featured.map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      </section>

      <section className="container-page mt-12">
        <div className="card flex flex-col items-start gap-4 bg-teal-50 p-6 sm:flex-row sm:items-center">
          <div className="flex-1">
            <h2 className="text-xl font-bold text-navy-900">יש לכם כבר מקליט?</h2>
            <p className="mt-1 text-slate-700">בחרו יצרן ודגם (Hikvision, Dahua, VICOM ועוד) ונראה לכם אילו מצלמות נבדקו — צפייה, הקלטה, זיהוי תנועה, אנליטיקה ו-PTZ.</p>
          </div>
          <Link href="/compatibility" className="btn-navy">לבורר התאימות</Link>
        </div>
      </section>
    </>
  );
}
