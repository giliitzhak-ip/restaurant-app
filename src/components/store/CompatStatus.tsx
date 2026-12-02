import { COMPAT_FEATURE_LABELS, COMPAT_STATUS_LABELS } from "@/lib/format";

const STYLES: Record<string, string> = {
  compatible: "bg-teal-50 text-teal-600 border-teal-200",
  partial: "bg-amber-50 text-amber-800 border-amber-200",
  incompatible: "bg-red-50 text-red-700 border-red-200",
  untested: "bg-slate-50 text-slate-600 border-slate-200",
};
const ICONS: Record<string, string> = { compatible: "✓", partial: "◐", incompatible: "✕", untested: "?" };

export function CompatRows({ results }: { results: { feature: string; status: string; notes: string; is_demo: boolean }[] }) {
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200" data-testid="compat-results">
      {results.map((r) => (
        <li key={r.feature} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
          <span className="font-medium text-navy-900">{COMPAT_FEATURE_LABELS[r.feature]}</span>
          <span className={`badge border ${STYLES[r.status]}`}>
            <span aria-hidden>{ICONS[r.status]}</span> {COMPAT_STATUS_LABELS[r.status]}
            {r.is_demo && <span className="font-normal opacity-70">(הדגמה)</span>}
          </span>
          {r.notes && <p className="w-full text-xs text-slate-600">{r.notes}</p>}
        </li>
      ))}
    </ul>
  );
}
