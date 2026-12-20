// Central place for timing, script text and media slots.
// Edit this file to change wording, timing or clip file names.

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const DURATION_SEC = 40;

export const BRAND = {
  name: 'יצחק פרוייקטים',
  tagline: 'מערכות אבטחה ומצלמות',
  services: 'התקנה מקצועית | שירות | פתרונות חכמים',
  cta: 'צרו קשר עוד היום!',
  office: '02-6420555',
  mobile: '050-2778832',
  gold: '#D4AF37',
  goldLight: '#F3D77A',
  blue: '#2F8CFF',
};

export const sec = (s: number) => Math.round(s * FPS);

// Scene windows (seconds). TRANSITION = overlap used for cross-fades.
export const TRANSITION = 0.5;
export const SCENES = {
  opening: {from: 0, to: 5},
  install: {from: 5, to: 10},
  presenter: {from: 10, to: 20},
  phone: {from: 20, to: 28},
  tech: {from: 28, to: 35},
  outro: {from: 35, to: 40},
} as const;

// Voice-over / subtitle lines. Timing is for subtitles; the recorded
// voiceover file (public/audio/voiceover.wav) should follow the same timing.
export const SUBTITLES: {from: number; to: number; text: string}[] = [
  {from: 0.6, to: 4.6, text: 'כשמדובר בביטחון שלכם, לא מתפשרים.'},
  {from: 5.4, to: 9.6, text: 'מערכות אבטחה מתקדמות, בהתאמה אישית לבית ולעסק.'},
  {from: 10.6, to: 14.6, text: 'באמצעות המערכות שלנו תוכלו לראות מה קורה בבית ובעסק בזמן אמת,'},
  {from: 14.6, to: 19.4, text: 'לצפות בהקלטות ולקבל התראות חכמות.'},
  {from: 20.6, to: 27.4, text: 'מכל מקום, בכל שעה, ישירות מהסמארטפון שלכם.'},
  {from: 28.6, to: 34.6, text: 'איכות תמונה גבוהה, טכנולוגיה חכמה ושקט נפשי מסביב לשעון.'},
  {from: 35.8, to: 39.6, text: 'יצחק פרוייקטים – הביטחון שלכם, המקצועיות שלנו.'},
];

// Live-feed slots shown inside the NVR (computer) and phone app.
// Put real CCTV-style clips at public/footage/feeds/<file>.
export const FEEDS = [
  {file: 'footage/feeds/parking.mp4', label: 'חניה', cam: 'CAM 01'},
  {file: 'footage/feeds/gate.mp4', label: 'שער כניסה', cam: 'CAM 02'},
  {file: 'footage/feeds/yard.mp4', label: 'חצר', cam: 'CAM 03'},
  {file: 'footage/feeds/storage.mp4', label: 'מחסן', cam: 'CAM 04'},
  {file: 'footage/feeds/office.mp4', label: 'משרד', cam: 'CAM 05'},
  {file: 'footage/feeds/perimeter-north.mp4', label: 'היקף צפוני', cam: 'CAM 06'},
  {file: 'footage/feeds/perimeter-south.mp4', label: 'היקף דרומי', cam: 'CAM 07'},
  {file: 'footage/feeds/entrance.mp4', label: 'כניסה ראשית', cam: 'CAM 08'},
  {file: 'footage/feeds/street.mp4', label: 'רחוב', cam: 'CAM 09'},
];

// Full-frame shots. "need" describes exactly what the clip must show.
export const SHOTS = {
  houseWide: {file: 'footage/s1-house-wide.mp4', need: 'צילום רחב של בית פרטי מודרני עם מצלמות בחזית ובכניסה'},
  lensCloseup: {file: 'footage/s1-lens-closeup.mp4', need: 'תקריב עדשת מצלמת אבטחה'},
  installCamera: {file: 'footage/s2-install-camera.mp4', need: 'טכנאי בחולצה שחורה עם לוגו מתקין מצלמה על קיר'},
  installCable: {file: 'footage/s2-install-cable.mp4', need: 'אותו טכנאי מחבר כבל רשת (RJ45)'},
  installNvr: {file: 'footage/s2-install-nvr.mp4', need: 'אותו טכנאי מגדיר מכשיר NVR'},
  presenter: {file: 'footage/s3-presenter.mp4', need: 'איש מקצוע מול מחשב, מדבר למצלמה ומצביע על המסך (סנכרון שפתיים)'},
  phoneHand: {file: 'footage/s4-phone-hand.mp4', need: 'יד מחזיקה אייפון עם מסך ירוק (Green Screen) להחלפת תצוגה'},
  tech4k: {file: 'footage/s5-4k.mp4', need: 'מצלמת אבטחה – תקריב איכותי'},
  techPtz: {file: 'footage/s5-ptz.mp4', need: 'מצלמת PTZ מסתובבת'},
  techNight: {file: 'footage/s5-night-color.mp4', need: 'צילום ראיית לילה צבעונית'},
  techAi: {file: 'footage/s5-ai-detect.mp4', need: 'צילום מצלמה של אנשים ורכבים (לזיהוי חכם)'},
  techNvr: {file: 'footage/s5-nvr-rack.mp4', need: 'מערכת הקלטה NVR מקצועית'},
  techAlert: {file: 'footage/s5-alert.mp4', need: 'צילום לקוח מקבל התראה בטלפון'},
} as const;

export const AUDIO = {
  voiceover: 'audio/voiceover.wav',
  music: 'audio/music.mp3',
};
