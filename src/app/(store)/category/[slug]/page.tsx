import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCategory } from "@/lib/catalog";
import { ProductListing } from "@/components/store/ProductListing";
import { Breadcrumbs } from "@/components/store/Breadcrumbs";

export async function generateMetadata({ params }: PageProps<"/category/[slug]">): Promise<Metadata> {
  const c = await getCategory((await params).slug);
  return { title: c?.name ?? "קטגוריה" };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/category/[slug]">) {
  const { slug } = await params;
  const cat = await getCategory(slug);
  if (!cat) notFound();
  return (
    <div className="container-page py-6">
      <Breadcrumbs items={[{ href: "/", label: "ראשי" }, { label: cat.name }]} />
      <h1 className="text-2xl font-extrabold text-navy-900 sm:text-3xl">{cat.name}</h1>
      <p className="mt-1 mb-6 text-slate-600">{cat.description}</p>
      <ProductListing raw={await searchParams} fixedCategory={slug} basePath={`/category/${slug}`} />
    </div>
  );
}
