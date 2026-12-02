import { NextResponse } from "next/server";
import { z } from "zod";
import { CheckoutError, createCheckout } from "@/lib/orders";
import { rateLimit } from "@/lib/rate-limit";

const phone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ""))
  .refine((s) => /^0(5\d|[2-489]|7\d)\d{7}$/.test(s), "מספר טלפון ישראלי לא תקין");

const schema = z
  .object({
    checkoutKey: z.string().min(16).max(64),
    items: z.array(z.object({ variantId: z.number().int().positive(), qty: z.number().int().min(1).max(99) })).min(1, "הסל ריק").max(50),
    customer: z.object({
      name: z.string().trim().min(2, "נא להזין שם מלא").max(100),
      email: z.email("כתובת דוא״ל לא תקינה").max(200),
      phone,
    }),
    shipping: z.object({
      method: z.enum(["courier", "pickup_point"]),
      city: z.string().trim().min(2, "נא להזין עיר").max(80),
      street: z.string().trim().max(120).default(""),
      house: z.string().trim().max(20).default(""),
      apartment: z.string().trim().max(20).default(""),
      zip: z.string().trim().max(10).default(""),
      notes: z.string().trim().max(500).default(""),
    }),
    business: z.object({ name: z.string().trim().max(120).default(""), id: z.string().trim().max(20).default("") }).default({ name: "", id: "" }),
    marketingOptIn: z.boolean().default(false),
    termsAccepted: z.literal(true, "יש לאשר את תנאי הרכישה ומדיניות הביטולים"),
  })
  .superRefine((d, ctx) => {
    if (d.shipping.method === "courier") {
      if (d.shipping.street.length < 2) ctx.addIssue({ code: "custom", path: ["shipping", "street"], message: "נא להזין רחוב" });
      if (!d.shipping.house) ctx.addIssue({ code: "custom", path: ["shipping", "house"], message: "נא להזין מספר בית" });
    }
  });

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimit(`checkout:${ip}`, 20, 10 * 60_000)) {
    return NextResponse.json({ error: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." }, { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[i.path.join(".")] ??= i.message;
    return NextResponse.json({ error: "נא לתקן את השדות המסומנים", errors }, { status: 422 });
  }
  try {
    const { checkoutKey, items, customer, shipping, business, marketingOptIn } = parsed.data;
    const result = await createCheckout({ checkoutKey, items, customer, shipping, business, marketingOptIn });
    return NextResponse.json({ redirectUrl: result.redirectUrl });
  } catch (e) {
    if (e instanceof CheckoutError) {
      const status = e.code === "BLOCKED" ? 503 : e.code === "PAYMENT_PROVIDER" ? 502 : 409;
      return NextResponse.json({ error: e.message, code: e.code, details: e.details }, { status });
    }
    console.error("checkout failed", e);
    return NextResponse.json({ error: "אירעה שגיאה. נסו שוב." }, { status: 500 });
  }
}
