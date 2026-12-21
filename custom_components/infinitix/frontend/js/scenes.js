// INFINITIX Gallery (prototype): original, procedurally drawn architectural illustrations.
// Not photographs and not third-party assets - no licence needed. Licensed photos can be added to the same gallery later.
export const STYLES = {
  modern:  { he: "מודרני",      sky: ["#bcd9e6", "#e9f4f8"], wall: "#e6ecef", wall2: "#d5dee3", floor: "#aeb9bf", furn: "#2f4157", furn2: "#52677f", accent: "#00caec", glow: "#fff1c2", ink: "#0f172b" },
  luxury:  { he: "יוקרתי",      sky: ["#2b2a33", "#4a4553"], wall: "#2a2521", wall2: "#1d1916", floor: "#14100d", furn: "#b99a5b", furn2: "#e3cd97", accent: "#e8cf94", glow: "#ffd98a", ink: "#0e0b09" },
  minimal: { he: "מינימלי",     sky: ["#dfe7ea", "#f5f8f9"], wall: "#f4f4f2", wall2: "#e6e6e2", floor: "#d6d6d1", furn: "#8c9399", furn2: "#b7bdc2", accent: "#00caec", glow: "#ffffff", ink: "#20262b" },
  warm:    { he: "חם",           sky: ["#f6c58f", "#fbe6c8"], wall: "#f0d6bb", wall2: "#e2bf9d", floor: "#b7855d", furn: "#7b4a2d", furn2: "#a8683f", accent: "#ef9b4c", glow: "#ffd9a0", ink: "#3a2416" },
  dark:    { he: "כהה",          sky: ["#0b1830", "#1c3350"], wall: "#111d2e", wall2: "#0b141f", floor: "#070c14", furn: "#2b3f5c", furn2: "#3d5679", accent: "#00caec", glow: "#7fe9ff", ink: "#020618" },
  scandi:  { he: "סקנדינבי",    sky: ["#cfe3e6", "#f1f7f7"], wall: "#f2f5f5", wall2: "#e1e9e9", floor: "#d8c4a2", furn: "#9db3b8", furn2: "#c7d6d9", accent: "#6fb3a0", glow: "#fff7de", ink: "#2c3a3d" },
};
export const KINDS = {
  living: "סלון", bedroom: "חדר שינה", kitchen: "מטבח", bath: "חדר רחצה", office: "חדר עבודה", dining: "חדר אוכל",
  balcony: "מרפסת", garden: "גינה", pool: "בריכה", cinema: "חדר קולנוע", entrance: "כניסה", facade: "חזית הבית",
};
/** INFINITIX catalog photos: each has an "off" and an "on" picture (a light card shows the one that matches its state). */
export const PRESETS = ["island", "spots", "outdoor", "stairs", "track", "pergola", "balcony", "fan", "tv", "lamp", "suite", "laundry", "shabbat", "parking", "garden", "cabinet", "ledstrip", "bathroom", "toilet"];
const NO_ON = new Set();   // ids that only have an "off" picture: the card shows it in both states (none at the moment)
const PRESET_NAME = { he: { island: "אי מטבח", spots: "ספוטים", outdoor: "קיר חיצוני", stairs: "מדרגות", track: "פס מגנטי", pergola: "פרגולה", balcony: "מרפסת", fan: "מאוורר תקרה", tv: "טלוויזיה", lamp: "מנורת לילה", suite: "חדר שינה הורים", laundry: "חדר כביסה", shabbat: "שבת (נרות וחלה)", parking: "חניה מקורה", garden: "שביל גינה", cabinet: "ויטרינה", ledstrip: "פס לד", bathroom: "מקלחת (מראה)", toilet: "שירותי אורחים" },
  en: { island: "Kitchen island", spots: "Spotlights", outdoor: "Outdoor wall light", stairs: "Stairs", track: "Magnetic track", pergola: "Pergola", balcony: "Balcony", fan: "Ceiling fan", tv: "TV", lamp: "Bedside lamp", suite: "Primary bedroom", laundry: "Laundry room", shabbat: "Shabbat candles and challah", parking: "Covered parking", garden: "Garden path", cabinet: "Display cabinet", ledstrip: "LED strip", bathroom: "Bathroom mirror", toilet: "Guest toilet" },
  ru: { island: "Кухонный остров", spots: "Споты", outdoor: "Уличный светильник", stairs: "Лестница", track: "Магнитный трек", pergola: "Пергола", balcony: "Балкон", fan: "Потолочный вентилятор", tv: "Телевизор", lamp: "Прикроватная лампа", suite: "Главная спальня", laundry: "Прачечная" , shabbat: "Шаббат (свечи и хала)", parking: "Крытая парковка", garden: "Садовая дорожка", cabinet: "Витрина", ledstrip: "Светодиодная лента", bathroom: "Ванная (зеркало)", toilet: "Гостевой туалет" } };
export const presetName = (id, lang) => (PRESET_NAME[lang] || PRESET_NAME.he)[id] || id;
export const presetUrl = (id, on) => new URL(`../brand/catalog/${PRESETS.includes(id) ? id : "island"}_${on && !NO_ON.has(id) ? "on" : "off"}.jpg`, import.meta.url).href;
let _sid = 0;
export function scene(kind, style = "modern", opts = {}) {
  if (kind === "preset") return `<img class="scene-photo" src="${presetUrl(style, opts.on !== false)}" alt="" decoding="async" draggable="false">`;
  const s = STYLES[style] || STYLES.modern, id = "s" + (++_sid), night = style === "dark" || style === "luxury";
  const r = (x, y, w, h, f, rx = 0, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${extra}/>`;
  const win = (x, y, w, h) => r(x, y, w, h, `url(#${id}k)`, 2) + `<path d="M${x + w / 2} ${y}V${y + h}M${x} ${y + h / 2}H${x + w}" stroke="${s.wall2}" stroke-width="3"/>` + r(x, y, w, h, "none", 2, `stroke="${s.wall2}" stroke-width="4"`);
  const glow = (x, y, rx, ry, o = .5) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${id}g)" opacity="${o}"/>`;
  let b = "";
  const room = (floorY = 168) => r(0, 0, 400, floorY, s.wall) + r(0, floorY, 400, 260 - floorY, s.floor) + r(0, floorY - 4, 400, 5, s.wall2);
  switch (kind) {
    case "living":
      b = room() + win(40, 32, 120, 92) + glow(100, 170, 120, 24, .25) + r(0, 150, 400, 4, s.wall2, 0, 'opacity=".4"')
        + `<ellipse cx="230" cy="214" rx="150" ry="22" fill="${s.furn2}" opacity=".28"/>`
        + r(170, 140, 190, 54, s.furn, 14) + r(160, 160, 30, 44, s.furn, 10) + r(340, 160, 30, 44, s.furn, 10) + r(184, 148, 70, 26, s.furn2, 8, 'opacity=".55"') + r(266, 148, 70, 26, s.furn2, 8, 'opacity=".55"')
        + r(210, 206, 110, 12, s.ink, 6, 'opacity=".78"') + r(222, 218, 6, 14, s.ink) + r(302, 218, 6, 14, s.ink)
        + r(372, 70, 3, 130, s.ink, 0, 'opacity=".7"') + `<path d="M355 70h38l-8 26h-22z" fill="${s.glow}" opacity=".95"/>` + glow(374, 86, 46, 40, night ? .75 : .4)
        + r(210, 56, 120, 70, s.wall2, 3) + r(220, 66, 100, 50, s.accent, 2, 'opacity=".22"') + `<path d="M222 108l26-26 22 18 20-30 28 38z" fill="${s.furn}" opacity=".55"/>`;
      break;
    case "bedroom":
      b = room(172) + win(300, 36, 70, 86) + glow(120, 150, 130, 40, night ? .45 : .22)
        + r(70, 104, 190, 66, s.furn, 8) + r(60, 150, 210, 46, s.furn2, 12) + r(60, 170, 210, 30, s.furn, 8, 'opacity=".9"')
        + r(80, 132, 56, 24, s.wall, 10, 'opacity=".9"') + r(146, 132, 56, 24, s.wall, 10, 'opacity=".9"') + r(70, 168, 190, 8, s.accent, 0, 'opacity=".5"')
        + r(26, 140, 28, 50, s.furn, 3) + r(276, 140, 28, 50, s.furn, 3) + glow(40, 134, 30, 22, .8) + glow(290, 134, 30, 22, .8)
        + `<path d="M104 36v34M222 36v34" stroke="${s.ink}" stroke-width="2" opacity=".6"/><circle cx="104" cy="76" r="9" fill="${s.glow}"/><circle cx="222" cy="76" r="9" fill="${s.glow}"/>` + glow(104, 78, 36, 30, .55) + glow(222, 78, 36, 30, .55);
      break;
    case "kitchen":
      b = room(176) + r(20, 26, 130, 54, s.furn, 4) + r(160, 26, 130, 54, s.furn, 4) + r(300, 26, 82, 54, s.furn, 4) + r(20, 80, 362, 4, s.wall2) + win(200, 100, 96, 56)
        + r(20, 150, 362, 36, s.furn2, 3) + r(20, 148, 362, 5, s.wall, 0, 'opacity=".9"')
        + r(86, 188, 230, 46, s.furn, 6) + r(80, 180, 242, 10, s.wall, 3) + [110, 200, 290].map((x) => `<circle cx="${x}" cy="248" r="0"/>` + r(x - 10, 206, 20, 6, s.ink, 3) + r(x - 2, 212, 4, 28, s.ink)).join("")
        + [130, 200, 270].map((x) => `<path d="M${x} 26v-14" stroke="${s.ink}" opacity=".6" stroke-width="2"/><path d="M${x - 14} 12h28l-6 16h-16z" fill="${s.glow}"/>` + glow(x, 40, 24, 22, .6)).join("");
      break;
    case "bath":
      b = room(180) + r(0, 0, 400, 180, s.wall2, 0, 'opacity=".5"') + `<ellipse cx="130" cy="196" rx="102" ry="28" fill="${s.wall}"/><path d="M28 176h204c0 38-22 52-102 52S28 214 28 176z" fill="${s.wall}" stroke="${s.furn2}" stroke-width="3"/><rect x="100" y="150" width="14" height="30" fill="${s.furn2}"/><path d="M107 150h30" stroke="${s.furn2}" stroke-width="4"/>`
        + r(270, 120, 108, 60, s.furn, 6) + r(262, 112, 124, 12, s.wall, 5) + `<circle cx="324" cy="78" r="44" fill="${s.sky[1]}" stroke="${s.furn2}" stroke-width="6"/>` + glow(324, 78, 70, 60, .35);
      break;
    case "office":
      b = room() + win(268, 34, 108, 86) + r(30, 40, 150, 12, s.furn, 2) + r(30, 74, 150, 12, s.furn, 2) + [40, 62, 120, 150].map((x, i) => r(x, 52 - (i % 2) * 6, 14, 22 + (i % 2) * 6, [s.accent, s.furn2, s.ink, s.furn2][i], 2)).join("")
        + r(60, 140, 230, 12, s.furn, 3) + r(76, 152, 8, 58, s.furn) + r(266, 152, 8, 58, s.furn)
        + r(120, 96, 100, 44, s.ink, 4) + r(124, 100, 92, 36, s.accent, 2, 'opacity=".85"') + r(165, 140, 10, 6, s.ink) + glow(170, 118, 100, 50, .2)
        + r(244, 114, 24, 26, s.furn2, 4) + `<path d="M206 176a44 44 0 0 1 88 0" fill="${s.furn2}"/><rect x="236" y="176" width="28" height="34" fill="${s.ink}" opacity=".7"/>`;
      break;
    case "dining":
      b = room(176) + win(30, 40, 90, 84) + win(280, 40, 90, 84)
        + `<path d="M200 0v44" stroke="${s.ink}" stroke-width="2" opacity=".7"/><ellipse cx="200" cy="52" rx="64" ry="10" fill="${s.furn2}"/><ellipse cx="200" cy="48" rx="46" ry="7" fill="${s.glow}"/>` + glow(200, 100, 110, 80, night ? .6 : .3)
        + r(98, 146, 204, 12, s.furn, 6) + r(112, 158, 8, 54, s.furn) + r(280, 158, 8, 54, s.furn) + r(150, 138, 18, 8, s.accent, 4) + r(232, 138, 18, 8, s.accent, 4)
        + [80, 126, 252, 298].map((x) => r(x, 150, 22, 18, s.furn2, 6) + r(x + 2, 168, 4, 38, s.furn) + r(x + 16, 168, 4, 38, s.furn)).join("");
      break;
    case "balcony":
      b = r(0, 0, 400, 260, `url(#${id}k)`) + (night ? [...Array(26)].map((_, i) => `<circle cx="${(i * 53) % 400}" cy="${(i * 37) % 80 + 6}" r="1.2" fill="#fff" opacity=".8"/>`).join("") : "")
        + [[10, 90, 46], [60, 70, 40], [106, 100, 50], [160, 62, 44], [208, 88, 38], [250, 74, 56], [310, 96, 42], [356, 80, 44]].map(([x, y, w]) => r(x, y + 40, w, 140, s.wall2, 2) + [0, 1, 2, 3].map((k) => `<rect x="${x + 6 + (k % 2) * (w / 2 - 4)}" y="${y + 54 + Math.floor(k / 2) * 24}" width="8" height="10" fill="${night ? s.glow : s.sky[1]}" opacity="${night ? .85 : .6}"/>`).join("")).join("")
        + r(0, 178, 400, 82, s.floor) + r(0, 150, 400, 6, s.furn) + [...Array(14)].map((_, i) => r(10 + i * 29, 156, 4, 24, s.furn)).join("") + r(0, 176, 400, 5, s.furn)
        + `<circle cx="64" cy="206" r="22" fill="${s.accent}" opacity=".7"/><rect x="54" y="214" width="20" height="26" rx="4" fill="${s.furn2}"/>` + r(240, 196, 96, 10, s.furn, 5) + r(250, 206, 6, 30, s.furn) + r(320, 206, 6, 30, s.furn) + glow(290, 190, 90, 30, night ? .5 : .15);
      break;
    case "garden":
      b = r(0, 0, 400, 260, `url(#${id}k)`) + `<circle cx="318" cy="56" r="${night ? 20 : 26}" fill="${night ? "#e9f1ff" : s.glow}" opacity=".95"/>` + glow(318, 56, 70, 70, .5)
        + `<path d="M0 150q100-32 200-6t200-10v126H0z" fill="${s.furn2}" opacity=".5"/><path d="M0 176q120-30 230-4t170-8v96H0z" fill="${s.furn}" opacity=".85"/><path d="M110 260c34-40 60-62 130-84" stroke="${s.wall}" stroke-width="22" fill="none" opacity=".8" stroke-linecap="round"/>`
        + [[60, 130, 34], [124, 120, 26], [318, 120, 40], [370, 146, 24]].map(([x, y, rr]) => r(x - 3, y, 6, 52, s.ink, 2, 'opacity=".7"') + `<circle cx="${x}" cy="${y - 6}" r="${rr}" fill="${s.furn}"/><circle cx="${x - rr / 3}" cy="${y - rr / 2}" r="${rr / 1.6}" fill="${s.furn2}" opacity=".7"/>`).join("");
      break;
    case "pool":
      b = r(0, 0, 400, 260, `url(#${id}k)`) + r(0, 104, 400, 156, s.wall2) + `<path d="M24 134h352l24 126H0z" fill="${night ? "#0a3a55" : "#4cc9e8"}"/>` + `<path d="M24 134h352l24 126H0z" fill="url(#${id}g)" opacity=".18"/>`
        + [0, 1, 2, 3, 4].map((i) => `<path d="M${40 + i * 6} ${156 + i * 18}q40-10 80 0t80 0t80 0t80 0" stroke="#fff" stroke-width="2" fill="none" opacity="${.5 - i * .07}"/>`).join("")
        + r(0, 126, 400, 10, s.floor) + [60, 300].map((x) => `<path d="M${x} 122l60-18v14l-60 18z" fill="${s.furn2}"/><rect x="${x}" y="122" width="6" height="14" fill="${s.ink}" opacity=".6"/>`).join("") + [[40, 64, 30], [350, 60, 36]].map(([x, y, h]) => r(x - 2, y, 4, 70, s.ink, 0, 'opacity=".7"') + `<path d="M${x} ${y}q-34 0-40 20M${x} ${y}q34 0 40 20M${x} ${y}q-20-26-34-22M${x} ${y}q20-26 34-22" stroke="${s.furn}" stroke-width="7" fill="none" stroke-linecap="round"/>`).join("");
      break;
    case "cinema":
      b = r(0, 0, 400, 260, s.wall2) + r(0, 190, 400, 70, s.floor) + r(60, 30, 280, 130, "#05080f", 6) + r(66, 36, 268, 118, `url(#${id}c)`, 3) + `<path d="M120 150l50-40 36 24 32-34 62 50z" fill="#06101c" opacity=".7"/>` + glow(200, 100, 190, 80, .35)
        + [0, 1].map((row) => [0, 1, 2, 3, 4].map((i) => r(46 + i * 64 - row * 14, 178 + row * 38, 52, 36 + row * 6, row ? s.furn2 : s.furn, 12) + r(46 + i * 64 - row * 14, 178 + row * 38, 52, 10, s.accent, 5, 'opacity=".25"')).join("")).join("")
        + [0, 1, 2, 3].map((i) => `<circle cx="${50 + i * 100}" cy="12" r="3" fill="${s.accent}"/>` + glow(50 + i * 100, 14, 16, 12, .6)).join("");
      break;
    case "entrance":
      b = room(180) + r(150, 26, 100, 154, s.furn, 3) + r(158, 34, 84, 138, s.furn2, 2) + r(232, 100, 6, 24, s.ink, 3) + r(158, 34, 84, 138, "none", 2, `stroke="${s.accent}" stroke-width="1.5" opacity=".7"`)
        + r(24, 120, 100, 10, s.furn, 3) + r(32, 130, 6, 50, s.furn) + r(110, 130, 6, 50, s.furn) + `<ellipse cx="74" cy="98" rx="30" ry="40" fill="${s.sky[1]}" stroke="${s.furn}" stroke-width="5"/>` + glow(74, 98, 50, 50, .35)
        + r(284, 60, 80, 8, s.furn, 3) + `<circle cx="324" cy="40" r="12" fill="${s.glow}"/>` + glow(324, 44, 50, 40, .7) + `<path d="M280 180h100" stroke="${s.furn2}" stroke-width="3" opacity=".5"/>`;
      break;
    case "facade":
      b = r(0, 0, 400, 260, `url(#${id}k)`) + (night ? [...Array(22)].map((_, i) => `<circle cx="${(i * 71) % 400}" cy="${(i * 29) % 70 + 6}" r="1.3" fill="#fff" opacity=".8"/>`).join("") : "")
        + r(0, 204, 400, 56, s.floor, 0) + r(40, 96, 190, 108, s.wall, 3) + r(150, 56, 170, 148, s.wall2, 3) + r(30, 90, 210, 10, s.furn, 2) + r(140, 50, 190, 10, s.furn, 2)
        + [[60, 116], [112, 116], [170, 76], [232, 76], [284, 76], [170, 130], [232, 130], [284, 130]].map(([x, y], i) => r(x, y, 40, 40, night ? s.glow : `url(#${id}k)`, 2, `opacity="${night ? (i % 3 ? .9 : .45) : 1}" stroke="${s.furn}" stroke-width="3"`)).join("")
        + r(80, 160, 44, 44, s.furn, 3) + r(86, 166, 32, 38, s.furn2, 2) + glow(100, 206, 90, 16, night ? .7 : .2) + [340, 372].map((x) => `<circle cx="${x}" cy="176" r="24" fill="${s.furn}" opacity=".9"/>` + r(x - 3, 190, 6, 20, s.ink, 2)).join("");
      break;
    default:
      b = r(0, 0, 400, 260, `url(#${id}k)`) + `<path d="M0 170q100-60 200-20t200-30v140H0z" fill="${s.furn}" opacity=".5"/><path d="M0 200q120-50 220-10t180-20v90H0z" fill="${s.accent}" opacity=".3"/>`;
  }
  const defs = `<defs><linearGradient id="${id}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.sky[0]}"/><stop offset="1" stop-color="${s.sky[1]}"/></linearGradient>
    <radialGradient id="${id}g"><stop offset="0" stop-color="${s.glow}" stop-opacity="1"/><stop offset="1" stop-color="${s.glow}" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#143a63"/><stop offset=".6" stop-color="#0a1c33"/><stop offset="1" stop-color="${s.accent}" stop-opacity=".5"/></linearGradient>
    <linearGradient id="${id}v" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${night ? .35 : .18}"/></linearGradient></defs>`;
  return `<svg class="scene" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${opts.label || KINDS[kind] || ""}" xmlns="http://www.w3.org/2000/svg">${defs}${b}<rect width="400" height="260" fill="url(#${id}v)"/></svg>`;
}

// Names shown in the picker (he is the base language of the product; en/ru follow the UI language).
const EN = { modern: "Modern", luxury: "Luxury", minimal: "Minimal", warm: "Warm", dark: "Dark", scandi: "Scandinavian",
  living: "Living room", bedroom: "Bedroom", kitchen: "Kitchen", bath: "Bathroom", office: "Office", dining: "Dining room", balcony: "Balcony", garden: "Garden", pool: "Pool", cinema: "Cinema room", entrance: "Entrance", facade: "House exterior" };
const RU = { modern: "Современный", luxury: "Люкс", minimal: "Минимализм", warm: "Тёплый", dark: "Тёмный", scandi: "Скандинавский",
  living: "Гостиная", bedroom: "Спальня", kitchen: "Кухня", bath: "Ванная", office: "Кабинет", dining: "Столовая", balcony: "Балкон", garden: "Сад", pool: "Бассейн", cinema: "Кинозал", entrance: "Вход", facade: "Фасад дома" };
export function sceneName(id, lang) {
  if (lang === "en") return EN[id] || id;
  if (lang === "ru") return RU[id] || id;
  return (KINDS[id] || (STYLES[id] && STYLES[id].he)) || id;
}

// Which illustration a room gets when nobody picked a picture: by icon first, then by words in its name.
const BY_WORD = [[/סלון|living|гостин/i, "living"], [/שינה|הורים|bed|спальн/i, "bedroom"], [/מטבח|kitchen|кухн/i, "kitchen"], [/אמבט|שירות|רחצה|bath|toilet|ванн/i, "bath"],
  [/עבודה|משרד|office|study|кабинет/i, "office"], [/אוכל|dining|столов/i, "dining"], [/מרפסת|balcon|балкон/i, "balcony"], [/גינה|חצר|garden|yard|сад/i, "garden"],
  [/בריכ|pool|бассейн/i, "pool"], [/קולנוע|cinema|theat|кино/i, "cinema"], [/כניסה|מבואה|entr|hall|вход/i, "entrance"]];
export function defaultKind(name = "") {
  for (const [re, k] of BY_WORD) if (re.test(name)) return k;
  return "living";
}
