/**
 * בדיקת מסלול מלא בדפדפן — מחשב ותצוגת אייפון.
 * הרצה: npm test   (דורש Playwright מותקן; מריץ שרת זמני עם מסד נתונים נפרד)
 */
'use strict';
const { chromium, devices } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const PORT = 3199; const B = `http://localhost:${PORT}`;
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const PW = 'e2e-admin-pass';
let step = 0;
const log = (m) => console.log(`  ✓ ${m}`);

function startServer() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smart-mabat-e2e-'));
  const proc = spawn(process.execPath, ['--no-warnings=ExperimentalWarning', path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR: dataDir, ADMIN_PASSWORD: PW }, stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', (d) => process.stderr.write(d));
  return new Promise((res) => proc.stdout.on('data', (d) => { if (String(d).includes('פועל')) res(proc); }));
}

async function adminCookie() {
  const r = await fetch(B + '/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: PW }) });
  return r.headers.get('set-cookie').split(';')[0];
}
async function adminApi(p, opts = {}) {
  const ck = await adminCookie();
  const r = await fetch(B + p, { method: opts.method || 'GET', headers: { cookie: ck, 'x-sm-admin': '1', 'content-type': 'application/json' }, body: opts.body && JSON.stringify(opts.body) });
  return r.json();
}

async function scenario(browser, name, ctxOpts) {
  console.log(`\n▶ ${name}`);
  const ctx = await browser.newContext({ ...ctxOpts, locale: 'he-IL' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource: the server responded with a status of (400|409)/.test(m.text())) errors.push(m.text()); });
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, `${name}-${String(++step).padStart(2, '0')}-${n}.png`), fullPage: false });
  const mobile = !!ctxOpts.isMobile;
  // בנייד: אסור שתוכן יחרוג לרוחב (גורם לזום־אאוט באייפון)
  const noOverflow = async (where) => {
    const w = await page.evaluate(() => { let max = 0; for (const el of document.querySelectorAll('main *')) { const r = el.getBoundingClientRect(); if (r.width && !el.closest('.grid-scroll, .chips, .tbl-wrap') && getComputedStyle(el).position !== 'fixed') max = Math.max(max, Math.ceil(r.right), Math.ceil(-r.left)); } return { max, vw: innerWidth }; });
    assert.ok(w.max <= w.vw + 1, `חריגה לרוחב ב${where}: ${w.max}px > ${w.vw}px`);
  };

  // 1. דף הבית
  await page.goto(B + '/');
  await page.waitForSelector('.card');
  await shot('home');
  if (mobile) await noOverflow('דף הבית');
  assert.equal(await page.locator('.hero h1').count(), 1);
  if (mobile) {
    await page.click('#menuBtn');
    await page.locator('.dgroup-btn', { hasText: 'מקליטי NVR' }).click();
    await page.waitForSelector('#drawer .dgroup ul:not([hidden]) >> text=מקליטים 8 ערוצים');
    await shot('mobile-menu');
    await page.click('#drawerClose');
    log('תפריט מחלקות נפתח בנייד עם קבוצות');
  } else {
    await page.click('#megaBtn');
    await page.waitForSelector('#mega:not([hidden])');
    await shot('mega-menu');
    await page.click('#megaBtn');
    log('תפריט מחלקות (מגה־מנו) נפתח');
  }

  // 2. חיפוש לפי דגם של גרסה
  await page.fill('#q', 'OP-B4-6.0');
  await page.waitForSelector('#suggest:not([hidden]) .sug');
  await shot('search-suggest');
  await page.press('#q', 'Enter');
  await page.waitForURL(/\/search\?q=/);
  await page.waitForSelector('.card');
  assert.match(await page.textContent('[data-testid=result-count]'), /^1 /);
  const card = page.locator('.card', { hasText: 'מצלמת צינור 4MP' });
  assert.equal(await card.locator('[data-testid=choose-options]').count(), 1, 'מוצר עם אפשרויות מציג "בחירת אפשרויות"');
  log('חיפוש לפי דגם OP-B4-6.0 מצא את המוצר, עם כפתור "בחירת אפשרויות"');
  await card.locator('[data-testid=choose-options]').click();

  // 3. בחירת גרסה — עדכון מחיר, מק"ט ומלאי
  await page.waitForSelector('.pdp');
  assert.match(await page.textContent('#pPrice'), /319.*349/);
  await page.click('#pAdd');
  await page.waitForSelector('#toast:not([hidden])');
  assert.equal(await page.isVisible('#modal'), false, 'לא נוסף לסל בלי בחירת גרסה');
  await page.locator('.opt', { hasText: '6 מ"מ' }).click();
  assert.match(await page.textContent('#pPrice'), /349/);
  assert.equal(await page.textContent('#pSku'), 'OP-B4-60');
  assert.match(await page.textContent('#pStock'), /נותרו|במלאי/);
  await shot('variant-selected');
  if (mobile) await noOverflow('דף מוצר');
  log('בחירת עדשה 6 מ"מ עדכנה מחיר (₪349), מק"ט ומלאי');
  await page.click('#pAdd');
  await page.waitForSelector('.modal.added');
  await shot('added-modal');
  await page.click('[data-testid=continue-shopping]');
  log('אישור מיידי לאחר הוספה לסל — "המשך בקנייה"');

  // 4. מוצר שאזל — בקטלוג ובגרסה
  await page.goto(B + '/c/bullet-cameras');
  const oos = page.locator('.card', { hasText: 'מצלמת צינור 2MP בסיסית' });
  assert.equal(await oos.locator('button').isDisabled(), true);
  assert.match(await oos.textContent(), /אזל מהמלאי/);
  await page.goto(B + '/p/op-d4');
  await page.locator('.opt', { hasText: '4 מ"מ' }).click();
  assert.equal(await page.isDisabled('#pAdd'), true);
  await shot('oos-variant');
  log('מוצר שאזל וגרסה שאזלה — הכפתור חסום ומסומן "אזל מהמלאי"');

  // 5. מוצר רגיל — הוספה ישירה מהקטלוג
  await page.goto(B + '/c/poe-switches');
  await page.locator('.card', { hasText: '8 יציאות + 2' }).locator('[data-testid=add-to-cart]').click();
  await page.waitForSelector('.modal.added');
  await page.click('[data-testid=go-to-cart]');
  await page.waitForURL(/\/cart$/);
  log('מוצר רגיל נוסף ישירות מהקטלוג → מעבר לסל');

  // 6. סל — שמירה ברענון, שינוי כמות והסרה
  await page.waitForSelector('.cline');
  await page.reload();
  await page.waitForSelector('.cline');
  assert.equal(await page.locator('.cline').count(), 2, 'הסל נשמר אחרי רענון');
  const line = page.locator('.cline', { hasText: 'מצלמת צינור' });
  await line.locator('[data-d="1"]').click();
  await page.waitForFunction(() => document.querySelector('.cline [data-testid=cart-qty]')?.value === '2');
  await page.locator('.cline', { hasText: 'מצלמת צינור' }).locator('[data-d="1"]').click();
  await page.waitForFunction(() => [...document.querySelectorAll('.cline')].some((l) => l.textContent.includes('מצלמת צינור') && l.querySelector('input').value === '3'));
  await page.locator('.cline', { hasText: "סוויץ'" }).locator('[data-remove]').click();
  await page.waitForFunction(() => document.querySelectorAll('.cline').length === 1);
  assert.match(await page.textContent('[data-testid=cart-subtotal]'), /1,047/);
  await shot('cart');
  if (mobile) await noOverflow('סל');
  log('הסל נשמר ברענון; כמות שונתה ל-3; פריט הוסר; סכום ביניים ₪1,047');

  // 7. קופה כאורח — משלוח עד הבית
  await page.click('[data-testid=to-checkout]');
  await page.waitForSelector('#co');
  await page.fill('#f_first_name', 'דנה');
  await page.fill('#f_last_name', 'כהן');
  await page.fill('#f_phone', '052-7654321');
  await page.fill('#f_email', `dana.${name}@example.com`);
  assert.equal(await page.isVisible('#addrSec'), false, 'שדות כתובת מוסתרים עד בחירת משלוח');
  await page.click('[data-testid=ship-pickup]');
  await page.waitForFunction(() => document.querySelector('[data-testid=co-shipping]')?.textContent === 'חינם');
  await page.click('[data-testid=ship-home]');
  await page.waitForSelector('#addrSec:not([hidden])');
  await page.waitForFunction(() => /49/.test(document.querySelector('[data-testid=co-shipping]')?.textContent));
  assert.match(await page.textContent('[data-testid=co-total]'), /1,096/);
  await page.fill('#f_city', 'חיפה');
  await page.fill('#f_street', 'הנמל');
  await page.fill('#f_house', '5');
  // רענון באמצע הקופה — הנתונים נשמרים
  await page.reload();
  await page.waitForSelector('#addrSec:not([hidden])');
  assert.equal(await page.inputValue('#f_city'), 'חיפה');
  await page.check('#terms');
  await shot('checkout');
  if (mobile) await noOverflow('קופה');
  log('קופה כאורח: איסוף עצמי = חינם, משלוח = ₪49, סה"כ ₪1,096; נתונים נשמרו ברענון');

  // 8. לחיצה כפולה על אישור ההזמנה
  const btn = page.locator('[data-testid=place-order]');
  await Promise.all([btn.dblclick({ force: true }).catch(() => {}), btn.click({ force: true, noWaitAfter: true }).catch(() => {})]);
  await page.waitForURL(/\/pay\/test/);
  await shot('test-payment');
  assert.match(await page.textContent('.testbar'), /מצב בדיקה/);
  log('לחיצה כפולה → מעבר אחד לעמוד תשלום המסומן "מצב בדיקה"');

  // 9. תשלום במצב בדיקה ואישור
  await page.click('[data-testid=pay-approve]');
  await page.waitForSelector('[data-testid=order-paid]');
  const number = (await page.textContent('[data-testid=order-number]')).trim();
  await shot('order-confirmed');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sm_cart')).length), 0, 'הסל התרוקן');
  log(`התשלום אומת בשרת והוצג אישור — הזמנה ${number}`);

  // 10. ההזמנה אחת בלבד, ומופיעה ברשימת הליקוט
  const list = await adminApi('/api/admin/orders?q=' + encodeURIComponent(`dana.${name}@`));
  assert.equal(list.orders.length, 1, 'נוצרה הזמנה אחת בלבד למרות הלחיצה הכפולה');
  await page.goto(B + '/admin');
  await page.fill('#pw', PW);
  await page.click('[data-testid=admin-login]');
  await page.locator('[data-testid=order-row]', { hasText: number }).click();
  await page.waitForSelector('[data-testid=picking-list]');
  const pick = await page.textContent('[data-testid=picking-list]');
  assert.match(pick, /OP-B4-60/); assert.match(pick, /OP-B4-6\.0/);
  assert.match(await page.locator('[data-testid=picking-list] tbody tr').first().textContent(), /3$/);
  assert.match(await page.textContent('[data-testid=od-address]'), /הנמל 5.*חיפה/);
  assert.match(await page.textContent('[data-testid=od-pay]'), /שולם/);
  await shot('admin-picking');
  log('ההזמנה מופיעה פעם אחת; רשימת ליקוט: OP-B4-60 / OP-B4-6.0 × 3, כתובת וסטטוס תשלום');

  // 11. הכנה לשליח
  await page.click('[data-testid=to-preparing]');
  await page.waitForFunction(() => /בהכנה/.test(document.querySelector('[data-testid=od-status]')?.textContent));
  await page.click('[data-testid=to-ready]');
  await page.waitForFunction(() => /מוכנה לשליח/.test(document.querySelector('[data-testid=od-status]')?.textContent));
  await page.click('[data-testid=to-shipped]');
  await page.waitForSelector('#oerr:not(:empty)');
  assert.match(await page.textContent('#oerr'), /מספר מעקב/);
  await page.fill('#trk', 'IL' + Date.now());
  await page.click('[data-testid=to-shipped]');
  await page.waitForFunction(() => /נשלחה/.test(document.querySelector('[data-testid=od-status]')?.textContent));
  await shot('admin-shipped');
  log('סטטוס: חדשה → בהכנה → מוכנה לשליח → נשלחה (חסום ללא מספר מעקב)');

  // 12. מלאי שהשתנה בזמן שהמוצר בסל — חסימה בצד השרת
  await page.goto(B + '/p/nx-sw4p');
  await page.fill('#pQty', '2');
  await page.click('#pAdd');
  await page.waitForSelector('.modal.added');
  const prod = await (await fetch(B + '/api/products/nx-sw4p')).json();
  await adminApi(`/api/admin/products/${prod.id}/quick`, { method: 'PATCH', body: { stock: 1 } });
  await page.goto(B + '/cart');
  await page.waitForSelector('.cline.has-prob');
  assert.match(await page.textContent('.prob'), /נותרו 1/);
  await shot('stock-problem');
  // ניסיון ישיר לשרת (עוקף ממשק) נדחה
  const r = await fetch(B + '/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idempotencyKey: 'e2e' + Date.now() + 'abcdefghij', items: [{ productId: prod.id, qty: 2 }], shipping: 'pickup', customer: { first_name: 'א', last_name: 'ב', phone: '0501234567', email: 'a@b.co' } }) });
  assert.equal(r.status, 409);
  await page.click('[data-fix]');
  await page.waitForSelector('.cline:not(.has-prob)');
  await adminApi(`/api/admin/products/${prod.id}/quick`, { method: 'PATCH', body: { stock: 30 } });
  log('מלאי ירד ל-1 כשבסל 2 — הסל מסמן, השרת דוחה (409), "עדכון ל-1" מתקן');

  // 13. אשף "התאם לי מערכת"
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(B + '/wizard');
  await page.click('.wiz-opt >> text=עסק / חנות');
  await page.click('.wiz-opt >> text=5–6');
  await page.click('.wiz-opt >> text=גם בפנים וגם בחוץ');
  await page.check('input[name=hasNvr][value=yes]');
  await page.fill('#nvrModel', 'ABC-9000');
  await page.click('[data-testid=wiz-finish]');
  await page.waitForSelector('[data-testid=wiz-result]');
  assert.equal(await page.locator('[data-testid=compat-needs_check]').count(), 1, 'סימון "התאימות דורשת בדיקה"');
  assert.match(await page.locator('[data-testid=wiz-result]').first().textContent(), /8 מצלמות/);
  await shot('wizard');
  if (mobile) await noOverflow('אשף');
  log('האשף הציע ערכת 8 מצלמות וסימן "התאימות דורשת בדיקה" למקליט לא מוכר');

  // 14. סינון בקטגוריה
  await page.goto(B + '/c/ip-cameras');
  if (mobile) await page.click('#openFilters');
  await page.locator('#filters label', { hasText: 'צבע מלא בלילה' }).click();
  await page.waitForFunction(() => /f_night/.test(location.search));
  if (mobile) { await page.waitForSelector('#filtersWrap.open'); await shot('filters-sheet'); await page.locator('[data-close-filters]').last().click(); }
  assert.match(await page.textContent('[data-testid=result-count]'), /^1 /);
  log('סינון לפי ראיית לילה "צבע מלא בלילה" → מוצר אחד');

  assert.deepEqual(errors, [], 'אין שגיאות JavaScript בדפדפן');
  log('ללא שגיאות JavaScript בדפדפן');
  await ctx.close();
}

(async () => {
  const server = await startServer();
  const browser = await chromium.launch();
  let ok = true;
  try {
    await scenario(browser, 'desktop', { viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 });
    await scenario(browser, 'iphone', { ...devices['iPhone 13'] });
  } catch (e) { ok = false; console.error('\n✗ נכשל:', e.message); }
  await browser.close(); server.kill();
  console.log(ok ? '\nכל הבדיקות עברו. צילומי מסך: test/shots/' : '');
  process.exit(ok ? 0 : 1);
})();
