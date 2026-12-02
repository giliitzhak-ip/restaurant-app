import type { Metadata } from "next";
import { CartView } from "./CartView";

export const metadata: Metadata = { title: "סל קניות" };

export default function CartPage() {
  return (
    <div className="container-page py-6">
      <h1 className="mb-5 text-2xl font-extrabold text-navy-900 sm:text-3xl">סל הקניות</h1>
      <CartView />
    </div>
  );
}
