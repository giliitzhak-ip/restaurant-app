"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";

export function CartButton() {
  const { count, ready } = useCart();
  return (
    <Link href="/cart" className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl text-white hover:bg-white/10" aria-label={`סל קניות${ready ? `, ${count} פריטים` : ""}`}>
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="10" cy="20" r="1.5" />
        <circle cx="17" cy="20" r="1.5" />
      </svg>
      {ready && count > 0 && (
        <span data-testid="cart-count" className="absolute -top-1 -left-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-teal-500 px-1 text-xs font-bold text-navy-950">
          {count}
        </span>
      )}
    </Link>
  );
}
