'use strict';
/**
 * נתוני דוגמה — כל המוצרים מסומנים sample=1 ומוצגים באתר עם תגית "נתוני דוגמה".
 * המותגים (Optivo, Sentra, Netrix, StoraMax, KabelPro) בדויים. יש להחליף בקטלוג האמיתי
 * דרך ממשק המנהל ← ייבוא CSV, או לערוך כאן ולהריץ: npm run reset-demo
 */
const { db, tx } = require('./db');

const RES = { key: 'resolution', label: 'רזולוציה' };
const NIGHT = { key: 'night', label: 'ראיית לילה' };
const FORM = { key: 'form', label: 'צורת מצלמה' };
const ENV = { key: 'env', label: 'התקנה' };
const CH = { key: 'channels', label: 'מספר ערוצים' };
const POE = { key: 'poe_ports', label: 'יציאות PoE' };
const PORTS = { key: 'ports', label: 'מספר יציאות' };
const MANAGED = { key: 'managed', label: 'ניהול' };
const CAP = { key: 'capacity', label: 'נפח' };
const CAMS = { key: 'cams', label: 'מספר מצלמות' };
const INCL = { key: 'includes_disk', label: 'דיסק כלול' };
const KIND = { key: 'kind', label: 'סוג' };

// [slug, name, parent, filters]
const CATEGORIES = [
  ['ip-cameras', 'מצלמות IP', null, [RES, NIGHT, FORM, ENV]],
  ['dome-cameras', 'מצלמות כיפה', 'ip-cameras', [RES, NIGHT, ENV]],
  ['bullet-cameras', 'מצלמות צינור', 'ip-cameras', [RES, NIGHT, ENV]],
  ['turret-cameras', 'מצלמות טורט', 'ip-cameras', [RES, NIGHT, ENV]],
  ['ptz-cameras', 'מצלמות ממונעות PTZ', 'ip-cameras', [RES, NIGHT]],
  ['nvr', 'מקליטי NVR', null, [CH, POE]],
  ['nvr-4', 'מקליטים 4 ערוצים', 'nvr', [POE]],
  ['nvr-8', 'מקליטים 8 ערוצים', 'nvr', [POE]],
  ['nvr-16', 'מקליטים 16 ערוצים', 'nvr', [POE]],
  ['nvr-32', 'מקליטים 32 ערוצים', 'nvr', [POE]],
  ['kits', 'ערכות מוכנות', null, [CAMS, RES, INCL, ENV]],
  ['kits-4', 'ערכות 4 מצלמות', 'kits', [RES, INCL]],
  ['kits-8', 'ערכות 8 מצלמות', 'kits', [RES, INCL]],
  ['kits-16', 'ערכות 16 מצלמות', 'kits', [RES, INCL]],
  ['poe-switches', "סוויצ'ים PoE", null, [PORTS, MANAGED]],
  ['switch-unmanaged', "סוויצ'ים לא מנוהלים", 'poe-switches', [PORTS]],
  ['switch-managed', "סוויצ'ים מנוהלים", 'poe-switches', [PORTS]],
  ['storage', 'דיסקים להקלטה', null, [KIND]],
  ['hdd', 'דיסקים קשיחים להקלטה', 'storage', []],
  ['microsd', 'כרטיסי זיכרון', 'storage', []],
  ['ip-intercom', 'אינטרקום IP', null, [KIND]],
  ['door-stations', 'פנלי כניסה', 'ip-intercom', []],
  ['indoor-monitors', 'מסכים פנימיים', 'ip-intercom', []],
  ['intercom-kits', 'ערכות אינטרקום', 'ip-intercom', []],
  ['accessories', 'כבלים ואביזרי התקנה', null, [KIND]],
  ['network-cables', 'כבלי רשת', 'accessories', []],
  ['connectors', 'מחברים', 'accessories', []],
  ['junction-boxes', 'קופסאות חיבור ומתקנים', 'accessories', []],
];

const IMG = (n) => `/img/sample/${n}.svg`;
const WARRANTY_CAM = '[דוגמה] אחריות יבואן לשנתיים. יש לעדכן לפי תנאי היבואן בפועל.';
const DELIVERY = '[דוגמה] משלוח עד הבית 3–5 ימי עסקים או איסוף עצמי מהמחסן.';

// מוצרים. מחירים בשקלים (יומרו לאגורות). variants: [label, sku, model, price, stock]
const PRODUCTS = [
  // ── מצלמות ─────────────────────────────────────────
  { sku: 'OP-D2', name: 'מצלמת כיפה 2MP עם ראיית לילה IR', brand: 'Optivo', model: 'OP-D2-IR', cat: 'dome-cameras', price: 249, stock: 40, image: IMG('dome'), featured: 1,
    attrs: { resolution: '2MP', night: 'IR', form: 'כיפה', env: 'פנים/חוץ' }, compat: ['onvif', 'poe-af', 'cat6'],
    short: 'מצלמת כיפה קומפקטית לבית ולמשרד, הזנה ב-PoE.',
    specs: [['חיישן', '1/2.8" CMOS 2MP'], ['עדשה', '2.8 מ"מ'], ['ראיית לילה', 'IR עד 30 מטר'], ['הזנה', 'PoE 802.3af / 12V'], ['תקן', 'IP67'], ['פרוטוקול', 'ONVIF']],
    box: ['מצלמה', 'ערכת ברגים ודיבלים', 'שבלונת קידוח', 'מדריך התקנה'] },
  { sku: 'OP-D4', name: 'מצלמת כיפה 4MP — בחירת עדשה', brand: 'Optivo', model: 'OP-D4', cat: 'dome-cameras', type: 'variable', option_name: 'עדשה', image: IMG('dome'), featured: 1,
    attrs: { resolution: '4MP', night: 'IR', form: 'כיפה', env: 'פנים/חוץ' }, compat: ['onvif', 'poe-af', 'cat6', 'microsd'],
    short: 'כיפה 4MP עם סלוט microSD. בחרו זווית: 2.8 מ"מ רחבה או 4 מ"מ לפרטים.',
    specs: [['חיישן', '1/3" CMOS 4MP'], ['ראיית לילה', 'IR עד 30 מטר'], ['אחסון מקומי', 'microSD עד 256GB'], ['הזנה', 'PoE 802.3af'], ['תקן', 'IP67, IK10']],
    box: ['מצלמה', 'ערכת ברגים', 'מפתח אלן', 'מדריך התקנה'],
    variants: [['2.8 מ"מ (זווית רחבה)', 'OP-D4-28', 'OP-D4-2.8', 329, 25], ['4 מ"מ (פרטים)', 'OP-D4-40', 'OP-D4-4.0', 339, 0]] },
  { sku: 'OP-B4', name: 'מצלמת צינור 4MP עם IR 40 מטר', brand: 'Optivo', model: 'OP-B4', cat: 'bullet-cameras', type: 'variable', option_name: 'עדשה', image: IMG('bullet'), featured: 1,
    attrs: { resolution: '4MP', night: 'IR', form: 'צינור', env: 'חוץ' }, compat: ['onvif', 'poe-af', 'cat6'],
    short: 'מצלמת צינור לחזית הבית, חניה וחצר.',
    specs: [['חיישן', '1/3" CMOS 4MP'], ['ראיית לילה', 'IR עד 40 מטר'], ['הזנה', 'PoE 802.3af'], ['תקן', 'IP67']],
    box: ['מצלמה', 'ערכת ברגים', 'כיסוי מחבר עמיד מים', 'מדריך התקנה'],
    variants: [['2.8 מ"מ', 'OP-B4-28', 'OP-B4-2.8', 319, 30], ['4 מ"מ', 'OP-B4-40', 'OP-B4-4.0', 319, 18], ['6 מ"מ (טווח רחוק)', 'OP-B4-60', 'OP-B4-6.0', 349, 6]] },
  { sku: 'OP-B2', name: 'מצלמת צינור 2MP בסיסית', brand: 'Optivo', model: 'OP-B2', cat: 'bullet-cameras', price: 219, stock: 0, image: IMG('bullet'),
    attrs: { resolution: '2MP', night: 'IR', form: 'צינור', env: 'חוץ' }, compat: ['onvif', 'poe-af', 'cat6'],
    short: 'מצלמת צינור בסיסית במחיר נמוך.', specs: [['חיישן', '2MP'], ['ראיית לילה', 'IR עד 20 מטר'], ['הזנה', 'PoE / 12V']], box: ['מצלמה', 'ערכת ברגים'] },
  { sku: 'SN-T4C', name: 'מצלמת טורט 4MP צבע מלא בלילה', brand: 'Sentra', model: 'SN-T4C', cat: 'turret-cameras', price: 389, compare_price: 449, stock: 3, image: IMG('turret'), featured: 1,
    attrs: { resolution: '4MP', night: 'צבע מלא בלילה', form: 'טורט', env: 'פנים/חוץ' }, compat: ['onvif', 'poe-af', 'cat6', 'microsd'],
    short: 'תמונה צבעונית גם בחושך בעזרת תאורה לבנה עדינה ומיקרופון מובנה.',
    specs: [['חיישן', '1/1.8" CMOS 4MP'], ['ראיית לילה', 'צבע מלא, תאורה לבנה 30 מטר'], ['שמע', 'מיקרופון מובנה'], ['הזנה', 'PoE 802.3af'], ['תקן', 'IP67']],
    box: ['מצלמה', 'ערכת ברגים', 'מדריך התקנה'] },
  { sku: 'SN-T8', name: 'מצלמת טורט 8MP (4K)', brand: 'Sentra', model: 'SN-T8-4K', cat: 'turret-cameras', price: 549, stock: 12, image: IMG('turret'),
    attrs: { resolution: '8MP (4K)', night: 'IR', form: 'טורט', env: 'פנים/חוץ' }, compat: ['onvif', 'poe-af', 'cat6', 'res-8mp'],
    short: 'רזולוציית 4K לזיהוי פרטים כמו לוחיות רישוי ופנים.', specs: [['חיישן', '8MP'], ['עדשה', '2.8 מ"מ'], ['ראיית לילה', 'IR עד 30 מטר'], ['הזנה', 'PoE 802.3af']], box: ['מצלמה', 'ערכת ברגים'] },
  { sku: 'SN-D8', name: 'מצלמת כיפה 8MP (4K) אנטי־ונדל', brand: 'Sentra', model: 'SN-D8', cat: 'dome-cameras', price: 599, stock: 8, image: IMG('dome'),
    attrs: { resolution: '8MP (4K)', night: 'IR', form: 'כיפה', env: 'פנים/חוץ' }, compat: ['onvif', 'poe-af', 'cat6', 'res-8mp'],
    short: 'כיפה 4K מוגנת IK10 ללובי, חדר מדרגות וחנות.', specs: [['חיישן', '8MP'], ['תקן', 'IP67, IK10'], ['הזנה', 'PoE 802.3af']], box: ['מצלמה', 'ערכת ברגים'] },
  { sku: 'NX-PTZ4', name: 'מצלמה ממונעת PTZ 4MP זום אופטי 25x', brand: 'Netrix', model: 'NX-PTZ4-25X', cat: 'ptz-cameras', price: 2490, stock: 2, image: IMG('ptz'),
    attrs: { resolution: '4MP', night: 'IR', form: 'PTZ', env: 'חוץ' }, compat: ['onvif', 'poe-at', 'cat6'],
    short: 'סיבוב 360°, הטיה וזום אופטי למעקב אחר שטחים גדולים.', specs: [['זום', 'אופטי 25x'], ['ראיית לילה', 'IR עד 100 מטר'], ['הזנה', 'PoE+ 802.3at / 24V']], box: ['מצלמה', 'זרוע קיר', 'ספק כוח'] },

  // ── מקליטים ─────────────────────────────────────────
  { sku: 'OP-N4P', name: 'מקליט NVR ל-4 מצלמות עם 4 יציאות PoE', brand: 'Optivo', model: 'OP-N4P', cat: 'nvr-4', price: 649, stock: 15, image: IMG('nvr'),
    attrs: { channels: '4', poe_ports: '4' }, compat: ['onvif', 'poe-af', 'sata-hdd'],
    short: 'מחברים מצלמות בכבל אחד — המקליט מספק להן חשמל.', specs: [['ערוצים', '4'], ['יציאות PoE', '4'], ['רזולוציה מרבית', '8MP'], ['מפרצי דיסק', '1 × SATA עד 10TB'], ['גישה מרחוק', 'אפליקציה לנייד']], box: ['מקליט', 'ספק כוח', 'עכבר', 'כבל רשת'] },
  { sku: 'OP-N8P', name: 'מקליט NVR ל-8 מצלמות עם 8 יציאות PoE', brand: 'Optivo', model: 'OP-N8P', cat: 'nvr-8', price: 949, stock: 10, image: IMG('nvr'), featured: 1,
    attrs: { channels: '8', poe_ports: '8' }, compat: ['onvif', 'poe-af', 'sata-hdd', 'res-8mp'],
    short: 'המקליט הנפוץ לבית ולעסק קטן.', specs: [['ערוצים', '8'], ['יציאות PoE', '8'], ['רזולוציה מרבית', '8MP (4K)'], ['מפרצי דיסק', '1 × SATA עד 10TB']], box: ['מקליט', 'ספק כוח', 'עכבר'] },
  { sku: 'SN-N16', name: 'מקליט NVR ל-16 מצלמות', brand: 'Sentra', model: 'SN-N16-2H', cat: 'nvr-16', price: 1290, stock: 6, image: IMG('nvr'),
    attrs: { channels: '16', poe_ports: '0' }, compat: ['onvif', 'sata-hdd', 'res-8mp'],
    short: "ללא PoE מובנה — נדרש סוויץ' PoE.", specs: [['ערוצים', '16'], ['יציאות PoE', 'אין'], ['מפרצי דיסק', '2 × SATA עד 10TB']], box: ['מקליט', 'ספק כוח', 'עכבר'] },
  { sku: 'SN-N32', name: 'מקליט NVR ל-32 מצלמות', brand: 'Sentra', model: 'SN-N32-4H', cat: 'nvr-32', price: 2390, stock: 2, image: IMG('nvr'),
    attrs: { channels: '32', poe_ports: '0' }, compat: ['onvif', 'sata-hdd', 'res-8mp'],
    short: 'לאתרים גדולים, 4 מפרצי דיסק.', specs: [['ערוצים', '32'], ['מפרצי דיסק', '4 × SATA']], box: ['מקליט', 'ספק כוח', 'עכבר', 'אוזני ארון'] },

  // ── סוויצ'ים ─────────────────────────────────────────
  { sku: 'NX-SW4P', name: "סוויץ' PoE עם 4 יציאות + 2 Uplink", brand: 'Netrix', model: 'NX-SW4P-60', cat: 'switch-unmanaged', price: 189, stock: 30, image: IMG('switch'),
    attrs: { ports: '4', managed: 'לא מנוהל' }, compat: ['poe-af', 'cat6'], short: 'תקציב 60W, מצב הארכה עד 250 מטר.', specs: [['יציאות PoE', '4 × 100M'], ['Uplink', '2 × 1G'], ['תקציב הספק', '60W']], box: ["סוויץ'", 'ספק כוח'] },
  { sku: 'NX-SW8P', name: "סוויץ' PoE עם 8 יציאות + 2 Uplink", brand: 'Netrix', model: 'NX-SW8P-120', cat: 'switch-unmanaged', price: 329, stock: 20, image: IMG('switch'), featured: 1,
    attrs: { ports: '8', managed: 'לא מנוהל' }, compat: ['poe-af', 'cat6'], short: 'תקציב 120W.', specs: [['יציאות PoE', '8 × 100M'], ['Uplink', '2 × 1G'], ['תקציב הספק', '120W']], box: ["סוויץ'", 'ספק כוח'] },
  { sku: 'NX-SW16PM', name: "סוויץ' PoE מנוהל 16 יציאות גיגה", brand: 'Netrix', model: 'NX-SW16PM', cat: 'switch-managed', price: 1190, stock: 4, image: IMG('switch'),
    attrs: { ports: '16', managed: 'מנוהל' }, compat: ['poe-af', 'poe-at', 'cat6'], short: 'VLAN, ניטור PoE ואתחול מרחוק.', specs: [['יציאות PoE', '16 × 1G'], ['SFP', '2'], ['תקציב הספק', '250W']], box: ["סוויץ'", 'כבל חשמל', 'אוזני ארון'] },

  // ── אחסון ─────────────────────────────────────────
  { sku: 'SM-SV', name: 'דיסק קשיח ייעודי להקלטה 3.5"', brand: 'StoraMax', model: 'SM-SV', cat: 'hdd', type: 'variable', option_name: 'נפח', image: IMG('hdd'), featured: 1,
    attrs: { kind: 'דיסק קשיח' }, compat: ['sata-hdd'], short: 'מותאם לכתיבה רציפה 24/7.',
    specs: [['ממשק', 'SATA III'], ['מהירות', '5400 RPM'], ['עבודה', '24/7']], box: ['דיסק קשיח (ללא ברגים)'],
    variants: [['1TB', 'SM-SV-1T', 'SM-SV1000', 249, 35], ['2TB', 'SM-SV-2T', 'SM-SV2000', 329, 22], ['4TB', 'SM-SV-4T', 'SM-SV4000', 479, 9], ['6TB', 'SM-SV-6T', 'SM-SV6000', 699, 0], ['8TB', 'SM-SV-8T', 'SM-SV8000', 899, 3]] },
  { sku: 'SM-SD', name: 'כרטיס microSD להקלטה במצלמה', brand: 'StoraMax', model: 'SM-SD-HE', cat: 'microsd', type: 'variable', option_name: 'נפח', image: IMG('sd'),
    attrs: { kind: 'כרטיס זיכרון' }, compat: ['microsd'], short: 'High Endurance — לגיבוי מקומי במצלמה.', specs: [['סוג', 'microSDXC High Endurance']], box: ['כרטיס', 'מתאם SD'],
    variants: [['64GB', 'SM-SD-64', 'SM-SD64', 59, 50], ['128GB', 'SM-SD-128', 'SM-SD128', 89, 40], ['256GB', 'SM-SD-256', 'SM-SD256', 149, 12]] },

  // ── אינטרקום ─────────────────────────────────────────
  { sku: 'SN-IC-P', name: 'פנל כניסה IP עם מצלמה ולחצן', brand: 'Sentra', model: 'SN-IC-P1', cat: 'door-stations', price: 790, stock: 7, image: IMG('door'),
    attrs: { kind: 'פנל כניסה' }, compat: ['sip', 'poe-af', 'cat6'], short: 'פתיחת דלת מהנייד, מצלמה 2MP.', specs: [['מצלמה', '2MP'], ['הזנה', 'PoE / 12V'], ['תקן', 'IP65']], box: ['פנל', 'מסגרת התקנה', 'ברגים'] },
  { sku: 'SN-IC-M7', name: 'מסך אינטרקום פנימי 7 אינץ\'', brand: 'Sentra', model: 'SN-IC-M7', cat: 'indoor-monitors', type: 'variable', option_name: 'צבע', image: IMG('monitor'),
    attrs: { kind: 'מסך פנימי' }, compat: ['sip', 'poe-af', 'cat6'], short: 'מסך מגע עם תצוגת מצלמות.', specs: [['מסך', '7" מגע'], ['הזנה', 'PoE / 12V']], box: ['מסך', 'פלטת קיר'],
    variants: [['לבן', 'SN-IC-M7-W', 'SN-IC-M7W', 690, 6], ['שחור', 'SN-IC-M7-B', 'SN-IC-M7B', 690, 4]] },

  // ── כבלים ואביזרים ─────────────────────────────────────────
  { sku: 'KP-C6-OUT', name: 'כבל רשת CAT6 לחוץ (גליל)', brand: 'KabelPro', model: 'KP-C6-UTP-OUT', cat: 'network-cables', type: 'variable', option_name: 'אורך', image: IMG('cable'),
    attrs: { kind: 'כבל רשת' }, compat: ['cat6'], short: 'מעטה UV עמיד לשמש, מוליכי נחושת.', specs: [['קטגוריה', 'CAT6 UTP'], ['מוליך', 'נחושת 23AWG'], ['מעטה', 'PE עמיד UV']], box: ['גליל כבל'],
    variants: [['50 מטר', 'KP-C6-50', 'KP-C6-50', 119, 25], ['100 מטר', 'KP-C6-100', 'KP-C6-100', 199, 18], ['305 מטר', 'KP-C6-305', 'KP-C6-305', 489, 7]] },
  { sku: 'KP-PATCH', name: 'כבל רשת מוכן CAT6 עם מחברים', brand: 'KabelPro', model: 'KP-PATCH6', cat: 'network-cables', type: 'variable', option_name: 'אורך', image: IMG('cable'),
    attrs: { kind: 'כבל מוכן' }, compat: ['cat6'], short: 'מחובר ובדוק — שולפים ומחברים.', box: ['כבל'],
    variants: [['1 מטר', 'KP-PATCH-1', 'KP-P6-1', 9, 100], ['5 מטר', 'KP-PATCH-5', 'KP-P6-5', 19, 80], ['20 מטר', 'KP-PATCH-20', 'KP-P6-20', 49, 40]] },
  { sku: 'KP-RJ45', name: 'מחברי RJ45 CAT6 — 100 יחידות', brand: 'KabelPro', model: 'KP-RJ45-6', cat: 'connectors', price: 79, stock: 60, image: IMG('rj45'), attrs: { kind: 'מחברים' }, compat: ['cat6'], short: 'כולל מגני כבל.', box: ['100 מחברים', '100 מגנים'] },
  { sku: 'KP-JB1', name: 'קופסת חיבור עמידה למים למצלמה', brand: 'KabelPro', model: 'KP-JB1', cat: 'junction-boxes', price: 39, stock: 120, image: IMG('jbox'), attrs: { kind: 'קופסת חיבור' }, compat: ['cat6'], short: 'מסתירה את החיבורים מתחת למצלמה.', box: ['קופסה', 'ברגים'] },
  { sku: 'KP-WM1', name: 'זרוע קיר למצלמת כיפה', brand: 'KabelPro', model: 'KP-WM1', cat: 'junction-boxes', price: 59, stock: 45, image: IMG('mount'), attrs: { kind: 'מתקן' }, compat: [], complements: ['OP-D2', 'OP-D4', 'SN-D8'], short: 'התקנה על קיר במקום תקרה.', box: ['זרוע', 'ברגים'] },
];

// ערכות: components = [qty, sku|null, label, model]
const KITS = [
  { sku: 'KIT-4-2MP', name: 'ערכת 4 מצלמות 2MP לבית — בסיסית', brand: 'Optivo', model: 'OP-K4B', cat: 'kits-4', price: 1390, stock: 10, image: IMG('kit4'), featured: 1,
    attrs: { cams: '4', resolution: '2MP', includes_disk: 'לא', env: 'פנים' },
    kit: { cams: 4, env: ['indoor'], places: ['home', 'office'], includes: { disk: false, cables: false, switch: false },
      components: [[4, 'OP-D2', 'מצלמת כיפה 2MP', 'OP-D2-IR'], [1, 'OP-N4P', 'מקליט NVR 4 ערוצים PoE', 'OP-N4P']] },
    short: 'ערכה למי שכבר יש לו כבלים בבית. ללא דיסק.' },
  { sku: 'KIT-4-4MP', name: 'ערכת 4 מצלמות 4MP פנים/חוץ — כולל דיסק וכבלים', brand: 'Optivo', model: 'OP-K4', cat: 'kits-4', price: 2190, compare_price: 2490, stock: 8, image: IMG('kit4'), featured: 1,
    attrs: { cams: '4', resolution: '4MP', includes_disk: 'כן', env: 'פנים/חוץ' },
    kit: { cams: 4, env: ['indoor', 'outdoor'], places: ['home', 'business', 'office'], includes: { disk: true, cables: true, switch: false },
      components: [[2, 'OP-B4', 'מצלמת צינור 4MP עדשה 2.8 מ"מ', 'OP-B4-2.8'], [2, 'OP-D4', 'מצלמת כיפה 4MP עדשה 2.8 מ"מ', 'OP-D4-2.8'], [1, 'OP-N4P', 'מקליט NVR 4 ערוצים PoE', 'OP-N4P'], [1, 'SM-SV', 'דיסק קשיח 1TB', 'SM-SV1000'], [4, 'KP-PATCH', 'כבל רשת מוכן 20 מטר', 'KP-P6-20']] },
    short: 'הכול בקופסה אחת: מצלמות, מקליט, דיסק וכבלים מוכנים.' },
  { sku: 'KIT-8-4MP', name: 'ערכת 8 מצלמות 4MP לעסק — כולל דיסק 2TB', brand: 'Optivo', model: 'OP-K8', cat: 'kits-8', price: 3990, stock: 5, image: IMG('kit8'), featured: 1,
    attrs: { cams: '8', resolution: '4MP', includes_disk: 'כן', env: 'פנים/חוץ' },
    kit: { cams: 8, env: ['indoor', 'outdoor'], places: ['home', 'business', 'office', 'warehouse'], includes: { disk: true, cables: true, switch: false },
      components: [[4, 'OP-B4', 'מצלמת צינור 4MP עדשה 4 מ"מ', 'OP-B4-4.0'], [4, 'SN-T4C', 'מצלמת טורט 4MP צבע בלילה', 'SN-T4C'], [1, 'OP-N8P', 'מקליט NVR 8 ערוצים PoE', 'OP-N8P'], [1, 'SM-SV', 'דיסק קשיח 2TB', 'SM-SV2000'], [1, 'KP-C6-OUT', 'גליל כבל CAT6 חוץ 305 מטר', 'KP-C6-305'], [1, 'KP-RJ45', 'מחברי RJ45 (100 יח\')', 'KP-RJ45-6']] },
    short: 'כבל בגליל ומחברים — להתקנה מקצועית בכל אורך.' },
  { sku: 'KIT-8-4K', name: 'ערכת 8 מצלמות 4K — ללא כבלים', brand: 'Sentra', model: 'SN-K8-4K', cat: 'kits-8', price: 5490, stock: 0, image: IMG('kit8'),
    attrs: { cams: '8', resolution: '8MP (4K)', includes_disk: 'כן', env: 'פנים/חוץ' },
    kit: { cams: 8, env: ['indoor', 'outdoor'], places: ['business', 'warehouse', 'building'], includes: { disk: true, cables: false, switch: false },
      components: [[8, 'SN-T8', 'מצלמת טורט 8MP', 'SN-T8-4K'], [1, 'OP-N8P', 'מקליט NVR 8 ערוצים PoE', 'OP-N8P'], [1, 'SM-SV', 'דיסק קשיח 4TB', 'SM-SV4000']] },
    short: 'איכות 4K לזיהוי פנים ולוחיות רישוי.' },
  { sku: 'KIT-16-4MP', name: 'ערכת 16 מצלמות 4MP — כולל סוויצ\'ים, דיסק וכבלים', brand: 'Sentra', model: 'SN-K16', cat: 'kits-16', price: 8990, stock: 2, image: IMG('kit16'), featured: 1,
    attrs: { cams: '16', resolution: '4MP', includes_disk: 'כן', env: 'פנים/חוץ' },
    kit: { cams: 16, env: ['indoor', 'outdoor'], places: ['business', 'warehouse', 'building', 'office'], includes: { disk: true, cables: true, switch: true },
      components: [[8, 'OP-B4', 'מצלמת צינור 4MP', 'OP-B4-4.0'], [8, 'OP-D4', 'מצלמת כיפה 4MP', 'OP-D4-2.8'], [1, 'SN-N16', 'מקליט NVR 16 ערוצים', 'SN-N16-2H'], [2, 'NX-SW8P', "סוויץ' PoE 8 יציאות", 'NX-SW8P-120'], [1, 'SM-SV', 'דיסק קשיח 4TB', 'SM-SV4000'], [2, 'KP-C6-OUT', 'גליל כבל CAT6 חוץ 305 מטר', 'KP-C6-305'], [1, 'KP-RJ45', 'מחברי RJ45 (100 יח\')', 'KP-RJ45-6']] },
    short: 'לבניין, מחסן או עסק גדול.' },
  { sku: 'KIT-IC-1', name: 'ערכת אינטרקום IP לבית פרטי', brand: 'Sentra', model: 'SN-ICK1', cat: 'intercom-kits', price: 1390, stock: 5, image: IMG('door'),
    attrs: { kind: 'ערכת אינטרקום' }, compat: ['sip'],
    kit: { cams: 0, env: ['outdoor'], places: ['home'], includes: { disk: false, cables: false, switch: true },
      components: [[1, 'SN-IC-P', 'פנל כניסה IP', 'SN-IC-P1'], [1, 'SN-IC-M7', 'מסך פנימי 7" לבן', 'SN-IC-M7W'], [1, 'NX-SW4P', "סוויץ' PoE 4 יציאות", 'NX-SW4P-60']] },
    short: 'פנל, מסך וסוויץ\' PoE.' },
];

function slugify(sku) { return sku.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
const A = (n) => Math.round(n * 100);

function seed({ force = false } = {}) {
  const has = db.prepare('SELECT COUNT(*) c FROM products').get().c;
  if (has && !force) return false;
  tx(() => {
    if (force) {
      db.exec('DELETE FROM order_events; DELETE FROM order_items; DELETE FROM orders; DELETE FROM variants; DELETE FROM products; DELETE FROM categories;');
    }
    const insCat = db.prepare('INSERT INTO categories (slug, name, parent_id, sort, filters) VALUES (?, ?, ?, ?, ?)');
    const catId = {};
    CATEGORIES.forEach(([slug, name, parent, filters], i) => {
      const r = insCat.run(slug, name, parent ? catId[parent] : null, i, JSON.stringify(filters));
      catId[slug] = Number(r.lastInsertRowid);
    });
    const insP = db.prepare(`INSERT INTO products (slug, sku, name, brand, model, category_id, type, price, compare_price, stock, short, description, specs, box, warranty, delivery, image, featured, attrs, compat, complements, kit, option_name, sample)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`);
    const insV = db.prepare('INSERT INTO variants (product_id, sku, model, label, price, stock, sort) VALUES (?,?,?,?,?,?,?)');
    for (const p of [...PRODUCTS, ...KITS.map((k) => ({ ...k, type: 'kit' }))]) {
      const type = p.type || 'simple';
      const variants = p.variants || [];
      const price = type === 'variable' ? Math.min(...variants.map((v) => v[3])) : p.price;
      const stock = type === 'variable' ? 0 : p.stock;
      let kit = null;
      if (p.kit) kit = JSON.stringify({ ...p.kit, components: p.kit.components.map(([qty, sku, label, model]) => ({ qty, sku, label, model })) });
      const r = insP.run(slugify(p.sku), p.sku, p.name, p.brand || '', p.model || '', catId[p.cat], type, A(price), A(p.compare_price || 0), stock,
        p.short || '', p.description || '', JSON.stringify(p.specs || []), JSON.stringify(p.box || []),
        p.warranty ?? (type === 'kit' || /cameras|nvr/.test(p.cat) ? WARRANTY_CAM : ''), p.delivery ?? DELIVERY, p.image || '', p.featured || 0,
        JSON.stringify(p.attrs || {}), JSON.stringify(p.compat || []), JSON.stringify(p.complements || []), kit, p.option_name || '');
      const pid = Number(r.lastInsertRowid);
      variants.forEach(([label, sku, model, vp, vs], i) => insV.run(pid, sku, model, label, A(vp), vs, i));
    }
  });
  return true;
}

module.exports = { seed, slugify };

if (require.main === module) {
  seed({ force: process.argv.includes('--force') });
  console.log('נתוני הדוגמה נטענו.');
}
