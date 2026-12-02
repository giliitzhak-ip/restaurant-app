import fs from "node:fs/promises";
import path from "node:path";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

// הגשת תמונות שהועלו בפאנל. בפריסה לייצור מומלץ אחסון אובייקטים (S3/R2) או CDN.
export async function GET(_: Request, ctx: RouteContext<"/uploads/[file]">) {
  const { file } = await ctx.params;
  const m = /^[a-f0-9]{24}\.(png|jpg|webp)$/.exec(file);
  if (!m) return new Response("Not found", { status: 404 });
  try {
    const buf = await fs.readFile(path.join(/*turbopackIgnore: true*/ path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "uploads"), file));
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": TYPES[m[1]], "Cache-Control": "public, max-age=31536000, immutable" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
