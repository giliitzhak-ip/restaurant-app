import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/format";

const ORDER_COLORS: Record<string, string> = {
  pending_payment: "bg-slate-100 text-slate-700",
  payment_failed: "bg-red-50 text-red-700",
  expired: "bg-slate-100 text-slate-500",
  paid: "bg-blue-50 text-blue-700",
  picking: "bg-indigo-50 text-indigo-700",
  packed: "bg-violet-50 text-violet-700",
  ready_for_pickup: "bg-amber-50 text-amber-800",
  handed_to_courier: "bg-teal-50 text-teal-600",
  delivered: "bg-green-50 text-green-700",
  cancelled: "bg-red-50 text-red-700",
  return_requested: "bg-orange-50 text-orange-700",
  returned: "bg-orange-50 text-orange-700",
};

export function OrderStatusBadge({ status }: { status: string }) {
  return <span className={`badge ${ORDER_COLORS[status] ?? "bg-slate-100"}`}>{ORDER_STATUS_LABELS[status] ?? status}</span>;
}

export function PaymentBadge({ status }: { status: string }) {
  const c = status === "paid" ? "bg-green-50 text-green-700" : status === "failed" ? "bg-red-50 text-red-700" : status.includes("refund") ? "bg-orange-50 text-orange-700" : "bg-slate-100 text-slate-600";
  return <span className={`badge ${c}`}>{PAYMENT_STATUS_LABELS[status] ?? status}</span>;
}
