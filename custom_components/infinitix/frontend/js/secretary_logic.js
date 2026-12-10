// Smart secretary: dates, repeats and the lists a person looks at (no DOM, no Home Assistant - tested on its own).
// A "day" is always a calendar date "YYYY-MM-DD" in the home's time zone; times are "HH:MM" on that day.

export const GROUPS = {
  calendar: ["event", "birthday", "doctor", "school", "sport", "hosting", "vacation", "petvisit", "meal", "trip", "holiday", "pickup", "note"],
  tasks: ["task", "health", "document", "pet", "checklist", "delivery", "bill", "care"],
  home: ["maintenance", "contact", "routine"],
  members: ["notice"],
};
export const PICKUP_KINDS = ["pickup", "school", "sport"];
export const groupOf = (kind) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(kind)) || "tasks";
export const isEvent = (item) => groupOf(item.kind) === "calendar" && item.kind !== "note";

const pad = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const parse = (day) => new Date(`${day}T12:00:00Z`);
export const shift = (day, by) => iso(new Date(parse(day).getTime() + by * 86400000));

/** Today's date and time in the home's time zone. */
export function nowIn(tz, at = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz || undefined, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

const hebFmt = new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "UTC", month: "long", day: "numeric" });
/** [month name, day number] of a date in the Hebrew calendar. */
export function hebrew(day) {
  const p = Object.fromEntries(hebFmt.formatToParts(parse(day)).map((x) => [x.type, x.value]));
  return [p.month, Number(p.day)];
}
export const hebrewLabel = (day, lang = "he") => new Intl.DateTimeFormat(lang === "he" ? "he-u-ca-hebrew" : "en-u-ca-hebrew", { timeZone: "UTC", day: "numeric", month: "long" }).format(parse(day));

/** Does a (possibly repeating) item fall on this day? */
export function occurs(item, day) {
  if (!item.date || day < item.date) return false;
  switch (item.repeat) {
    case "daily": return true;
    case "weekly": return (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${item.date}T00:00:00Z`)) % 604800000 === 0;
    case "monthly": return day.slice(8) === item.date.slice(8);
    case "yearly": return day.slice(5) === item.date.slice(5);
    case "hebrew": {
      const [m, d] = hebrew(day), [bm, bd] = hebrew(item.date);
      return d === bd && (m === bm || (bm === "Adar" && m === "Adar II") || (bm === "Adar II" && m === "Adar"));
    }
    default: return item.date === day;
  }
}

/** The first day from `from` on that the item occurs (looks `days` ahead), or "". */
export function nextOccurrence(item, from, days = 385) {
  if (!item.date) return "";
  if (!item.repeat || item.repeat === "none") return item.date >= from ? item.date : "";
  let day = item.date > from ? item.date : from;
  for (let i = 0; i <= days; i++, day = shift(day, 1)) if (occurs(item, day)) return day;
  return "";
}

export const isDone = (item, day) => (item.repeat && item.repeat !== "none" ? (item.completions || []).includes(day) : item.status === "done");
export const isClosed = (item) => item.status === "done" || item.status === "canceled";

const byTime = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.item.time || "99:99") < (b.item.time || "99:99") ? -1 : (a.item.time || "99:99") > (b.item.time || "99:99") ? 1 : 0);

/** Every occurrence between `first` and `first + days - 1`, as [{item, day}] ordered by day then time. */
export function occurrences(items, first, days) {
  const rows = [];
  for (let i = 0; i < days; i++) {
    const day = shift(first, i);
    for (const item of items) if (occurs(item, day) && item.status !== "canceled") rows.push({ item, day });
  }
  return rows.sort(byTime);
}

/** What "my day" shows: overdue tasks, today, the next week, and open tasks without a date. Notes, contacts and notices are not part of a day. */
export function dayBuckets(items, today, time = "00:00") {
  const dated = items.filter((i) => i.date && !["contact", "notice", "routine"].includes(i.kind));
  const overdue = dated.filter((i) => groupOf(i.kind) === "tasks" && (!i.repeat || i.repeat === "none") && i.date < today && !isClosed(i)).map((item) => ({ item, day: item.date }));
  const todayRows = occurrences(dated, today, 1);
  const week = occurrences(dated, shift(today, 1), 7);
  const undated = items.filter((i) => !i.date && groupOf(i.kind) === "tasks" && !isClosed(i));
  return { overdue: overdue.sort(byTime), today: todayRows, week, undated, later: todayRows.filter((r) => r.item.time && r.item.time < time && !isDone(r.item, today)) };
}

/** Reminders that are due now: an item with a lead time, whose start is within `lead` minutes and has not started yet (or is a whole-day item due today). */
export function dueReminders(items, nowDate, nowTime) {
  const out = [];
  const nowMin = Number(nowTime.slice(0, 2)) * 60 + Number(nowTime.slice(3));
  for (const item of items) {
    if (!item.lead || item.status === "canceled" || !item.date) continue;
    for (const day of [nowDate, shift(nowDate, 1), shift(nowDate, 7)]) {
      if (!occurs(item, day) || isDone(item, day)) continue;
      const startMin = item.time ? Number(item.time.slice(0, 2)) * 60 + Number(item.time.slice(3)) : 0;
      const minsUntil = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${nowDate}T00:00:00Z`)) / 60000) + startMin - nowMin;
      if (minsUntil >= 0 && minsUntil <= item.lead && (item.time || day === nowDate || item.lead >= 1440)) out.push({ item, day, minsUntil });
    }
  }
  return out.sort((a, b) => a.minsUntil - b.minsUntil);
}

/** The weeks of a month, Sunday first; each cell is a "YYYY-MM-DD" or "" for padding. */
export function monthCells(year, month) {
  const first = new Date(Date.UTC(year, month, 1, 12)), last = new Date(Date.UTC(year, month + 1, 0, 12));
  const cells = Array(first.getUTCDay()).fill("");
  for (let d = 1; d <= last.getUTCDate(); d++) cells.push(iso(new Date(Date.UTC(year, month, d, 12))));
  while (cells.length % 7) cells.push("");
  return cells;
}

/** Two timed items of the same day that overlap (used to warn, never to block). */
export function conflicts(rows) {
  const t = rows.filter((r) => r.item.time && isEvent(r.item)).map((r) => ({ ...r, s: r.item.time, e: r.item.end || r.item.time }));
  const hit = new Set();
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (t[i].s < t[j].e && t[j].s < t[i].e) { hit.add(t[i].item.id); hit.add(t[j].item.id); }
  return hit;
}

// ---- Jewish holidays (read-only entries of the calendar; computed, never stored) --------------------------------------
// Fixed Hebrew dates only. Days that move by rule (Independence Day, Memorial Day, Holocaust Day, Jerusalem Day) are not included.
export const HOLIDAYS = ["rosh_hashana", "yom_kippur", "sukkot", "shemini_atzeret", "hanukkah", "tu_bishvat", "purim", "pesach", "shavuot", "tisha_bav"];

/** The holiday key of a day ("" when none). Saturday is "shabbat" (shown in the day header, not as a row). */
export function holidayKey(day) {
  const [m, d] = hebrew(day);
  if (m === "Tishri") { if (d <= 2) return "rosh_hashana"; if (d === 10) return "yom_kippur"; if (d >= 15 && d <= 21) return "sukkot"; if (d === 22) return "shemini_atzeret"; }
  else if (m === "Kislev" && d >= 25) return "hanukkah";
  else if (m === "Tevet") { if (d <= 2) return "hanukkah"; if (d === 3) { const [pm, pd] = hebrew(shift(day, -3)); if (pm === "Kislev" && pd === 29) return "hanukkah"; } }  // Kislev with 29 days: the 8th candle is 3 Tevet
  else if (m === "Shevat" && d === 15) return "tu_bishvat";
  else if ((m === "Adar" || m === "Adar II") && d === 14) return "purim";
  else if (m === "Nisan" && d >= 15 && d <= 21) return "pesach";
  else if (m === "Sivan" && d === 6) return "shavuot";
  else if (m === "Av" && d === 9) return "tisha_bav";
  return "";
}
export const isShabbat = (day) => parse(day).getUTCDay() === 6;
