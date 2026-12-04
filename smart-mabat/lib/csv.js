'use strict';
/**
 * ייבוא מוצרים מ-CSV (UTF-8, שורת כותרת באנגלית).
 * שורה עם parent_sku היא גרסה (וריאציה) של מוצר האב — למשל נפח דיסק או עדשה.
 * העדכון לפי מק"ט: מק"ט קיים מתעדכן, חדש נוצר. ערכות מנוהלות בממשק המנהל.
 */
const { db, tx } = require('./db');
const { slugify } = require('./seed');

const COLUMNS = ['sku', 'parent_sku', 'name', 'brand', 'model', 'category', 'price', 'compare_price', 'stock', 'option_name', 'option_value',
  'image', 'short', 'description', 'warranty', 'delivery', 'featured', 'attrs', 'specs', 'box', 'compat', 'active'];

function parseCSV(text) {
  text = String(text).replace(/^﻿/, '');
  const rows = []; let row = []; let f = ''; let q = false;
  const delim = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const money = (v) => { const n = Number(String(v ?? '').replace(/[₪,\s]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };
const kv = (s) => Object.fromEntries(String(s || '').split(';').map((p) => p.split('=')).filter((p) => p.length === 2 && p[0].trim()).map(([k, v]) => [k.trim(), v.trim()]));
const pairs = (s) => String(s || '').split('|').map((p) => p.split(':')).filter((p) => p.length >= 2).map(([k, ...v]) => [k.trim(), v.join(':').trim()]);
const list = (s) => String(s || '').split('|').map((x) => x.trim()).filter(Boolean);

function importCSV(text, { dryRun = false } = {}) {
  const rows = parseCSV(text);
  if (rows.length < 2) return { ok: false, errors: [{ line: 1, msg: 'הקובץ ריק או ללא שורות מוצרים' }] };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const missing = ['sku', 'name', 'price'].filter((c) => !header.includes(c));
  if (missing.length) return { ok: false, errors: [{ line: 1, msg: `עמודות חובה חסרות: ${missing.join(', ')}` }] };
  const unknown = header.filter((h) => h && !COLUMNS.includes(h));
  const recs = rows.slice(1).map((r, i) => ({ line: i + 2, ...Object.fromEntries(header.map((h, j) => [h, (r[j] ?? '').trim()])) }));
  const errors = []; const report = { created: 0, updated: 0, variants_created: 0, variants_updated: 0, warnings: unknown.length ? [`עמודות לא מוכרות יידלגו: ${unknown.join(', ')}`] : [] };
  const cats = Object.fromEntries(db.prepare('SELECT slug, id FROM categories').all().map((c) => [c.slug, c.id]));
  const catByName = Object.fromEntries(db.prepare('SELECT name, id FROM categories').all().map((c) => [c.name, c.id]));
  const parents = recs.filter((r) => !r.parent_sku); const variants = recs.filter((r) => r.parent_sku);
  const parentSkusInFile = new Set(parents.map((p) => p.sku));
  const hasVariants = new Set(variants.map((v) => v.parent_sku));

  for (const r of recs) {
    if (!r.sku) errors.push({ line: r.line, msg: 'מק"ט חסר' });
    if (!r.parent_sku && !r.name) errors.push({ line: r.line, msg: 'שם מוצר חסר' });
    if (Number.isNaN(money(r.price)) || money(r.price) < 0) errors.push({ line: r.line, msg: `מחיר לא תקין: "${r.price}"` });
    if (r.stock && !/^-?\d+$/.test(r.stock)) errors.push({ line: r.line, msg: `מלאי לא תקין: "${r.stock}"` });
    if (!r.parent_sku && r.category && !cats[r.category] && !catByName[r.category]) errors.push({ line: r.line, msg: `קטגוריה לא קיימת: "${r.category}"` });
    if (r.parent_sku) {
      if (!r.option_value) errors.push({ line: r.line, msg: 'לגרסה חסר option_value (למשל 2TB)' });
      if (!parentSkusInFile.has(r.parent_sku) && !db.prepare('SELECT 1 FROM products WHERE sku = ?').get(r.parent_sku)) errors.push({ line: r.line, msg: `מוצר אב לא נמצא: ${r.parent_sku}` });
    }
  }
  const dupe = recs.map((r) => r.sku).filter((s, i, a) => s && a.indexOf(s) !== i);
  for (const d of new Set(dupe)) errors.push({ line: 0, msg: `מק"ט כפול בקובץ: ${d}` });
  if (errors.length) return { ok: false, errors, report };

  const run = () => {
    for (const r of parents) {
      const cur = db.prepare('SELECT * FROM products WHERE sku = ?').get(r.sku);
      const type = hasVariants.has(r.sku) || (cur && cur.type === 'variable') ? 'variable' : (cur?.type === 'kit' ? 'kit' : 'simple');
      const v = {
        name: r.name, brand: r.brand ?? cur?.brand ?? '', model: r.model || cur?.model || '',
        category_id: r.category ? (cats[r.category] || catByName[r.category]) : cur?.category_id ?? null,
        type, price: money(r.price), compare_price: r.compare_price ? money(r.compare_price) : (cur?.compare_price || 0),
        stock: r.stock !== '' && r.stock !== undefined ? Number(r.stock) : (cur?.stock ?? 0),
        option_name: r.option_name || cur?.option_name || '', image: r.image || cur?.image || '',
        short: r.short ?? cur?.short ?? '', description: r.description || cur?.description || '', warranty: r.warranty || cur?.warranty || '', delivery: r.delivery || cur?.delivery || '',
        featured: r.featured ? Number(['1', 'כן', 'yes', 'true'].includes(r.featured.toLowerCase())) : (cur?.featured || 0),
        attrs: r.attrs ? JSON.stringify(kv(r.attrs)) : (cur?.attrs || '{}'), specs: r.specs ? JSON.stringify(pairs(r.specs)) : (cur?.specs || '[]'),
        box: r.box ? JSON.stringify(list(r.box)) : (cur?.box || '[]'), compat: r.compat ? JSON.stringify(list(r.compat)) : (cur?.compat || '[]'),
        active: r.active ? Number(!['0', 'לא', 'no', 'false'].includes(r.active.toLowerCase())) : (cur?.active ?? 1),
      };
      if (cur) {
        db.prepare(`UPDATE products SET name=?, brand=?, model=?, category_id=?, type=?, price=?, compare_price=?, stock=?, option_name=?, image=?, short=?, description=?, warranty=?, delivery=?, featured=?, attrs=?, specs=?, box=?, compat=?, active=?, sample=0, updated_at=datetime('now') WHERE id=?`)
          .run(v.name, v.brand, v.model, v.category_id, v.type, v.price, v.compare_price, v.stock, v.option_name, v.image, v.short, v.description, v.warranty, v.delivery, v.featured, v.attrs, v.specs, v.box, v.compat, v.active, cur.id);
        report.updated++;
      } else {
        let slug = slugify(r.sku) || 'p'; let n = 1;
        while (db.prepare('SELECT 1 FROM products WHERE slug = ?').get(slug)) slug = `${slugify(r.sku)}-${++n}`;
        db.prepare(`INSERT INTO products (slug, sku, name, brand, model, category_id, type, price, compare_price, stock, option_name, image, short, description, warranty, delivery, featured, attrs, specs, box, compat, active, sample)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)`).run(slug, r.sku, v.name, v.brand, v.model, v.category_id, v.type, v.price, v.compare_price, v.stock, v.option_name, v.image, v.short, v.description, v.warranty, v.delivery, v.featured, v.attrs, v.specs, v.box, v.compat, v.active);
        report.created++;
      }
    }
    for (const r of variants) {
      const p = db.prepare('SELECT id, type FROM products WHERE sku = ?').get(r.parent_sku);
      if (p.type !== 'variable') db.prepare("UPDATE products SET type = 'variable' WHERE id = ?").run(p.id);
      const cur = db.prepare('SELECT * FROM variants WHERE sku = ?').get(r.sku);
      const stock = r.stock !== '' && r.stock !== undefined ? Number(r.stock) : (cur?.stock ?? 0);
      if (cur) { db.prepare('UPDATE variants SET product_id=?, label=?, model=?, price=?, stock=? WHERE id=?').run(p.id, r.option_value, r.model || cur.model, money(r.price), stock, cur.id); report.variants_updated++; }
      else {
        const sort = db.prepare('SELECT COALESCE(MAX(sort),0)+1 s FROM variants WHERE product_id = ?').get(p.id).s;
        db.prepare('INSERT INTO variants (product_id, sku, model, label, price, stock, sort) VALUES (?,?,?,?,?,?,?)').run(p.id, r.sku, r.model || '', r.option_value, money(r.price), stock, sort);
        report.variants_created++;
      }
    }
    // מחיר "החל מ" של מוצר עם גרסאות
    for (const sku of hasVariants) {
      const p = db.prepare('SELECT id FROM products WHERE sku = ?').get(sku);
      const m = db.prepare('SELECT MIN(price) m FROM variants WHERE product_id = ?').get(p.id).m;
      if (m != null) db.prepare('UPDATE products SET price = ? WHERE id = ?').run(m, p.id);
    }
    if (dryRun) throw Object.assign(new Error('dry'), { dry: true });
  };
  try { tx(run); } catch (e) { if (!e.dry) throw e; }
  return { ok: true, dryRun, report };
}

const SAMPLE_CSV = [
  COLUMNS.join(','),
  'CAM-001,,מצלמת כיפה 4MP,MyBrand,MB-D4,dome-cameras,349,,20,,,/img/sample/dome.svg,כיפה 4MP לבית,,אחריות שנתיים,,1,"resolution=4MP;night=IR עד 30 מ\';form=כיפה;env=פנים/חוץ","חיישן: 4MP|עדשה: 2.8 מ""מ",מצלמה|ברגים,onvif|poe-af|cat6,1',
  'HDD-001,,דיסק להקלטה,MyBrand,MB-HDD,hdd,0,,,נפח,,/img/sample/hdd.svg,,,,,0,kind=דיסק קשיח,,,sata-hdd,1',
  'HDD-001-2T,HDD-001,,,MB-HDD2T,,329,,15,,2TB,,,,,,,,,,,',
  'HDD-001-4T,HDD-001,,,MB-HDD4T,,479,,8,,4TB,,,,,,,,,,,',
].join('\n');

module.exports = { importCSV, parseCSV, SAMPLE_CSV, COLUMNS };
