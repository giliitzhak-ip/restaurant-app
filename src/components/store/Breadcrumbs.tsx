import Link from "next/link";

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="פירורי לחם" className="mb-3 text-sm text-slate-500">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((i, idx) => (
          <li key={idx} className="flex items-center gap-1">
            {idx > 0 && <span aria-hidden>/</span>}
            {i.href ? <Link href={i.href} className="hover:text-teal-600">{i.label}</Link> : <span aria-current="page" className="text-slate-700">{i.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
