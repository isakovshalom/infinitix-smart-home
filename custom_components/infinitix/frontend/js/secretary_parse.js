// Smart Hebrew request -> drafts (0.28.0).  Rule based and local: no AI, nothing leaves the browser.  Nothing is saved from here;
// the screen shows the drafts and the person approves them.
import { shift, parse, iso } from "./secretary_logic.js";

const MAX_DRAFTS = 12;
const WEEKDAYS = [["ראשון", 0], ["שני", 1], ["שלישי", 2], ["רביעי", 3], ["חמישי", 4], ["שישי", 5], ["שבת", 6]];
const SHOP = /^\s*(קניות|קנייה|לקנות|רשימת קניות)\s*[:\-–]\s*/;
const KINDS = [
  [/יום הולדת/, "birthday"], [/רופא|רופאה|תור|מרפאה|שיניים|בדיקת דם/, "doctor"], [/חוג|אימון|כדורגל|שחייה|שיעור/, "sport"],
  [/איסוף|לאסוף|הסעה|להסיע|להביא מ|לקחת את/, "pickup"], [/ארוחת|אירוח|לארח/, "hosting"], [/חופשה|טיול/, "vacation"], [/אירוע|מסיבה|חתונה|פגישה|ישיבה/, "event"],
];
const REMIND = /^\s*(תזכורת|תזכיר לי|תזכירי לי|להזכיר לי?)\s*[:\-–]?\s*/;
const TASKW = /^\s*(משימה|לעשות|צריך|צריכה)\s*[:\-–]?\s*/;
const EVENTW = /^\s*(אירוע)\s*[:\-–]?\s*/;

const pad = (n) => String(n).padStart(2, "0");
const validTime = (h, m) => h >= 0 && h < 24 && m >= 0 && m < 60 ? `${pad(h)}:${pad(m)}` : "";

/** Pull a date out of a segment.  Returns [day|"", textWithoutIt]. */
function takeDate(text, today) {
  let m;
  if ((m = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/))) return [m[0], text.replace(m[0], " ")];
  if ((m = text.match(/(?:^|\s)(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?=\s|$)/))) {
    const d = Number(m[1]), mo = Number(m[2]);
    let y = m[3] ? Number(m[3]) : Number(today.slice(0, 4));
    if (y < 100) y += 2000;
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      let day = `${y}-${pad(mo)}-${pad(d)}`;
      if (!m[3] && day < today) day = `${y + 1}-${pad(mo)}-${pad(d)}`;
      if (!Number.isNaN(+parse(day)) && iso(parse(day)) === day) return [day, text.replace(m[0], " ")];
    }
  }
  for (const [word, by] of [["מחרתיים", 2], ["מחר", 1], ["היום", 0]]) {
    const r = new RegExp(`(^|\\s)${word}(?=\\s|$|[,.])`);
    if (r.test(text)) return [shift(today, by), text.replace(r, " ")];
  }
  for (const [name, dow] of WEEKDAYS) {
    const r = new RegExp(`(^|\\s)(?:ב?יום\\s+)?${name === "שבת" ? "(?:ב|ל)?שבת" : name}(?=\\s|$|[,.])`);
    if (r.test(text) && !(name === "שני" && /שני\s+(ילדים|אנשים)/.test(text))) {
      const cur = parse(today).getUTCDay();
      return [shift(today, ((dow - cur + 6) % 7) + 1), text.replace(r, " ")];
    }
  }
  return ["", text];
}

function takeTime(text) {
  let m = text.match(/(?:ב[-־]?|בשעה\s+|לשעה\s+|ל[-־]?|בסביבות\s+)?(\d{1,2}):(\d{2})/);
  if (m) { const t = validTime(Number(m[1]), Number(m[2])); if (t) return [t, text.replace(m[0], " ")]; }
  m = text.match(/(?:^|\s)(?:בשעה|ב[-־])\s*(\d{1,2})(?=\s|$|[,.])/);
  if (m) { const t = validTime(Number(m[1]), 0); if (t) return [t, text.replace(m[0], " ")]; }
  return ["", text];
}

const tidy = (s) => s.replace(/\s+/g, " ").replace(/^[\s,.:\-–־]+|[\s,.:\-–־]+$/g, "").replace(/^(?:ב|ל)\s+/, "").trim();

/** `today` is "YYYY-MM-DD".  Returns up to 12 drafts: {type:"item", kind, title, date, time, lead} or {type:"shop", names:[...]}. */
export function parseRequest(text, today) {
  const out = [];
  for (const raw of String(text || "").split(/[;\n]+/)) {
    let seg = raw.trim();
    if (!seg) continue;
    if (SHOP.test(seg)) {
      const names = seg.replace(SHOP, "").split(/[,،]/).map((x) => tidy(x)).filter(Boolean).slice(0, 30);
      if (names.length) out.push({ type: "shop", names });
      continue;
    }
    let kind = "", lead = 0;
    if (REMIND.test(seg)) { seg = seg.replace(REMIND, ""); kind = "task"; lead = 15; }
    else if (TASKW.test(seg)) { seg = seg.replace(TASKW, ""); kind = "task"; }
    else if (EVENTW.test(seg)) { seg = seg.replace(EVENTW, ""); kind = "event"; }
    let date, time;
    [date, seg] = takeDate(seg, today);
    [time, seg] = takeTime(seg);
    const title = tidy(seg);
    if (!title) continue;
    if (!kind) kind = (KINDS.find(([r]) => r.test(raw)) || [])[1] || (date || time ? "event" : "task");
    if (kind === "task" && lead && !date && !time) lead = 0;
    out.push({ type: "item", kind, title: title.slice(0, 140), date: date || (time && kind !== "task" ? today : ""), time, lead });
    if (out.length >= MAX_DRAFTS) break;
  }
  return out;
}
