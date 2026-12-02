import Link from "next/link";
import type { ProductCard as P } from "@/lib/catalog";
import { formatILS } from "@/lib/format";
import { AvailabilityBadge } from "./AvailabilityBadge";

export function ProductCard({ p }: { p: P }) {
  return (
    <Link href={`/product/${p.slug}`} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg" data-testid="product-card">
      <div className="relative aspect-square bg-navy-50">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.images[0] ?? "/images/demo/regulated.svg"} alt={p.name} className="h-full w-full object-cover" loading="lazy" />
        {p.kind === "kit" && <span className="badge absolute top-2 right-2 bg-teal-600 text-white">ערכה</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <h3 className="line-clamp-2 text-[15px] leading-snug font-bold text-navy-900 group-hover:text-teal-600">{p.name}</h3>
        <p className="line-clamp-2 hidden text-sm text-slate-600 sm:block">{p.short_description}</p>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-1">
          <span className="text-lg font-extrabold text-navy-900">
            {p.variant_count > 1 && p.min_price !== p.max_price && <span className="text-xs font-normal text-slate-500">החל מ־</span>}
            {formatILS(p.min_price)}
          </span>
          <AvailabilityBadge available={p.available} />
        </div>
      </div>
    </Link>
  );
}
