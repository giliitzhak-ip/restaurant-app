import { NextResponse } from "next/server";
import { z } from "zod";
import { quoteCart } from "@/lib/orders";

const schema = z.object({
  items: z.array(z.object({ variantId: z.number().int().positive(), qty: z.number().int().min(1).max(99) })).max(50),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "בקשה לא תקינה" }, { status: 400 });
  const quote = await quoteCart(parsed.data.items);
  return NextResponse.json(quote, { headers: { "Cache-Control": "no-store" } });
}
