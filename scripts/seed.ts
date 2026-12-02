import "./env";
import { Client } from "pg";
import { POLICY_DRAFTS } from "./policy-drafts";

/**
 * טעינת קטלוג הדגמה.
 * כל המחירים, הדגמים והמפרטים כאן הם להדגמה בלבד (is_demo = true) ודורשים החלפה או אישור לפני עלייה לאוויר.
 * שימוש: npm run db:seed            — טוען רק אם הקטלוג ריק
 *        npm run db:seed -- --reset — מוחק קטלוג, הזמנות ונתוני תאימות וטוען מחדש
 */

type V = { sku: string; name?: string; price: number; stock?: number; loc?: string; weight?: number; components?: [string, number][] };
type P = {
  slug: string;
  name: string;
  cat: string;
  kind?: "simple" | "kit";
  brand?: string;
  model?: string;
  short: string;
  description: string;
  includes: string[];
  specs: [string, string][];
  warranty: string;
  images: string[];
  variantLabel?: string;
  featured?: boolean;
  isCamera?: boolean;
  features?: string[];
  status?: "active" | "draft";
  variants: V[];
};

const BRAND = "MABAT Select (דגם הדגמה)";

const categories = [
  { slug: "cameras", name: "מצלמות אבטחה PoE", intent: "add_camera", description: "מצלמות IP בחיבור PoE — כבל אחד לחשמל ולתמונה.", sort: 1 },
  { slug: "nvr", name: "מקליטים NVR", intent: "full_system", description: "מקליטי רשת עם PoE מובנה לחיבור ישיר של המצלמות.", sort: 2 },
  { slug: "kits", name: "ערכות מוכנות", intent: "full_system", description: "ערכות שהרכבנו מראש — כל מה שצריך בקופסה אחת.", sort: 3 },
  { slug: "network", name: "מתגי PoE וכבלי רשת", intent: "accessories", description: "מתגים, כבלים מוכנים ומחברים.", sort: 4 },
  { slug: "install", name: "אביזרי התקנה", intent: "accessories", description: "קופסאות חיבורים, תושבות ואביזרים להתקנה נקייה.", sort: 5 },
  { slug: "storage", name: "דיסקים למקליטים", intent: "accessories", description: "דיסקים קשיחים ייעודיים להקלטה רציפה.", sort: 6 },
  { slug: "pest-proofing", name: "מניעת כניסת מזיקים", intent: "pest", description: "רשתות, אטמים ומלכודות מכניות — בלי חומרים.", sort: 7 },
  { slug: "pesticides", name: "תכשירי הדברה לקהל הרחב", intent: "pest", description: "קטגוריה מפוקחת — מוסתרת עד להשלמת פרטי רישום.", sort: 8, hidden: true, regulated: true },
];

const products: P[] = [
  {
    slug: "dome-camera-4mp-poe", name: "מצלמת כיפה 4MP PoE לפנים ולחוץ", cat: "cameras", brand: BRAND, model: "SM-DM4-DEMO",
    short: "מצלמת כיפה עמידה בוונדליזם, ראיית לילה 30 מ', מיקרופון מובנה.",
    description: "מצלמת כיפה בחיבור PoE המתאימה להתקנה בתקרה או בקיר, בכניסה לבית, בלובי או בחנות. תומכת בתקן ONVIF להתממשקות עם מרבית המקליטים. מומלץ לבדוק את טבלת התאימות למקליט שלכם לפני הרכישה.",
    includes: ["מצלמה", "תבנית קידוח", "ברגים ודיבלים", "אטם מחבר רשת", "מדריך התקנה בעברית"],
    specs: [["רזולוציה", "4MP (2560×1440)"], ["עדשה", "2.8 מ\"מ, זווית 103°"], ["ראיית לילה", "IR עד 30 מ'"], ["הזנה", "PoE (802.3af) / 12V"], ["עמידות", "IP67, IK10"], ["דחיסה", "H.265+/H.264"], ["פרוטוקול", "ONVIF Profile S/T"]],
    warranty: "אחריות יבואן לשנתיים (נתון הדגמה — לאימות מול היבואן)",
    images: ["/images/demo/dome.svg"], featured: true, isCamera: true, features: ["live_record", "motion", "analytics"],
    variants: [{ sku: "CAM-DM4", price: 34900, stock: 12, loc: "A-01-1", weight: 450 }],
  },
  {
    slug: "bullet-camera-4mp-poe", name: "מצלמת צינור 4MP PoE לחוץ", cat: "cameras", brand: BRAND, model: "SM-BL4-DEMO",
    short: "מצלמת צינור לחזיתות, חניות וחצרות. ראיית לילה עד 40 מ'.",
    description: "מצלמת צינור קומפקטית עם זרוע מתכווננת, מתאימה לקיר חיצוני ולחזית הבית. מומלצת עם קופסת חיבורים להסתרת המחבר מפני גשם.",
    includes: ["מצלמה", "ערכת ברגים", "אטם מחבר רשת", "מדריך התקנה"],
    specs: [["רזולוציה", "4MP"], ["עדשה", "4 מ\"מ, זווית 87°"], ["ראיית לילה", "IR עד 40 מ'"], ["הזנה", "PoE (802.3af)"], ["עמידות", "IP67"], ["פרוטוקול", "ONVIF Profile S/T"]],
    warranty: "אחריות יבואן לשנתיים (נתון הדגמה)",
    images: ["/images/demo/bullet.svg"], featured: true, isCamera: true, features: ["live_record", "motion", "analytics"],
    variants: [{ sku: "CAM-BL4", price: 32900, stock: 20, loc: "A-01-2", weight: 520 }],
  },
  {
    slug: "turret-camera-8mp-4k", name: "מצלמת Turret 8MP 4K עם צבע בלילה", cat: "cameras", brand: BRAND, model: "SM-TR8-DEMO",
    short: "תמונה חדה ב-4K ותמונה צבעונית בלילה בעזרת תאורה לבנה עדינה.",
    description: "מצלמת Turret ברזולוציית 4K עם חיישן רגיש לאור נמוך, להתקנה בקיר או בתקרה. מתאימה לזיהוי פנים ולוחיות רישוי במרחק קצר.",
    includes: ["מצלמה", "ערכת ברגים", "אטם מחבר רשת", "מדריך התקנה"],
    specs: [["רזולוציה", "8MP (3840×2160)"], ["עדשה", "2.8 מ\"מ"], ["ראיית לילה", "צבע עד 30 מ' / IR עד 30 מ'"], ["הזנה", "PoE (802.3af)"], ["עמידות", "IP67"], ["אנליטיקה", "חציית קו, כניסה לאזור, סינון אדם/רכב"]],
    warranty: "אחריות יבואן לשנתיים (נתון הדגמה)",
    images: ["/images/demo/turret.svg"], isCamera: true, features: ["live_record", "motion", "analytics"],
    variants: [{ sku: "CAM-TR8", price: 54900, stock: 6, loc: "A-01-3", weight: 600 }],
  },
  {
    slug: "ptz-camera-4mp-25x", name: "מצלמת PTZ 4MP זום אופטי 25x", cat: "cameras", brand: BRAND, model: "SM-PTZ425-DEMO",
    short: "סיבוב 360°, הטיה וזום אופטי לשטחים גדולים. מלאי מוגבל.",
    description: "מצלמה ממונעת לשליטה מרחוק — לחניונים, מחסנים וחצרות גדולות. דורשת מתג או מקליט עם PoE+ (802.3at). שליטת PTZ דרך המקליט תלויה בתאימות — בדקו בטבלה.",
    includes: ["מצלמה", "תושבת קיר", "ספק כוח 12V (גיבוי)", "מדריך התקנה"],
    specs: [["רזולוציה", "4MP"], ["זום", "אופטי 25x"], ["סיבוב/הטיה", "360° / 90°"], ["ראיית לילה", "IR עד 100 מ'"], ["הזנה", "PoE+ (802.3at)"], ["עמידות", "IP66"]],
    warranty: "אחריות יבואן לשנתיים (נתון הדגמה)",
    images: ["/images/demo/ptz.svg"], isCamera: true, features: ["live_record", "motion", "analytics", "ptz"],
    variants: [{ sku: "CAM-PTZ425", price: 189000, stock: 1, loc: "A-02-1", weight: 2600 }],
  },
  {
    slug: "nvr-4ch-poe", name: "מקליט NVR עם 4 ערוצי PoE", cat: "nvr", brand: BRAND, model: "SM-NVR4P-DEMO",
    short: "מקליט ל-4 מצלמות עם PoE מובנה, אפליקציה לצפייה מהנייד.",
    description: "מחברים את המצלמות ישירות לגב המקליט — בלי מתג ובלי ספקי כוח. ניתן לרכוש עם דיסק מותקן ומפורמט או בלי דיסק.",
    includes: ["מקליט", "ספק כוח", "עכבר", "כבל רשת 1 מ'", "מדריך התקנה בעברית"],
    specs: [["ערוצים", "4 (עד 8MP לערוץ)"], ["PoE", "4 פורטים, תקציב 50W"], ["דיסק", "תושבת SATA אחת, עד 10TB"], ["יציאות", "HDMI 4K, VGA"], ["גישה מרחוק", "אפליקציה ו-ONVIF"]],
    warranty: "אחריות יבואן לשנתיים (נתון הדגמה)",
    images: ["/images/demo/nvr.svg"], variantLabel: "נפח דיסק", featured: true,
    variants: [
      { sku: "NVR4P-0TB", name: "ללא דיסק", price: 59900, stock: 5, loc: "B-01-1", weight: 1200 },
      { sku: "NVR4P-1TB", name: "עם דיסק 1TB מותקן", price: 89900, stock: 3, loc: "B-01-2", weight: 1700 },
      { sku: "NVR4P-2TB", name: "עם דיסק 2TB מותקן", price: 104900, stock: 2, loc: "B-01-3", weight: 1700 },
    ],
  },
  {
    slug: "nvr-8ch-poe", name: "מקליט NVR עם 8 ערוצי PoE", cat: "nvr", brand: BRAND, model: "SM-NVR8P-DEMO",
    short: "מקליט ל-8 מצלמות, שני מפרצי דיסק, אנליטיקה חכמה.",
    description: "מקליט לבית גדול או לעסק קטן. תומך בחיפוש חכם לפי אדם/רכב במצלמות תואמות.",
    includes: ["מקליט", "ספק כוח", "עכבר", "מדריך התקנה"],
    specs: [["ערוצים", "8 (עד 8MP לערוץ)"], ["PoE", "8 פורטים, תקציב 96W"], ["דיסק", "2 מפרצי SATA, עד 10TB כל אחד"], ["יציאות", "HDMI 4K, VGA"]],
    warranty: "אחריות יבואן לשנתיים (נתון הדגמה)",
    images: ["/images/demo/nvr.svg"], variantLabel: "נפח דיסק",
    variants: [
      { sku: "NVR8P-0TB", name: "ללא דיסק", price: 89900, stock: 2, loc: "B-02-1", weight: 2100 },
      { sku: "NVR8P-2TB", name: "עם דיסק 2TB מותקן", price: 134900, stock: 1, loc: "B-02-2", weight: 2600 },
    ],
  },
  {
    slug: "poe-switch-4-2", name: "מתג PoE עם 4 פורטים + 2 Uplink", cat: "network", brand: BRAND, model: "SM-SW4P-DEMO",
    short: "להוספת מצלמות כשאין פורטים פנויים במקליט.",
    description: "מתג לא מנוהל עם 4 פורטי PoE ושני פורטי Uplink. מצב 'הארכה' מאפשר כבל עד 250 מ' במהירות מופחתת.",
    includes: ["מתג", "ספק כוח", "מדבקות סימון"],
    specs: [["פורטי PoE", "4 × 10/100"], ["Uplink", "2 × גיגה"], ["תקציב PoE", "60W"], ["תקן", "802.3af/at"]],
    warranty: "שנה (נתון הדגמה)",
    images: ["/images/demo/switch.svg"],
    variants: [{ sku: "SW-4P2U", price: 29900, stock: 10, loc: "C-01-1", weight: 500 }],
  },
  {
    slug: "poe-switch-8-2", name: "מתג PoE עם 8 פורטים + 2 Uplink", cat: "network", brand: BRAND, model: "SM-SW8P-DEMO",
    short: "מתג למערכות גדולות, תקציב PoE של 120W.",
    description: "מתג לא מנוהל עם 8 פורטי PoE, מתאים להרחבת מערכת קיימת או להפרדת מצלמות בין קומות.",
    includes: ["מתג", "ספק כוח פנימי", "כבל חשמל", "אוזני התקנה לארון"],
    specs: [["פורטי PoE", "8 × 10/100"], ["Uplink", "2 × גיגה"], ["תקציב PoE", "120W"], ["התקנה", "שולחנית / ארון 19\""]],
    warranty: "שנה (נתון הדגמה)",
    images: ["/images/demo/switch.svg"],
    variants: [{ sku: "SW-8P2U", price: 44900, stock: 4, loc: "C-01-2", weight: 1300 }],
  },
  {
    slug: "cat6-outdoor-cable", name: "כבל רשת CAT6 חיצוני עם מחברים", cat: "network", brand: BRAND, model: "SM-CAT6-OUT-DEMO",
    short: "כבל מוכן לחיבור מצלמה, עמיד UV — בחרו אורך.",
    description: "כבל CAT6 נחושת מלאה עם מעטפת חיצונית עמידה לשמש ומחברים מוכנים בשני הקצוות. מתאים להעברת PoE עד 100 מ'.",
    includes: ["כבל באורך שנבחר", "2 מחברי RJ45 מורכבים", "4 אזיקונים"],
    specs: [["סוג", "CAT6 U/UTP, נחושת מלאה 23AWG"], ["מעטפת", "PE חיצונית, עמידה ל-UV"], ["PoE", "נתמך עד 100 מ'"]],
    warranty: "שנה (נתון הדגמה)",
    images: ["/images/demo/cable.svg"], variantLabel: "אורך כבל",
    variants: [
      { sku: "CBL6-05", name: "5 מ'", price: 3900, stock: 30, loc: "C-02-1", weight: 250 },
      { sku: "CBL6-10", name: "10 מ'", price: 5900, stock: 25, loc: "C-02-2", weight: 450 },
      { sku: "CBL6-20", name: "20 מ'", price: 8900, stock: 18, loc: "C-02-3", weight: 850 },
      { sku: "CBL6-30", name: "30 מ'", price: 11900, stock: 0, loc: "C-02-4", weight: 1250 },
    ],
  },
  {
    slug: "junction-box-ip66", name: "קופסת חיבורים למצלמה IP66", cat: "install", brand: BRAND, model: "SM-JB1-DEMO",
    short: "מסתירה את מחבר הרשת ומגינה עליו מגשם — התקנה נקייה.",
    description: "קופסת חיבורים מאלומיניום המתאימה למצלמות כיפה, צינור ו-Turret מהקטלוג. מאפשרת השחלת כבל צדדית או אחורית.",
    includes: ["קופסה", "אטמים", "ברגים ודיבלים"],
    specs: [["חומר", "אלומיניום"], ["עמידות", "IP66"], ["מתאים ל", "SM-DM4, SM-BL4, SM-TR8"]],
    warranty: "שנה (נתון הדגמה)",
    images: ["/images/demo/junction.svg"],
    variants: [{ sku: "JB-IP66", price: 4900, stock: 40, loc: "D-01-1", weight: 300 }],
  },
  {
    slug: "surveillance-hdd", name: "דיסק קשיח ייעודי למקליטים", cat: "storage", brand: BRAND, model: "SM-HDD-DEMO",
    short: "דיסק להקלטה רציפה 24/7 — בחרו נפח.",
    description: "דיסק 3.5\" המיועד לעבודה רציפה במקליטים. כ-1TB מספיק לכ-7–10 ימי הקלטה רציפה של 4 מצלמות 4MP (הערכה, תלוי בהגדרות).",
    includes: ["דיסק קשיח", "ברגי התקנה"],
    specs: [["ממשק", "SATA 6Gb/s"], ["גודל", "3.5\""], ["עבודה", "24/7, עד 64 ערוצים"]],
    warranty: "3 שנים (נתון הדגמה)",
    images: ["/images/demo/hdd.svg"], variantLabel: "נפח דיסק",
    variants: [
      { sku: "HDD-1TB", name: "1TB", price: 29900, stock: 8, loc: "D-02-1", weight: 450 },
      { sku: "HDD-2TB", name: "2TB", price: 39900, stock: 6, loc: "D-02-2", weight: 450 },
      { sku: "HDD-4TB", name: "4TB", price: 59900, stock: 2, loc: "D-02-3", weight: 650 },
    ],
  },
  {
    slug: "vent-mesh-stainless", name: "רשת נירוסטה לפתחי אוורור", cat: "pest-proofing", brand: BRAND, model: "SM-MESH-DEMO",
    short: "חוסמת מכרסמים וחרקים בלי לחסום אוורור. בחרו מידה.",
    description: "רשת נירוסטה עם מסגרת להברגה או הדבקה על פתחי אוורור, ניקוז מזגנים וצנרת. עמידה לחלודה.",
    includes: ["רשת עם מסגרת", "4 ברגים ודיבלים"],
    specs: [["חומר", "נירוסטה 304"], ["צפיפות", "עין 2 מ\"מ"], ["התקנה", "הברגה / הדבקה"]],
    warranty: "שנה (נתון הדגמה)",
    images: ["/images/demo/mesh.svg"], variantLabel: "מידה",
    variants: [
      { sku: "MESH-10", name: "10×10 ס\"מ", price: 1900, stock: 50, loc: "E-01-1", weight: 80 },
      { sku: "MESH-15", name: "15×15 ס\"מ", price: 2400, stock: 40, loc: "E-01-2", weight: 120 },
      { sku: "MESH-20", name: "20×20 ס\"מ", price: 2900, stock: 3, loc: "E-01-3", weight: 160 },
    ],
  },
  {
    slug: "door-bottom-seal", name: "אטם תחתון לדלת עם מברשת", cat: "pest-proofing", brand: BRAND, model: "SM-SEAL-DEMO",
    short: "סוגר את המרווח שמתחת לדלת — נגד מזיקים, אבק ורוח.",
    description: "פס אלומיניום עם מברשת צפופה, להברגה לתחתית הדלת. ניתן לקיצור במסור.",
    includes: ["פס אטימה", "ברגים"],
    specs: [["חומר", "אלומיניום + מברשת ניילון"], ["גובה מברשת", "25 מ\"מ"], ["התאמה", "מרווח עד 20 מ\"מ"]],
    warranty: "שנה (נתון הדגמה)",
    images: ["/images/demo/seal.svg"], variantLabel: "אורך",
    variants: [
      { sku: "SEAL-090", name: "90 ס\"מ", price: 3900, stock: 15, loc: "E-02-1", weight: 300 },
      { sku: "SEAL-100", name: "100 ס\"מ", price: 4500, stock: 6, loc: "E-02-2", weight: 330 },
    ],
  },
  {
    slug: "mechanical-mouse-trap", name: "מלכודת מכנית לעכברים — זוג", cat: "pest-proofing", brand: BRAND, model: "SM-TRAP-DEMO",
    short: "מלכודת לשימוש חוזר, ללא רעלים. 2 יחידות.",
    description: "מלכודת קפיץ מפלסטיק קשיח עם הדרכה לשימוש בטוח. מומלץ להציב לאורך קירות ומחוץ להישג ידם של ילדים וחיות מחמד.",
    includes: ["2 מלכודות", "הוראות שימוש בטוח"],
    specs: [["חומר", "פלסטיק ABS + קפיץ פלדה"], ["שימוש", "חוזר"], ["רעלים", "ללא"]],
    warranty: "חצי שנה (נתון הדגמה)",
    images: ["/images/demo/trap.svg"],
    variants: [{ sku: "TRAP-M2", price: 3500, stock: 25, loc: "E-03-1", weight: 200 }],
  },
  {
    slug: "steel-wool-filler", name: "רשת פלדה למילוי חורים ומעברי צנרת", cat: "pest-proofing", brand: BRAND, model: "SM-FILL-DEMO",
    short: "ממלאים סביב צנרת ופתחים — מכרסמים לא מכרסמים פלדה.",
    description: "גליל רשת פלדה גמישה לחיתוך ולדחיסה לחורים, למעברי צנרת ולמרווחים סביב כבלים. מומלץ לאטום מעליה בסיליקון.",
    includes: ["גליל 1.5 מ'", "כפפות עבודה"],
    specs: [["חומר", "פלדה מגולוונת"], ["רוחב", "12 ס\"מ"], ["אורך", "1.5 מ'"]],
    warranty: "—",
    images: ["/images/demo/filler.svg"],
    variants: [{ sku: "FILL-150", price: 2900, stock: 20, loc: "E-03-2", weight: 250 }],
  },
  // ───── ערכות ─────
  {
    slug: "kit-add-one-camera", name: "ערכת הרחבה — מצלמה אחת למערכת קיימת", cat: "kits", kind: "kit", brand: BRAND, model: "KIT-ADD1-DEMO",
    short: "מצלמת כיפה 4MP + כבל מוכן + קופסת חיבורים. בחרו אורך כבל.",
    description: "הדרך הקלה להוסיף מצלמה למקליט קיים. לפני ההזמנה בדקו בבורר התאימות שהמצלמה נתמכת במקליט שלכם.",
    includes: ["מצלמת כיפה 4MP PoE", "כבל CAT6 חיצוני באורך שנבחר", "קופסת חיבורים IP66", "מדריך התקנה"],
    specs: [["מצלמה", "SM-DM4 (4MP)"], ["חיבור", "PoE — ישירות למקליט או למתג"]],
    warranty: "לפי אחריות כל רכיב (נתון הדגמה)",
    images: ["/images/demo/kit-add1.svg"], variantLabel: "אורך כבל", featured: true, isCamera: true, features: ["live_record", "motion", "analytics"],
    variants: [
      { sku: "KIT-ADD1-10", name: "כבל 10 מ'", price: 39900, loc: "", components: [["CAM-DM4", 1], ["CBL6-10", 1], ["JB-IP66", 1]] },
      { sku: "KIT-ADD1-20", name: "כבל 20 מ'", price: 42900, loc: "", components: [["CAM-DM4", 1], ["CBL6-20", 1], ["JB-IP66", 1]] },
      { sku: "KIT-ADD1-30", name: "כבל 30 מ'", price: 45900, loc: "", components: [["CAM-DM4", 1], ["CBL6-30", 1], ["JB-IP66", 1]] },
    ],
  },
  {
    slug: "kit-4-cameras-complete", name: "ערכת 4 מצלמות מלאה עם מקליט", cat: "kits", kind: "kit", brand: BRAND, model: "KIT-4CAM-DEMO",
    short: "מקליט PoE עם דיסק, 4 מצלמות צינור 4MP, 4 כבלים ו-4 קופסאות חיבורים.",
    description: "מערכת שלמה לבית או לעסק קטן — מחברים, מדליקים ורואים בנייד. כל הרכיבים נבדקו יחד (נתון הדגמה — לאימות לפני עלייה לאוויר).",
    includes: ["מקליט NVR 4 ערוצי PoE עם דיסק מותקן", "4 מצלמות צינור 4MP", "4 כבלי CAT6 חיצוניים 20 מ'", "4 קופסאות חיבורים IP66", "מדריך התקנה בעברית"],
    specs: [["מצלמות", "4 × SM-BL4 (4MP)"], ["מקליט", "SM-NVR4P"], ["כבלים", "4 × 20 מ'"]],
    warranty: "לפי אחריות כל רכיב (נתון הדגמה)",
    images: ["/images/demo/kit-4cam.svg"], variantLabel: "נפח דיסק", featured: true,
    variants: [
      { sku: "KIT-4CAM-1TB", name: "דיסק 1TB", price: 249000, components: [["NVR4P-1TB", 1], ["CAM-BL4", 4], ["CBL6-20", 4], ["JB-IP66", 4]] },
      { sku: "KIT-4CAM-2TB", name: "דיסק 2TB", price: 264000, components: [["NVR4P-2TB", 1], ["CAM-BL4", 4], ["CBL6-20", 4], ["JB-IP66", 4]] },
    ],
  },
  {
    slug: "kit-home-sealing", name: "ערכת אטימה לבית נגד מזיקים", cat: "kits", kind: "kit", brand: BRAND, model: "KIT-SEAL-DEMO",
    short: "4 רשתות אוורור, 2 אטמי דלת, רשת פלדה ומלכודות — בלי חומרים.",
    description: "ערכה לאיטום נקודות הכניסה הנפוצות של מכרסמים וחרקים: פתחי אוורור, מרווחים מתחת לדלתות ומעברי צנרת.",
    includes: ["4 רשתות נירוסטה 15×15 ס\"מ", "2 אטמי דלת 90 ס\"מ", "גליל רשת פלדה", "זוג מלכודות מכניות", "מדריך איתור נקודות כניסה"],
    specs: [["שימוש", "ללא חומרי הדברה"], ["מתאים ל", "דירה / בית פרטי"]],
    warranty: "לפי אחריות כל רכיב (נתון הדגמה)",
    images: ["/images/demo/kit-seal.svg"], featured: true,
    variants: [
      { sku: "KIT-SEAL-HOME", name: "", price: 19900, components: [["MESH-15", 4], ["SEAL-090", 2], ["FILL-150", 1], ["TRAP-M2", 1]] },
    ],
  },
  // ───── קטגוריה מפוקחת — טיוטה בלבד ─────
  {
    slug: "pesticide-placeholder", name: "תכשיר הדברה לקהל הרחב (מקום שמור)", cat: "pesticides", brand: "להשלמה", model: "להשלמה",
    short: "מקום שמור למוצר מפוקח. לא יפורסם עד להזנת כל פרטי הרישום.",
    description: "מוצר זה הוא תבנית בלבד. לפני פרסום יש להזין מספר רישום, תוקף, תווית מאושרת, אישור התאמה לקהל הרחב ולוודא את דרישות האחסון והמשלוח.",
    includes: [], specs: [], warranty: "—", images: ["/images/demo/regulated.svg"], status: "draft",
    variants: [{ sku: "PEST-PLACEHOLDER", price: 4900, stock: 0, loc: "F-LOCKED" }],
  },
];

// ───── מקליטים לבורר התאימות (שמות דגמים לבחירה; תוצאות הבדיקה כאן הן להדגמה בלבד) ─────
const nvrBrands: { name: string; priority: number; models: string[] }[] = [
  { name: "Hikvision", priority: 1, models: ["DS-7604NI-K1/4P", "DS-7608NXI-K2/8P", "DS-7616NI-Q2/16P"] },
  { name: "Dahua", priority: 2, models: ["NVR4104HS-P-4KS2", "NVR4208-8P-4KS2"] },
  { name: "VICOM", priority: 3, models: ["VICOM NVR 4CH (דגם להשלמה)", "VICOM NVR 8CH (דגם להשלמה)"] },
  { name: "Uniview", priority: 10, models: ["NVR301-04LS3-P4"] },
  { name: "אחר", priority: 99, models: ["מקליט ONVIF כללי"] },
];

// [product slug, brand, model, feature, status, note]
const compatDemo: [string, string, string, string, "compatible" | "partial" | "incompatible", string][] = [
  ["dome-camera-4mp-poe", "Hikvision", "DS-7604NI-K1/4P", "live_record", "compatible", ""],
  ["dome-camera-4mp-poe", "Hikvision", "DS-7604NI-K1/4P", "motion", "compatible", ""],
  ["dome-camera-4mp-poe", "Hikvision", "DS-7604NI-K1/4P", "analytics", "partial", "חציית קו עובדת; סינון אדם/רכב אינו מועבר למקליט"],
  ["dome-camera-4mp-poe", "Dahua", "NVR4104HS-P-4KS2", "live_record", "compatible", ""],
  ["dome-camera-4mp-poe", "Dahua", "NVR4104HS-P-4KS2", "motion", "partial", "נדרש להגדיר זיהוי תנועה במצלמה עצמה"],
  ["dome-camera-4mp-poe", "Dahua", "NVR4104HS-P-4KS2", "analytics", "incompatible", ""],
  ["dome-camera-4mp-poe", "VICOM", "VICOM NVR 4CH (דגם להשלמה)", "live_record", "compatible", ""],
  ["bullet-camera-4mp-poe", "Hikvision", "DS-7604NI-K1/4P", "live_record", "compatible", ""],
  ["bullet-camera-4mp-poe", "Hikvision", "DS-7604NI-K1/4P", "motion", "compatible", ""],
  ["bullet-camera-4mp-poe", "Hikvision", "DS-7608NXI-K2/8P", "live_record", "compatible", ""],
  ["bullet-camera-4mp-poe", "Dahua", "NVR4208-8P-4KS2", "live_record", "compatible", ""],
  ["bullet-camera-4mp-poe", "Dahua", "NVR4208-8P-4KS2", "motion", "compatible", ""],
  ["ptz-camera-4mp-25x", "Hikvision", "DS-7608NXI-K2/8P", "live_record", "compatible", ""],
  ["ptz-camera-4mp-25x", "Hikvision", "DS-7608NXI-K2/8P", "ptz", "partial", "סיבוב וזום עובדים; נקודות קבועות (presets) אינן נשמרות"],
  ["ptz-camera-4mp-25x", "Dahua", "NVR4104HS-P-4KS2", "live_record", "incompatible", "תקציב PoE של המקליט אינו מספיק — נדרש מזרק PoE+"],
  ["kit-add-one-camera", "Hikvision", "DS-7604NI-K1/4P", "live_record", "compatible", ""],
  ["kit-add-one-camera", "Hikvision", "DS-7604NI-K1/4P", "motion", "compatible", ""],
];

async function main() {
  const reset = process.argv.includes("--reset");
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    const { rows } = await c.query("SELECT count(*)::int AS n FROM products");
    if (rows[0].n > 0 && !reset) {
      console.log("הקטלוג כבר מכיל מוצרים. להרצה מחדש: npm run db:seed -- --reset");
      return;
    }
    await c.query("BEGIN");
    if (reset) {
      await c.query(`TRUNCATE email_log, refunds, payment_events, order_events, stock_movements, stock_reservations,
        order_items, orders, service_requests, compat_inquiries, compat_results, nvr_models, nvr_brands,
        kit_components, variants, products, categories, content_pages, app_settings RESTART IDENTITY CASCADE`);
      await c.query("ALTER SEQUENCE order_number_seq RESTART WITH 10001");
    }
    const catId = new Map<string, number>();
    for (const cat of categories) {
      const r = await c.query(
        `INSERT INTO categories(slug,name,description,intent,hidden,regulated,sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [cat.slug, cat.name, cat.description, cat.intent, cat.hidden ?? false, cat.regulated ?? false, cat.sort],
      );
      catId.set(cat.slug, r.rows[0].id);
    }
    const skuId = new Map<string, number>();
    const productId = new Map<string, number>();
    let sort = 0;
    for (const p of products) {
      const r = await c.query(
        `INSERT INTO products(slug,name,category_id,kind,brand,model,short_description,description,includes,specs,warranty,images,
           variant_label,status,is_demo,featured,is_camera,compat_features,sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,true,$15,$16,$17,$18) RETURNING id`,
        [p.slug, p.name, catId.get(p.cat), p.kind ?? "simple", p.brand ?? null, p.model ?? null, p.short, p.description,
          p.includes, JSON.stringify(p.specs.map(([label, value]) => ({ label, value }))), p.warranty, p.images,
          p.variantLabel ?? null, p.status ?? "active", p.featured ?? false, p.isCamera ?? false, p.features ?? [], sort++],
      );
      const pid = r.rows[0].id as number;
      productId.set(p.slug, pid);
      let vs = 0;
      for (const v of p.variants) {
        const vr = await c.query(
          `INSERT INTO variants(product_id,sku,name,price_agorot,stock,shelf_location,weight_grams,sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [pid, v.sku, v.name ?? "", v.price, v.stock ?? 0, v.loc ?? "", v.weight ?? 0, vs++],
        );
        skuId.set(v.sku, vr.rows[0].id);
      }
    }
    for (const p of products) {
      for (const v of p.variants) {
        for (const [sku, qty] of v.components ?? []) {
          const comp = skuId.get(sku);
          if (!comp) throw new Error(`רכיב לא נמצא: ${sku}`);
          await c.query(`INSERT INTO kit_components(kit_variant_id,component_variant_id,qty) VALUES ($1,$2,$3)`, [skuId.get(v.sku), comp, qty]);
        }
      }
    }
    const modelId = new Map<string, number>();
    for (const b of nvrBrands) {
      const br = await c.query(`INSERT INTO nvr_brands(name,priority) VALUES ($1,$2) RETURNING id`, [b.name, b.priority]);
      for (const m of b.models) {
        const mr = await c.query(`INSERT INTO nvr_models(brand_id,model) VALUES ($1,$2) RETURNING id`, [br.rows[0].id, m]);
        modelId.set(`${b.name}|${m}`, mr.rows[0].id);
      }
    }
    for (const [slug, brand, model, feature, status, note] of compatDemo) {
      await c.query(
        `INSERT INTO compat_results(product_id,nvr_model_id,feature,status,notes,tested_at,is_demo) VALUES ($1,$2,$3,$4,$5,current_date,true)`,
        [productId.get(slug), modelId.get(`${brand}|${model}`), feature, status, note],
      );
    }
    for (const p of POLICY_DRAFTS) {
      await c.query(
        `INSERT INTO content_pages(slug,title,body,needs_review) VALUES ($1,$2,$3,true) ON CONFLICT (slug) DO NOTHING`,
        [p.slug, p.title, p.body],
      );
    }
    await c.query("COMMIT");
    console.log(`✓ נטענו ${categories.length} קטגוריות, ${products.length} פריטי קטלוג (15 מוצרים, 3 ערכות ומקום שמור למוצר מפוקח), ${compatDemo.length} תוצאות תאימות להדגמה ו-${POLICY_DRAFTS.length} טיוטות מדיניות.`);
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    await c.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
