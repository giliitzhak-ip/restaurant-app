/* ממשק ניהול — מבט חכם */
'use strict';
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 2 });
  const money = (ag) => nf.format(ag / 100);
  const am = $('#am');
  const STATUS = { new: 'חדשה', preparing: 'בהכנה', ready: 'מוכנה לשליח', shipped: 'נשלחה', cancelled: 'בוטלה' };
  const PAY = { paid: 'שולם', pending: 'ממתין לתשלום', failed: 'נדחה', expired: 'פג תוקף', refunded: 'הוחזר' };
  const ACTION = { preparing: 'התחלת הכנה', ready: 'סימון "מוכנה לשליח"', shipped: 'סימון "נשלחה"', new: 'החזרה ל"חדשה"', cancelled: 'ביטול הזמנה' };
  const fmtDate = (s) => new Date(s.replace(' ', 'T') + 'Z').toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });

  async function api(path, opts = {}) {
    const res = await fetch(path, { ...opts, headers: { 'X-SM-Admin': '1', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    let data = null; try { data = await res.json(); } catch {}
    if (res.status === 401 && path !== '/api/admin/login') { showLogin(); throw new Error('נדרשת התחברות'); }
    if (!res.ok) { const e = new Error((data && data.error) || 'שגיאה'); e.data = data; throw e; }
    return data;
  }
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 3000); }

  // ─── התחברות ─────────────────────────────────────────────────────────
  function showLogin() {
    $('#tabs').hidden = true; $('#logout').hidden = true;
    am.innerHTML = `<form class="panel login" id="login"><h1>כניסת מנהל</h1>
      <div class="field"><label for="pw">סיסמה</label><input id="pw" type="password" autocomplete="current-password" required></div>
      <div class="ferr" id="lerr" role="alert"></div><p><button class="btn btn-block" data-testid="admin-login">כניסה</button></p>
      <p class="hint">הסיסמה מוגדרת במשתנה הסביבה ADMIN_PASSWORD, או מודפסת בהפעלת השרת.</p></form>`;
    $('#login').addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await api('/api/admin/login', { method: 'POST', body: { password: $('#pw').value } }); start(); }
      catch (ex) { $('#lerr').textContent = ex.message; }
    });
    $('#pw').focus();
  }
  $('#logout').addEventListener('click', async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); showLogin(); });

  let tab = 'orders';
  $$('#tabs button').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; $$('#tabs button').forEach((x) => x.classList.toggle('on', x === b)); render(); }));
  function start() { $('#tabs').hidden = false; $('#logout').hidden = false; render(); }
  function render() { ({ orders: viewOrders, products: viewProducts, import: viewImport, settings: viewSettings })[tab](); }

  // ─── הזמנות ──────────────────────────────────────────────────────────
  let oFilter = 'all'; let oQuery = '';
  async function viewOrders() {
    const r = await api(`/api/admin/orders?status=${oFilter}&q=${encodeURIComponent(oQuery)}`);
    const total = Object.values(r.counts).reduce((a, b) => a + b, 0);
    am.innerHTML = `<div class="a-bar"><h1 style="margin:0">הזמנות</h1>
      <div class="pills">${[['all', 'הכול', total], ...Object.entries(STATUS).map(([k, v]) => [k, v, r.counts[k] || 0])].map(([k, l, n]) => `<button class="pill ${oFilter === k ? 'on' : ''}" data-f="${k}">${l}<b>${n}</b></button>`).join('')}</div>
      <input type="search" id="oq" placeholder="חיפוש: מספר הזמנה, שם, טלפון" value="${esc(oQuery)}"><button class="btn btn-sm btn-outline" id="oRefresh">רענון</button></div>
      <div class="panel" style="padding:0;overflow-x:auto"><table class="at"><thead><tr><th>מספר</th><th>תאריך</th><th>לקוח</th><th class="hide-m">טלפון</th><th>פריטים</th><th>סה"כ</th><th>תשלום</th><th>אספקה</th><th>סטטוס</th><th class="hide-m">מעקב</th></tr></thead>
      <tbody>${r.orders.map((o) => `<tr class="click" data-id="${o.id}" data-testid="order-row"><td class="mono"><b>${esc(o.number)}</b></td><td>${fmtDate(o.created_at)}</td><td>${esc(o.name)}</td><td class="hide-m" dir="ltr">${esc(o.phone)}</td><td>${o.items_count}</td><td>${money(o.total)}</td>
        <td><span class="tag pay-${o.payment_status}">${PAY[o.payment_status] || o.payment_status}</span></td><td>${o.shipping_method === 'home' ? 'משלוח · ' + esc(o.city) : 'איסוף עצמי'}</td><td><span class="tag st-${o.status}">${esc(o.status_label)}</span></td><td class="hide-m mono">${esc(o.tracking_number)}</td></tr>`).join('') || '<tr><td colspan="10" class="muted" style="text-align:center;padding:30px">אין הזמנות</td></tr>'}</tbody></table></div>`;
    $$('.pill').forEach((b) => b.addEventListener('click', () => { oFilter = b.dataset.f; viewOrders(); }));
    let t; $('#oq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { oQuery = e.target.value; viewOrders().then(() => { const i = $('#oq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 300); });
    $('#oRefresh').addEventListener('click', viewOrders);
    $$('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => viewOrder(Number(tr.dataset.id))));
  }

  async function viewOrder(id) {
    const o = await api('/api/admin/orders/' + id);
    const picked = JSON.parse(localStorage.getItem('sm_picked_' + o.id) || '{}');
    am.innerHTML = `<div class="a-bar no-print"><button class="link" id="back">→ לכל ההזמנות</button></div>
      <div class="print-only"><h1>רשימת ליקוט — ${esc(o.number)}</h1></div>
      <div class="a-bar"><h1 style="margin:0" class="mono">${esc(o.number)}</h1><span class="tag st-${o.status}" data-testid="od-status">${esc(o.status_label)}</span><span class="tag pay-${o.payment_status}" data-testid="od-pay">${PAY[o.payment_status] || o.payment_status}${o.payment_provider === 'test' ? ' (בדיקה)' : ''}</span><span class="muted">${fmtDate(o.created_at)}</span></div>
      <div class="od">
        <div>
          <section class="panel"><div class="a-bar" style="justify-content:space-between;margin:0 0 8px"><h2 style="margin:0">רשימת ליקוט</h2><button class="btn btn-sm btn-outline no-print" id="print">הדפסה</button></div>
            <table class="at pick" data-testid="picking-list"><thead><tr><th class="no-print">✓</th><th>מק"ט</th><th>פריט</th><th>דגם</th><th>כמות</th></tr></thead><tbody>
            ${o.picking.map((p, i) => `<tr class="lvl${p.level}"><td class="no-print">${p.level === 0 ? `<input type="checkbox" data-pick="${i}" ${picked[i] ? 'checked' : ''} aria-label="נלקט">` : ''}</td><td class="mono" dir="ltr">${esc(p.sku)}</td><td>${p.level ? '└ ' : ''}${esc(p.name)}</td><td class="mono" dir="ltr">${esc(p.model)}</td><td><b>${p.qty}</b></td></tr>`).join('')}</tbody></table>
            <p class="hint">שורות מוזחות הן רכיבי ערכה — לבדיקת תכולת הקופסה.</p></section>
          <section class="panel"><h2>פריטים ותשלום</h2><table class="at"><tbody>${o.items.map((i) => `<tr><td>${esc(i.name)}${i.variant_label ? ` — ${esc(i.variant_label)}` : ''}</td><td>${i.qty} × ${money(i.unit_price)}</td><td><b>${money(i.qty * i.unit_price)}</b></td></tr>`).join('')}
            <tr><td>משלוח</td><td></td><td>${money(o.shipping_cost)}</td></tr><tr><td><b>סה"כ</b></td><td></td><td><b>${money(o.total)}</b></td></tr></tbody></table>
            <p class="hint">אסמכתת סליקה: <span class="mono">${esc(o.payment_ref || '—')}</span></p></section>
        </div>
        <div>
          <section class="panel"><h2>${o.shipping_method === 'home' ? 'כתובת למשלוח' : 'איסוף עצמי'}</h2><dl class="kv">
            <dt>לקוח</dt><dd>${esc(o.first_name)} ${esc(o.last_name)}</dd><dt>טלפון</dt><dd dir="ltr" style="text-align:right">${esc(o.phone)}</dd><dt>אימייל</dt><dd>${esc(o.email)}</dd>
            ${o.shipping_method === 'home' ? `<dt>כתובת</dt><dd data-testid="od-address">${esc(o.street)} ${esc(o.house)}${o.apartment ? ', ' + esc(o.apartment) : ''}, ${esc(o.city)} ${esc(o.zip)}</dd>` : '<dt>אספקה</dt><dd>איסוף עצמי מהמחסן</dd>'}
            ${o.notes ? `<dt>הערות</dt><dd>${esc(o.notes)}</dd>` : ''}</dl></section>
          <section class="panel no-print"><h2>הכנה ומשלוח</h2>
            <div class="field"><label for="trk">מספר מעקב משלוח</label><div style="display:flex;gap:8px"><input id="trk" dir="ltr" value="${esc(o.tracking_number)}" ${o.status === 'cancelled' ? 'disabled' : ''}><button class="btn btn-sm" id="saveTrk" ${o.status === 'cancelled' ? 'disabled' : ''}>שמירה</button></div></div>
            <div class="actions" style="margin-top:14px">${o.next.filter((s) => s !== 'cancelled').map((s) => `<button class="btn ${s === 'new' || s === 'preparing' && o.status === 'ready' ? 'btn-outline' : ''}" data-st="${s}" data-testid="to-${s}">${ACTION[s]}</button>`).join('')}</div>
            ${o.next.includes('cancelled') ? `<div class="actions" style="margin-top:14px"><button class="btn btn-sm btn-outline" style="color:var(--bad);border-color:var(--bad)" data-st="cancelled" data-testid="to-cancelled">ביטול הזמנה</button></div>` : ''}
            <div class="ferr" id="oerr" role="alert"></div></section>
          <section class="panel no-print"><h2>היסטוריה</h2><ul class="events">${o.events.map((e) => `<li><time>${fmtDate(e.created_at)}</time>${esc(e.detail)}</li>`).join('')}</ul>
            <div class="field" style="margin-top:8px"><label for="note">הערה פנימית</label><div style="display:flex;gap:8px"><input id="note"><button class="btn btn-sm btn-outline" id="addNote">הוספה</button></div></div></section>
        </div>
      </div>`;
    $('#back').addEventListener('click', viewOrders);
    $('#print').addEventListener('click', () => window.print());
    $$('[data-pick]').forEach((c) => c.addEventListener('change', () => { picked[c.dataset.pick] = c.checked; localStorage.setItem('sm_picked_' + o.id, JSON.stringify(picked)); }));
    const patch = async (body, msg) => { try { await api('/api/admin/orders/' + o.id, { method: 'PATCH', body }); toast(msg); viewOrder(o.id); } catch (ex) { $('#oerr').textContent = ex.message; } };
    $('#saveTrk')?.addEventListener('click', () => patch({ tracking_number: $('#trk').value }, 'מספר המעקב נשמר'));
    $('#addNote').addEventListener('click', () => { const v = $('#note').value.trim(); if (v) patch({ note: v }, 'ההערה נוספה'); });
    $$('[data-st]').forEach((b) => b.addEventListener('click', () => {
      const s = b.dataset.st;
      if (s === 'cancelled' && !confirm(`לבטל את ההזמנה ${o.number}? המלאי יוחזר.${o.payment_status === 'paid' ? '\nההזמנה שולמה — יש לבצע החזר כספי בממשק ספק הסליקה.' : ''}`)) return;
      const body = { status: s };
      if (s === 'shipped' && $('#trk').value.trim() !== o.tracking_number) body.tracking_number = $('#trk').value;
      patch(body, `הסטטוס עודכן: ${STATUS[s]}`);
    }));
  }

  // ─── קטלוג ומלאי ─────────────────────────────────────────────────────
  let pQuery = ''; let CATS = [];
  async function viewProducts() {
    const r = await api('/api/admin/products?q=' + encodeURIComponent(pQuery)); CATS = r.categories;
    const row = (p) => `<tr data-pid="${p.id}"><td class="mono" dir="ltr">${esc(p.sku)}</td><td><b>${esc(p.name)}</b> ${p.sample ? '<span class="tag sample">דוגמה</span>' : ''}<div class="hint">${esc(p.brand)} · ${esc(p.model)} · ${esc(p.cat || '')}</div></td>
      <td>${p.type === 'variable' ? `<span class="hint">החל מ-${money(p.price)}</span>` : `<input class="inl" type="number" step="0.01" min="0" data-k="price" data-t="products" data-id="${p.id}" value="${p.price / 100}" aria-label="מחיר">`}</td>
      <td>${p.type === 'variable' ? `<span class="hint">${p.variants.reduce((s, v) => s + v.stock, 0)} סה"כ</span>` : `<input class="inl" type="number" step="1" data-k="stock" data-t="products" data-id="${p.id}" value="${p.stock}" aria-label="מלאי">`}</td>
      <td><label class="chk"><input type="checkbox" data-active="${p.id}" ${p.active ? 'checked' : ''}> פעיל</label></td><td><button class="btn btn-sm btn-outline" data-edit="${p.id}">עריכה</button></td></tr>
      ${p.variants.map((v) => `<tr class="var"><td class="mono" dir="ltr">${esc(v.sku)}</td><td>${esc(v.label)} <span class="hint">${esc(v.model)}</span></td>
        <td><input class="inl" type="number" step="0.01" min="0" data-k="price" data-t="variants" data-id="${v.id}" value="${v.price / 100}" aria-label="מחיר"></td>
        <td><input class="inl" type="number" step="1" data-k="stock" data-t="variants" data-id="${v.id}" value="${v.stock}" aria-label="מלאי"></td><td></td><td></td></tr>`).join('')}`;
    am.innerHTML = `<div class="a-bar"><h1 style="margin:0">קטלוג ומלאי</h1><input type="search" id="pq" placeholder='חיפוש לפי שם, דגם או מק"ט' value="${esc(pQuery)}"><button class="btn btn-sm" id="newP">+ מוצר חדש</button><span class="hint">שינוי מחיר/מלאי נשמר ביציאה מהשדה.</span></div>
      <div class="panel" style="padding:0;overflow-x:auto"><table class="at"><thead><tr><th>מק"ט</th><th>מוצר</th><th>מחיר ₪</th><th>מלאי</th><th>מצב</th><th></th></tr></thead><tbody>${r.products.map(row).join('')}</tbody></table></div>`;
    let t; $('#pq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { pQuery = e.target.value; viewProducts().then(() => { const i = $('#pq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 300); });
    $$('input.inl').forEach((i) => {
      i.addEventListener('input', () => i.classList.add('dirty'));
      i.addEventListener('change', async () => {
        try { await api(`/api/admin/${i.dataset.t}/${i.dataset.id}/quick`, { method: 'PATCH', body: { [i.dataset.k]: Number(i.value) } }); i.classList.remove('dirty'); toast('נשמר'); }
        catch (ex) { toast(ex.message); }
      });
    });
    $$('[data-active]').forEach((c) => c.addEventListener('change', async () => { await api(`/api/admin/products/${c.dataset.active}/quick`, { method: 'PATCH', body: { active: c.checked } }); toast(c.checked ? 'המוצר מוצג בחנות' : 'המוצר הוסתר מהחנות'); }));
    $$('[data-edit]').forEach((b) => b.addEventListener('click', async () => editProduct(await api('/api/admin/products/' + b.dataset.edit))));
    $('#newP').addEventListener('click', () => editProduct({ type: 'simple', price: 0, stock: 0, active: 1, variants: [], specs: '[]', box: '[]', attrs: '{}', compat: '[]', complements: '[]' }));
  }

  function editProduct(p) {
    const J = (s, d) => { try { return typeof s === 'string' ? JSON.parse(s) : (s ?? d); } catch { return d; } };
    const kit = J(p.kit, { cams: 0, env: [], places: [], includes: {}, components: [] }) || { cams: 0, env: [], places: [], includes: {}, components: [] };
    const attrs = J(p.attrs, {}); const specs = J(p.specs, []); const box = J(p.box, []);
    const m = $('#amodal');
    const opt = (v, l, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`;
    const roots = CATS.filter((c) => !c.parent_id);
    m.innerHTML = `<form class="amodal-box" id="pf"><div class="a-bar" style="justify-content:space-between"><h2 style="margin:0">${p.id ? 'עריכת מוצר' : 'מוצר חדש'}</h2><button type="button" class="icon-btn" data-x aria-label="סגירה">✕</button></div>
      <div class="form-grid">
        <div class="field"><label>מק"ט *</label><input name="sku" dir="ltr" required value="${esc(p.sku)}"></div>
        <div class="field two"><label>שם המוצר *</label><input name="name" required value="${esc(p.name)}"></div>
        <div class="field"><label>מותג</label><input name="brand" value="${esc(p.brand)}"></div>
        <div class="field"><label>דגם</label><input name="model" dir="ltr" value="${esc(p.model)}"></div>
        <div class="field"><label>קטגוריה</label><select name="category_id">${roots.map((r) => `<optgroup label="${esc(r.name)}">${opt(r.id, r.name + ' (ראשית)', p.category_id)}${CATS.filter((c) => c.parent_id === r.id).map((c) => opt(c.id, c.name, p.category_id)).join('')}</optgroup>`).join('')}</select></div>
        <div class="field"><label>סוג</label><select name="type" id="ptype">${opt('simple', 'מוצר רגיל', p.type)}${opt('variable', 'מוצר עם אפשרויות', p.type)}${opt('kit', 'ערכה', p.type)}</select></div>
        <div class="field" data-for="simple kit"><label>מחיר ₪</label><input name="price" type="number" step="0.01" min="0" value="${(p.price || 0) / 100}"></div>
        <div class="field"><label>מחיר לפני מבצע ₪</label><input name="compare_price" type="number" step="0.01" min="0" value="${p.compare_price ? p.compare_price / 100 : ''}"></div>
        <div class="field" data-for="simple kit"><label>מלאי</label><input name="stock" type="number" step="1" value="${p.stock || 0}"></div>
        <div class="field two"><label>תמונה (כתובת)</label><div style="display:flex;gap:8px"><input name="image" dir="ltr" value="${esc(p.image)}"><label class="btn btn-sm btn-outline" style="margin:0">העלאה<input type="file" id="upl" accept="image/png,image/jpeg,image/webp" hidden></label></div></div>
        <div class="field"><label class="chk"><input type="checkbox" name="featured" ${p.featured ? 'checked' : ''}> מוצר מומלץ</label><label class="chk"><input type="checkbox" name="active" ${p.active !== 0 ? 'checked' : ''}> מוצג בחנות</label><label class="chk"><input type="checkbox" name="sample" ${p.sample ? 'checked' : ''}> נתוני דוגמה</label></div>
        <div class="field full"><label>תיאור קצר</label><input name="short" value="${esc(p.short)}"></div>
        <div class="field full"><label>תיאור מלא</label><textarea name="description">${esc(p.description)}</textarea></div>
        <div class="field"><label>מפרט טכני</label><textarea name="specs" placeholder="חיישן: 4MP">${esc(specs.map(([k, v]) => `${k}: ${v}`).join('\n'))}</textarea><span class="hint">שורה לכל נתון: שם: ערך</span></div>
        <div class="field"><label>תכולת אריזה</label><textarea name="box">${esc(box.join('\n'))}</textarea><span class="hint">פריט בכל שורה</span></div>
        <div class="field"><label>מאפייני סינון</label><textarea name="attrs" placeholder="resolution=4MP">${esc(Object.entries(attrs).map(([k, v]) => `${k}=${v}`).join('\n'))}</textarea><span class="hint">resolution, night, form, env, channels, poe_ports, ports, managed, capacity, cams, includes_disk, kind</span></div>
        <div class="field"><label>אחריות</label><textarea name="warranty">${esc(p.warranty)}</textarea></div>
        <div class="field"><label>אפשרויות אספקה</label><textarea name="delivery">${esc(p.delivery)}</textarea></div>
        <div class="field"><label>תגיות תאימות</label><input name="compat" dir="ltr" value="${esc(J(p.compat, []).join(', '))}"><span class="hint">למשל: onvif, poe-af, cat6, sata-hdd, microsd</span><label style="margin-top:8px">מוצרים משלימים (מק"טים)</label><input name="complements" dir="ltr" value="${esc(J(p.complements, []).join(', '))}"></div>
        <fieldset class="full" data-for="variable" style="border:1px solid var(--line);border-radius:8px"><legend>גרסאות</legend>
          <div class="field" style="max-width:240px"><label>שם האפשרות (למשל נפח, עדשה)</label><input name="option_name" value="${esc(p.option_name)}"></div>
          <table class="at vt"><thead><tr><th>תווית</th><th>מק"ט</th><th>דגם</th><th>מחיר ₪</th><th>מלאי</th><th></th></tr></thead><tbody id="vrows"></tbody></table>
          <button type="button" class="btn btn-sm btn-outline" id="addV" style="margin-top:8px">+ גרסה</button></fieldset>
        <fieldset class="full" data-for="kit" style="border:1px solid var(--line);border-radius:8px"><legend>הגדרות ערכה</legend>
          <div class="form-grid"><div class="field"><label>מספר מצלמות</label><input name="kit_cams" type="number" min="0" value="${kit.cams || 0}"></div>
            <div class="field"><label>כלול בערכה</label><label class="chk"><input type="checkbox" name="inc_disk" ${kit.includes?.disk ? 'checked' : ''}> דיסק</label><label class="chk"><input type="checkbox" name="inc_cables" ${kit.includes?.cables ? 'checked' : ''}> כבלים</label><label class="chk"><input type="checkbox" name="inc_switch" ${kit.includes?.switch ? 'checked' : ''}> סוויץ'</label></div>
            <div class="field"><label>מתאים ל</label>${[['indoor', 'פנים'], ['outdoor', 'חוץ']].map(([v, l]) => `<label class="chk"><input type="checkbox" name="env_${v}" ${(kit.env || []).includes(v) ? 'checked' : ''}> ${l}</label>`).join('')}
              <input name="places" dir="ltr" value="${esc((kit.places || []).join(', '))}" placeholder="home, business, office, warehouse, building"></div>
            <div class="field full"><label>רכיבים</label><textarea name="components" rows="5" placeholder="4 | OP-D4 | מצלמת כיפה 4MP | OP-D4-2.8">${esc((kit.components || []).map((c) => [c.qty, c.sku || '', c.label, c.model || ''].join(' | ')).join('\n'))}</textarea><span class="hint">שורה לכל רכיב: כמות | מק"ט בקטלוג (לא חובה) | תיאור | דגם</span></div></div></fieldset>
      </div>
      <div class="ferr" id="perr" role="alert"></div>
      <div class="actions" style="margin-top:14px"><button class="btn">שמירה</button><button type="button" class="btn btn-outline" data-x>ביטול</button></div></form>`;
    m.hidden = false; document.body.classList.add('noscroll');
    const form = $('#pf');
    const vrow = (v = {}) => `<tr><td><input data-v="label" value="${esc(v.label)}"></td><td><input data-v="sku" dir="ltr" value="${esc(v.sku)}"></td><td><input data-v="model" dir="ltr" value="${esc(v.model)}"></td><td><input data-v="price" type="number" step="0.01" value="${v.price != null ? v.price / 100 : ''}"></td><td><input data-v="stock" type="number" value="${v.stock ?? 0}"></td><td><button type="button" class="icon-btn" data-rmv aria-label="הסרה">✕</button><input type="hidden" data-v="id" value="${v.id || ''}"></td></tr>`;
    $('#vrows').innerHTML = (p.variants || []).map(vrow).join('');
    $('#addV').addEventListener('click', () => $('#vrows').insertAdjacentHTML('beforeend', vrow()));
    $('#vrows').addEventListener('click', (e) => { if (e.target.closest('[data-rmv]')) e.target.closest('tr').remove(); });
    const syncType = () => { const t = $('#ptype').value; $$('[data-for]', form).forEach((el) => { el.hidden = !el.dataset.for.split(' ').includes(t); }); };
    $('#ptype').addEventListener('change', syncType); syncType();
    const close = () => { m.hidden = true; m.innerHTML = ''; document.body.classList.remove('noscroll'); };
    $$('[data-x]', m).forEach((b) => b.addEventListener('click', close));
    $('#upl').addEventListener('change', (e) => {
      const f = e.target.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = async () => { try { const r = await api('/api/admin/upload', { method: 'POST', body: { data: rd.result } }); form.image.value = r.url; toast('התמונה הועלתה'); } catch (ex) { toast(ex.message); } };
      rd.readAsDataURL(f);
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = form.elements; const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
      const body = {
        sku: f.sku.value, name: f.name.value, brand: f.brand.value, model: f.model.value, category_id: Number(f.category_id.value), type: f.type.value,
        price: f.price.value, compare_price: f.compare_price.value, stock: f.stock.value, image: f.image.value, featured: f.featured.checked, active: f.active.checked, sample: f.sample.checked,
        short: f.short.value, description: f.description.value, warranty: f.warranty.value, delivery: f.delivery.value, option_name: f.option_name.value,
        specs: f.specs.value.split('\n').map((l) => l.split(':')).filter((x) => x.length >= 2 && x[0].trim()).map(([k, ...v]) => [k.trim(), v.join(':').trim()]),
        box: f.box.value.split('\n').map((x) => x.trim()).filter(Boolean),
        attrs: Object.fromEntries(f.attrs.value.split('\n').map((l) => l.split('=')).filter((x) => x.length === 2 && x[0].trim()).map(([k, v]) => [k.trim(), v.trim()])),
        compat: list(f.compat.value), complements: list(f.complements.value),
        variants: $$('#vrows tr').map((tr) => Object.fromEntries($$('[data-v]', tr).map((i) => [i.dataset.v, i.value]))),
        kit: { cams: f.kit_cams.value, includes: { disk: f.inc_disk.checked, cables: f.inc_cables.checked, switch: f.inc_switch.checked }, env: ['indoor', 'outdoor'].filter((v) => f['env_' + v].checked), places: list(f.places.value),
          components: f.components.value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((x) => x.length >= 3).map(([qty, sku, label, model]) => ({ qty, sku, label, model })) },
      };
      try { await api(p.id ? '/api/admin/products/' + p.id : '/api/admin/products', { method: p.id ? 'PUT' : 'POST', body }); close(); toast('המוצר נשמר'); viewProducts(); }
      catch (ex) { $('#perr').textContent = ex.message; }
    });
  }

  // ─── ייבוא CSV ───────────────────────────────────────────────────────
  function viewImport() {
    am.innerHTML = `<h1>ייבוא מוצרים מקובץ CSV</h1>
      <div class="panel"><p>הקובץ מעדכן מוצרים לפי <b>מק"ט</b>: מק"ט קיים יתעדכן, מק"ט חדש ייווצר. שורה עם <code>parent_sku</code> היא גרסה של מוצר (נפח, עדשה…). מוצרים שיובאו אינם מסומנים כנתוני דוגמה.</p>
        <p><a href="/api/admin/import/sample" download>הורדת קובץ דוגמה</a> · <a href="/api/admin/export" download>ייצוא הקטלוג הנוכחי ל-CSV</a></p>
        <details><summary>עמודות נתמכות</summary><p class="mono" dir="ltr" style="text-align:left">sku, parent_sku, name, brand, model, category (slug או שם), price, compare_price, stock, option_name, option_value, image, short, description, warranty, delivery, featured (1/0), attrs (key=value;key=value), specs (שם: ערך|שם: ערך), box (a|b), compat (a|b), active (1/0)</p></details>
        <div class="field" style="margin-top:12px"><label for="csvFile">קובץ CSV (UTF-8)</label><input type="file" id="csvFile" accept=".csv,text/csv"></div>
        <div class="field"><label for="csvText">או הדבקת תוכן</label><textarea id="csvText" rows="8" dir="ltr" style="font-family:monospace;font-size:13px"></textarea></div>
        <div class="actions"><button class="btn btn-outline" id="dry">בדיקה ללא שמירה</button><button class="btn" id="imp">ייבוא</button></div>
        <div id="impRes" style="margin-top:14px"></div></div>`;
    $('#csvFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { $('#csvText').value = rd.result; }; rd.readAsText(f, 'utf-8'); });
    const run = async (dryRun) => {
      const out = $('#impRes');
      try {
        const r = await api('/api/admin/import', { method: 'POST', body: { csv: $('#csvText').value, dryRun } });
        if (!r.ok) out.innerHTML = `<div class="alert"><b>לא בוצע ייבוא — נמצאו שגיאות:</b><ul class="err-list">${r.errors.map((e) => `<li>${e.line ? `שורה ${e.line}: ` : ''}${esc(e.msg)}</li>`).join('')}</ul></div>`;
        else out.innerHTML = `<div class="note"><b>${dryRun ? 'בדיקה תקינה (לא נשמר):' : 'הייבוא הושלם:'}</b> ${r.report.created} מוצרים חדשים, ${r.report.updated} עודכנו, ${r.report.variants_created} גרסאות חדשות, ${r.report.variants_updated} גרסאות עודכנו.${r.report.warnings.map((w) => `<br>${esc(w)}`).join('')}</div>`;
      } catch (ex) { out.innerHTML = `<div class="alert">${esc(ex.message)}</div>`; }
    };
    $('#dry').addEventListener('click', () => run(true)); $('#imp').addEventListener('click', () => run(false));
  }

  // ─── הגדרות ──────────────────────────────────────────────────────────
  async function viewSettings() {
    const s = await api('/api/admin/settings');
    const fld = (k, l, v, a = '') => `<div class="field"><label for="s_${k}">${l}</label><input id="s_${k}" name="${k}" value="${esc(v)}" ${a}></div>`;
    am.innerHTML = `<h1>הגדרות משלוח ויצירת קשר</h1><form class="panel" id="sf"><div class="form-grid">
      ${fld('shipping_home_cost', 'עלות משלוח עד הבית ₪', s.shipping_home_cost / 100, 'type="number" step="0.01" min="0"')}${fld('shipping_free_over', 'משלוח חינם מעל ₪', s.shipping_free_over / 100, 'type="number" step="0.01" min="0"')}${fld('shipping_home_eta', 'זמן אספקה', s.shipping_home_eta)}
      ${fld('pickup_address', 'כתובת לאיסוף עצמי', s.pickup_address)}${fld('pickup_hours', 'שעות איסוף', s.pickup_hours)}${fld('pending_payment_minutes', 'ביטול הזמנה שלא שולמה אחרי (דקות)', s.pending_payment_minutes, 'type="number" min="5"')}
      ${fld('store_phone', 'טלפון החנות', s.store_phone)}${fld('store_email', 'אימייל החנות', s.store_email)}</div>
      <p class="hint">ערכים המסומנים [דוגמה] יש להחליף לפני פתיחה לקהל.</p><button class="btn">שמירה</button></form>`;
    $('#sf').addEventListener('submit', async (e) => { e.preventDefault(); await api('/api/admin/settings', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); toast('ההגדרות נשמרו'); });
  }

  api('/api/admin/me').then((r) => (r.admin ? start() : showLogin())).catch(showLogin);
})();
