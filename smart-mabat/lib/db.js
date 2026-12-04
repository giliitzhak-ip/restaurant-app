'use strict';
/**
 * שכבת נתונים — node:sqlite (מובנה ב-Node 22, ללא תלויות).
 * כל המחירים נשמרים באגורות (מספר שלם) כדי למנוע שגיאות עיגול.
 */
let DatabaseSync;
try { ({ DatabaseSync } = require('node:sqlite')); }
catch {
  console.error(`\n❌ גרסת Node.js במחשב (${process.version}) ישנה מדי.\n   יש להתקין גרסת LTS עדכנית (22.13 ומעלה) מ-https://nodejs.org ולהפעיל שוב.\n`);
  process.exit(1);
}
const path = require('node:path');
const fs = require('node:fs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'store.db');

const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  parent_id INTEGER REFERENCES categories(id),
  sort INTEGER DEFAULT 0,
  filters TEXT DEFAULT '[]',
  icon TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  brand TEXT DEFAULT '',
  model TEXT DEFAULT '',
  category_id INTEGER REFERENCES categories(id),
  type TEXT NOT NULL DEFAULT 'simple' CHECK (type IN ('simple','variable','kit')),
  price INTEGER NOT NULL DEFAULT 0,
  compare_price INTEGER DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  short TEXT DEFAULT '',
  description TEXT DEFAULT '',
  specs TEXT DEFAULT '[]',
  box TEXT DEFAULT '[]',
  warranty TEXT DEFAULT '',
  delivery TEXT DEFAULT '',
  image TEXT DEFAULT '',
  featured INTEGER DEFAULT 0,
  attrs TEXT DEFAULT '{}',
  compat TEXT DEFAULT '[]',
  complements TEXT DEFAULT '[]',
  kit TEXT DEFAULT NULL,
  option_name TEXT DEFAULT '',
  sample INTEGER DEFAULT 1,
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE,
  model TEXT DEFAULT '',
  label TEXT NOT NULL,
  price INTEGER NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0,
  sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  access_token TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'new',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  payment_provider TEXT DEFAULT 'test',
  payment_ref TEXT DEFAULT '',
  first_name TEXT, last_name TEXT, phone TEXT, email TEXT,
  shipping_method TEXT NOT NULL,
  city TEXT DEFAULT '', street TEXT DEFAULT '', house TEXT DEFAULT '', apartment TEXT DEFAULT '', zip TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  subtotal INTEGER NOT NULL, shipping_cost INTEGER NOT NULL, total INTEGER NOT NULL,
  tracking_number TEXT DEFAULT '',
  stock_released INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER, variant_id INTEGER,
  name TEXT NOT NULL, model TEXT DEFAULT '', sku TEXT NOT NULL, variant_label TEXT DEFAULT '',
  unit_price INTEGER NOT NULL, qty INTEGER NOT NULL,
  components TEXT DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, detail TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_variants_prod ON variants(product_id);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
`);

const DEFAULT_SETTINGS = {
  shipping_home_cost: '4900',          // 49 ₪
  shipping_free_over: '150000',        // משלוח חינם מעל 1,500 ₪
  shipping_home_eta: '3–5 ימי עסקים',
  pickup_address: '[דוגמה] רחוב התעשייה 1, אזור תעשייה — יש להחליף בכתובת האמיתית',
  pickup_hours: "[דוגמה] א'–ה' 09:00–17:00",
  store_phone: '[דוגמה] 03-0000000',
  store_email: '[דוגמה] orders@example.com',
  pending_payment_minutes: '30',
};
const insSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) insSetting.run(k, v);

function getSettings() {
  const out = {};
  for (const r of db.prepare('SELECT key, value FROM settings').all()) out[r.key] = r.value;
  return out;
}
function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

/** הרצת פונקציה בטרנזקציה (BEGIN IMMEDIATE נועל כתיבה — מונע מכירת יתר במקביל). */
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
}

module.exports = { db, tx, getSettings, setSetting, DATA_DIR };
