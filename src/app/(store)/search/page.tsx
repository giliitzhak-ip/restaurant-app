import type { Metadata } from "next";
import { ProductListing } from "@/components/store/ProductListing";
import { Breadcrumbs } from "@/components/store/Breadcrumbs";

export const metadata: Metadata = { title: "חיפוש מוצרים" };

const TITLES: Record<string, string> = {
  accessories: "אביזרי התקנה",
  pest: "מניעת כניסת מזיקים",
  full_system: "מערכות מלאות",
  add_camera: "הוספת מצלמה",
};

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const raw = await searchParams;
  const intent = typeof raw.intent === "string" ? raw.intent : "";
  const q = typeof raw.q === "string" ? raw.q : "";
  const title = q ? `תוצאות חיפוש: ${q}` : TITLES[intent] ?? "כל המוצרים";
  return (
    <div className="container-page py-6">
      <Breadcrumbs items={[{ href: "/", label: "ראשי" }, { label: title }]} />
      <h1 className="mb-6 text-2xl font-extrabold text-navy-900 sm:text-3xl">{title}</h1>
      <ProductListing raw={raw} basePath="/search" />
    </div>
  );
}
