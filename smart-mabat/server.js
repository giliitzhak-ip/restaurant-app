/**
 * מבט חכם | SMART MABAT — חנות אונליין
 * Node.js 22+, ללא תלויות חיצוניות.  הרצה: npm start  (ברירת מחדל: http://localhost:3100)
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { db, getSettings, setSetting, DATA_DIR } = require('./lib/db');
const { seed } = require('./lib/seed');
const S = require('./lib/store');
const { provider } = require('./lib/payments');
const { importCSV, SAMPLE_CSV, COLUMNS } = require('./lib/csv');

seed();

const PORT = Number(process.env.PORT) || 3100;
const PUBLIC = path.join(__dirname, 'public');
const UPLOADS = path.join(PUBLIC, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });
const COOKIE_SECURE = process.env.COOKIE_SECURE === '1';

// ─── סיסמת מנהל ─────────────────────────────────────────────────────────
function adminPassword() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const f = path.join(DATA_DIR, '.admin-password');
  if (!fs.existsSync(f)) {
    fs.writeFileSync(f, crypto.randomBytes(9).toString('base64url'), { mode: 0o600 });
  }
  const pw = fs.readFileSync(f, 'utf8').trim();
  console.log(`\n🔐 סיסמת מנהל (נוצרה אוטומטית, שמורה ב-${f}): ${pw}\n   להגדרה קבועה: ADMIN_PASSWORD=... npm start\n`);
  return pw;
}
const ADMIN_PW_HASH = crypto.createHash('sha256').update(adminPassword()).digest();
const sessions = new Map(); // token → expires
const loginFails = new Map(); // ip → {n, until}
const SESSION_MS = 12 * 60 * 60 * 1000;

// ─── עזרים ─────────────────────────────────────────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.csv': 'text/csv; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SEC_HEADERS, ...headers });
  res.end(body);
}
function json(res, status, data, headers = {}) {
  send(res, status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
}
function readBody(req, limit = 200 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new S.HttpError(413, 'הבקשה גדולה מדי')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
async function readJSON(req, limit) {
  const raw = await readBody(req, limit);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw new S.HttpError(400, 'JSON לא תקין'); }
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}
function clientIp(req) { return req.socket.remoteAddress || 'x'; }
function baseUrl(req) { return process.env.PUBLIC_URL || `http://${req.headers.host}`; }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ils = (ag) => '₪' + (ag / 100).toLocaleString('he-IL', { minimumFractionDigits: ag % 100 ? 2 : 0, maximumFractionDigits: 2 });

function isAdmin(req) {
  const t = cookies(req).sm_admin;
  if (!t) return false;
  const exp = sessions.get(t);
  if (!exp || exp < Date.now()) { sessions.delete(t); return false; }
  return true;
}
function requireAdmin(req) {
  if (!isAdmin(req)) throw new S.HttpError(401, 'נדרשת התחברות מנהל');
  // הגנת CSRF: כותרת מותאמת אישית אינה נשלחת מאתר זר ללא preflight
  if (req.method !== 'GET' && req.headers['x-sm-admin'] !== '1') throw new S.HttpError(403, 'בקשה לא מורשית');
}

// ─── סטטי ─────────────────────────────────────────────────────────────
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/admin' || rel === '/admin/') rel = '/admin.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return false;
  let st; try { st = fs.statSync(file); } catch { return false; }
  if (!st.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  const isUpload = file.startsWith(UPLOADS);
  send(res, 200, fs.readFileSync(file), { 'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : (isUpload || rel.startsWith('/img/') ? 'public, max-age=86400' : 'no-cache') });
  return true;
}
const SPA_ROUTES = /^\/($|c\/|p\/|search|cart|checkout|order\/|wizard|kits)/;

// ─── דף תשלום בדיקה (מדמה את עמוד ספק הסליקה) ─────────────────────────
function testPayPage(q, order) {
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>תשלום — מצב בדיקה</title><link rel="stylesheet" href="/pay.css"></head><body>
<div class="testbar" role="alert">⚠️ מצב בדיקה — לא מתבצע חיוב אמיתי. עמוד זה מדמה את ספק הסליקה עד לחיבור הגדרות סליקה אמיתיות.</div>
<main class="pay"><h1>תשלום מאובטח</h1>
<p class="muted">הזמנה <b>${esc(order.number)}</b> · לתשלום: <b class="amt">${ils(order.total)}</b></p>
<form method="post" action="/pay/test/submit" id="payform">
<input type="hidden" name="o" value="${esc(q.o)}"><input type="hidden" name="a" value="${esc(q.a)}"><input type="hidden" name="e" value="${esc(q.e)}"><input type="hidden" name="s" value="${esc(q.s)}">
<label>מספר כרטיס (בדיקה)<input name="card" inputmode="numeric" autocomplete="off" value="4580 0000 0000 0000" readonly></label>
<div class="row"><label>תוקף<input value="12/30" readonly></label><label>CVV<input value="123" readonly></label></div>
<button name="result" value="approved" class="ok" data-testid="pay-approve">אישור תשלום (בדיקה)</button>
<button name="result" value="declined" class="no" data-testid="pay-decline">דחיית תשלום (בדיקה)</button>
</form></main><script src="/pay.js"></script></body></html>`;
}

// ─── ראוטר ─────────────────────────────────────────────────────────────
async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const q = Object.fromEntries(url.searchParams);
  const m = (re) => p.match(re);
  let mm;

  // ── API ציבורי ──
  if (p === '/api/config' && req.method === 'GET') {
    const s = getSettings();
    return json(res, 200, { payment: { provider: provider.id, test: !!provider.isTest, label: provider.label },
      shipping: { home_cost: Number(s.shipping_home_cost), free_over: Number(s.shipping_free_over), eta: s.shipping_home_eta, pickup_address: s.pickup_address, pickup_hours: s.pickup_hours },
      store: { phone: s.store_phone, email: s.store_email } });
  }
  if (p === '/api/categories' && req.method === 'GET') return json(res, 200, S.categoriesTree());
  if (p === '/api/products' && req.method === 'GET') {
    const all = url.searchParams;
    const query = { ...q };
    for (const k of new Set(all.keys())) if (all.getAll(k).length > 1) query[k] = all.getAll(k);
    return json(res, 200, S.listProducts(query));
  }
  if ((mm = m(/^\/api\/products\/([\w-]+)$/)) && req.method === 'GET') {
    const prod = S.getProduct(mm[1]);
    return prod ? json(res, 200, prod) : json(res, 404, { error: 'המוצר לא נמצא' });
  }
  if (p === '/api/wizard' && req.method === 'POST') return json(res, 200, S.wizard(await readJSON(req)));
  if (p === '/api/cart/quote' && req.method === 'POST') return json(res, 200, S.quote(await readJSON(req)));
  if (p === '/api/checkout' && req.method === 'POST') {
    const body = await readJSON(req);
    const { order, duplicate } = S.createOrder({ ...body, provider: provider.id });
    let payUrl = null;
    if (order.payment_status !== 'paid' && order.status === 'new') payUrl = provider.createSession(order, baseUrl(req)).url;
    return json(res, duplicate ? 200 : 201, { number: order.number, token: order.access_token, total: order.total, payment_status: order.payment_status, payUrl, duplicate });
  }
  if ((mm = m(/^\/api\/orders\/([\w-]+)$/)) && req.method === 'GET') {
    const o = db.prepare('SELECT * FROM orders WHERE number = ?').get(mm[1]);
    if (!o || !q.t || q.t.length !== o.access_token.length || !crypto.timingSafeEqual(Buffer.from(q.t), Buffer.from(o.access_token))) return json(res, 404, { error: 'ההזמנה לא נמצאה' });
    return json(res, 200, S.publicOrder(o));
  }
  if ((mm = m(/^\/api\/orders\/([\w-]+)\/pay$/)) && req.method === 'POST') {
    const o = db.prepare('SELECT * FROM orders WHERE number = ?').get(mm[1]);
    if (!o || q.t !== o.access_token) return json(res, 404, { error: 'ההזמנה לא נמצאה' });
    if (o.payment_status === 'paid') return json(res, 409, { error: 'ההזמנה כבר שולמה' });
    if (o.status !== 'new') return json(res, 409, { error: 'לא ניתן לשלם על הזמנה זו' });
    db.prepare("UPDATE orders SET payment_status = 'pending' WHERE id = ?").run(o.id);
    return json(res, 200, { payUrl: provider.createSession(o, baseUrl(req)).url });
  }

  // ── ספק בדיקה ──
  if (p === '/pay/test' && req.method === 'GET' && provider.isTest) {
    if (!provider.verifySession(q)) return send(res, 400, 'קישור תשלום לא תקין או שפג תוקפו', { 'Content-Type': 'text/plain; charset=utf-8' });
    const o = db.prepare('SELECT * FROM orders WHERE number = ?').get(q.o);
    if (!o) return send(res, 404, 'הזמנה לא נמצאה', { 'Content-Type': 'text/plain; charset=utf-8' });
    return send(res, 200, testPayPage(q, o), { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  }
  if (p === '/pay/test/submit' && req.method === 'POST' && provider.isTest) {
    const f = Object.fromEntries(new URLSearchParams(await readBody(req)));
    if (!provider.verifySession(f)) return send(res, 400, 'קישור תשלום לא תקין', { 'Content-Type': 'text/plain; charset=utf-8' });
    const r = provider.signResult({ orderNumber: f.o, status: f.result === 'approved' ? 'approved' : 'declined', amount: Number(f.a) });
    return send(res, 303, '', { Location: '/payment/return?' + new URLSearchParams(r) });
  }
  // ── חזרה מספק הסליקה: אימות בצד שרת לפני סימון "שולם" ──
  if (p === '/payment/return' && req.method === 'GET') {
    const v = provider.verifyReturn(q);
    if (!v) return send(res, 400, 'אימות התשלום נכשל', { 'Content-Type': 'text/plain; charset=utf-8' });
    const o = S.markPayment(v.orderNumber, v);
    return send(res, 303, '', { Location: `/order/${encodeURIComponent(o.number)}?t=${encodeURIComponent(o.access_token)}` });
  }

  // ── מנהל ──
  if (p === '/api/admin/login' && req.method === 'POST') {
    const ip = clientIp(req); const f = loginFails.get(ip);
    if (f && f.until > Date.now() && f.n >= 5) return json(res, 429, { error: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.' });
    const { password } = await readJSON(req);
    const h = crypto.createHash('sha256').update(String(password || '')).digest();
    if (!crypto.timingSafeEqual(h, ADMIN_PW_HASH)) {
      loginFails.set(ip, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 15 * 60 * 1000 });
      return json(res, 401, { error: 'סיסמה שגויה' });
    }
    loginFails.delete(ip);
    const token = crypto.randomBytes(32).toString('base64url');
    sessions.set(token, Date.now() + SESSION_MS);
    return json(res, 200, { ok: true }, { 'Set-Cookie': `sm_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${COOKIE_SECURE ? '; Secure' : ''}` });
  }
  if (p === '/api/admin/logout' && req.method === 'POST') {
    sessions.delete(cookies(req).sm_admin);
    return json(res, 200, { ok: true }, { 'Set-Cookie': 'sm_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  }
  if (p.startsWith('/api/admin/')) {
    if (p === '/api/admin/me') return json(res, 200, { admin: isAdmin(req) });
    requireAdmin(req);
    return adminApi(req, res, p, q, m);
  }

  // ── סטטי / SPA ──
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (serveStatic(req, res, p)) return;
    if (SPA_ROUTES.test(p)) return serveStatic(req, res, '/index.html');
  }
  return json(res, 404, { error: 'לא נמצא' });
}

async function adminApi(req, res, p, q, m) {
  let mm;
  if (p === '/api/admin/orders' && req.method === 'GET') return json(res, 200, S.listOrders(q));
  if ((mm = m(/^\/api\/admin\/orders\/(\d+)$/))) {
    if (req.method === 'GET') {
      const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(mm[1]));
      return o ? json(res, 200, S.adminOrder(o)) : json(res, 404, { error: 'לא נמצא' });
    }
    if (req.method === 'PATCH') return json(res, 200, S.updateOrder(Number(mm[1]), await readJSON(req)));
  }
  if (p === '/api/admin/products' && req.method === 'GET') {
    const like = `%${(q.q || '').toLowerCase()}%`;
    const rows = db.prepare(`SELECT p.id, p.sku, p.slug, p.name, p.brand, p.model, p.type, p.price, p.stock, p.active, p.sample, p.featured, c.name cat FROM products p LEFT JOIN categories c ON c.id = p.category_id
      WHERE lower(p.name) LIKE ? OR lower(p.sku) LIKE ? OR lower(p.model) LIKE ? OR EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND (lower(v.sku) LIKE ? OR lower(v.model) LIKE ?)) ORDER BY p.id`).all(like, like, like, like, like);
    for (const r of rows) r.variants = db.prepare('SELECT id, sku, model, label, price, stock FROM variants WHERE product_id = ? ORDER BY sort, id').all(r.id);
    return json(res, 200, { products: rows, categories: db.prepare('SELECT id, slug, name, parent_id FROM categories ORDER BY sort').all() });
  }
  if ((mm = m(/^\/api\/admin\/products\/(\d+)$/)) && req.method === 'GET') {
    const r = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(mm[1]));
    if (!r) return json(res, 404, { error: 'לא נמצא' });
    r.variants = db.prepare('SELECT id, sku, model, label, price, stock FROM variants WHERE product_id = ? ORDER BY sort, id').all(r.id);
    return json(res, 200, r);
  }
  if ((p === '/api/admin/products' && req.method === 'POST') || ((mm = m(/^\/api\/admin\/products\/(\d+)$/)) && req.method === 'PUT')) {
    return json(res, 200, saveProduct(mm ? Number(mm[1]) : null, await readJSON(req)));
  }
  if ((mm = m(/^\/api\/admin\/(products|variants)\/(\d+)\/quick$/)) && req.method === 'PATCH') {
    const b = await readJSON(req); const table = mm[1]; const id = Number(mm[2]);
    const sets = []; const args = [];
    if (b.price !== undefined) { const v = Math.round(Number(b.price) * 100); if (!Number.isFinite(v) || v < 0) throw new S.HttpError(400, 'מחיר לא תקין'); sets.push('price = ?'); args.push(v); }
    if (b.stock !== undefined) { const v = Number(b.stock); if (!Number.isInteger(v)) throw new S.HttpError(400, 'מלאי לא תקין'); sets.push('stock = ?'); args.push(v); }
    if (table === 'products' && b.active !== undefined) { sets.push('active = ?'); args.push(b.active ? 1 : 0); }
    if (!sets.length) throw new S.HttpError(400, 'אין שינוי');
    db.prepare(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ?`).run(...args, id);
    if (table === 'variants') {
      const v = db.prepare('SELECT product_id FROM variants WHERE id = ?').get(id);
      if (v) db.prepare('UPDATE products SET price = (SELECT MIN(price) FROM variants WHERE product_id = ?) WHERE id = ?').run(v.product_id, v.product_id);
    }
    return json(res, 200, { ok: true });
  }
  if (p === '/api/admin/import' && req.method === 'POST') {
    const b = await readJSON(req, 5 * 1024 * 1024);
    return json(res, 200, importCSV(b.csv || '', { dryRun: !!b.dryRun }));
  }
  if (p === '/api/admin/import/sample' && req.method === 'GET') {
    return send(res, 200, '﻿' + SAMPLE_CSV, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="smart-mabat-products-sample.csv"' });
  }
  if (p === '/api/admin/export' && req.method === 'GET') {
    const cell = (v) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const out = [COLUMNS.join(',')];
    for (const r of db.prepare('SELECT p.*, c.slug cat FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.type != ? ORDER BY p.id').all('kit')) {
      const attrs = Object.entries(S.J(r.attrs, {})).map(([k, v]) => `${k}=${v}`).join(';');
      const specs = S.J(r.specs, []).map(([k, v]) => `${k}: ${v}`).join('|');
      out.push([r.sku, '', r.name, r.brand, r.model, r.cat, r.price / 100, r.compare_price ? r.compare_price / 100 : '', r.type === 'variable' ? '' : r.stock, r.option_name, '', r.image, r.short, r.description, r.warranty, r.delivery, r.featured, attrs, specs, S.J(r.box, []).join('|'), S.J(r.compat, []).join('|'), r.active].map(cell).join(','));
      for (const v of db.prepare('SELECT * FROM variants WHERE product_id = ? ORDER BY sort').all(r.id)) {
        out.push([v.sku, r.sku, '', '', v.model, '', v.price / 100, '', v.stock, '', v.label, '', '', '', '', '', '', '', '', '', '', ''].map(cell).join(','));
      }
    }
    return send(res, 200, '﻿' + out.join('\n'), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="smart-mabat-products.csv"' });
  }
  if (p === '/api/admin/upload' && req.method === 'POST') {
    const b = await readJSON(req, 8 * 1024 * 1024);
    const buf = Buffer.from(String(b.data || '').replace(/^data:[^,]+,/, ''), 'base64');
    const ext = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? '.png'
      : buf[0] === 0xff && buf[1] === 0xd8 ? '.jpg' : buf.subarray(8, 12).toString() === 'WEBP' ? '.webp' : null;
    if (!ext) throw new S.HttpError(400, 'רק קבצי PNG, JPG או WEBP');
    if (buf.length > 5 * 1024 * 1024) throw new S.HttpError(413, 'הקובץ גדול מ-5MB');
    const name = crypto.randomBytes(8).toString('hex') + ext;
    fs.writeFileSync(path.join(UPLOADS, name), buf);
    return json(res, 200, { url: '/uploads/' + name });
  }
  if (p === '/api/admin/settings') {
    if (req.method === 'GET') return json(res, 200, getSettings());
    if (req.method === 'PUT') {
      const b = await readJSON(req);
      const allowed = ['shipping_home_cost', 'shipping_free_over', 'shipping_home_eta', 'pickup_address', 'pickup_hours', 'store_phone', 'store_email', 'pending_payment_minutes'];
      for (const k of allowed) if (b[k] !== undefined) {
        if (['shipping_home_cost', 'shipping_free_over'].includes(k)) { const v = Math.round(Number(b[k]) * 100); if (!Number.isFinite(v) || v < 0) throw new S.HttpError(400, 'ערך לא תקין'); setSetting(k, v); }
        else setSetting(k, String(b[k]).slice(0, 300));
      }
      return json(res, 200, getSettings());
    }
  }
  return json(res, 404, { error: 'לא נמצא' });
}

function saveProduct(id, b) {
  const t = (v, n = 2000) => String(v ?? '').trim().slice(0, n);
  const money = (v) => { const n = Math.round(Number(v) * 100); if (!Number.isFinite(n) || n < 0) throw new S.HttpError(400, 'מחיר לא תקין'); return n; };
  if (!t(b.sku) || !t(b.name)) throw new S.HttpError(400, 'מק"ט ושם הם שדות חובה');
  const type = ['simple', 'variable', 'kit'].includes(b.type) ? b.type : 'simple';
  const variants = type === 'variable' ? (b.variants || []).filter((v) => t(v.sku) && t(v.label)) : [];
  if (type === 'variable' && !variants.length) throw new S.HttpError(400, 'מוצר עם אפשרויות צריך לפחות גרסה אחת');
  const price = type === 'variable' ? Math.min(...variants.map((v) => money(v.price))) : money(b.price);
  let kit = null;
  if (type === 'kit') {
    const k = b.kit || {};
    kit = JSON.stringify({ cams: Number(k.cams) || 0, env: k.env || [], places: k.places || [], includes: { disk: !!k.includes?.disk, cables: !!k.includes?.cables, switch: !!k.includes?.switch },
      components: (k.components || []).filter((c) => t(c.label)).map((c) => ({ qty: Math.max(1, Number(c.qty) || 1), sku: t(c.sku, 60) || null, label: t(c.label, 200), model: t(c.model, 60) })) });
  }
  const fields = [t(b.sku, 60), t(b.name, 200), t(b.brand, 60), t(b.model, 60), Number(b.category_id) || null, type, price, b.compare_price ? money(b.compare_price) : 0,
    type === 'variable' ? 0 : Math.trunc(Number(b.stock) || 0), t(b.short, 300), t(b.description, 5000), JSON.stringify(b.specs || []), JSON.stringify(b.box || []),
    t(b.warranty, 500), t(b.delivery, 500), t(b.image, 300), b.featured ? 1 : 0, JSON.stringify(b.attrs || {}), JSON.stringify(b.compat || []), JSON.stringify(b.complements || []), kit, t(b.option_name, 40), b.active === false ? 0 : 1, b.sample ? 1 : 0];
  return require('./lib/db').tx(() => {
    let pid = id;
    try {
      if (id) db.prepare(`UPDATE products SET sku=?, name=?, brand=?, model=?, category_id=?, type=?, price=?, compare_price=?, stock=?, short=?, description=?, specs=?, box=?, warranty=?, delivery=?, image=?, featured=?, attrs=?, compat=?, complements=?, kit=?, option_name=?, active=?, sample=?, updated_at=datetime('now') WHERE id=?`).run(...fields, id);
      else {
        let slug = require('./lib/seed').slugify(b.sku) || 'p'; let n = 1;
        while (db.prepare('SELECT 1 FROM products WHERE slug = ?').get(slug)) slug = `${require('./lib/seed').slugify(b.sku)}-${++n}`;
        pid = Number(db.prepare(`INSERT INTO products (sku, name, brand, model, category_id, type, price, compare_price, stock, short, description, specs, box, warranty, delivery, image, featured, attrs, compat, complements, kit, option_name, active, sample, slug) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...fields, slug).lastInsertRowid);
      }
      const keep = [];
      for (const [i, v] of variants.entries()) {
        const ex = v.id ? db.prepare('SELECT id FROM variants WHERE id = ? AND product_id = ?').get(Number(v.id), pid) : null;
        if (ex) { db.prepare('UPDATE variants SET sku=?, model=?, label=?, price=?, stock=?, sort=? WHERE id=?').run(t(v.sku, 60), t(v.model, 60), t(v.label, 80), money(v.price), Math.trunc(Number(v.stock) || 0), i, ex.id); keep.push(ex.id); }
        else keep.push(Number(db.prepare('INSERT INTO variants (product_id, sku, model, label, price, stock, sort) VALUES (?,?,?,?,?,?,?)').run(pid, t(v.sku, 60), t(v.model, 60), t(v.label, 80), money(v.price), Math.trunc(Number(v.stock) || 0), i).lastInsertRowid));
      }
      db.prepare(`DELETE FROM variants WHERE product_id = ? ${keep.length ? `AND id NOT IN (${keep.join(',')})` : ''}`).run(pid);
    } catch (e) {
      if (/UNIQUE/.test(e.message)) throw new S.HttpError(409, 'מק"ט כבר קיים במוצר או גרסה אחרים');
      throw e;
    }
    return { id: pid };
  });
}

const server = http.createServer(async (req, res) => {
  try { await handle(req, res); }
  catch (e) {
    if (e instanceof S.HttpError) return json(res, e.status, { error: e.message, ...(e.extra || {}) });
    console.error(e);
    json(res, 500, { error: 'שגיאת שרת' });
  }
});

setInterval(() => { try { const n = S.expireUnpaid(); if (n) console.log(`בוטלו ${n} הזמנות שלא שולמו`); } catch (e) { console.error(e); } }, 60 * 1000).unref();

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`מבט חכם | SMART MABAT פועל: http://localhost:${PORT}`);
    console.log(`ממשק מנהל: http://localhost:${PORT}/admin`);
    console.log(`סליקה: ${provider.isTest ? 'מצב בדיקה (אין חיוב אמיתי)' : provider.id}`);
  });
}
module.exports = { server };
