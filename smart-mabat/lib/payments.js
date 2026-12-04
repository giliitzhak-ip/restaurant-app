'use strict';
/**
 * שכבת סליקה.
 *
 * PAYMENT_PROVIDER=test (ברירת מחדל): ספק בדיקה מקומי — דף תשלום מסומן "מצב בדיקה",
 * ללא חיוב אמיתי. התשובה מהספק חתומה ב-HMAC והשרת מאמת חתימה + סכום לפני סימון "שולם".
 *
 * חיבור ספק אמיתי (למשל Cardcom / Tranzila / PayPlus / Meshulam / Stripe):
 * לממש אובייקט עם אותו ממשק:
 *   createSession(order, baseUrl) → { url }         // יצירת עמוד תשלום אצל הספק
 *   verifyReturn(params) → { orderNumber, status, ref, amount }
 *       // חובה: אימות מול API של הספק בצד שרת (או חתימת webhook) — לעולם לא לסמוך על פרמטרים מהדפדפן
 * ולהגדיר משתני סביבה: PAYMENT_PROVIDER, ומפתחות הספק (ראו README).
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR } = require('./db');

function secret() {
  if (process.env.PAYMENT_SECRET) return process.env.PAYMENT_SECRET;
  const f = path.join(DATA_DIR, '.secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}
const SECRET = secret();
const sign = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

const testProvider = {
  id: 'test',
  label: 'מצב בדיקה',
  isTest: true,
  createSession(order) {
    const exp = Date.now() + 30 * 60 * 1000;
    const payload = `${order.number}.${order.total}.${exp}`;
    return { url: `/pay/test?o=${encodeURIComponent(order.number)}&a=${order.total}&e=${exp}&s=${sign('session.' + payload)}` };
  },
  verifySession({ o, a, e, s }) {
    if (!o || !a || !e || !s) return false;
    if (Number(e) < Date.now()) return false;
    return safeEq(s, sign(`session.${o}.${a}.${e}`));
  },
  /** "הספק" מחזיר תוצאה חתומה */
  signResult({ orderNumber, status, amount }) {
    const ref = 'TEST-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    const payload = `${orderNumber}.${status}.${amount}.${ref}`;
    return { o: orderNumber, st: status, a: amount, ref, sig: sign('result.' + payload) };
  },
  verifyReturn({ o, st, a, ref, sig }) {
    if (!o || !st || !a || !ref || !sig) return null;
    if (!safeEq(sig, sign(`result.${o}.${st}.${a}.${ref}`))) return null;
    return { orderNumber: o, status: st === 'approved' ? 'paid' : 'failed', ref, amount: Number(a) };
  },
};

const providers = { test: testProvider };
const PROVIDER_ID = process.env.PAYMENT_PROVIDER || 'test';
if (!providers[PROVIDER_ID]) {
  console.error(`ספק סליקה "${PROVIDER_ID}" אינו ממומש עדיין. חוזר למצב בדיקה.`);
}
const provider = providers[PROVIDER_ID] || testProvider;

module.exports = { provider };
