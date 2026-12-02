"use client";

export function PrintButton({ label = "הדפסה" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn-outline btn-sm no-print">
      🖨 {label}
    </button>
  );
}
