// Energy overview maths (0.38.0).  Pure functions: no DOM, no Home Assistant calls, so they are unit-tested.
// Every number comes from Home Assistant statistics; the forecast is a straight-line estimate and the category split is a guess
// from the device name unless the technician picked a category, and the page says so.

export const DAY = 864e5;
export const CATEGORIES = ["ac", "light", "boiler", "kitchen", "outlets", "ev", "other"];

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

/** The selected period and the one before it (same length), as Dates.  `key`: today | yesterday | 7d | 30d | month | custom. */
export function rangeOf(key, now = new Date(), custom = null) {
  const t0 = startOfDay(now);
  let start, end;
  if (key === "yesterday") { start = new Date(t0 - DAY); end = t0; }
  else if (key === "7d") { start = new Date(t0 - 6 * DAY); end = new Date(now); }
  else if (key === "30d") { start = new Date(t0 - 29 * DAY); end = new Date(now); }
  else if (key === "month") { start = new Date(now.getFullYear(), now.getMonth(), 1); end = new Date(now); }
  else if (key === "custom" && custom?.from && custom?.to) {
    start = startOfDay(new Date(custom.from + "T00:00:00")); end = new Date(new Date(custom.to + "T00:00:00").getTime() + DAY);
    if (!(end > start)) return rangeOf("today", now);
    if (end > now) end = new Date(now);
  } else { key = "today"; start = t0; end = new Date(now); }
  const len = end - start;
  const prevEnd = key === "month" ? new Date(start) : new Date(start), prevStart = key === "month" ? new Date(start.getFullYear(), start.getMonth() - 1, 1) : new Date(start - len);
  // month: compare with the same elapsed time of the previous month
  const prevMonthEnd = key === "month" ? new Date(Math.min(prevStart.getTime() + len, start.getTime())) : prevEnd;
  return { key, start, end, prevStart, prevEnd: prevMonthEnd, hourly: key === "today" || key === "yesterday" || len <= DAY + 1 };
}

/** Add the `change` of several statistics together, keyed by bucket start (ms).  Rows: {start, change}. */
export function sumSeries(byId) {
  const out = new Map();
  for (const rows of Object.values(byId || {})) for (const r of rows || []) {
    if (typeof r.change !== "number" || !Number.isFinite(r.change) || r.change < 0) continue;  // a reset or a gap is not consumption
    out.set(r.start, (out.get(r.start) || 0) + r.change);
  }
  return out;
}

export const sumBetween = (series, from, to) => { let s = 0, n = 0; for (const [ts, v] of series) if (ts >= from.getTime() && ts < to.getTime()) { s += v; n++; } return n ? s : null; };

export const pctChange = (cur, prev) => (cur == null || prev == null || prev <= 0 ? null : ((cur - prev) / prev) * 100);

/** Straight-line estimate of the month's total from what has been used so far; null before a full day of data. */
export function forecastMonth(monthKwh, now = new Date()) {
  if (monthKwh == null) return null;
  const start = new Date(now.getFullYear(), now.getMonth(), 1), days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const elapsed = (now - start) / DAY;
  return elapsed < 1 ? null : (monthKwh / elapsed) * days;
}

/** Hour of day (0–23) with the most consumption, from an hourly series; null when empty. */
export function peakHour(series) {
  let best = null;
  for (const [ts, v] of series) if (best == null || v > best.v) best = { h: new Date(ts).getHours(), v };
  return best && best.v > 0 ? best : null;
}

const KEYWORDS = [["ev", /(ev\b|טעינת רכב|רכב חשמלי|wallbox|charger|טעינה)/i], ["ac", /(מזגן|מיזוג|\bac\b|air.?cond|climate|heat.?pump|hvac)/i], ["boiler", /(דוד|boiler|water.?heater|מים חמים)/i],
  ["light", /(תאורה|אור|light|lamp|led)/i], ["kitchen", /(מטבח|תנור|מקרר|מדיח|מיקרו|kitchen|oven|fridge|dishwasher|microwave|kettle|קומקום)/i], ["outlets", /(שקע|outlet|socket|plug)/i]];
/** A guess from the name (labelled as a guess in the page); the technician's own choice always wins. */
export const guessCategory = (name = "") => (KEYWORDS.find(([, re]) => re.test(name)) || ["other"])[0];

/** Consumers by size: [{id,name,kwh}] → the biggest `n`, each with its share of the total (0–1). */
export function topConsumers(items, n = 5) {
  const list = (items || []).filter((x) => typeof x.kwh === "number" && x.kwh > 0).sort((a, b) => b.kwh - a.kwh);
  const total = list.reduce((a, x) => a + x.kwh, 0);
  return { total, top: list.slice(0, n).map((x) => ({ ...x, share: total ? x.kwh / total : 0 })) };
}

/** kWh per category.  `cats` = the technician's choices by statistic id; everything else is guessed from the name. */
export function byCategory(items, cats = {}) {
  const sums = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  for (const x of items || []) if (typeof x.kwh === "number" && x.kwh > 0) sums[cats[x.id] && CATEGORIES.includes(cats[x.id]) ? cats[x.id] : guessCategory(x.name)] += x.kwh;
  return sums;
}

/** Cumulative kWh by day of month from a day series, for the "this month vs last month" lines. */
export function cumulativeByDay(series, monthStart, upToDay = 31) {
  const days = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate(), out = [];
  let acc = 0;
  const perDay = new Map();
  for (const [ts, v] of series) { const d = new Date(ts); if (d.getFullYear() === monthStart.getFullYear() && d.getMonth() === monthStart.getMonth()) perDay.set(d.getDate(), (perDay.get(d.getDate()) || 0) + v); }
  for (let d = 1; d <= Math.min(days, upToDay); d++) { acc += perDay.get(d) || 0; out.push(acc); }
  return out;
}

/** Hourly values 0–23 (null where there is no data) from an hourly series restricted to one calendar day. */
export function hourlyOfDay(series, day) {
  const d0 = startOfDay(day).getTime(), out = Array(24).fill(null);
  for (const [ts, v] of series) if (ts >= d0 && ts < d0 + DAY) out[new Date(ts).getHours()] = (out[new Date(ts).getHours()] || 0) + v;
  return out;
}

// ----------------------------------------------------------------- tiny SVG charts (offline, no library)
const W = 320, H = 130, PAD = { l: 8, r: 8, t: 8, b: 18 };
const fx = (i, n) => PAD.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - PAD.l - PAD.r));
const yMax = (arrs) => Math.max(0.001, ...arrs.flat().filter((v) => v != null));
const fy = (v, m) => H - PAD.b - (v / m) * (H - PAD.t - PAD.b);
const num = (x) => Math.round(x * 10) / 10;

/** Bars: values[] (null = no data), labels[] shown under every `every`-th bar.  `esc` escapes label text. */
export function barsSVG(values, labels, { esc = (s) => s, every = 1, title = "" } = {}) {
  const m = yMax([values]), n = values.length, bw = Math.max(2, ((W - PAD.l - PAD.r) / Math.max(n, 1)) * 0.7);
  const bars = values.map((v, i) => v == null ? "" : `<rect class="ch-bar" x="${num(PAD.l + (i + 0.15) * ((W - PAD.l - PAD.r) / n))}" y="${num(fy(v, m))}" width="${num(bw)}" height="${num(H - PAD.b - fy(v, m))}" rx="2"><title>${esc(labels[i] ?? "")}: ${num(v)}</title></rect>`).join("");
  const lab = labels.map((l, i) => i % every ? "" : `<text class="ch-lab" x="${num(PAD.l + (i + 0.5) * ((W - PAD.l - PAD.r) / n))}" y="${H - 4}" text-anchor="middle">${esc(l)}</text>`).join("");
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}" preserveAspectRatio="none">${bars}${lab}</svg>`;
}

/** Lines: series = [{values[], cls}] on a shared scale. */
export function linesSVG(series, labels, { esc = (s) => s, every = 1, title = "" } = {}) {
  const m = yMax(series.map((s) => s.values)), paths = series.map((s) => {
    let d = "", pen = false;
    s.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${num(fx(i, s.values.length))} ${num(fy(v, m))} `; pen = true; });
    return d ? `<path class="ch-line ${s.cls}" d="${d.trim()}" fill="none"/>` : "";
  }).join("");
  const n = series[0]?.values.length || 0, lab = labels.map((l, i) => i % every ? "" : `<text class="ch-lab" x="${num(fx(i, n))}" y="${H - 4}" text-anchor="middle">${esc(l)}</text>`).join("");
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}" preserveAspectRatio="none">${paths}${lab}</svg>`;
}
