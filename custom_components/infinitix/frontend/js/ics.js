// iCalendar (.ics) reading and writing for the secretary. Pure functions (no DOM, no Home Assistant); tested on their own.
// Reading is deliberately modest: simple events and simple daily/weekly/monthly/yearly repeats. Anything else is counted as skipped, never guessed.

const MAX_EVENTS = 500, MAX_TEXT = 140;

const unescapeText = (v) => String(v ?? "").replace(/\\[nN]/g, "\n").replace(/\\([,;\\])/g, "$1");
const escapeText = (v) => String(v ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/;/g, "\;").replace(/,/g, "\\,");

/** "Lines" of a calendar file with folded lines joined. */
function lines(text) {
  const out = [];
  for (const raw of String(text).replace(/\r\n?/g, "\n").split("\n")) {
    if ((raw.startsWith(" ") || raw.startsWith("\t")) && out.length) out[out.length - 1] += raw.slice(1);
    else out.push(raw);
  }
  return out;
}

function prop(line) {
  const i = line.indexOf(":");
  if (i < 0) return null;
  const [name, ...params] = line.slice(0, i).split(";");
  return { name: name.toUpperCase(), params: Object.fromEntries(params.map((p) => p.split("=")).map(([k, v]) => [String(k).toUpperCase(), v])), value: line.slice(i + 1) };
}

/** "20261220", "20261220T143000" or "20261220T143000Z" -> {date, time, utc}; null if it is none of those. */
export function parseStamp(v) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(v).trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (Number.isNaN(Date.parse(`${date}T12:00:00Z`)) || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date) return null;
  return { date, time: m[4] ? `${m[4]}:${m[5]}` : "", utc: !!m[7] };
}

/** A UTC stamp as the wall clock of the home's time zone. */
function toZone(st, tz) {
  if (!st.utc || !st.time) return st;
  const at = new Date(`${st.date}T${st.time}:00Z`);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz || undefined, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, utc: false };
}

const FREQ = { DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" };

/** Events of a calendar file as secretary items. Returns {items, skipped}. `tz` is the home's time zone (for times given in UTC). */
export function parseICS(text, tz) {
  const items = [];
  let skipped = 0, cur = null;
  for (const line of lines(text)) {
    const u = line.trim().toUpperCase();
    if (u === "BEGIN:VEVENT") { cur = {}; continue; }
    if (u === "END:VEVENT") {
      if (cur) {
        const it = fromEvent(cur, tz);
        if (it && items.length < MAX_EVENTS) items.push(it); else skipped++;
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const p = prop(line);
    if (p && !(p.name in cur)) cur[p.name] = p;
  }
  return { items, skipped };
}

function fromEvent(ev, tz) {
  const title = unescapeText(ev.SUMMARY?.value).replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
  const st0 = ev.DTSTART ? parseStamp(ev.DTSTART.value) : null;
  if (!title || !st0 || /^CANCELLED$/i.test(ev.STATUS?.value || "")) return null;
  const st = toZone(st0, tz);
  let repeat = "none";
  if (ev.RRULE) {
    const r = Object.fromEntries(ev.RRULE.value.split(";").map((x) => x.split("=")));
    if (!FREQ[r.FREQ] || (r.INTERVAL && r.INTERVAL !== "1") || r.BYDAY?.includes(",") || r.BYMONTHDAY?.includes(",") || r.BYSETPOS) return null;  // not expressible: skip rather than guess
    repeat = FREQ[r.FREQ];
  }
  let end = "";
  if (ev.DTEND && st.time) { const e = ev.DTEND.value && parseStamp(ev.DTEND.value); const ez = e && toZone(e, tz); if (ez && ez.date === st.date && ez.time > st.time) end = ez.time; }
  return { kind: "event", title, date: st.date, time: st.time, end, repeat, place: unescapeText(ev.LOCATION?.value).replace(/\s+/g, " ").trim().slice(0, MAX_TEXT), note: unescapeText(ev.DESCRIPTION?.value).trim().slice(0, 800) };
}

// ---- writing -------------------------------------------------------------------------------------------------------

function fold(line) {
  const out = []; let rest = line;
  while (rest.length > 73) { out.push(rest.slice(0, 73)); rest = ` ${rest.slice(73)}`; }
  out.push(rest);
  return out.join("\r\n");
}
const stamp = (date, time) => date.replace(/-/g, "") + (time ? `T${time.replace(":", "")}00` : "");
const RRULE = { daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY" };

/** A calendar file of dated items. Times are written as the home's local wall clock (floating), so every calendar app shows them as typed. */
export function buildICS(items, { now = new Date(), calName = "INFINITIX" } = {}) {
  const dtstamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//INFINITIX//Smart Secretary//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${escapeText(calName)}`];
  for (const it of items) {
    if (!it.date || !it.title) continue;
    out.push("BEGIN:VEVENT", `UID:${it.id}@infinitix`, `DTSTAMP:${dtstamp}`);
    if (it.time) {
      out.push(`DTSTART:${stamp(it.date, it.time)}`);
      if (it.end) out.push(`DTEND:${stamp(it.date, it.end)}`);
    } else {
      const next = new Date(Date.parse(`${it.date}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
      out.push(`DTSTART;VALUE=DATE:${stamp(it.date)}`, `DTEND;VALUE=DATE:${stamp(next)}`);
    }
    out.push(`SUMMARY:${escapeText(it.title)}`);
    if (RRULE[it.repeat]) out.push(`RRULE:FREQ=${RRULE[it.repeat]}`);   // a Hebrew-date repeat has no equivalent: only its first date is exported
    if (it.place) out.push(`LOCATION:${escapeText(it.place)}`);
    if (it.note) out.push(`DESCRIPTION:${escapeText(it.note)}`);
    out.push("END:VEVENT");
  }
  out.push("END:VCALENDAR");
  return out.map(fold).join("\r\n") + "\r\n";
}
