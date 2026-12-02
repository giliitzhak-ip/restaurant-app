"use client";

import Link from "next/link";
import { useState } from "react";
import { formatILS } from "@/lib/format";
import { useCart } from "./CartProvider";

type Variant = { id: number; sku: string; name: string; price_agorot: number; compare_at_agorot: number | null; available: number };
type Component = { kit_variant_id: number; qty: number; name: string; variant_name: string; product_slug: string };

export function AddToCart({ variants, variantLabel, components }: { variants: Variant[]; variantLabel: string | null; components: Component[] }) {
  const firstAvailable = variants.find((v) => v.available > 0) ?? variants[0];
  const [selectedId, setSelectedId] = useState(firstAvailable?.id);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const { add } = useCart();
  const v = variants.find((x) => x.id === selectedId) ?? variants[0];
  if (!v) return null;
  const maxQty = Math.max(0, Math.min(v.available, 99));
  const parts = components.filter((c) => c.kit_variant_id === v.id);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline gap-3">
        <span className="text-3xl font-extrabold text-navy-900" data-testid="price">{formatILS(v.price_agorot)}</span>
        {v.compare_at_agorot && v.compare_at_agorot > v.price_agorot && <s className="text-slate-400">{formatILS(v.compare_at_agorot)}</s>}
        <span className="text-sm text-slate-500">כולל מע״מ</span>
      </div>

      {variants.length > 1 && (
        <fieldset>
          <legend className="label">{variantLabel ?? "אפשרות"}</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((x) => (
              <label key={x.id} className={`cursor-pointer rounded-xl border px-4 py-2.5 text-sm font-semibold transition has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50 has-[:checked]:text-teal-600 ${x.available <= 0 ? "text-slate-400 line-through" : "border-slate-300 text-navy-900"}`}>
                <input
                  type="radio"
                  name="variant"
                  value={x.id}
                  checked={x.id === v.id}
                  onChange={() => {
                    setSelectedId(x.id);
                    setQty(1);
                    setAdded(false);
                  }}
                  className="sr-only"
                />
                {x.name || "רגיל"}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <p className="text-sm" data-testid="availability">
        {v.available <= 0 ? (
          <span className="font-semibold text-red-700">אזל מהמלאי</span>
        ) : v.available <= 3 ? (
          <span className="font-semibold text-amber-700">במלאי — נותרו {v.available} יחידות בלבד</span>
        ) : (
          <span className="font-semibold text-teal-600">במלאי, נשלח תוך 1–2 ימי עסקים</span>
        )}
        <span className="ms-2 text-slate-400" dir="ltr">מק״ט {v.sku}</span>
      </p>

      {parts.length > 0 && (
        <div className="rounded-xl bg-navy-50 p-3 text-sm">
          <p className="mb-1 font-semibold text-navy-900">רכיבי הערכה:</p>
          <ul className="space-y-0.5">
            {parts.map((c, i) => (
              <li key={i}>
                {c.qty} × <Link className="underline hover:text-teal-600" href={`/product/${c.product_slug}`}>{c.name}</Link>
                {c.variant_name && ` (${c.variant_name})`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {v.available > 0 && (
        <div className="flex gap-2">
          <div className="flex items-center rounded-xl border border-slate-300">
            <button type="button" className="h-11 w-11 text-xl" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="הפחתת כמות">−</button>
            <input
              aria-label="כמות"
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(Math.max(1, Math.min(maxQty, Number(e.target.value.replace(/\D/g, "")) || 1)))}
              className="h-11 w-12 text-center"
            />
            <button type="button" className="h-11 w-11 text-xl" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} aria-label="הוספת כמות">+</button>
          </div>
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={() => {
              add(v.id, qty);
              setAdded(true);
            }}
          >
            הוספה לסל
          </button>
        </div>
      )}
      {added && (
        <div role="status" className="flex items-center justify-between rounded-xl bg-teal-50 p-3 text-sm text-teal-600">
          <span>✓ נוסף לסל</span>
          <Link href="/cart" className="font-bold underline">מעבר לסל ולתשלום</Link>
        </div>
      )}
    </div>
  );
}
