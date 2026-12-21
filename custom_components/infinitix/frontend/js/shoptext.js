// HebrewShoppingTextParser: turns a free Hebrew sentence (a voice transcript, typed text, OCR lines) into
// structured proposed items.  It does NOT rely on commas: products are found by LONGEST MATCH against, in order of
// priority, (1) the household's learned aliases, (2) the household's own products (list, receipts), (3) a built-in
// dictionary of common Israeli supermarket products, then (4) rules for modifiers (ללא X, בטעם X, adjectives) and
// quantities/units.  Anything it had to guess is marked requiresReview with a low confidence; two-word ambiguities
// such as "חלב שקדים" become a question with both readings.  The output is only a PROPOSAL: it is never saved here.
//
// ProposedShoppingItem = { temporaryId, name, canonicalProductId?, quantity, unit, brand?, price?, categoryId,
//   source, confidence, originalText, requiresReview, question? }

import { sectionOf } from "./sections.js";

// ---------------------------------------------------------------- normalisation
export function normalize(text) {
  return String(text ?? "")
    .normalize("NFKC")
    .replace(/^[ \t]*\d+[.)][ \t]+/gm, "")        // "1. חלב" list numbering at the start of a line
    .replace(/[֑-ׇ]/g, "")              // niqqud and cantillation
    .replace(/[״“”„‟]/g, '"').replace(/[׳‘’‚‛`]/g, "'")
    .replace(/[,;:.!?،؛()\[\]{}•·▪●○◦■□☐☑✓✔*\-–—_/\\|]+/g, " ") // punctuation/bullets are only spaces, never required
    .replace(/\s+/g, " ").trim().toLowerCase();
}
const tokens = (s) => normalize(s).split(" ").filter(Boolean);
const unq = (s) => s.replace(/["']/g, "");     // ק"ג -> קג, מ"ל -> מל

// ---------------------------------------------------------------- command words (longest first)
const COMMANDS = ["אני צריך לקנות", "אני צריכה לקנות", "אני צריך", "אני צריכה", "צריך לקנות", "צריכה לקנות", "תוסיף לי", "תוסיפי לי", "לרשימת הקניות", "לרשימת קניות", "לרשימה", "תוסיף", "תוסיפי", "הוסף", "הוסיפי", "בבקשה", "וגם", "גם", "ועוד", "עוד", "צריך", "צריכה", "לקנות"].map((c) => tokens(c));

// ---------------------------------------------------------------- units (internal key -> Hebrew forms)
export const UNITS = {
  unit: { one: "יחידה", many: "יחידות", words: ["יחידה", "יחידות", "יח", "יחי"] },
  kg: { one: "ק״ג", many: "ק״ג", words: ["קילו", "קילוגרם", "קג", "קילוגרמים", "קילו"] },
  g: { one: "גרם", many: "גרם", words: ["גרם", "גר"] },
  l: { one: "ליטר", many: "ליטר", words: ["ליטר", "ליטרים"] },
  ml: { one: "מ״ל", many: "מ״ל", words: ["מל", "מיליליטר", "מיליליטרים"] },
  bottle: { one: "בקבוק", many: "בקבוקים", words: ["בקבוק", "בקבוקים", "בקבוקי"] },
  can: { one: "קופסה", many: "קופסאות", words: ["קופסה", "קופסא", "קופסאות", "קופסת", "קופסות", "שימור", "שימורים"] },
  pack: { one: "חבילה", many: "חבילות", words: ["חבילה", "חבילות", "חבילת"] },
  bag: { one: "שקית", many: "שקיות", words: ["שקית", "שקיות", "שקיתות"] },
  tray: { one: "תבנית", many: "תבניות", words: ["תבנית", "תבניות"] },
  multipack: { one: "מארז", many: "מארזים", words: ["מארז", "מארזים", "מארזי"] },
  sixpack: { one: "שישייה", many: "שישיות", words: ["שישייה", "שישיות", "שישיית"] },
};
const UNIT_OF = new Map();
for (const [k, u] of Object.entries(UNITS)) for (const w of u.words) UNIT_OF.set(w, k);
UNIT_OF.delete("שימור"); UNIT_OF.delete("שימורים"); // these are products ("canned goods"), not a unit word
export const unitLabel = (unit, qty) => { const u = UNITS[unit] || UNITS.unit; return qty > 1 ? u.many : u.one; };

// ---------------------------------------------------------------- numbers
const NUM_WORDS = new Map(Object.entries({
  אחד: 1, אחת: 1, שניים: 2, שנים: 2, שתיים: 2, שתים: 2, שני: 2, שתי: 2, שלושה: 3, שלוש: 3, שלושת: 3, ארבעה: 4, ארבע: 4, ארבעת: 4,
  חמישה: 5, חמש: 5, שישה: 6, שש: 6, שבעה: 7, שבע: 7, שמונה: 8, תשעה: 9, תשע: 9, עשרה: 10, עשר: 10, תריסר: 12, תריסר2: 12,
  חצי: 0.5, חצי2: 0.5, רבע: 0.25, זוג: 2,
}));
function numberOf(tok) {
  if (/^\d+([.,]\d+)?$/.test(tok)) return Number(tok.replace(",", "."));
  if (/^\d+\/\d+$/.test(tok)) { const [a, b] = tok.split("/").map(Number); return b ? a / b : null; }
  return NUM_WORDS.has(tok) ? NUM_WORDS.get(tok) : null;
}

// ---------------------------------------------------------------- built-in products (single and multi-word)
const BUILTIN = `עגבניות|עגבנייה|עגבניות שרי|מלפפונים|מלפפון|בצל|בצל ירוק|בצל סגול|שום|גזר|חסה|פטרוזיליה|כוסברה|נענע|שמיר|תפוחים|תפוח|תפוחי אדמה|תפוח אדמה|בטטה|בננות|בננה|תפוזים|תפוז|לימונים|לימון|אבוקדו|פלפלים|פלפל|פלפל חריף|חציל|חצילים|קישואים|כרוב|כרובית|ברוקולי|פטריות|תירס|אבטיח|מלון|ענבים|אגסים|אפרסקים|תותים|אוכמניות|רימון|קיווי|מנגו|
חלב|חלב ללא לקטוז|חלב מלא|חלב דל שומן|חלב שיבולת שועל|שוקו|גבינה|גבינה צהובה|גבינה לבנה|גבינת שמנת|גבינת קוטג|קוטג|קוטג׳|גבינה מגורדת|גבינת פטה|גבינת עזים|מוצרלה|פרמזן|יוגורט|שמנת|שמנת חמוצה|שמנת מתוקה|חמאה|מרגרינה|ביצים|ביצה|לבן|לבנה|אשל|שמנת לבישול|
לחם|לחם מלא|לחם אחיד|לחם קל|לחם פרוס|פיתות|פיתה|לחמניות|לחמנייה|חלה|חלות|בגט|טורטייה|עוגה|עוגיות|קרקרים|פתיתים|
עוף|חזה עוף|שניצל|שניצלים|כרעיים|כנפיים|בשר|בשר טחון|בקר|סטייק|אנטריקוט|נקניק|נקניקיות|סלמון|דג|דגים|טונה|פילה דג|המבורגר|קבב|
אורז|אורז בסמטי|אורז יסמין|פסטה|ספגטי|קוסקוס|קמח|סוכר|מלח|פלפל שחור|שמן|שמן זית|שמן קנולה|חומץ|רוטב|רוטב עגבניות|קטשופ|מיונז|חרדל|טחינה|חומוס|פול|שימורים|שימורי תירס|שעועית|עדשים|קורנפלקס|דגנים|שיבולת שועל|גרנולה|קפה|קפה נמס|תה|סוכרזית|דבש|ריבה|נוטלה|חמאת בוטנים|במבה|ביסלי|שוקולד|חטיף|חטיפים|צ'יפס|פופקורן|אגוזים|שקדים|בוטנים|גרעינים|צימוקים|תמרים|
מים|מים מינרליים|מים עם גז|סודה|קולה|קולה זירו|קולה דיאט|ספרייט|פאנטה|מיץ|מיץ תפוזים|מיץ תפוחים|בירה|יין|יין אדום|יין לבן|וודקה|ויסקי|משקה|משקה אנרגיה|
קפוא|גלידה|פיצה קפואה|שניצל קפוא|ירקות קפואים|פיצה|בורקס|
נייר טואלט|מגבות נייר|מגבונים|שקיות אשפה|שקיות זבל|אבקת כביסה|נוזל כביסה|מרכך כביסה|מרכך|סבון כלים|נוזל כלים|סבון ידיים|סבון|אקונומיקה|מנקה|מנקה רצפות|ספוגים|ספוג|נייר סופג|נייר אפייה|נייר אלומיניום|שקיות סנדוויץ|
שמפו|מרכך שיער|משחת שיניים|מברשת שיניים|דאודורנט|סבון גוף|קרם לחות|קרם הגנה|תחבושות|טמפונים|חיתולים|מגבונים לתינוק|אבקת חלב|מטרנה|דייסה|בקבוק לתינוק|
סוללות|נורות|נורה|כבל|מטען`
  .split(/[|\n]+/).map((x) => x.trim()).filter(Boolean);

// Two words that are sometimes one product and sometimes two: ask instead of guessing.
const AMBIGUOUS = [["חלב", "שקדים"], ["חלב", "סויה"], ["חלב", "שוקו"], ["קפה", "שחור"], ["שמן", "קוקוס"], ["לחם", "שום"], ["קולה", "לימון"]];

// Words that belong to the product before them.
const MODIFIERS = new Set(["צהובה", "צהוב", "לבנה", "לבן", "מלא", "מלאה", "קל", "קלה", "זירו", "דיאט", "טרי", "טריה", "טריים", "קפוא", "קפואה", "קפואים", "אורגני", "אורגנית", "גדול", "גדולה", "קטן", "קטנה", "מגורד", "מגורדת", "פרוס", "פרוסה", "דק", "עבה", "אדום", "אדומה", "ירוק", "ירוקה", "שחור", "שחורה", "בוגר", "מתוק", "מתוקה", "חריף", "חריפה", "רגיל", "רגילה", "מלוח", "מלוחה", "טחון", "טחונה", "עגול", "ארוך", "ארוכה", "קצר", "קטנים", "גדולים", "דל", "דלה", "שומן", "פשוט", "פשוטה", "ביתי", "ביתית"]);
const TWO_WORD_MODIFIERS = new Set(["ללא", "בטעם", "עם", "בלי", "של", "דל", "מלא"]); // "ללא לקטוז", "בטעם וניל", "עם גז"

// ---------------------------------------------------------------- dictionary
/** Build the lookup used by the parser.  extras: [{name, rank}] rank 0 = learned alias, 1 = household product. */
export function buildDictionary({ aliases = [], products = [] } = {}) {
  const map = new Map(); // normalized phrase -> {name, rank, alias}
  const put = (phrase, name, rank, alias = false) => {
    const k = tokens(phrase).map(unq).join(" ");
    if (!k) return;
    const cur = map.get(k);
    if (!cur || rank < cur.rank) map.set(k, { name, rank, alias });
  };
  for (const a of aliases) put(a.alias, a.name, 0, true);
  for (const p of products) put(baseName(p), baseName(p), 1);
  for (const p of BUILTIN) put(p, p, 2);
  let max = 1; for (const k of map.keys()) max = Math.max(max, k.split(" ").length);
  return { map, max: Math.min(max, 5) };
}
const baseName = (s) => String(s).replace(/\s*\(.*\)\s*$/, "").trim();

// ---------------------------------------------------------------- the parser
let counter = 0;
const tmp = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

/**
 * @param {string} text   raw transcript / typed text
 * @param {object} dict   from buildDictionary
 * @returns {{items: object[], removed: string[]}}
 */
export function parseShoppingText(text, dict = buildDictionary(), { source = "voice" } = {}) {
  const raw = String(text ?? "");
  const removed = [];
  const lookupIn = (arr, i) => {
    for (let n = Math.min(dict.max, arr.length - i); n >= 1; n--) {
      const hit = dict.map.get(arr.slice(i, i + n).map(unq).join(" "));
      if (hit) return { n, ...hit };
    }
    return null;
  };
  // 1. strip command words (a known product always wins over a command word)
  let ws = [];
  { const all = tokens(raw);
    for (let i = 0; i < all.length;) {
      let hit = 0;
      if (!lookupIn(all, i)) for (const c of COMMANDS) if (c.length > hit && c.every((w, j) => all[i + j] === w)) hit = c.length;
      if (hit) { removed.push(all.slice(i, i + hit).join(" ")); i += hit; } else ws.push(all[i++]);
    } }
  // 2. conjunction "ו": stand-alone, or glued to a word that is understood without it ("וקילו", "ומים").
  //    It marks a boundary: what follows starts a new product.
  const understood = (w) => numberOf(w) !== null || UNIT_OF.has(unq(w)) || !!dict.map.get(unq(w));
  const toks = [], glued = [];
  for (const w of ws) {
    if (w === "ו") { glued.push("pending"); continue; }
    const strip = w.length > 2 && w[0] === "ו" && !dict.map.get(unq(w)) && understood(w.slice(1));
    toks.push(strip ? w.slice(1) : w);
    glued[toks.length - 1] = strip || glued[toks.length - 1] === "pending";
  }
  for (let i = 0; i < toks.length; i++) glued[i] = glued[i] === true;
  const lookup = (i) => lookupIn(toks, i);
  const isQtyStart = (i) => i < toks.length && (numberOf(toks[i]) !== null || (UNIT_OF.has(unq(toks[i])) && !dict.map.get(unq(toks[i]))));

  const items = [];
  const mk = (name, extra) => ({ temporaryId: tmp(), name, quantity: 1, unit: "unit", categoryId: sectionOf(name), source, confidence: 0.95, originalText: raw, requiresReview: false, _qtyDefault: true, ...extra });
  let pending = null;

  for (let i = 0; i < toks.length;) {
    // ---- quantity / unit group
    if (isQtyStart(i)) {
      let qty = null, unit = null, used = 0;
      const n = numberOf(toks[i]);
      if (n !== null) { qty = n; used = 1; if (UNIT_OF.has(unq(toks[i + 1] || "")) && !dict.map.get(unq(toks[i + 1]))) { unit = UNIT_OF.get(unq(toks[i + 1])); used = 2; } }
      else { qty = 1; unit = UNIT_OF.get(unq(toks[i])); used = 1; }
      const after = i + used, prev = items[items.length - 1];
      // the group belongs to the product BEFORE it when nothing follows, or the next product is joined by "ו"
      const trailing = prev && prev._qtyDefault && !prev.question && (after >= toks.length || glued[after]) && !glued[i];
      if (trailing) { prev.quantity = qty; prev.unit = unit || "unit"; prev._qtyDefault = false; }
      else pending = { qty, unit: unit || "unit" };
      i = after; continue;
    }
    // ---- product by longest match
    const hit = lookup(i);
    let name, conf, review = false, consumed;
    if (hit) {
      name = hit.name; consumed = hit.n; conf = hit.rank === 0 ? 0.99 : hit.rank === 1 ? 0.97 : 0.92;
      const nextTok = toks[i + consumed];
      if (hit.rank >= 1 && consumed === 1 && nextTok && !glued[i + 1] && AMBIGUOUS.some(([a, b]) => a === unq(toks[i]) && b === unq(nextTok))) {
        const compound = `${toks[i]} ${nextTok}`;
        const it = mk(toks[i], { ...(pending ? { quantity: pending.qty, unit: pending.unit, _qtyDefault: false } : {}), confidence: 0.5, requiresReview: true });
        it.question = { kind: "compound", text: compound, options: [{ label: compound, names: [compound] }, { label: `${toks[i]} + ${nextTok}`, names: [toks[i], nextTok] }] };
        items.push(it); pending = null; i += 2; continue;
      }
    } else {
      // unknown words up to the next known product, quantity, unit or conjunction
      let j = i; const run = [];
      while (j < toks.length && (j === i || (!lookup(j) && !isQtyStart(j) && !glued[j]))) {
        run.push(toks[j++]);
        if (TWO_WORD_MODIFIERS.has(unq(run[run.length - 1])) && j < toks.length) run.push(toks[j++]);
      }
      consumed = run.length; name = run.join(" ");
      const allMods = run.slice(1).every((x) => MODIFIERS.has(unq(x)));
      conf = run.length === 1 ? 0.55 : allMods ? 0.7 : 0.4; review = true;
    }
    // modifiers right after the product: "חלב" + "ללא לקטוז", "קולה" + "זירו", "גבינה" + "צהובה"
    let k = i + consumed;
    while (k < toks.length && hit && !glued[k]) {
      const m = unq(toks[k]);
      if (TWO_WORD_MODIFIERS.has(m) && k + 1 < toks.length && !lookup(k)) { name += ` ${toks[k]} ${toks[k + 1]}`; k += 2; conf = Math.min(conf, 0.85); }
      else if (MODIFIERS.has(m) && !lookup(k)) { name += ` ${toks[k]}`; k++; conf = Math.min(conf, 0.85); }
      else break;
    }
    consumed = k - i;
    items.push(mk(name, { confidence: conf, requiresReview: review || conf < 0.8, ...(pending ? { quantity: pending.qty, unit: pending.unit, _qtyDefault: false } : {}), ...(hit?.alias ? { canonicalProductId: hit.name } : {}) }));
    pending = null; i += consumed;
  }
  if (pending && !items.length) items.push({ temporaryId: tmp(), name: "", quantity: pending.qty, unit: pending.unit, categoryId: "other", source, confidence: 0.2, originalText: raw, requiresReview: true });

  // repeated products: "חלב ... חלב" -> one line, quantities added (same unit), flagged for review
  const merged = [];
  for (const it of items) {
    const same = merged.find((m) => m.name === it.name && m.unit === it.unit && !m.question && !it.question);
    if (same) { same.quantity += it.quantity; same.requiresReview = true; same.note = "repeated"; } else merged.push(it);
  }
  for (const it of merged) delete it._qtyDefault;
  return { items: merged, removed };
}

/** "חלב (2 בקבוקים)" style text kept in the to-do summary. */
export function summaryOf(it) {
  const u = it.unit || "unit";
  const q = it.quantity;
  if (q === 1 && u === "unit") return it.name;
  const num = q === 0.5 ? "חצי" : q === 0.25 ? "רבע" : String(q);
  const unit = u === "unit" ? "" : ` ${unitLabel(u, q)}`;
  return `${it.name} (${num}${unit})`;
}

/** Validation of a proposed item before it may be saved (also used for OCR output). */
export function validateProposed(it) {
  const name = String(it.name ?? "").replace(/\s+/g, " ").trim();
  if (!name || name.length > 100) return null;
  const quantity = Number(it.quantity);
  if (!(quantity > 0 && quantity <= 1000)) return null;
  const unit = UNITS[it.unit] ? it.unit : "unit";
  return { ...it, name, quantity, unit };
}

// ---------------------------------------------------------------- spoken "add to the shopping list" detection (shopping only – never used to control devices)
const SHOP_TARGETS = ["לרשימת הקניות", "לרשימת קניות", "לקניות", "ברשימת הקניות", "ברשימת קניות", "בקניות", "לרשימה של הקניות", "לרשימת הקניות שלי", "to my shopping list", "to the grocery list", "to the shopping list", "to shopping list", "в список покупок"].map(normalize);
const ADD_VERBS = ["תוסיף", "תוסיפי", "הוסף", "הוסיפי", "תכניס", "תכניסי", "תשים", "שים", "תרשום", "רשום", "תרשמי", "רשמי", "תכתוב", "כתוב", "תכתבי", "כתבי", "תוסיף לי", "תוסיפי לי", "add", "put", "добавь"].map(normalize);

/** The sentence without the assistant's name/wake phrase when it is an "add … to the shopping list" request, else null. */
export function shoppingVoiceIntent(text, names = []) {
  let s = normalize(text);
  for (const n of names.map(normalize).filter(Boolean).sort((a, b) => b.length - a.length)) if (s.startsWith(n + " ")) { s = s.slice(n.length).trim(); break; }
  const padded = ` ${s} `;
  const hasTarget = SHOP_TARGETS.some((t) => padded.includes(t));
  const hasVerb = ADD_VERBS.some((v) => padded.includes(` ${v} `));
  return hasTarget && hasVerb ? s : null;
}
