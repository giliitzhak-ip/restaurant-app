import Link from "next/link";

export function Logo({ light = true }: { light?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="מבט חכם — לדף הבית">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo-mark.svg" alt="" width={40} height={40} className="h-10 w-10 shrink-0" />
      <span className="leading-tight">
        <span className={`block text-lg font-extrabold ${light ? "text-white" : "text-navy-900"}`}>מבט חכם</span>
        <span className={`block text-[11px] font-semibold tracking-[0.2em] ${light ? "text-teal-500" : "text-teal-600"}`} dir="ltr">
          SMART MABAT
        </span>
      </span>
    </Link>
  );
}
