export function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const ok = typeof sp.ok === "string" ? sp.ok : null;
  const err = typeof sp.err === "string" ? sp.err : null;
  if (!ok && !err) return null;
  return (
    <p role={err ? "alert" : "status"} className={`mb-4 rounded-xl p-3 text-sm ${err ? "bg-red-50 text-red-800" : "bg-teal-50 text-teal-600"}`} data-testid={err ? "flash-error" : "flash-ok"}>
      {err ?? ok}
    </p>
  );
}
