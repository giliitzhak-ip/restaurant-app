/* מבט חכם | SMART MABAT — חזית החנות (SPA ללא תלויות) */
'use strict';
(() => {
  // ─── עזרים ─────────────────────────────────────────────────────────
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf0 = new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', minimumFractionDigits: 2 });
  const money = (ag) => (ag % 100 ? nf2 : nf0).format(ag / 100);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const sess = {
    get(k, d) { try { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { sessionStorage.removeItem(k); } catch {} },
  };
  async function api(path, opts = {}) {
    const res = await fetch(path, { headers: opts.body ? { 'Content-Type': 'application/json' } : {}, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
    let data = null; try { data = await res.json(); } catch {}
    if (!res.ok) { const e = new Error((data && data.error) || 'שגיאה בתקשורת עם השרת'); e.status = res.status; e.data = data || {}; throw e; }
    return data;
  }
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g, '');
  const icon = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    truck: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v9H3zM14 9h4l3 3v3h-7"/><circle cx="7" cy="17" r="1.6"/><circle cx="17" cy="17" r="1.6"/></svg>',
    store: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9l1.5-5h13L20 9M4 9h16v11H4zM9 20v-6h6v6"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
    tool: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
    filter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 7v6l-4 2v-8z"/></svg>',
  };

  // ─── מצב ─────────────────────────────────────────────────────────────
  let CATS = []; let CFG = null;
  const cart = {
    items: store.get('sm_cart', []),
    save() { store.set('sm_cart', this.items); renderCartCount(); },
    key: (pid, vid) => `${pid}:${vid || 0}`,
    find(pid, vid) { return this.items.find((i) => this.key(i.productId, i.variantId) === this.key(pid, vid)); },
    add(line, qty) {
      const ex = this.find(line.productId, line.variantId);
      if (ex) { ex.qty = Math.min(ex.qty + qty, line.stock || 999); Object.assign(ex, { price: line.price, stock: line.stock }); }
      else this.items.push({ ...line, qty: Math.min(qty, line.stock || 999) });
      this.save();
    },
    setQty(pid, vid, qty) { const ex = this.find(pid, vid); if (!ex) return; ex.qty = Math.max(1, Math.min(999, qty)); this.save(); },
    remove(pid, vid) { this.items = this.items.filter((i) => this.key(i.productId, i.variantId) !== this.key(pid, vid)); this.save(); },
    clear() { this.items = []; this.save(); },
    count() { return this.items.reduce((s, i) => s + i.qty, 0); },
    payload() { return this.items.map((i) => ({ productId: i.productId, variantId: i.variantId || null, qty: i.qty })); },
  };
  window.addEventListener('storage', (e) => { if (e.key === 'sm_cart') { cart.items = store.get('sm_cart', []); renderCartCount(); } });
  function renderCartCount() { const n = cart.count(); const el = $('#cartCount'); el.textContent = n; el.classList.toggle('zero', !n); }

  // ─── ניווט ───────────────────────────────────────────────────────────
  function go(url, { replace = false } = {}) {
    if (replace) history.replaceState({}, '', url); else history.pushState({}, '', url);
    route();
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    const href = a.getAttribute('href');
    if (!href.startsWith('/') || href.startsWith('//') || /^\/(admin|pay|api|payment)/.test(href) || a.hasAttribute('download')) return;
    e.preventDefault(); closeDrawer(); closeMega(); hideSuggest();
    go(href);
  });
  window.addEventListener('popstate', route);

  const main = $('#main');
  function setTitle(t) { document.title = t ? `${t} | מבט חכם` : 'מבט חכם | SMART MABAT — מצלמות אבטחה ומערכות IP'; }
  async function route() {
    const { pathname, search } = location;
    const qs = new URLSearchParams(search);
    let mm;
    window.scrollTo(0, 0);
    main.setAttribute('aria-busy', 'true');
    try {
      if (pathname === '/') await viewHome();
      else if ((mm = pathname.match(/^\/c\/([\w-]+)$/))) await viewList({ cat: mm[1], qs });
      else if (pathname === '/search') await viewList({ q: qs.get('q') || '', qs });
      else if ((mm = pathname.match(/^\/p\/([\w-]+)$/))) await viewProduct(mm[1], qs);
      else if (pathname === '/cart') await viewCart();
      else if (pathname === '/checkout') await viewCheckout();
      else if ((mm = pathname.match(/^\/order\/([\w-]+)$/))) await viewOrder(mm[1], qs.get('t'));
      else if (pathname === '/wizard') viewWizard();
      else if ((mm = pathname.match(/^\/kits$/))) go(`/c/kits-${qs.get('cams') || 4}`, { replace: true });
      else viewNotFound();
    } catch (e) {
      console.error(e);
      if (e.status === 404) viewNotFound(); else main.innerHTML = `<div class="empty"><h1>משהו השתבש</h1><p>${esc(e.message)}</p><a class="btn" href="/">לדף הבית</a></div>`;
    }
    main.removeAttribute('aria-busy');
    highlightNav();
  }

  // ─── כותרת, תפריט מחלקות ומגירה בנייד ────────────────────────────────
  function renderChrome() {
    const s = CFG.shipping;
    $('#topbar').innerHTML = `<div class="wrap"><span>${icon.truck} משלוח חינם בהזמנה מעל ${money(s.free_over)}</span><span class="hide-sm">${icon.store} איסוף עצמי ללא עלות</span><span class="hide-sm">${icon.tool} ייעוץ טכני לפני רכישה</span>${CFG.payment.test ? '<span class="testchip">סליקה במצב בדיקה</span>' : ''}</div>`;
    const nav = $('#catnav');
    nav.innerHTML = `<div class="wrap catnav-row">
      <button class="all-depts" id="megaBtn" aria-expanded="false" aria-controls="mega">${'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>'} כל המחלקות</button>
      <ul class="catnav-list">${CATS.map((c) => `<li><a href="/c/${esc(c.slug)}" data-cat="${esc(c.slug)}">${esc(c.name)}</a></li>`).join('')}</ul>
    </div>
    <div class="mega" id="mega" hidden><div class="wrap mega-grid">${CATS.map((c) => `<div class="mega-col"><a class="mega-head" href="/c/${esc(c.slug)}">${catIcon(c.slug)}${esc(c.name)}</a><ul>${c.children.map((ch) => `<li><a href="/c/${esc(ch.slug)}">${esc(ch.name)} <small>(${ch.count})</small></a></li>`).join('')}</ul></div>`).join('')}
      <div class="mega-col mega-promo"><b>לא בטוחים מה צריך?</b><p>ענו על 4 שאלות ונציע ערכה מתאימה.</p><a class="btn btn-sm" href="/wizard">התאם לי מערכת</a></div></div></div>`;
    const btn = $('#megaBtn'); const mega = $('#mega');
    btn.addEventListener('click', () => { const open = mega.hidden; mega.hidden = !open; btn.setAttribute('aria-expanded', String(open)); });
    document.addEventListener('click', (e) => { if (!e.target.closest('#catnav')) closeMega(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMega(); closeDrawer(); closeModal(); hideSuggest(); } });

    // מגירה בנייד: קבוצות ברורות עם אקורדיון
    $('#drawer').innerHTML = `<div class="drawer-head"><img src="/img/logo.svg" alt="מבט חכם" width="140" height="35"><button class="icon-btn" id="drawerClose" aria-label="סגירת תפריט">${icon.x}</button></div>
      <a class="drawer-cta" href="/wizard">★ התאם לי מערכת</a>
      <div class="drawer-groups">${CATS.map((c, i) => `<div class="dgroup">
        <button class="dgroup-btn" aria-expanded="false" aria-controls="dg${i}">${catIcon(c.slug)}<span>${esc(c.name)}</span>${icon.chev}</button>
        <ul id="dg${i}" hidden><li><a href="/c/${esc(c.slug)}"><b>כל ה${esc(c.name)}</b></a></li>${c.children.map((ch) => `<li><a href="/c/${esc(ch.slug)}">${esc(ch.name)}</a></li>`).join('')}</ul></div>`).join('')}</div>
      <div class="drawer-quick"><b>ערכות לפי מספר מצלמות</b><div>${[4, 8, 16].map((n) => `<a href="/c/kits-${n}">${n} מצלמות</a>`).join('')}</div></div>
      <div class="drawer-links"><a href="/cart">סל הקניות</a></div>`;
    $$('.dgroup-btn').forEach((b) => b.addEventListener('click', () => { const ul = $('#' + b.getAttribute('aria-controls')); ul.hidden = !ul.hidden; b.setAttribute('aria-expanded', String(!ul.hidden)); }));
    $('#menuBtn').addEventListener('click', openDrawer);
    $('#drawerClose').addEventListener('click', closeDrawer);
    $('#drawerBackdrop').addEventListener('click', closeDrawer);

    $('#footer').innerHTML = `<div class="wrap footer-grid">
      <div><img src="/img/logo-light.svg" alt="מבט חכם" width="160" height="40"><p>מצלמות אבטחה, מערכות IP וציוד רשת — עם ערכות מוכנות והתאמה אישית.</p><p class="muted-light">המחירים כוללים מע"מ.</p></div>
      <div><h3>מחלקות</h3><ul>${CATS.map((c) => `<li><a href="/c/${esc(c.slug)}">${esc(c.name)}</a></li>`).join('')}</ul></div>
      <div><h3>שירות</h3><ul><li><a href="/wizard">התאם לי מערכת</a></li><li>משלוח: ${esc(s.eta)}</li><li>איסוף עצמי: ${esc(s.pickup_address)}</li><li>${esc(s.pickup_hours)}</li></ul></div>
      <div><h3>יצירת קשר</h3><ul><li>${esc(CFG.store.phone)}</li><li>${esc(CFG.store.email)}</li></ul></div>
    </div><div class="wrap footer-note">© מבט חכם | SMART MABAT · האתר מציג כרגע <b>נתוני דוגמה</b> (מוצרים, תמונות ופרטי קשר) להחלפה בנתונים האמיתיים.</div>`;
  }
  function closeMega() { const m = $('#mega'); if (m && !m.hidden) { m.hidden = true; $('#megaBtn').setAttribute('aria-expanded', 'false'); } }
  function openDrawer() { $('#drawer').hidden = false; $('#drawerBackdrop').hidden = false; document.body.classList.add('noscroll'); $('#menuBtn').setAttribute('aria-expanded', 'true'); requestAnimationFrame(() => $('#drawer').classList.add('open')); $('#drawerClose').focus(); }
  function closeDrawer() { const d = $('#drawer'); if (d.hidden) return; d.classList.remove('open'); $('#drawerBackdrop').hidden = true; document.body.classList.remove('noscroll'); $('#menuBtn').setAttribute('aria-expanded', 'false'); setTimeout(() => { d.hidden = true; }, 200); }
  function highlightNav() {
    const m = location.pathname.match(/^\/c\/([\w-]+)/); const slug = m && m[1];
    const root = slug && CATS.find((c) => c.slug === slug || c.children.some((ch) => ch.slug === slug));
    $$('.catnav-list a').forEach((a) => a.classList.toggle('active', !!root && a.dataset.cat === root.slug));
  }
  function catIcon(slug) {
    const p = { 'ip-cameras': '<path d="M3 8h12l4-3v14l-4-3H3z"/><circle cx="9" cy="12" r="2.5"/>', nvr: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h4M16 12h1"/>',
      kits: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>', 'poe-switches': '<rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 12h1M9 12h1M12 12h1M15 12h1"/>',
      storage: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3.5"/><path d="M8 18h2"/>', 'ip-intercom': '<rect x="7" y="2" width="10" height="20" rx="2"/><circle cx="12" cy="7" r="2"/><path d="M10 13h4M10 16h4"/>',
      accessories: '<path d="M4 18c4 0 4-12 8-12s4 12 8 12"/><rect x="2" y="16" width="4" height="5"/><rect x="18" y="16" width="4" height="5"/>' }[slug] || '<circle cx="12" cy="12" r="8"/>';
    return `<svg class="cat-ico" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  }

  // ─── חיפוש עם הצעות ──────────────────────────────────────────────────
  let sugTimer = null; let sugReq = 0;
  function hideSuggest() { const s = $('#suggest'); if (s) { s.hidden = true; s.innerHTML = ''; } }
  function initSearch() {
    const form = $('#searchForm'); const input = $('#q'); const box = $('#suggest');
    form.addEventListener('submit', (e) => { e.preventDefault(); const v = input.value.trim(); if (!v) return; hideSuggest(); input.blur(); go('/search?q=' + encodeURIComponent(v)); });
    input.addEventListener('input', () => {
      clearTimeout(sugTimer); const v = input.value.trim();
      if (v.length < 2) return hideSuggest();
      sugTimer = setTimeout(async () => {
        const my = ++sugReq; const r = await api('/api/products?q=' + encodeURIComponent(v)).catch(() => null);
        if (!r || my !== sugReq) return;
        box.innerHTML = r.items.length ? r.items.slice(0, 6).map((p) => `<a role="option" href="/p/${esc(p.slug)}" class="sug"><img src="${esc(p.image)}" alt="" width="40" height="40"><span><b>${esc(p.name)}</b><small>דגם ${esc(p.model)} · מק"ט ${esc(p.sku)}</small></span><em>${priceText(p)}</em></a>`).join('')
          + `<a class="sug-all" href="/search?q=${encodeURIComponent(v)}">לכל ${r.total} התוצאות ←</a>` : `<div class="sug-empty">לא נמצאו מוצרים עבור "${esc(v)}"</div>`;
        box.hidden = false;
      }, 180);
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('#searchForm')) hideSuggest(); });
  }

  // ─── רכיבים ──────────────────────────────────────────────────────────
  function priceText(p) { return p.price_max > p.price ? `${money(p.price)} – ${money(p.price_max)}` : money(p.price); }
  function stockBadge(stock, { exact = false } = {}) {
    if (stock <= 0) return '<span class="stock out">אזל מהמלאי</span>';
    if (stock <= 3) return `<span class="stock low">נותרו ${stock} יחידות אחרונות</span>`;
    return `<span class="stock in">${icon.check} במלאי${exact ? ` (${stock})` : ''}</span>`;
  }
  function card(p) {
    let action;
    if (!p.in_stock) action = '<button class="btn btn-block" disabled>אזל מהמלאי</button>';
    else if (p.type === 'variable') action = `<a class="btn btn-block btn-outline" href="/p/${esc(p.slug)}" data-testid="choose-options">בחירת אפשרויות</a>`;
    else action = `<button class="btn btn-block" data-add="${p.id}" data-testid="add-to-cart">הוספה לסל</button>`;
    const sale = p.compare_price > p.price ? `<span class="badge sale">מבצע</span>` : '';
    const kit = p.kit_summary ? `<ul class="kit-flags">${incl('דיסק', p.kit_summary.includes.disk)}${incl('כבלים', p.kit_summary.includes.cables)}${incl("סוויץ'", p.kit_summary.includes.switch)}</ul>` : '';
    return `<article class="card" data-product="${p.id}">
      <a href="/p/${esc(p.slug)}" class="card-img">${sale}${p.sample ? '<span class="badge sample">נתוני דוגמה</span>' : ''}<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" width="240" height="180"></a>
      <div class="card-body">
        <div class="card-meta">${esc(p.brand)} · דגם <span dir="ltr">${esc(p.model)}</span></div>
        <h3 class="card-title"><a href="/p/${esc(p.slug)}">${esc(p.name)}</a></h3>
        ${kit}
        <div class="card-price">${p.type === 'variable' && p.price_max > p.price ? '<small>החל מ-</small>' + money(p.price) : money(p.price)}${p.compare_price > p.price ? `<s>${money(p.compare_price)}</s>` : ''}</div>
        ${stockBadge(p.stock)}
      </div>
      <div class="card-foot">${action}</div>
    </article>`;
  }
  const incl = (label, yes) => `<li class="${yes ? 'yes' : 'no'}">${yes ? icon.check : icon.x}${label} ${yes ? 'כלול' : 'לא כלול'}</li>`;
  function bindCards(root, items) {
    $$('[data-add]', root).forEach((b) => b.addEventListener('click', () => {
      const p = items.find((x) => x.id === Number(b.dataset.add));
      addToCart({ productId: p.id, variantId: null, name: p.name, label: '', image: p.image, price: p.price, slug: p.slug, sku: p.sku, model: p.model, stock: p.stock }, 1);
    }));
  }

  // אישור מיידי לאחר הוספה לסל
  function addToCart(line, qty) {
    const before = cart.find(line.productId, line.variantId)?.qty || 0;
    cart.add(line, qty);
    const after = cart.find(line.productId, line.variantId).qty;
    const capped = after - before < qty;
    const sub = cart.items.reduce((s, i) => s + i.price * i.qty, 0);
    openModal(`<div class="modal added" role="dialog" aria-modal="true" aria-labelledby="addedTitle">
      <button class="icon-btn modal-x" data-close aria-label="סגירה">${icon.x}</button>
      <h2 id="addedTitle"><span class="ok-dot">${icon.check}</span> המוצר נוסף לסל</h2>
      <div class="added-line"><img src="${esc(line.image)}" alt="" width="72" height="72"><div><b>${esc(line.name)}</b>${line.label ? `<div class="muted">${esc(line.label)}</div>` : ''}<div class="muted">כמות בסל: ${after} · ${money(line.price)} ליח'</div></div></div>
      ${capped ? `<p class="warn">ניתן להזמין עד ${line.stock} יחידות ממוצר זה לפי המלאי.</p>` : ''}
      <div class="added-sum"><span>סה"כ בסל (${cart.count()} פריטים)</span><b>${money(sub)}</b></div>
      <div class="modal-actions"><button class="btn btn-outline" data-close data-testid="continue-shopping">המשך בקנייה</button><a class="btn" href="/cart" data-testid="go-to-cart">מעבר לסל</a></div>
    </div>`);
  }
  let lastFocus = null;
  function openModal(html) {
    const m = $('#modal'); lastFocus = document.activeElement;
    m.innerHTML = html; m.hidden = false; document.body.classList.add('noscroll');
    $$('[data-close]', m).forEach((b) => b.addEventListener('click', closeModal));
    m.addEventListener('click', (e) => { if (e.target === m) closeModal(); }, { once: true });
    $$('a', m).forEach((a) => a.addEventListener('click', () => closeModal()));
    (m.querySelector('[data-testid=go-to-cart]') || m.querySelector('button, a'))?.focus();
  }
  function closeModal() { const m = $('#modal'); if (m.hidden) return; m.hidden = true; m.innerHTML = ''; document.body.classList.remove('noscroll'); lastFocus?.focus?.(); }
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 3000); }
  const crumbs = (list) => `<nav class="crumbs" aria-label="פירורי לחם"><a href="/">ראשי</a>${list.map(([href, name]) => href ? ` <span aria-hidden="true">›</span> <a href="${esc(href)}">${esc(name)}</a>` : ` <span aria-hidden="true">›</span> <span aria-current="page">${esc(name)}</span>`).join('')}</nav>`;

  // ─── דף הבית ─────────────────────────────────────────────────────────
  async function viewHome() {
    setTitle('');
    const feat = await api('/api/products?featured=1');
    main.innerHTML = `
      <section class="hero">
        <div class="hero-text">
          <span class="eyebrow">מצלמות אבטחה · מערכות IP · ציוד רשת</span>
          <h1>רואים יותר.<br>דואגים פחות.</h1>
          <p>ערכות מוכנות להתקנה, מצלמות IP, מקליטים וציוד רשת — עם פירוט מלא של מה כלול בכל ערכה.</p>
          <div class="hero-cta"><a class="btn btn-lg" href="/wizard">התאם לי מערכת</a><a class="btn btn-lg btn-ghost" href="/c/kits">לכל הערכות</a></div>
        </div>
        <div class="hero-art" aria-hidden="true"><img src="/img/hero.svg" alt="" width="460" height="320"></div>
      </section>
      <section class="quick-kits" aria-labelledby="qk"><h2 id="qk">ערכה לפי מספר מצלמות</h2>
        <div class="qk-grid">${[[4, 'לדירה ובית פרטי'], [8, 'לבית גדול ועסק'], [16, 'למחסן, בניין ואתר']].map(([n, t]) => `<a class="qk" href="/c/kits-${n}" data-testid="quick-kit-${n}"><span class="qk-n">${n}</span><span><b>ערכות ${n} מצלמות</b><small>${t}</small></span>${icon.chev}</a>`).join('')}</div>
      </section>
      <section aria-labelledby="cats"><h2 id="cats">מחלקות</h2>
        <div class="cat-grid">${CATS.map((c) => `<a class="cat-tile" href="/c/${esc(c.slug)}">${catIcon(c.slug)}<b>${esc(c.name)}</b><small>${c.count} מוצרים</small></a>`).join('')}</div>
      </section>
      <section aria-labelledby="feat"><div class="sec-head"><h2 id="feat">מוצרים מומלצים</h2><a href="/c/ip-cameras">לכל המצלמות ←</a></div>
        <div class="grid" id="featGrid">${feat.items.slice(0, 8).map(card).join('')}</div>
      </section>
      <section class="trust">${[[icon.shield, 'אחריות יבואן', 'פרטי האחריות מופיעים בכל דף מוצר'], [icon.truck, 'משלוח או איסוף', `משלוח עד הבית או איסוף עצמי ללא עלות`], [icon.tool, 'מה כלול — בבירור', 'דיסק, כבלים וסוויץ\' מסומנים בכל ערכה']].map(([i, t, d]) => `<div>${i}<b>${t}</b><small>${d}</small></div>`).join('')}</section>`;
    bindCards(main, feat.items);
  }

  // ─── קטלוג / חיפוש עם סינון ─────────────────────────────────────────
  async function viewList({ cat, q, qs }) {
    const params = new URLSearchParams(qs);
    if (cat) params.set('cat', cat);
    if (q !== undefined) params.set('q', q);
    const r = await api('/api/products?' + params);
    const node = cat ? findCat(cat) : null;
    const root = node && (node.parent || node.cat);
    setTitle(cat ? r.category.name : `חיפוש: ${q}`);
    const title = cat ? r.category.name : (q ? `תוצאות חיפוש עבור "${q}"` : 'חיפוש');
    const sel = (k) => qs.getAll(k).flatMap((v) => v.split(','));
    const activeCount = ['brand', 'min', 'max', 'instock', ...(r.category?.filters || []).map((f) => 'f_' + f.key)].filter((k) => qs.get(k)).length;
    const sub = node ? (node.cat.children.length ? node.cat.children : (node.parent ? node.parent.children : [])) : [];
    const filters = `
      <form class="filters" id="filters" aria-label="סינון מוצרים">
        <div class="filters-head"><h2>סינון</h2><button type="button" class="icon-btn only-sm" data-close-filters aria-label="סגירת סינון">${icon.x}</button></div>
        <fieldset><legend>זמינות</legend><label class="chk"><input type="checkbox" name="instock" value="1" ${qs.get('instock') === '1' ? 'checked' : ''}> במלאי בלבד</label></fieldset>
        <fieldset><legend>מחיר (₪)</legend><div class="price-range"><label><span class="sr">ממחיר</span><input type="number" inputmode="numeric" name="min" min="0" placeholder="${Math.floor(r.price_bounds[0] / 100)}" value="${esc(qs.get('min') || '')}"></label><span>–</span><label><span class="sr">עד מחיר</span><input type="number" inputmode="numeric" name="max" min="0" placeholder="${Math.ceil(r.price_bounds[1] / 100)}" value="${esc(qs.get('max') || '')}"></label></div></fieldset>
        ${r.facets.brands.length ? `<fieldset><legend>מותג</legend>${r.facets.brands.map((b) => `<label class="chk"><input type="checkbox" name="brand" value="${esc(b.value)}" ${sel('brand').includes(b.value) ? 'checked' : ''}> ${esc(b.value)} <small>(${b.count})</small></label>`).join('')}</fieldset>` : ''}
        ${(r.category?.filters || []).map((f) => { const vals = r.facets.attrs[f.key]?.values || []; return vals.length ? `<fieldset><legend>${esc(f.label)}</legend>${vals.map((v) => `<label class="chk"><input type="checkbox" name="f_${esc(f.key)}" value="${esc(v.value)}" ${sel('f_' + f.key).includes(v.value) ? 'checked' : ''}> ${esc(v.value)} <small>(${v.count})</small></label>`).join('')}</fieldset>` : ''; }).join('')}
        <div class="filters-actions"><a class="btn btn-outline btn-sm" href="${cat ? '/c/' + esc(cat) : '/search?q=' + encodeURIComponent(q || '')}">ניקוי</a><button type="button" class="btn btn-sm only-sm" data-close-filters>הצגת ${r.total} מוצרים</button></div>
      </form>`;
    main.innerHTML = `
      ${crumbs(cat ? [...(node && node.parent ? [['/c/' + node.parent.slug, node.parent.name]] : []), [null, r.category.name]] : [[null, 'חיפוש']])}
      <div class="list-head"><h1>${esc(title)}</h1><span class="muted" data-testid="result-count">${r.total} מוצרים</span></div>
      ${sub.length ? `<div class="chips" role="list">${node.parent ? `<a role="listitem" class="chip" href="/c/${esc(node.parent.slug)}">הכול</a>` : `<a role="listitem" class="chip active" href="/c/${esc(node.cat.slug)}">הכול</a>`}${sub.map((s) => `<a role="listitem" class="chip ${s.slug === cat ? 'active' : ''}" href="/c/${esc(s.slug)}">${esc(s.name)}</a>`).join('')}</div>` : ''}
      <div class="list-layout">
        <aside class="filters-wrap" id="filtersWrap">${filters}</aside>
        <section class="list-main">
          <div class="toolbar">
            <button class="btn btn-outline btn-sm only-sm" id="openFilters">${icon.filter} סינון${activeCount ? ` (${activeCount})` : ''}</button>
            <label class="sort">מיון: <select id="sort"><option value="">מומלצים</option><option value="price_asc" ${qs.get('sort') === 'price_asc' ? 'selected' : ''}>מחיר: מהנמוך לגבוה</option><option value="price_desc" ${qs.get('sort') === 'price_desc' ? 'selected' : ''}>מחיר: מהגבוה לנמוך</option><option value="name" ${qs.get('sort') === 'name' ? 'selected' : ''}>שם</option></select></label>
          </div>
          ${r.items.length ? `<div class="grid">${r.items.map(card).join('')}</div>` : `<div class="empty"><h2>לא נמצאו מוצרים</h2><p>נסו מילת חיפוש אחרת, דגם או מק"ט — או נקו את הסינון.</p><a class="btn" href="/wizard">התאם לי מערכת</a></div>`}
        </section>
      </div>`;
    bindCards(main, r.items);
    const form = $('#filters');
    const apply = () => {
      const fd = new FormData(form); const np = new URLSearchParams();
      const multi = {};
      for (const [k, v] of fd) { if (v === '') continue; (multi[k] = multi[k] || []).push(v); }
      for (const [k, v] of Object.entries(multi)) np.set(k, v.join(','));
      if (q) np.set('q', q);
      if (qs.get('sort')) np.set('sort', qs.get('sort'));
      reopenFilters = $('#filtersWrap').classList.contains('open');
      go(`${location.pathname}?${np}`, { replace: true });
    };
    form.addEventListener('change', (e) => { if (e.target.type === 'number') return; apply(); });
    $$('input[type=number]', form).forEach((i) => { i.addEventListener('change', apply); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }); });
    $('#sort').addEventListener('change', (e) => { const np = new URLSearchParams(location.search); if (e.target.value) np.set('sort', e.target.value); else np.delete('sort'); go(`${location.pathname}?${np}`, { replace: true }); });
    $('#openFilters').addEventListener('click', () => { $('#filtersWrap').classList.add('open'); document.body.classList.add('noscroll'); });
    $$('[data-close-filters]').forEach((b) => b.addEventListener('click', () => { $('#filtersWrap').classList.remove('open'); document.body.classList.remove('noscroll'); }));
    // בנייד: גיליון הסינון נשאר פתוח אחרי כל שינוי
    if (reopenFilters) { reopenFilters = false; $('#filtersWrap').classList.add('open'); document.body.classList.add('noscroll'); }
    else document.body.classList.remove('noscroll');
  }
  let reopenFilters = false;
  function findCat(slug) {
    for (const c of CATS) { if (c.slug === slug) return { cat: c, parent: null }; const ch = c.children.find((x) => x.slug === slug); if (ch) return { cat: ch, parent: c }; }
    return null;
  }

  // ─── דף מוצר ─────────────────────────────────────────────────────────
  async function viewProduct(slug, qs) {
    const p = await api('/api/products/' + encodeURIComponent(slug));
    setTitle(p.name);
    let variant = null;
    const preset = qs.get('v') && p.variants.find((v) => v.sku === qs.get('v'));
    if (preset) variant = preset;
    const sections = [];
    if (p.kit) {
      const inc = p.kit.includes || {};
      sections.push(['מה כלול בערכה', `<div class="incl-badges">${incl('דיסק קשיח', inc.disk)}${incl('כבלים', inc.cables)}${incl("סוויץ' PoE", inc.switch)}</div>
        <table class="tbl kit-tbl"><thead><tr><th>כמות</th><th>רכיב</th><th>דגם</th></tr></thead><tbody>${p.kit.components.map((c) => `<tr><td class="num">${c.qty} ×</td><td>${c.slug ? `<a href="/p/${esc(c.slug)}">${esc(c.label)}</a>` : esc(c.label)}</td><td dir="ltr" class="mono">${esc(c.model)}</td></tr>`).join('')}</tbody></table>
        ${!inc.disk ? '<p class="note">⚠️ הערכה אינה כוללת דיסק קשיח — ללא דיסק המקליט לא ישמור הקלטות. מומלץ להוסיף דיסק מהמוצרים המשלימים.</p>' : ''}
        ${!inc.cables ? '<p class="note">⚠️ הכבלים אינם כלולים בערכה.</p>' : ''}`]);
    }
    if (p.description || p.short) sections.push(['תיאור', `<p>${esc(p.description || p.short)}</p>`]);
    if (p.specs.length) sections.push(['מפרט טכני', `<table class="tbl spec"><tbody>${p.specs.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`]);
    if (p.box.length) sections.push(['תכולת אריזה', `<ul class="ticks">${p.box.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`]);
    if (p.delivery) sections.push(['אפשרויות אספקה', `<p>${esc(p.delivery)}</p><ul class="ticks"><li>משלוח עד הבית: ${money(CFG.shipping.home_cost)} (חינם מעל ${money(CFG.shipping.free_over)}) · ${esc(CFG.shipping.eta)}</li><li>איסוף עצמי ללא עלות: ${esc(CFG.shipping.pickup_address)}</li></ul>`]);
    if (p.warranty) sections.push(['אחריות', `<p>${esc(p.warranty)}</p>`]);

    main.innerHTML = `
      ${crumbs([...(p.parent_category ? [['/c/' + p.parent_category.slug, p.parent_category.name]] : []), ['/c/' + p.category.slug, p.category.name], [null, p.name]])}
      <article class="pdp">
        <div class="pdp-media"><div class="pdp-img">${p.sample ? '<span class="badge sample">תמונת דוגמה</span>' : ''}<img src="${esc(p.image)}" alt="${esc(p.name)}" width="520" height="390"></div></div>
        <div class="pdp-info">
          <div class="card-meta">${esc(p.brand)}</div>
          <h1>${esc(p.name)}</h1>
          <dl class="ids"><div><dt>דגם</dt><dd dir="ltr" id="pModel">${esc(p.model)}</dd></div><div><dt>מק"ט</dt><dd dir="ltr" id="pSku">${esc(p.sku)}</dd></div></dl>
          ${p.short ? `<p class="lead">${esc(p.short)}</p>` : ''}
          <div class="pdp-price" id="pPrice" aria-live="polite"></div>
          <div id="pStock" aria-live="polite"></div>
          ${p.type === 'variable' ? `<fieldset class="opts"><legend>${esc(p.option_name || 'אפשרות')}: <b id="optSel">${variant ? esc(variant.label) : 'יש לבחור'}</b></legend>
            <div class="opt-list">${p.variants.map((v) => `<label class="opt ${v.stock <= 0 ? 'oos' : ''}"><input type="radio" name="variant" value="${v.id}" ${variant && variant.id === v.id ? 'checked' : ''}><span>${esc(v.label)}${v.stock <= 0 ? ' <small>(אזל)</small>' : ''}</span></label>`).join('')}</div></fieldset>` : ''}
          <div class="buy">
            <div class="qty" role="group" aria-label="כמות"><button type="button" data-q="1" aria-label="הוספת יחידה">+</button><input id="pQty" type="number" inputmode="numeric" min="1" value="1" aria-label="כמות"><button type="button" data-q="-1" aria-label="הפחתת יחידה">−</button></div>
            <button class="btn btn-lg btn-grow" id="pAdd" data-testid="pdp-add">הוספה לסל</button>
          </div>
          <ul class="pdp-perks"><li>${icon.truck} משלוח עד הבית או איסוף עצמי</li><li>${icon.shield} ${p.warranty ? 'אחריות — פרטים למטה' : 'פרטי אחריות יעודכנו'}</li></ul>
        </div>
      </article>
      <div class="pdp-sections">${sections.map(([t, h], i) => `<details class="sec" ${i < 2 ? 'open' : ''}><summary><h2>${t}</h2></summary><div class="sec-body">${h}</div></details>`).join('')}</div>
      ${p.complements.length ? `<section aria-labelledby="comp"><h2 id="comp">מוצרים משלימים ותואמים</h2><div class="grid grid-scroll">${p.complements.map(card).join('')}</div></section>` : ''}`;
    bindCards(main, p.complements);

    const qtyEl = $('#pQty'); const addBtn = $('#pAdd');
    function update() {
      const cur = p.type === 'variable' ? variant : { price: p.price, stock: p.stock, sku: p.sku, model: p.model };
      if (cur) {
        $('#pPrice').innerHTML = `<span>${money(cur.price)}</span>${p.compare_price > cur.price ? `<s>${money(p.compare_price)}</s>` : ''}`;
        $('#pStock').innerHTML = stockBadge(cur.stock);
        $('#pSku').textContent = cur.sku; $('#pModel').textContent = cur.model || p.model;
        addBtn.disabled = cur.stock <= 0; addBtn.textContent = cur.stock <= 0 ? 'אזל מהמלאי' : 'הוספה לסל';
        qtyEl.max = Math.max(1, cur.stock);
        if (Number(qtyEl.value) > cur.stock && cur.stock > 0) qtyEl.value = cur.stock;
      } else {
        $('#pPrice').innerHTML = `<span>${priceText(p)}</span>`;
        $('#pStock').innerHTML = p.in_stock ? '<span class="stock in">בחרו אפשרות לבדיקת מלאי</span>' : stockBadge(0);
        addBtn.disabled = false; addBtn.textContent = `בחרו ${p.option_name || 'אפשרות'}`;
      }
    }
    $$('input[name=variant]').forEach((r) => r.addEventListener('change', () => {
      variant = p.variants.find((v) => v.id === Number(r.value));
      $('#optSel').textContent = variant.label;
      const u = new URL(location.href); u.searchParams.set('v', variant.sku); history.replaceState({}, '', u);
      update();
    }));
    $$('.qty [data-q]').forEach((b) => b.addEventListener('click', () => { qtyEl.value = Math.max(1, Math.min(Number(qtyEl.max) || 999, (Number(qtyEl.value) || 1) + Number(b.dataset.q))); }));
    addBtn.addEventListener('click', () => {
      if (p.type === 'variable' && !variant) { $('.opts').classList.add('shake'); setTimeout(() => $('.opts').classList.remove('shake'), 500); toast(`יש לבחור ${p.option_name || 'אפשרות'}`); $('.opts input')?.focus(); return; }
      const cur = p.type === 'variable' ? variant : p;
      const qty = Math.max(1, Math.floor(Number(qtyEl.value) || 1));
      addToCart({ productId: p.id, variantId: variant ? variant.id : null, name: p.name, label: variant ? `${p.option_name}: ${variant.label}` : '', image: p.image, price: cur.price, slug: p.slug, sku: cur.sku, model: cur.model || p.model, stock: cur.stock }, qty);
    });
    update();
  }

  // ─── סל קניות ────────────────────────────────────────────────────────
  async function viewCart() {
    setTitle('סל קניות');
    if (!cart.items.length) {
      main.innerHTML = `${crumbs([[null, 'סל קניות']])}<div class="empty"><h1>הסל שלך ריק</h1><p>אפשר להתחיל מערכה מוכנה או מהאשף שיתאים לך מערכת.</p><div class="row-gap"><a class="btn" href="/c/kits">לערכות המוכנות</a><a class="btn btn-outline" href="/wizard">התאם לי מערכת</a></div></div>`;
      return;
    }
    let qd;
    try { qd = await api('/api/cart/quote', { method: 'POST', body: { items: cart.payload() } }); }
    catch (e) { if (e.status === 400) { cart.clear(); return viewCart(); } throw e; }
    // סנכרון מחירים ומלאי מהשרת
    for (const l of qd.lines) { const c = cart.find(l.productId, l.variantId); if (c) { c.price = l.unit_price; c.stock = l.stock; } }
    const gone = qd.problems.filter((x) => x.reason === 'המוצר אינו זמין עוד' || x.reason === 'יש לבחור אפשרות');
    for (const g of gone) cart.remove(g.productId, g.variantId);
    cart.save();
    const probOf = (l) => qd.problems.find((x) => x.productId === l.productId && (x.variantId || null) === (l.variantId || null));
    const toFree = qd.free_over - qd.subtotal;
    main.innerHTML = `${crumbs([[null, 'סל קניות']])}
      <h1>סל קניות <small class="muted">(${cart.count()} פריטים)</small></h1>
      ${gone.length ? `<p class="alert">הוסרו מהסל פריטים שאינם זמינים עוד.</p>` : ''}
      <div class="cart-layout">
        <section class="cart-lines" aria-label="פריטים בסל">${qd.lines.map((l) => { const pr = probOf(l); return `
          <div class="cline ${pr ? 'has-prob' : ''}" data-pid="${l.productId}" data-vid="${l.variantId || ''}">
            <a href="/p/${esc(l.slug)}" class="cline-img"><img src="${esc(l.image)}" alt="" width="88" height="88"></a>
            <div class="cline-info"><a href="/p/${esc(l.slug)}"><b>${esc(l.name)}</b></a>
              ${l.variant_label ? `<div class="muted">${esc(l.option_name || 'אפשרות')}: ${esc(l.variant_label)}</div>` : ''}
              <div class="muted small">מק"ט <span dir="ltr">${esc(l.sku)}</span> · ${money(l.unit_price)} ליח'</div>
              ${pr ? `<div class="prob">${esc(pr.reason)}${pr.available ? ` <button class="link" data-fix="${pr.available}">עדכון ל-${pr.available}</button>` : ''}</div>` : ''}
            </div>
            <div class="qty" role="group" aria-label="כמות עבור ${esc(l.name)}"><button type="button" data-d="1" aria-label="הוספת יחידה">+</button><input type="number" inputmode="numeric" min="1" max="${Math.max(1, l.stock)}" value="${l.qty}" aria-label="כמות" data-testid="cart-qty"><button type="button" data-d="-1" aria-label="הפחתת יחידה" ${l.qty <= 1 ? 'disabled' : ''}>−</button></div>
            <div class="cline-total">${money(l.line_total)}</div>
            <button class="icon-btn cline-x" data-remove aria-label="הסרת ${esc(l.name)} מהסל">${icon.x}</button>
          </div>`; }).join('')}
          <a href="/" class="link back">→ המשך בקנייה</a>
        </section>
        <aside class="summary">
          <h2>סיכום</h2>
          <div class="srow"><span>סכום ביניים</span><b data-testid="cart-subtotal">${money(qd.subtotal)}</b></div>
          <div class="srow muted"><span>משלוח</span><span>ייבחר בקופה</span></div>
          ${toFree > 0 ? `<div class="freebar"><div style="width:${Math.min(100, (qd.subtotal / qd.free_over) * 100)}%"></div></div><p class="small">חסרים ${money(toFree)} למשלוח חינם</p>` : `<p class="small ok">${icon.check} זכאי למשלוח חינם</p>`}
          <a class="btn btn-lg btn-block ${qd.problems.length ? 'disabled' : ''}" href="/checkout" data-testid="to-checkout" ${qd.problems.length ? 'aria-disabled="true"' : ''}>מעבר לקופה</a>
          ${qd.problems.length ? '<p class="small warn">יש לעדכן פריטים שאינם זמינים לפני המעבר לקופה.</p>' : ''}
          <p class="small muted">ניתן להזמין כאורח, ללא הרשמה.</p>
        </aside>
      </div>`;
    $$('.cline').forEach((row) => {
      const pid = Number(row.dataset.pid); const vid = row.dataset.vid ? Number(row.dataset.vid) : null;
      const input = $('input', row);
      const set = (n) => { cart.setQty(pid, vid, n); viewCart(); };
      $$('[data-d]', row).forEach((b) => b.addEventListener('click', () => set((Number(input.value) || 1) + Number(b.dataset.d))));
      input.addEventListener('change', () => set(Math.max(1, Math.floor(Number(input.value) || 1))));
      $('[data-remove]', row).addEventListener('click', () => { cart.remove(pid, vid); toast('הפריט הוסר מהסל'); viewCart(); });
      $('[data-fix]', row)?.addEventListener('click', (e) => set(Number(e.target.dataset.fix)));
    });
    $('[data-testid=to-checkout]').addEventListener('click', (e) => { if (qd.problems.length) { e.preventDefault(); e.stopPropagation(); } }, true);
  }

  // ─── קופה ────────────────────────────────────────────────────────────
  async function viewCheckout() {
    setTitle('קופה');
    if (!cart.items.length) return go('/cart', { replace: true });
    const saved = sess.get('sm_checkout_form', {});
    let method = saved.shipping || '';
    let key = sess.get('sm_checkout_key', null);
    if (!key) { key = uid(); sess.set('sm_checkout_key', key); }
    const f = (name, label, attrs = '', full = false) => `<div class="field ${full ? 'full' : ''}"><label for="f_${name}">${label}</label><input id="f_${name}" name="${name}" value="${esc(saved[name] || '')}" ${attrs}><div class="ferr" id="e_${name}" role="alert"></div></div>`;
    main.innerHTML = `${crumbs([['/cart', 'סל קניות'], [null, 'קופה']])}
      <h1>קופה</h1>
      ${CFG.payment.test ? '<div class="testbanner" role="note"><b>מצב בדיקה:</b> הסליקה אינה מחוברת עדיין. התשלום יתבצע בעמוד בדיקה מסומן ולא יבוצע חיוב אמיתי.</div>' : ''}
      <form class="checkout" id="co" novalidate>
        <div class="co-main">
          <section class="co-sec"><h2><span class="stepn">1</span> פרטי קשר</h2>
            <div class="fields">${f('first_name', 'שם פרטי', 'autocomplete="given-name" required')}${f('last_name', 'שם משפחה', 'autocomplete="family-name" required')}
            ${f('phone', 'טלפון נייד', 'type="tel" inputmode="tel" autocomplete="tel" dir="ltr" required')}${f('email', 'אימייל (לאישור ההזמנה)', 'type="email" inputmode="email" autocomplete="email" dir="ltr" autocapitalize="off" required')}</div>
          </section>
          <section class="co-sec"><h2><span class="stepn">2</span> שיטת אספקה</h2>
            <div class="ship-opts" role="radiogroup" aria-label="שיטת אספקה" id="shipOpts"></div><div class="ferr" id="e_shipping" role="alert"></div>
          </section>
          <section class="co-sec" id="addrSec" hidden><h2><span class="stepn">3</span> כתובת למשלוח</h2>
            <div class="fields">${f('city', 'עיר / יישוב', 'autocomplete="address-level2"')}${f('street', 'רחוב', 'autocomplete="address-line1"')}${f('house', 'מספר בית', 'inputmode="numeric"')}${f('apartment', 'דירה / קומה (לא חובה)', '')}${f('zip', 'מיקוד (לא חובה)', 'inputmode="numeric" autocomplete="postal-code" dir="ltr"')}</div>
          </section>
          <section class="co-sec"><h2><span class="stepn" id="notesN">3</span> הערות להזמנה <small class="muted">(לא חובה)</small></h2>
            <div class="fields"><div class="field full"><label for="f_notes" class="sr">הערות</label><textarea id="f_notes" name="notes" rows="2" maxlength="500" placeholder="למשל: לתאם הגעה טלפונית">${esc(saved.notes || '')}</textarea></div></div>
          </section>
        </div>
        <aside class="summary co-summary" id="coSum" aria-live="polite"></aside>
      </form>`;
    const form = $('#co');
    let qd = null;
    async function refresh() {
      try { qd = await api('/api/cart/quote', { method: 'POST', body: { items: cart.payload(), shipping: method || undefined } }); }
      catch (e) { $('#coSum').innerHTML = `<p class="alert">${esc(e.message)}</p>`; return; }
      $('#shipOpts').innerHTML = qd.shipping_options.map((o) => `<label class="ship ${method === o.method ? 'on' : ''}"><input type="radio" name="shipping" value="${o.method}" ${method === o.method ? 'checked' : ''} data-testid="ship-${o.method}">
        <span class="ship-ico">${o.method === 'home' ? icon.truck : icon.store}</span><span class="ship-txt"><b>${esc(o.label)}</b><small>${o.method === 'home' ? `${esc(o.eta)}${o.cost === 0 ? ' · זכאי למשלוח חינם' : ` · חינם מעל ${money(o.free_over)}`}` : `${esc(o.address)}<br>${esc(o.hours)}`}</small></span>
        <span class="ship-cost">${o.cost ? money(o.cost) : 'חינם'}</span></label>`).join('');
      $$('#shipOpts input').forEach((r) => r.addEventListener('change', () => { method = r.value; persist(); $('#e_shipping').textContent = ''; refresh(); }));
      $('#addrSec').hidden = method !== 'home';
      $('#notesN').textContent = method === 'home' ? '4' : '3';
      const bad = qd.problems.length;
      $('#coSum').innerHTML = `<h2>ההזמנה שלך</h2>
        <ul class="sum-lines">${qd.lines.map((l) => `<li><span class="q">${l.qty}×</span><span>${esc(l.name)}${l.variant_label ? ` <small>(${esc(l.variant_label)})</small>` : ''}</span><b>${money(l.line_total)}</b></li>`).join('')}</ul>
        <div class="srow"><span>סכום ביניים</span><b>${money(qd.subtotal)}</b></div>
        <div class="srow"><span>משלוח</span><b data-testid="co-shipping">${qd.shipping ? (qd.shipping.cost ? money(qd.shipping.cost) : 'חינם') : '—'}</b></div>
        <div class="srow total"><span>סה"כ לתשלום</span><b data-testid="co-total">${money(qd.total)}</b></div>
        <p class="small muted">המחירים כוללים מע"מ. המחיר והמלאי נבדקים שוב בעת אישור ההזמנה.</p>
        ${bad ? `<p class="alert">${qd.problems.map((x) => esc(`${x.name || 'פריט'}: ${x.reason}`)).join('<br>')} — <a href="/cart">עדכון הסל</a></p>` : ''}
        <label class="chk terms"><input type="checkbox" id="terms" required ${saved.terms ? 'checked' : ''}> קראתי ואני מסכים/ה לתקנון ולמדיניות הביטולים <small class="muted">[טקסט התקנון יסופק]</small></label><div class="ferr" id="e_terms" role="alert"></div>
        <button type="submit" class="btn btn-lg btn-block" id="placeOrder" data-testid="place-order" ${bad ? 'disabled' : ''}>${CFG.payment.test ? 'אישור הזמנה ומעבר לתשלום (בדיקה)' : 'אישור הזמנה ומעבר לתשלום'}</button>
        <div class="ferr" id="e_form" role="alert"></div>`;
      $('#terms').addEventListener('change', persist);
    }
    function persist() { const d = Object.fromEntries(new FormData(form)); d.shipping = method; d.terms = $('#terms')?.checked; sess.set('sm_checkout_form', d); }
    form.addEventListener('input', persist);
    await refresh();

    let submitting = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submitting) return; // חסימת לחיצה כפולה בצד הלקוח (בנוסף למפתח idempotency בשרת)
      $$('.ferr').forEach((x) => { x.textContent = ''; }); $$('.field').forEach((x) => x.classList.remove('err'));
      const d = Object.fromEntries(new FormData(form));
      let firstErr = null;
      const err = (k, msg) => { const el = $('#e_' + k); if (el) el.textContent = msg; $('#f_' + k)?.closest('.field')?.classList.add('err'); firstErr = firstErr || $('#f_' + k) || el; };
      if (!method) err('shipping', 'יש לבחור משלוח או איסוף עצמי');
      if (!$('#terms').checked) err('terms', 'יש לאשר את התקנון');
      if (firstErr) { firstErr.scrollIntoView({ block: 'center', behavior: 'smooth' }); firstErr.focus?.({ preventScroll: true }); return; }
      submitting = true;
      const btn = $('#placeOrder'); const label = btn.textContent;
      btn.disabled = true; btn.classList.add('loading'); btn.textContent = 'שומרים את ההזמנה…';
      try {
        const r = await api('/api/checkout', { method: 'POST', body: { idempotencyKey: key, items: cart.payload(), shipping: method, customer: d } });
        store.set('sm_last_order', { number: r.number, token: r.token });
        cart.clear(); sess.del('sm_checkout_key'); sess.del('sm_checkout_form');
        if (r.payUrl) location.assign(r.payUrl); else go(`/order/${r.number}?t=${encodeURIComponent(r.token)}`, { replace: true });
      } catch (ex) {
        submitting = false; btn.disabled = false; btn.classList.remove('loading'); btn.textContent = label;
        if (ex.data?.fields) { for (const [k, v] of Object.entries(ex.data.fields)) err(k, v); firstErr?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        else if (ex.data?.problems) { $('#e_form').textContent = ex.message; await refresh(); }
        else $('#e_form').textContent = ex.message || 'לא ניתן לשמור את ההזמנה כעת. נסו שוב.';
      }
    });
  }

  // ─── דף הזמנה / אישור ────────────────────────────────────────────────
  async function viewOrder(number, token) {
    setTitle('הזמנה ' + number);
    if (!token) { const last = store.get('sm_last_order', null); if (last && last.number === number) token = last.token; }
    const o = await api(`/api/orders/${encodeURIComponent(number)}?t=${encodeURIComponent(token || '')}`);
    const test = o.payment_provider === 'test';
    let head;
    if (o.status === 'cancelled') head = `<div class="ostate bad"><h1>ההזמנה בוטלה</h1><p>${o.payment_status === 'expired' ? 'התשלום לא הושלם בזמן והמלאי שוחרר.' : 'לפרטים ניתן לפנות לשירות הלקוחות.'}</p></div>`;
    else if (o.payment_status === 'paid') head = `<div class="ostate ok" data-testid="order-paid"><span class="big-check">${icon.check}</span><h1>תודה! התשלום אושר</h1><p>מספר הזמנה: <b dir="ltr" data-testid="order-number">${esc(o.number)}</b></p>${test ? '<p class="testchip">התשלום בוצע במצב בדיקה — לא בוצע חיוב אמיתי</p>' : ''}<p class="muted">אישור יישלח לאימייל שהזנת. נעדכן כשההזמנה תהיה ${o.shipping_method === 'pickup' ? 'מוכנה לאיסוף' : 'בדרך אליך'}.</p></div>`;
    else if (o.payment_status === 'failed') head = `<div class="ostate bad"><h1>התשלום לא אושר</h1><p>ההזמנה <b dir="ltr">${esc(o.number)}</b> שמורה. אפשר לנסות לשלם שוב.</p><button class="btn btn-lg" id="payAgain">ניסיון תשלום נוסף</button></div>`;
    else head = `<div class="ostate wait"><h1>ממתינים לאישור התשלום</h1><p>ההזמנה <b dir="ltr">${esc(o.number)}</b> נשמרה, אך התשלום טרם אומת מול ספק הסליקה.</p><button class="btn btn-lg" id="payAgain">מעבר לתשלום</button></div>`;
    main.innerHTML = `${head}
      <section class="order-box"><h2>פרטי ההזמנה</h2>
        <table class="tbl"><thead><tr><th>מוצר</th><th>מק"ט</th><th>כמות</th><th>סה"כ</th></tr></thead><tbody>${o.items.map((i) => `<tr><td>${esc(i.name)}${i.variant_label ? ` — ${esc(i.variant_label)}` : ''}</td><td dir="ltr" class="mono">${esc(i.sku)}</td><td class="num">${i.qty}</td><td class="num">${money(i.unit_price * i.qty)}</td></tr>`).join('')}</tbody></table>
        <div class="srow"><span>משלוח (${o.shipping_method === 'home' ? 'עד הבית' : 'איסוף עצמי'})</span><b>${o.shipping_cost ? money(o.shipping_cost) : 'חינם'}</b></div>
        <div class="srow total"><span>סה"כ</span><b>${money(o.total)}</b></div>
        <p class="muted">${o.shipping_method === 'home' ? `משלוח אל: ${esc(o.street)} ${esc(o.house)}, ${esc(o.city)}` : `איסוף מ: ${esc(CFG.shipping.pickup_address)}`}</p>
        ${o.tracking_number ? `<p>מספר מעקב משלוח: <b dir="ltr">${esc(o.tracking_number)}</b></p>` : ''}
      </section><p><a class="btn btn-outline" href="/">חזרה לחנות</a></p>`;
    $('#payAgain')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { const r = await api(`/api/orders/${encodeURIComponent(number)}/pay?t=${encodeURIComponent(token)}`, { method: 'POST' }); location.assign(r.payUrl); }
      catch (ex) { e.target.disabled = false; toast(ex.message); }
    });
  }

  // ─── אשף "התאם לי מערכת" ─────────────────────────────────────────────
  function viewWizard() {
    setTitle('התאם לי מערכת');
    const st = sess.get('sm_wizard', { step: 0, a: {} });
    const steps = [
      { key: 'place', q: 'איפה תותקן המערכת?', opts: [['home', 'בית פרטי / דירה'], ['business', 'עסק / חנות'], ['office', 'משרד'], ['warehouse', 'מחסן / אתר'], ['building', 'בניין משותף']] },
      { key: 'cams', q: 'כמה מצלמות צריך?', opts: [['2', '1–2'], ['4', '3–4'], ['6', '5–6'], ['8', '7–8'], ['12', '9–12'], ['16', '13–16']], custom: true },
      { key: 'env', q: 'איפה המצלמות יצלמו?', opts: [['indoor', 'בפנים בלבד'], ['outdoor', 'בחוץ בלבד'], ['both', 'גם בפנים וגם בחוץ']] },
      { key: 'existing', q: 'מה כבר קיים במקום?', multi: true },
    ];
    function render() {
      const s = steps[st.step];
      if (!s) return results();
      main.innerHTML = `${crumbs([[null, 'התאם לי מערכת']])}<section class="wiz">
        <div class="wiz-top"><h1>התאם לי מערכת</h1><div class="wiz-prog" aria-label="שלב ${st.step + 1} מתוך ${steps.length}">${steps.map((_, i) => `<span class="${i <= st.step ? 'on' : ''}"></span>`).join('')}</div></div>
        <h2 class="wiz-q">${esc(s.q)}</h2>
        ${s.multi ? `<form id="wizEx" class="wiz-ex">
            <fieldset><legend>יש כבר מקליט (NVR)?</legend><label class="chk"><input type="radio" name="hasNvr" value="no" ${st.a.hasNvr !== 'yes' ? 'checked' : ''}> לא</label><label class="chk"><input type="radio" name="hasNvr" value="yes" ${st.a.hasNvr === 'yes' ? 'checked' : ''}> כן</label>
              <div class="field" id="nvrModelF" ${st.a.hasNvr === 'yes' ? '' : 'hidden'}><label for="nvrModel">דגם המקליט הקיים (אם ידוע)</label><input id="nvrModel" name="nvrModel" dir="ltr" value="${esc(st.a.nvrModel || '')}" placeholder="למשל OP-N8P"></div></fieldset>
            <fieldset><legend>תשתית רשת במקום</legend>
              <label class="chk"><input type="radio" name="hasNetwork" value="none" ${(st.a.hasNetwork || 'none') === 'none' ? 'checked' : ''}> אין כבלים — צריך הכול</label>
              <label class="chk"><input type="radio" name="hasNetwork" value="cabled" ${st.a.hasNetwork === 'cabled' ? 'checked' : ''}> יש כבלי רשת לנקודות המצלמות</label>
              <label class="chk"><input type="radio" name="hasNetwork" value="switch" ${st.a.hasNetwork === 'switch' ? 'checked' : ''}> יש כבלים וגם סוויץ' PoE</label></fieldset>
            <button class="btn btn-lg" type="submit" data-testid="wiz-finish">הצגת ערכות מתאימות</button></form>`
        : `<div class="wiz-opts">${s.opts.map(([v, l]) => `<button class="wiz-opt ${st.a[s.key] === v ? 'on' : ''}" data-v="${v}">${esc(l)}</button>`).join('')}</div>
           ${s.custom ? `<form class="wiz-custom" id="wizCustom"><label for="wc">מספר מדויק:</label><input id="wc" type="number" inputmode="numeric" min="1" max="64" value="${esc(st.a.cams || '')}"><button class="btn btn-outline btn-sm">המשך</button></form>` : ''}`}
        <div class="wiz-nav">${st.step > 0 ? '<button class="link" id="wizBack">→ חזרה</button>' : ''}</div></section>`;
      $$('.wiz-opt').forEach((b) => b.addEventListener('click', () => { st.a[s.key] = b.dataset.v; st.step++; save(); render(); }));
      $('#wizCustom')?.addEventListener('submit', (e) => { e.preventDefault(); const v = Number($('#wc').value); if (v >= 1) { st.a.cams = String(v); st.step++; save(); render(); } });
      $('#wizBack')?.addEventListener('click', () => { st.step--; save(); render(); });
      const ex = $('#wizEx');
      if (ex) {
        ex.addEventListener('change', () => { $('#nvrModelF').hidden = ex.hasNvr.value !== 'yes'; });
        ex.addEventListener('submit', (e) => { e.preventDefault(); Object.assign(st.a, Object.fromEntries(new FormData(ex))); st.step++; save(); render(); });
      }
    }
    function save() { sess.set('sm_wizard', st); }
    async function results() {
      const r = await api('/api/wizard', { method: 'POST', body: st.a });
      const labels = { home: 'בית / דירה', business: 'עסק / חנות', office: 'משרד', warehouse: 'מחסן / אתר', building: 'בניין משותף', indoor: 'בפנים', outdoor: 'בחוץ', both: 'פנים וחוץ' };
      main.innerHTML = `${crumbs([['/wizard', 'התאם לי מערכת'], [null, 'תוצאות']])}<section class="wiz">
        <div class="wiz-top"><h1>ערכות מתאימות</h1><button class="link" id="wizRestart">התחלה מחדש</button></div>
        <p class="muted">${esc(labels[st.a.place] || '')} · ${r.needed} מצלמות · ${esc(labels[st.a.env] || '')}${st.a.hasNvr === 'yes' ? ' · יש מקליט' : ''}</p>
        ${r.existing ? `<div class="compat ${r.existing.status === 'compatible' ? 'ok' : 'check'}" data-testid="compat-${r.existing.status}"><b>${r.existing.status === 'compatible' ? '✓ תאימות מאומתת' : '⚠ התאימות דורשת בדיקה'}</b><p>${esc(r.existing.message)}</p>
          ${r.existing.status !== 'compatible' ? '<p class="small">שלחו לנו את דגם המקליט ונבדוק תאימות (ONVIF, רזולוציה ומספר ערוצים פנויים) לפני ההזמנה.</p>' : ''}
          ${r.existing.cameras?.length ? `<p><b>מצלמות בלבד (ללא מקליט):</b></p><div class="grid">${r.existing.cameras.map(card).join('')}</div>` : ''}</div>` : ''}
        ${r.notes.map((n) => `<p class="note">${esc(n)}</p>`).join('')}
        <div class="wiz-results">${r.results.map((x, i) => `<article class="wres ${i === 0 ? 'best' : ''}" data-testid="wiz-result">
          ${i === 0 ? '<span class="badge best">ההתאמה הטובה ביותר</span>' : ''}
          <div class="wres-head"><img src="${esc(x.product.image)}" alt="" width="120" height="90"><div><h2><a href="/p/${esc(x.product.slug)}">${esc(x.product.name)}</a></h2><div class="card-price">${money(x.product.price)}</div>${stockBadge(x.product.stock)}</div></div>
          <ul class="reasons">${x.reasons.map((t) => `<li class="yes">${icon.check}${esc(t)}</li>`).join('')}${x.warnings.map((t) => `<li class="no">${icon.x}${esc(t)}</li>`).join('')}</ul>
          <div class="incl-badges">${incl('דיסק', x.includes.disk)}${incl('כבלים', x.includes.cables)}${incl("סוויץ'", x.includes.switch)}</div>
          <details><summary>מה כלול בערכה (${x.components.length} רכיבים)</summary><ul class="comp">${x.components.map((c) => `<li><b>${c.qty}×</b> ${esc(c.label)} <span dir="ltr" class="mono muted">${esc(c.model)}</span></li>`).join('')}</ul></details>
          <div class="wres-actions">${x.product.in_stock ? `<button class="btn" data-add="${x.product.id}">הוספה לסל</button>` : '<button class="btn" disabled>אזל מהמלאי</button>'}<a class="btn btn-outline" href="/p/${esc(x.product.slug)}">לפרטים</a></div>
        </article>`).join('')}</div></section>`;
      bindCards(main, [...r.results.map((x) => x.product), ...(r.existing?.cameras || [])]);
      $('#wizRestart').addEventListener('click', () => { st.step = 0; st.a = {}; save(); render(); });
    }
    render();
  }

  function viewNotFound() { setTitle('לא נמצא'); main.innerHTML = '<div class="empty"><h1>העמוד לא נמצא</h1><p>ייתכן שהמוצר הוסר או שהקישור שגוי.</p><a class="btn" href="/">לדף הבית</a></div>'; }

  // ─── אתחול ───────────────────────────────────────────────────────────
  (async function init() {
    renderCartCount();
    try { [CATS, CFG] = await Promise.all([api('/api/categories'), api('/api/config')]); }
    catch { main.innerHTML = '<div class="empty"><h1>לא ניתן להתחבר לחנות</h1><p>נסו לרענן את הדף.</p></div>'; return; }
    renderChrome(); initSearch(); route();
  })();
})();
