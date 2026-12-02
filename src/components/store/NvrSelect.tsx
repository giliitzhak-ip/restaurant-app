"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

type Model = { id: number; model: string; brand: string; brand_id: number };

export function NvrSelect({ models, selected }: { models: Model[]; selected: number | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const brands = useMemo(() => [...new Map(models.map((m) => [m.brand_id, m.brand])).entries()], [models]);
  const initialBrand = models.find((m) => m.id === selected)?.brand_id ?? null;
  const [brand, setBrand] = useState<number | null>(initialBrand);
  const go = (id: string) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set("nvr", id);
    else next.delete("nvr");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="nvr-brand">יצרן המקליט</label>
        <select id="nvr-brand" className="input" value={brand ?? ""} onChange={(e) => { setBrand(e.target.value ? Number(e.target.value) : null); go(""); }}>
          <option value="">בחרו יצרן</option>
          {brands.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="nvr-model">דגם המקליט</label>
        <select id="nvr-model" className="input" value={selected ?? ""} disabled={!brand} onChange={(e) => go(e.target.value)}>
          <option value="">בחרו דגם</option>
          {models.filter((m) => m.brand_id === brand).map((m) => <option key={m.id} value={m.id}>{m.model}</option>)}
        </select>
      </div>
    </div>
  );
}
