import "server-only";
import { query, queryOne } from "./db";
import { isDemoMode } from "./config";

export type Spec = { label: string; value: string };

export type VariantView = {
  id: number;
  sku: string;
  name: string;
  price_agorot: number;
  compare_at_agorot: number | null;
  available: number; // לרכישה כעת (מלאי פחות שריונות; לערכה — לפי הרכיב המגביל)
  active: boolean;
};

export type ProductCard = {
  id: number;
  slug: string;
  name: string;
  kind: "simple" | "kit";
  brand: string | null;
  model: string | null;
  short_description: string;
  images: string[];
  is_demo: boolean;
  category_slug: string;
  category_name: string;
  min_price: number;
  max_price: number;
  available: number;
  variant_count: number;
};

/**
 * כמות זמינה לכל וריאנט:
 *  - וריאנט רגיל: stock - reserved
 *  - וריאנט ערכה: המינימום על פני הרכיבים של floor((stock - reserved) / qty)
 */
export const AVAILABLE_SQL = `
  CASE WHEN p.kind = 'kit' THEN coalesce((
      SELECT min(CASE WHEN cv.active THEN floor((cv.stock - cv.reserved)::numeric / kc.qty) ELSE 0 END)::int
      FROM kit_components kc JOIN variants cv ON cv.id = kc.component_variant_id
      WHERE kc.kit_variant_id = v.id), 0)
  ELSE greatest(v.stock - v.reserved, 0) END`;

/** תנאי פרסום: פעיל, קטגוריה גלויה, ולמוצר מפוקח — רישום בתוקף */
export const VISIBLE_SQL = `
  p.status = 'active' AND NOT c.hidden
  AND (NOT c.regulated OR (p.reg_expiry >= current_date AND p.reg_public_use_approved AND p.reg_storage_shipping_ok))`;

const CARD_SELECT = `
  SELECT p.id, p.slug, p.name, p.kind, p.brand, p.model, p.short_description, p.images, p.is_demo,
         c.slug AS category_slug, c.name AS category_name,
         min(v.price_agorot)::int AS min_price, max(v.price_agorot)::int AS max_price,
         coalesce(sum(${AVAILABLE_SQL}),0)::int AS available,
         count(v.id)::int AS variant_count
  FROM products p
  JOIN categories c ON c.id = p.category_id
  JOIN variants v ON v.product_id = p.id AND v.active
  WHERE ${VISIBLE_SQL}`;

export async function listCategories() {
  return query<{ id: number; slug: string; name: string; description: string; intent: string | null; product_count: number }>(
    `SELECT c.id, c.slug, c.name, c.description, c.intent,
            (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND ${VISIBLE_SQL}) AS product_count
     FROM categories c WHERE NOT c.hidden ORDER BY c.sort_order`,
  );
}

export async function getCategory(slug: string) {
  return queryOne<{ id: number; slug: string; name: string; description: string }>(
    `SELECT id, slug, name, description FROM categories WHERE slug = $1 AND NOT hidden`,
    [slug],
  );
}

export type SearchParams = {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  kind?: "simple" | "kit";
  sort?: "relevance" | "price_asc" | "price_desc" | "name";
  intent?: string;
  featured?: boolean;
  limit?: number;
};

export async function searchProducts(sp: SearchParams): Promise<ProductCard[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replace("?", `$${params.length}`));
  };
  if (sp.q?.trim()) {
    const term = `%${sp.q.trim().replace(/[%_]/g, "")}%`;
    params.push(term);
    const i = params.length;
    where.push(`(p.name ILIKE $${i} OR p.short_description ILIKE $${i} OR p.description ILIKE $${i} OR p.model ILIKE $${i}
      OR p.brand ILIKE $${i} OR c.name ILIKE $${i}
      OR EXISTS (SELECT 1 FROM variants sv WHERE sv.product_id = p.id AND (sv.sku ILIKE $${i} OR sv.name ILIKE $${i})))`);
  }
  if (sp.category) add("c.slug = ?", sp.category);
  if (sp.intent) add("c.intent = ?", sp.intent);
  if (sp.brand) add("p.brand = ?", sp.brand);
  if (sp.kind) add("p.kind = ?", sp.kind);
  if (sp.featured) where.push("p.featured");
  const having: string[] = [];
  if (sp.minPrice != null) {
    params.push(sp.minPrice);
    having.push(`max(v.price_agorot) >= $${params.length}`);
  }
  if (sp.maxPrice != null) {
    params.push(sp.maxPrice);
    having.push(`min(v.price_agorot) <= $${params.length}`);
  }
  if (sp.inStock) having.push(`sum(${AVAILABLE_SQL}) > 0`);
  const order =
    sp.sort === "price_asc" ? "min_price ASC" : sp.sort === "price_desc" ? "min_price DESC" : sp.sort === "name" ? "p.name" : "p.featured DESC, c.sort_order, p.sort_order";
  const sql = `${CARD_SELECT} ${where.length ? "AND " + where.join(" AND ") : ""}
    GROUP BY p.id, c.slug, c.name, c.sort_order
    ${having.length ? "HAVING " + having.join(" AND ") : ""}
    ORDER BY ${order} ${sp.limit ? `LIMIT ${Math.min(Math.max(1, sp.limit), 100)}` : ""}`;
  return query<ProductCard>(sql, params);
}

export async function listBrands() {
  const rows = await query<{ brand: string }>(
    `SELECT DISTINCT p.brand FROM products p JOIN categories c ON c.id = p.category_id WHERE ${VISIBLE_SQL} AND p.brand IS NOT NULL ORDER BY 1`,
  );
  return rows.map((r) => r.brand);
}

export type ProductDetail = {
  id: number;
  slug: string;
  name: string;
  kind: "simple" | "kit";
  brand: string | null;
  model: string | null;
  short_description: string;
  description: string;
  includes: string[];
  specs: Spec[];
  warranty: string;
  images: string[];
  variant_label: string | null;
  is_demo: boolean;
  is_camera: boolean;
  compat_features: string[];
  category_slug: string;
  category_name: string;
  variants: VariantView[];
  kit_components: { kit_variant_id: number; qty: number; sku: string; name: string; variant_name: string; product_slug: string }[];
};

export async function getProduct(slug: string): Promise<ProductDetail | null> {
  const p = await queryOne<Omit<ProductDetail, "variants" | "kit_components">>(
    `SELECT p.id, p.slug, p.name, p.kind, p.brand, p.model, p.short_description, p.description, p.includes, p.specs,
            p.warranty, p.images, p.variant_label, p.is_demo, p.is_camera, p.compat_features,
            c.slug AS category_slug, c.name AS category_name
     FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.slug = $1 AND ${VISIBLE_SQL}`,
    [slug],
  );
  if (!p) return null;
  const variants = await query<VariantView>(
    `SELECT v.id, v.sku, v.name, v.price_agorot, v.compare_at_agorot, v.active, (${AVAILABLE_SQL})::int AS available
     FROM variants v JOIN products p ON p.id = v.product_id
     WHERE v.product_id = $1 AND v.active ORDER BY v.sort_order, v.id`,
    [p.id],
  );
  const kit_components =
    p.kind === "kit"
      ? await query<ProductDetail["kit_components"][number]>(
          `SELECT kc.kit_variant_id, kc.qty, cv.sku, cp.name, cv.name AS variant_name, cp.slug AS product_slug
           FROM kit_components kc
           JOIN variants kv ON kv.id = kc.kit_variant_id
           JOIN variants cv ON cv.id = kc.component_variant_id
           JOIN products cp ON cp.id = cv.product_id
           WHERE kv.product_id = $1 ORDER BY kc.kit_variant_id, cp.sort_order`,
          [p.id],
        )
      : [];
  return { ...p, variants, kit_components };
}

// ───────────── תאימות ─────────────

export type CompatStatus = "compatible" | "partial" | "incompatible" | "untested";

export async function listNvrModels() {
  return query<{ id: number; model: string; brand: string; brand_id: number; priority: number }>(
    `SELECT m.id, m.model, b.name AS brand, b.id AS brand_id, b.priority
     FROM nvr_models m JOIN nvr_brands b ON b.id = m.brand_id ORDER BY b.priority, b.name, m.model`,
  );
}

/**
 * תוצאות תאימות למוצר מול מקליט. במצב live — תוצאות שסומנו כהדגמה אינן משמשות כהצהרה ומוצגות "טרם נבדק".
 */
export async function getCompatibility(productId: number, nvrModelId: number, features: string[]) {
  const rows = await query<{ feature: string; status: CompatStatus; notes: string; firmware: string; tested_at: string | null; is_demo: boolean }>(
    `SELECT feature, status, notes, firmware, tested_at, is_demo FROM compat_results
     WHERE product_id = $1 AND nvr_model_id = $2 ${isDemoMode() ? "" : "AND NOT is_demo"}`,
    [productId, nvrModelId],
  );
  const map = new Map(rows.map((r) => [r.feature, r]));
  return features.map((f) => {
    const r = map.get(f);
    return r
      ? { feature: f, status: r.status, notes: r.notes, firmware: r.firmware, tested_at: r.tested_at, is_demo: r.is_demo }
      : { feature: f, status: "untested" as CompatStatus, notes: "", firmware: "", tested_at: null, is_demo: false };
  });
}

/** סיכום לכל המצלמות מול מקליט נבחר — לבורר התאימות */
export async function compatibilityForNvr(nvrModelId: number) {
  const cams = await query<{ id: number; slug: string; name: string; images: string[]; compat_features: string[]; min_price: number; is_demo: boolean }>(
    `SELECT p.id, p.slug, p.name, p.images, p.compat_features, p.is_demo, min(v.price_agorot)::int AS min_price
     FROM products p JOIN categories c ON c.id = p.category_id JOIN variants v ON v.product_id = p.id AND v.active
     WHERE p.is_camera AND ${VISIBLE_SQL} GROUP BY p.id ORDER BY p.kind, p.sort_order`,
  );
  return Promise.all(cams.map(async (c) => ({ ...c, results: await getCompatibility(c.id, nvrModelId, c.compat_features) })));
}
