import { NextResponse } from "next/server";
import { getPaymentProvider } from "@/lib/payments";
import { handlePaymentEvent } from "@/lib/orders";

/**
 * נקודת קבלת אירועים מספק הסליקה. תשלום מאושר רק כאן — אחרי אימות חתימה —
 * ולא בדף החזרה של הלקוח.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/webhooks/payments/[provider]">) {
  const { provider: providerId } = await ctx.params;
  if (providerId !== (process.env.PAYMENT_PROVIDER || "demo")) {
    return NextResponse.json({ error: "unknown provider" }, { status: 404 });
  }
  const provider = getPaymentProvider(providerId);
  const raw = await req.text();
  let event;
  try {
    event = await provider.parseWebhook(raw, req.headers);
  } catch (e) {
    console.warn("payment webhook rejected:", (e as Error).message);
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const result = await handlePaymentEvent(provider.id, event);
  return NextResponse.json({ received: true, result: result.result });
}
