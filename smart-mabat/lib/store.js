'use strict';
const crypto = require('node:crypto');
const { db, tx, getSettings } = require('./db');

class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

const J = (s, d) => { try { return s == null ? d : JSON.parse(s); } catch { return d; } };

// ─── קטגוריות ─────────────────────────────────────────────────────────────
function categoriesTree() {
  const rows = db.prepare('SELECT id, slug, name, parent_id, sort, filters FROM categories ORDER BY sort, id').all();
  const counts = {};
  for (const r of db.prepare('SELECT category_id, COUNT(*) c FROM products WHERE active = 1 GROUP BY category_id').all()) counts[r.category_id] = r.c;
  const byId = {};
  rows.forEach((r) => { byId[r.id] = { id: r.id, slug: r.slug, name: r.name, parent_id: r.parent_id, filters: J(r.filters, []), count: counts[r.id] || 0, children: [] }; });
  const roots = [];
  rows.forEach((r) => { if (r.parent_id && byId[r.parent_id]) byId[r.parent_id].children.push(byId[r.id]); else roots.push(byId[r.id]); });
  roots.forEach((r) => { r.count += r.children.reduce((s, c) => s + c.count, 0); });
  return roots;
}
function categoryBySlug(slug) { return db.prepare('SELECT * FROM categories WHERE slug = ?').get(slug); }
function categoryIdsWithChildren(id) {
  return [id, ...db.prepare('SELECT id FROM categories WHERE parent_id = ?').all(id).map((r) => r.id)];
}

// ─── מוצרים ─────────────────────────────────────────────────────────────
const variantsStmt = () => db.prepare('SELECT id, sku, model, label, price, stock FROM variants WHERE product_id = ? ORDER BY sort, id');

function shapeProduct(p, { full = false } = {}) {
  const variants = p.type === 'variable' ? variantsStmt().all(p.id) : [];
  const stock = p.type === 'variable' ? variants.reduce((s, v) => s + Math.max(0, v.stock), 0) : p.stock;
  const prices = variants.length ? variants.map((v) => v.price) : [p.price];
  const cat = db.prepare('SELECT slug, name, parent_id FROM categories WHERE id = ?').get(p.category_id) || {};
  const parent = cat.parent_id ? db.prepare('SELECT slug, name FROM categories WHERE id = ?').get(cat.parent_id) : null;
  const out = {
    id: p.id, slug: p.slug, sku: p.sku, name: p.name, brand: p.brand, model: p.model, type: p.type,
    price: Math.min(...prices), price_max: Math.max(...prices), compare_price: p.compare_price || 0,
    stock, in_stock: stock > 0, image: p.image, short: p.short, featured: !!p.featured, sample: !!p.sample,
    attrs: J(p.attrs, {}), option_name: p.option_name,
    category: { slug: cat.slug, name: cat.name }, parent_category: parent ? { slug: parent.slug, name: parent.name } : null,
  };
  if (p.type === 'kit') {
    const kit = J(p.kit, {});
    out.kit_summary = { cams: kit.cams || 0, includes: kit.includes || {} };
  }
  if (full) {
    Object.assign(out, {
      description: p.description, specs: J(p.specs, []), box: J(p.box, []), warranty: p.warranty, delivery: p.delivery,
      variants, compat: J(p.compat, []), kit: p.type === 'kit' ? J(p.kit, null) : null,
    });
  }
  return out;
}

function getProduct(slugOrId) {
  const p = db.prepare('SELECT * FROM products WHERE (slug = ? OR id = ?) AND active = 1').get(String(slugOrId), Number(slugOrId) || -1);
  if (!p) return null;
  const out = shapeProduct(p, { full: true });
  if (out.kit) {
    // השלמת קישורים לרכיבי הערכה הקיימים בקטלוג
    out.kit.components = (out.kit.components || []).map((c) => {
      const cp = c.sku ? db.prepare('SELECT slug, image FROM products WHERE sku = ? AND active = 1').get(c.sku) : null;
      return { ...c, slug: cp ? cp.slug : null, image: cp ? cp.image : null };
    });
  }
  out.complements = complementsFor(p).map((x) => shapeProduct(x));
  return out;
}

/** מוצרים משלימים: מבוסס על תגיות תאימות שהוזנו + רשימה מפורשת (complements). */
function complementsFor(p) {
  let tags = J(p.compat, []);
  const explicit = J(p.complements, []);
  const kit = p.type === 'kit' ? J(p.kit, {}) : null;
  if (kit) {
    for (const c of kit.components || []) {
      const cp = c.sku && db.prepare('SELECT compat FROM products WHERE sku = ?').get(c.sku);
      if (cp) tags = tags.concat(J(cp.compat, []));
    }
  }
  tags = [...new Set(tags)];
  const myRoot = rootCategoryId(p.category_id);
  const all = db.prepare('SELECT * FROM products WHERE active = 1 AND id != ?').all(p.id);
  const scored = [];
  for (const q of all) {
    let score = 0;
    if (explicit.includes(q.sku)) score += 10;
    if (J(q.complements, []).includes(p.sku)) score += 6;
    const qRoot = rootCategoryId(q.category_id);
    if (qRoot !== myRoot) {
      const shared = J(q.compat, []).filter((t) => tags.includes(t));
      score += shared.length * 2;
    }
    if (kit) {
      // בערכה: הצעה ממוקדת למה שלא כלול — בלי לחזור על רכיבי הערכה עצמם
      const catSlug = rootSlug(q.category_id);
      if (['ip-cameras', 'nvr', 'kits'].includes(catSlug) || (kit.components || []).some((c) => c.sku === q.sku)) continue;
      if (!kit.includes?.disk && catSlug === 'storage' && q.sku.startsWith('SM-SV')) score += 5;
      if (!kit.includes?.cables && catSlug === 'accessories') score += 3;
      if (catSlug === 'kits') score = 0;
    }
    if (q.type === 'kit' && !kit) score = Math.min(score, 1);
    if (score >= 2) scored.push([score, q]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, 8).map((x) => x[1]);
}
function rootCategoryId(id) {
  const c = db.prepare('SELECT id, parent_id FROM categories WHERE id = ?').get(id);
  return c ? (c.parent_id || c.id) : null;
}
function rootSlug(id) {
  const rid = rootCategoryId(id);
  const c = rid && db.prepare('SELECT slug FROM categories WHERE id = ?').get(rid);
  return c ? c.slug : '';
}

/** חיפוש לפי שם, דגם ומק"ט (כולל מק"ט ודגם של גרסאות) + סינון ומיון. */
function listProducts(q) {
  const where = ['p.active = 1'];
  const args = [];
  let category = null;
  if (q.cat) {
    category = categoryBySlug(q.cat);
    if (!category) throw new HttpError(404, 'הקטגוריה לא נמצאה');
    const ids = categoryIdsWithChildren(category.id);
    where.push(`p.category_id IN (${ids.map(() => '?').join(',')})`);
    args.push(...ids);
  }
  if (q.q) {
    const terms = String(q.q).trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
    for (const t of terms) {
      const like = `%${t.replace(/[%_]/g, '')}%`;
      const norm = `%${t.replace(/[^a-z0-9֐-׿]/g, '')}%`;
      where.push(`(lower(p.name) LIKE ? OR lower(p.model) LIKE ? OR lower(p.sku) LIKE ? OR lower(p.brand) LIKE ?
        OR replace(replace(lower(p.model),'-',''),'.','') LIKE ? OR replace(lower(p.sku),'-','') LIKE ?
        OR EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND (lower(v.sku) LIKE ? OR lower(v.model) LIKE ? OR replace(replace(lower(v.model),'-',''),'.','') LIKE ? OR lower(v.label) LIKE ?)))`);
      args.push(like, like, like, like, norm, norm, like, like, norm, like);
    }
  }
  if (q.featured) where.push('p.featured = 1');
  const rows = db.prepare(`SELECT p.* FROM products p WHERE ${where.join(' AND ')} ORDER BY p.featured DESC, p.id`).all(...args);
  let items = rows.map((r) => shapeProduct(r));

  // פאסטים (לפני סינון)
  const facetDefs = category ? J(category.filters, []) : [];
  const facets = { brands: countBy(items, (p) => p.brand), attrs: {} };
  const priceBounds = items.length ? [Math.min(...items.map((p) => p.price)), Math.max(...items.map((p) => p.price_max))] : [0, 0];

  const brands = toList(q.brand);
  if (brands.length) items = items.filter((p) => brands.includes(p.brand));
  if (q.min) items = items.filter((p) => p.price_max >= Number(q.min) * 100);
  if (q.max) items = items.filter((p) => p.price <= Number(q.max) * 100);
  if (q.instock === '1') items = items.filter((p) => p.in_stock);
  for (const f of facetDefs) {
    const sel = toList(q['f_' + f.key]);
    if (sel.length) items = items.filter((p) => sel.includes(String(p.attrs[f.key] ?? '')));
  }
  // ספירת ערכי מאפיינים על בסיס התוצאות שסוננו ללא אותו מאפיין (מספיק טוב לחנות קטנה)
  for (const f of facetDefs) facets.attrs[f.key] = { label: f.label, values: countBy(rows.map((r) => shapeProduct(r)), (p) => p.attrs[f.key]) };

  const sort = q.sort || '';
  if (sort === 'price_asc') items.sort((a, b) => a.price - b.price);
  else if (sort === 'price_desc') items.sort((a, b) => b.price - a.price);
  else if (sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name, 'he'));
  // מוצרים שאזלו בסוף הרשימה כברירת מחדל
  if (!sort) items.sort((a, b) => Number(b.in_stock) - Number(a.in_stock));

  return {
    category: category ? { slug: category.slug, name: category.name, filters: facetDefs } : null,
    facets, price_bounds: priceBounds, total: items.length, items,
  };
}
function countBy(arr, fn) {
  const m = {};
  for (const x of arr) { const k = fn(x); if (k == null || k === '') continue; m[k] = (m[k] || 0) + 1; }
  return Object.entries(m).map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value, 'he', { numeric: true }));
}
function toList(v) { if (v == null || v === '') return []; return (Array.isArray(v) ? v : String(v).split(',')).map((s) => s.trim()).filter(Boolean); }

// ─── אשף "התאם לי מערכת" ─────────────────────────────────────────────────
const PLACE_LABEL = { home: 'בית פרטי / דירה', business: 'עסק / חנות', office: 'משרד', warehouse: 'מחסן / אתר', building: 'בניין משותף' };
function wizard({ place, cams, env, hasNvr, nvrModel, hasNetwork }) {
  const n = Math.max(1, Math.min(64, Number(cams) || 4));
  const kits = db.prepare("SELECT * FROM products WHERE type = 'kit' AND active = 1").all()
    .map((p) => ({ p, kit: J(p.kit, {}) })).filter((x) => (x.kit.cams || 0) > 0);
  const notes = [];
  let results = [];
  const wantsOutdoor = env === 'outdoor' || env === 'both';

  for (const { p, kit } of kits) {
    let score = 0; const reasons = []; const warnings = [];
    if (kit.cams < n) continue;
    score += 100 - (kit.cams - n) * 6;
    if (kit.cams === n) reasons.push(`בדיוק ${n} מצלמות`); else reasons.push(`${kit.cams} מצלמות — מקום ל-${kit.cams - n} נוספות בהמשך`);
    if (wantsOutdoor && !(kit.env || []).includes('outdoor')) { score -= 60; warnings.push('המצלמות בערכה מיועדות לפנים בלבד'); }
    else if (wantsOutdoor) reasons.push('מצלמות עמידות לחוץ');
    if (place && (kit.places || []).includes(place)) { score += 10; reasons.push(`מתאימה ל${PLACE_LABEL[place] || place}`); }
    if (hasNetwork === 'none' && !kit.includes?.cables) { score -= 15; warnings.push('אין תשתית כבלים — הכבלים אינם כלולים, מומלץ להוסיף'); }
    if (hasNetwork === 'cabled' && kit.includes?.cables) reasons.push('כבר יש לך כבלים — אפשר לשקול ערכה ללא כבלים');
    const shaped = shapeProduct(p);
    if (!shaped.in_stock) { score -= 30; warnings.push('אזל מהמלאי כרגע'); }
    results.push({ score, product: shaped, components: kit.components, includes: kit.includes || {}, reasons, warnings });
  }
  results.sort((a, b) => b.score - a.score);
  results = results.slice(0, 3);

  // מקליט קיים: אין לנו נתוני תאימות לציוד חיצוני ⇒ סימון "דורש בדיקה"
  let existing = null;
  if (hasNvr === 'yes') {
    const model = String(nvrModel || '').trim();
    const match = model ? db.prepare('SELECT p.sku, p.name, p.compat FROM products p LEFT JOIN variants v ON v.product_id = p.id WHERE lower(p.model) = lower(?) OR lower(p.sku) = lower(?) OR lower(v.model) = lower(?) LIMIT 1').get(model, model, model) : null;
    if (match && J(match.compat, []).includes('onvif')) {
      existing = { status: 'compatible', message: `המקליט ${match.name} מוכר בקטלוג שלנו ותומך ONVIF — מצלמות ה-IP שלנו נתמכות.` };
    } else {
      existing = { status: 'needs_check', message: model ? `אין לנו נתוני תאימות לדגם "${model}". התאימות למקליט הקיים דורשת בדיקה לפני הזמנה.` : 'לא צוין דגם המקליט הקיים — התאימות דורשת בדיקה.' };
    }
    const camCat = categoryBySlug('ip-cameras');
    const cams = db.prepare(`SELECT * FROM products WHERE active = 1 AND category_id IN (${categoryIdsWithChildren(camCat.id).join(',')})`).all()
      .map((p) => shapeProduct(p)).filter((p) => p.in_stock && (!wantsOutdoor || /חוץ/.test(p.attrs.env || '')));
    existing.cameras = cams.slice(0, 4);
    notes.push('יש לך כבר מקליט — ייתכן שמספיק לקנות מצלמות בלבד במקום ערכה מלאה.');
  }
  if (n > 16) notes.push('ליותר מ-16 מצלמות מומלץ לתאם ייעוץ — אפשר לשלב ערכה עם מקליט 32 ערוצים.');
  if (!results.length) notes.push('לא נמצאה ערכה מוכנה בכמות הזו. אפשר להרכיב מצלמות, מקליט ודיסק בנפרד.');
  return { needed: n, results, existing, notes };
}

// ─── תמחור עגלה בצד השרת ─────────────────────────────────────────────────
function priceLines(items) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'הסל ריק');
  if (items.length > 100) throw new HttpError(400, 'יותר מדי פריטים');
  const lines = []; const problems = [];
  const merged = new Map();
  for (const it of items) {
    const pid = Number(it.productId); const vid = it.variantId ? Number(it.variantId) : null;
    const qty = Math.floor(Number(it.qty));
    if (!pid || !Number.isFinite(qty) || qty < 1 || qty > 999) throw new HttpError(400, 'כמות לא תקינה');
    const key = `${pid}:${vid || 0}`;
    merged.set(key, { pid, vid, qty: (merged.get(key)?.qty || 0) + qty });
  }
  for (const { pid, vid, qty } of merged.values()) {
    const p = db.prepare('SELECT * FROM products WHERE id = ?').get(pid);
    if (!p || !p.active) { problems.push({ productId: pid, variantId: vid, reason: 'המוצר אינו זמין עוד' }); continue; }
    let unit, stock, sku, model, label = '';
    if (p.type === 'variable') {
      const v = vid && db.prepare('SELECT * FROM variants WHERE id = ? AND product_id = ?').get(vid, pid);
      if (!v) { problems.push({ productId: pid, variantId: vid, name: p.name, reason: 'יש לבחור אפשרות' }); continue; }
      unit = v.price; stock = v.stock; sku = v.sku; model = v.model || p.model; label = v.label;
    } else { unit = p.price; stock = p.stock; sku = p.sku; model = p.model; }
    const line = { productId: pid, variantId: p.type === 'variable' ? vid : null, slug: p.slug, name: p.name, image: p.image, sku, model, variant_label: label,
      option_name: p.option_name, unit_price: unit, qty, stock, line_total: unit * qty, type: p.type, kit: p.type === 'kit' ? J(p.kit, {}).components || [] : [] };
    if (stock <= 0) problems.push({ productId: pid, variantId: line.variantId, name: p.name + (label ? ` (${label})` : ''), reason: 'אזל מהמלאי', available: 0 });
    else if (qty > stock) problems.push({ productId: pid, variantId: line.variantId, name: p.name + (label ? ` (${label})` : ''), reason: `נותרו ${stock} יחידות בלבד`, available: stock });
    lines.push(line);
  }
  const subtotal = lines.reduce((s, l) => s + l.line_total, 0);
  return { lines, problems, subtotal };
}

function shippingQuote(method, subtotal) {
  const s = getSettings();
  if (method === 'pickup') return { method, cost: 0, label: 'איסוף עצמי', address: s.pickup_address, hours: s.pickup_hours };
  if (method === 'home') {
    const free = subtotal >= Number(s.shipping_free_over);
    return { method, cost: free ? 0 : Number(s.shipping_home_cost), label: 'משלוח עד הבית', eta: s.shipping_home_eta, free_over: Number(s.shipping_free_over) };
  }
  throw new HttpError(400, 'יש לבחור שיטת אספקה');
}

function quote({ items, shipping }) {
  const { lines, problems, subtotal } = priceLines(items);
  const ship = shipping ? shippingQuote(shipping, subtotal) : null;
  const s = getSettings();
  return { lines, problems, subtotal, shipping: ship, total: subtotal + (ship ? ship.cost : 0),
    shipping_options: [shippingQuote('home', subtotal), shippingQuote('pickup', subtotal)], free_over: Number(s.shipping_free_over) };
}

// ─── יצירת הזמנה ─────────────────────────────────────────────────────────
const PHONE_RE = /^0(5\d|[2-4]|[89]|7\d)-?\d{7}$/;
function validateCustomer(c, method) {
  const errors = {};
  const t = (v, max = 120) => String(v ?? '').trim().slice(0, max);
  const out = { first_name: t(c.first_name, 60), last_name: t(c.last_name, 60), phone: t(c.phone, 20).replace(/[\s()]/g, ''), email: t(c.email, 120),
    city: t(c.city, 80), street: t(c.street, 120), house: t(c.house, 20), apartment: t(c.apartment, 20), zip: t(c.zip, 10), notes: t(c.notes, 500) };
  if (!out.first_name) errors.first_name = 'יש למלא שם פרטי';
  if (!out.last_name) errors.last_name = 'יש למלא שם משפחה';
  if (!PHONE_RE.test(out.phone)) errors.phone = 'מספר טלפון לא תקין';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) errors.email = 'כתובת אימייל לא תקינה';
  if (method === 'home') {
    if (!out.city) errors.city = 'יש למלא עיר';
    if (!out.street) errors.street = 'יש למלא רחוב';
    if (!out.house) errors.house = 'יש למלא מספר בית';
    if (out.zip && !/^\d{5}(\d{2})?$/.test(out.zip)) errors.zip = 'מיקוד לא תקין';
  } else { out.city = out.street = out.house = out.apartment = out.zip = ''; }
  if (Object.keys(errors).length) throw new HttpError(422, 'יש לתקן את השדות המסומנים', { fields: errors });
  return out;
}

function newOrderNumber() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  for (let i = 0; i < 20; i++) {
    const n = `SM-${ymd}-${crypto.randomInt(1000, 9999)}`;
    if (!db.prepare('SELECT 1 FROM orders WHERE number = ?').get(n)) return n;
  }
  return `SM-${ymd}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function logEvent(orderId, kind, detail = '') { db.prepare('INSERT INTO order_events (order_id, kind, detail) VALUES (?, ?, ?)').run(orderId, kind, detail); }

/**
 * יוצר הזמנה: אימות מחיר ומלאי בצד השרת, שמירת מלאי (הפחתה) באותה טרנזקציה,
 * ומניעת הזמנה כפולה באמצעות מפתח idempotency ייחודי שנוצר בדפדפן לכל ניסיון קופה.
 */
function createOrder({ idempotencyKey, items, customer, shipping, provider }) {
  const key = String(idempotencyKey || '');
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(key)) throw new HttpError(400, 'מזהה ניסיון הזמנה חסר');
  const existing = db.prepare('SELECT * FROM orders WHERE idempotency_key = ?').get(key);
  if (existing) return { order: existing, duplicate: true };
  if (!['home', 'pickup'].includes(shipping)) throw new HttpError(400, 'יש לבחור שיטת אספקה');
  const c = validateCustomer(customer || {}, shipping);

  return tx(() => {
    const again = db.prepare('SELECT * FROM orders WHERE idempotency_key = ?').get(key);
    if (again) return { order: again, duplicate: true };
    const { lines, problems, subtotal } = priceLines(items);
    if (problems.length) throw new HttpError(409, 'חלק מהפריטים בסל אינם זמינים בכמות המבוקשת', { problems });
    const ship = shippingQuote(shipping, subtotal);
    // הפחתת מלאי מותנית — אם בינתיים נמכר, העדכון לא יחול והטרנזקציה תבוטל
    for (const l of lines) {
      const r = l.variantId
        ? db.prepare('UPDATE variants SET stock = stock - ? WHERE id = ? AND stock >= ?').run(l.qty, l.variantId, l.qty)
        : db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').run(l.qty, l.productId, l.qty);
      if (r.changes !== 1) throw new HttpError(409, `המלאי של "${l.name}" השתנה`, { problems: [{ productId: l.productId, variantId: l.variantId, name: l.name, reason: 'המלאי השתנה' }] });
    }
    const number = newOrderNumber();
    const token = crypto.randomBytes(24).toString('base64url');
    const r = db.prepare(`INSERT INTO orders (number, access_token, idempotency_key, payment_provider, first_name, last_name, phone, email, shipping_method, city, street, house, apartment, zip, notes, subtotal, shipping_cost, total)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(number, token, key, provider, c.first_name, c.last_name, c.phone, c.email, shipping, c.city, c.street, c.house, c.apartment, c.zip, c.notes, subtotal, ship.cost, subtotal + ship.cost);
    const oid = Number(r.lastInsertRowid);
    const insI = db.prepare('INSERT INTO order_items (order_id, product_id, variant_id, name, model, sku, variant_label, unit_price, qty, components) VALUES (?,?,?,?,?,?,?,?,?,?)');
    for (const l of lines) insI.run(oid, l.productId, l.variantId, l.name, l.model, l.sku, l.variant_label, l.unit_price, l.qty, JSON.stringify(l.kit));
    logEvent(oid, 'created', `הזמנה נוצרה, ממתינה לתשלום (${provider})`);
    return { order: db.prepare('SELECT * FROM orders WHERE id = ?').get(oid), duplicate: false };
  });
}

function releaseStock(order) {
  if (order.stock_released) return;
  for (const it of db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id)) {
    if (it.variant_id) db.prepare('UPDATE variants SET stock = stock + ? WHERE id = ?').run(it.qty, it.variant_id);
    else if (it.product_id) db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(it.qty, it.product_id);
  }
  db.prepare('UPDATE orders SET stock_released = 1 WHERE id = ?').run(order.id);
}

function markPayment(orderNumber, { status, ref, amount }) {
  return tx(() => {
    const o = db.prepare('SELECT * FROM orders WHERE number = ?').get(orderNumber);
    if (!o) throw new HttpError(404, 'הזמנה לא נמצאה');
    if (o.payment_status === 'paid') return o; // קריאה חוזרת מספק הסליקה — אידמפוטנטי
    if (status === 'paid') {
      if (amount !== o.total) throw new HttpError(400, 'סכום התשלום אינו תואם להזמנה');
      if (o.status === 'cancelled') { logEvent(o.id, 'payment', `תשלום התקבל להזמנה מבוטלת (${ref}) — נדרש החזר`); db.prepare("UPDATE orders SET payment_status = 'paid', payment_ref = ?, updated_at = datetime('now') WHERE id = ?").run(ref, o.id); }
      else { db.prepare("UPDATE orders SET payment_status = 'paid', payment_ref = ?, updated_at = datetime('now') WHERE id = ?").run(ref, o.id); logEvent(o.id, 'payment', `תשלום אומת מול ספק הסליקה (${ref})`); }
    } else {
      db.prepare("UPDATE orders SET payment_status = 'failed', payment_ref = ?, updated_at = datetime('now') WHERE id = ?").run(ref || '', o.id);
      logEvent(o.id, 'payment', 'התשלום נדחה');
    }
    return db.prepare('SELECT * FROM orders WHERE id = ?').get(o.id);
  });
}

/** הזמנות שלא שולמו בזמן — ביטול ושחרור המלאי. */
function expireUnpaid() {
  const mins = Number(getSettings().pending_payment_minutes) || 30;
  const stale = db.prepare(`SELECT * FROM orders WHERE payment_status IN ('pending','failed') AND status = 'new' AND created_at < datetime('now', ?)`).all(`-${mins} minutes`);
  for (const o of stale) tx(() => {
    releaseStock(o);
    db.prepare("UPDATE orders SET status = 'cancelled', payment_status = CASE WHEN payment_status='pending' THEN 'expired' ELSE payment_status END, updated_at = datetime('now') WHERE id = ?").run(o.id);
    logEvent(o.id, 'cancelled', 'בוטלה אוטומטית — לא שולמה בזמן, המלאי שוחרר');
  });
  return stale.length;
}

function publicOrder(o) {
  const items = db.prepare('SELECT name, model, sku, variant_label, unit_price, qty FROM order_items WHERE order_id = ?').all(o.id);
  return { number: o.number, status: o.status, payment_status: o.payment_status, payment_provider: o.payment_provider, shipping_method: o.shipping_method,
    first_name: o.first_name, city: o.city, street: o.street, house: o.house, subtotal: o.subtotal, shipping_cost: o.shipping_cost, total: o.total,
    tracking_number: o.tracking_number, created_at: o.created_at, items };
}

// ─── ניהול הזמנות ─────────────────────────────────────────────────────────
const STATUS_LABEL = { new: 'חדשה', preparing: 'בהכנה', ready: 'מוכנה לשליח', shipped: 'נשלחה', cancelled: 'בוטלה' };
const NEXT = { new: ['preparing', 'cancelled'], preparing: ['ready', 'new', 'cancelled'], ready: ['shipped', 'preparing', 'cancelled'], shipped: [], cancelled: [] };

function adminOrder(o) {
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id).map((i) => ({ ...i, components: J(i.components, []) }));
  const events = db.prepare('SELECT kind, detail, created_at FROM order_events WHERE order_id = ? ORDER BY id').all(o.id);
  const { access_token, idempotency_key, ...rest } = o;
  // רשימת ליקוט: שורות ראשיות + רכיבי ערכות (לבדיקת תכולה)
  const picking = [];
  for (const i of items) {
    picking.push({ sku: i.sku, model: i.model, name: i.name + (i.variant_label ? ` — ${i.variant_label}` : ''), qty: i.qty, level: 0 });
    for (const c of i.components) picking.push({ sku: c.sku || '', model: c.model || '', name: c.label, qty: c.qty * i.qty, level: 1 });
  }
  return { ...rest, status_label: STATUS_LABEL[o.status], next: NEXT[o.status] || [], items, picking, events };
}

function listOrders({ status, q }) {
  const where = []; const args = [];
  if (status && status !== 'all') { where.push('status = ?'); args.push(status); }
  if (q) { where.push('(number LIKE ? OR phone LIKE ? OR last_name LIKE ? OR first_name LIKE ? OR email LIKE ?)'); const l = `%${q}%`; args.push(l, l, l, l, l); }
  const rows = db.prepare(`SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 500`).all(...args);
  const counts = {};
  for (const r of db.prepare('SELECT status, COUNT(*) c FROM orders GROUP BY status').all()) counts[r.status] = r.c;
  return { counts, orders: rows.map((o) => ({ id: o.id, number: o.number, created_at: o.created_at, name: `${o.first_name} ${o.last_name}`, phone: o.phone, total: o.total,
    status: o.status, status_label: STATUS_LABEL[o.status], payment_status: o.payment_status, shipping_method: o.shipping_method, city: o.city, tracking_number: o.tracking_number,
    items_count: db.prepare('SELECT COALESCE(SUM(qty),0) n FROM order_items WHERE order_id = ?').get(o.id).n })) };
}

function updateOrder(id, { status, tracking_number, note }) {
  return tx(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!o) throw new HttpError(404, 'הזמנה לא נמצאה');
    if (tracking_number !== undefined) {
      const t = String(tracking_number).trim().slice(0, 60);
      if (t !== o.tracking_number) { db.prepare("UPDATE orders SET tracking_number = ?, updated_at = datetime('now') WHERE id = ?").run(t, id); logEvent(id, 'tracking', t ? `מספר מעקב: ${t}` : 'מספר מעקב הוסר'); }
    }
    if (note) logEvent(id, 'note', String(note).slice(0, 500));
    if (status && status !== o.status) {
      if (!(NEXT[o.status] || []).includes(status)) throw new HttpError(400, `לא ניתן לעבור מ"${STATUS_LABEL[o.status]}" ל"${STATUS_LABEL[status] || status}"`);
      if (['preparing', 'ready', 'shipped'].includes(status) && o.payment_status !== 'paid') throw new HttpError(400, 'לא ניתן להתחיל הכנה להזמנה שלא שולמה');
      const cur = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (status === 'shipped' && cur.shipping_method === 'home' && !cur.tracking_number) throw new HttpError(400, 'יש להזין מספר מעקב לפני סימון "נשלחה"');
      if (status === 'cancelled') {
        releaseStock(cur);
        if (cur.payment_status === 'paid') logEvent(id, 'refund', 'ההזמנה שולמה — יש לבצע החזר כספי בממשק ספק הסליקה');
      }
      db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
      logEvent(id, 'status', `${STATUS_LABEL[o.status]} ← ${STATUS_LABEL[status]}`);
    }
    return adminOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(id));
  });
}

module.exports = {
  HttpError, J, categoriesTree, listProducts, getProduct, wizard, quote, createOrder, markPayment, expireUnpaid,
  publicOrder, adminOrder, listOrders, updateOrder, logEvent, STATUS_LABEL,
};
