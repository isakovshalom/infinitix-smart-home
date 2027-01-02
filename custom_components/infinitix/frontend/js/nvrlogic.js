// INFINITIX CAMERA: the thinking behind the camera wall.  Pure functions (tests/js/nvr.test.mjs).
export const LAYOUTS = [1, 4, 8, 16];
export const KINDS = ["person", "motion", "object"];
/** Labels with a word of their own; any other label is shown as the server calls it. */
export const LABELS = ["person", "car", "dog", "cat", "truck", "motorcycle", "bicycle", "bus", "bird", "package", "face", "license_plate"];
export const labelName = (t, l) => (LABELS.includes(l) ? t(`nv_l_${l}`) : String(l || "").replace(/_/g, " "));

/** The cameras in this person's order; a camera that is new comes last, one that is gone is left out. */
export function ordered(cams, order = []) {
  const by = new Map(cams.map((c) => [c.id, c]));
  return [...order.filter((id) => by.has(id)), ...cams.map((c) => c.id).filter((id) => !order.includes(id))].map((id) => by.get(id));
}
/** Two cameras change places. */
export function swapped(ids, a, b) {
  const i = ids.indexOf(a), j = ids.indexOf(b), out = [...ids];
  if (i >= 0 && j >= 0) [out[i], out[j]] = [out[j], out[i]];
  return out;
}
export const pages = (count, n) => Math.max(1, Math.ceil(count / n));
export const pageOf = (list, n, page) => list.slice(page * n, page * n + n);
/** How many pictures may be live at once.  A phone decodes few videos well; the rest show a picture that is renewed. */
/** The large view: the pictures fill the whole space.  A picture may lose a little at its edges for that (between 3:2 and 9:4), never more;
 *  an arrangement with an empty place has to be clearly larger to be chosen. */
export function fillCells(n, w, h, gap) {
  let best = { cols: 1, width: 0, height: 0, score: 0 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.ceil(n / cols), cw = (w - gap * (cols - 1)) / cols, ch = (h - gap * (rows - 1)) / rows;
    const width = Math.floor(Math.min(cw, ch * 2.25)), height = Math.floor(Math.min(ch, cw / 1.5)), score = width * height * (n % cols ? 0.8 : 1);
    if (score > best.score) best = { cols, width, height, score };
  }
  return best;
}
export const liveLimit = (phone) => (phone ? 6 : 16);
/** What to call the light around a picture: a name when it is known, else what was seen. */
export function lightText(t, light) {
  if (!light) return "";
  if (light.kind === "motion") return t("nv_motion");
  return light.name || labelName(t, light.label);
}
export const title = (t, e) => e.name || (e.label === "person" ? t("nv_unknown") : labelName(t, e.label));

// ---- recordings: every time is in seconds since 1970 ----
export const DAYS = 86400, PRESETS = [86400, 21600, 3600, 600, 60], SPEEDS = [0.5, 1, 2, 4, 8];
/** The day around a moment, by the clock of this device; 23 or 25 hours long when the clock changes. */
export function dayOf(t) {
  const d = new Date(t * 1000); d.setHours(0, 0, 0, 0); const start = d / 1000; d.setDate(d.getDate() + 1);
  return { start, end: d / 1000 };
}
export const moveDay = (start, n) => { const d = new Date(start * 1000); d.setDate(d.getDate() + n); d.setHours(0, 0, 0, 0); return d / 1000; };
export const isoDay = (t) => { const d = new Date(t * 1000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** The cells of a month: empty ones before the first, then the days.  `first` is the weekday the week starts with (0 = Sunday). */
export function monthCells(y, m, first = 0) {
  const lead = (new Date(y, m, 1).getDay() - first + 7) % 7, n = new Date(y, m + 1, 0).getDate();
  return [...Array(lead).fill(0), ...Array.from({ length: n }, (_, i) => i + 1)];
}
/** What the timeline shows: the whole day, or so much time that the moment stands at `frac` of the line (it may reach over midnight). */
export const tapeWindow = (at, zoom, day, frac = 0.5) => (zoom >= DAYS ? { from: day.start, to: day.end } : { from: at - zoom * frac, to: at + zoom * (1 - frac) });
const STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600];
/** The time between two written times: about five of them fit on a phone. */
/** `most`: how many hours fit beside each other without touching. */
export const tickStep = (wide, most = 5) => STEPS.find((s) => s >= wide / most - 1) || 21600;
/** The round times between two moments, counted from the start of the day. */
export function ticks(from, to, step, start) { const out = []; for (let n = Math.ceil((from - start) / step - 1e-6); start + n * step <= to + 1e-6; n++) out.push(start + n * step); return out; }
/** From half a minute to a day; nearly a day is a day. */
/** One step closer (1) or away (-1): the next ready-made width. */
export const stepZoom = (z, d) => (d > 0 ? [...PRESETS, 30].find((p) => p < z - 1) ?? 30 : [...PRESETS].reverse().find((p) => p > z + 1) ?? DAYS);
/** The width in words: a day, 6 hours, 10 minutes, 30 seconds. */
export function widthText(t, z) {
  if (z >= DAYS) return t("nr_z0"); if (z === 60) return t("nr_z4");
  const [k, n] = z >= 5400 ? ["h", Math.round(z / 3600)] : z >= 90 ? ["m", Math.round(z / 60)] : ["s", Math.round(z)];
  return z === 3600 || (k === "h" && n === 1) ? t("nr_z2") : t(`nr_w_${k}`, { n });
}
export const clampZoom = (z) => (z > DAYS * 0.7 ? DAYS : Math.max(30, Math.round(z)));
/** The first moment from `t` on that was recorded; null when nothing comes any more. */
export function recordedFrom(gaps, t, end) {
  for (const [a, b] of gaps) if (t >= a && t < b) t = b + 1;
  return t < end ? t : null;
}
/** Where the clock stood at second `v` of a video that was put together from pieces [from, to, seconds]. */
export function clockAt(pieces, v) {
  for (const [a, b, d] of pieces) { if (v <= d) return a + (b - a) * (d ? v / d : 0); v -= d; }
  return pieces.length ? pieces[pieces.length - 1][1] : 0;
}
/** The other way round; null when that moment is not in the video. */
export function videoAt(pieces, t) {
  let v = 0;
  for (const [a, b, d] of pieces) { if (t >= a && t <= b) return v + d * ((t - a) / (b - a || 1)); v += d; }
  return null;
}
export const kindOf = (e) => (e.label === "person" || e.label === "face" ? "person" : "object");
/** The event whose time it is now, for the log beside the player. */
export const eventAt = (events, cam, t) => events.find((e) => e.camera === cam && t >= e.start - 6 && t <= (e.end || e.start + 10) + 5);
export function nextEvent(events, cam, t, dir) {
  const starts = events.filter((e) => !cam || e.camera === cam).map((e) => e.start - 5).sort((a, b) => a - b);
  return dir > 0 ? starts.find((x) => x > t + 2) : starts.filter((x) => x < t - 2).pop();
}

// ---- the timeline under the live pictures ----
export const gapAt = (gaps, t) => gaps.some(([a, b]) => t >= a && t < b);
/** The times in which none of the cameras recorded. */
export function commonGaps(lists) {
  if (!lists.length) return [];
  const merged = (l) => { const out = []; for (const [a, b] of [...l].sort((x, y) => x[0] - y[0])) { const p = out[out.length - 1]; if (p && a <= p[1] + 1) p[1] = Math.max(p[1], b); else out.push([a, b]); } return out; };
  return lists.map(merged).reduce((x, y) => x.flatMap(([a, b]) => y.map(([c, d]) => [Math.max(a, c), Math.min(b, d)]).filter(([e, f]) => f > e)));
}
/** What shows a moment without loading its recording: a second of an hour's small video, or one small picture. */
export function previewAt({ previews = [], frames = [] }, t) {
  const clip = previews.findIndex(([a, b]) => t >= a && t <= b);
  if (clip >= 0) return { clip, at: t - previews[clip][0] };
  let frame = -1; for (let i = 0, j = frames.length - 1; i <= j;) { const m = (i + j) >> 1; if (frames[m] <= t) { frame = m; i = m + 1; } else j = m - 1; }
  if (frame >= 0) return { frame };
  const n = previews.findLastIndex(([, b]) => b < t && t - b < 120);   // the moment between an hour's video and the first picture of the next hour
  if (n >= 0) return { clip: n, at: previews[n][1] - previews[n][0] };
  return frames.length && frames[0] - t < 120 ? { frame: 0 } : null;
}
/** Which cameras play their recording: those that already do go on, the free places go to the first ones. */
export function fullSet(open, was, n) {
  const keep = was.filter((id) => open.includes(id)).slice(0, n);
  return [...keep, ...open.filter((id) => !keep.includes(id)).slice(0, n - keep.length)];
}
export const seekable = (v, at) => [...Array(v.seekable.length).keys()].some((i) => at >= v.seekable.start(i) && at <= v.seekable.end(i));

// ---- the disk: everything in megabytes ----
/** What one camera will take with these days: all the time, then only movement, then only objects.  `sure`: nothing had to be guessed. */
export function needs(cam, days) {
  const { always, motion, object } = days, day = cam.hour * 24, more = (d, from) => Math.max(0, d - from);
  const guess = { motion: cam.motion ?? 0.3, object: cam.object ?? 0.1 };   // unknown: a third and a tenth of the day, and said to be a guess
  return {
    mb: day * (always + guess.motion * more(motion, always) + guess.object * more(object, Math.max(always, motion))),
    sure: cam.hour > 0 && !(more(motion, always) && cam.motion === null) && !(more(object, Math.max(always, motion)) && cam.object === null),
  };
}
/** All cameras together, one of them (or all, with "") with other days than now. */
export function plan(info, scope = "", days = null) {
  const rows = info.cameras.map((c) => needs(c, days && (!scope || scope === c.id) ? days : c.days));
  const room = info.disk ? Math.max(0, info.disk.free + info.cameras.reduce((n, c) => n + c.used, 0) - info.keep) : null, hour = info.cameras.reduce((n, c) => n + c.hour, 0);
  return { need: rows.reduce((n, r) => n + r.mb, 0), sure: rows.every((r) => r.sure), room, fits: room === null ? null : rows.reduce((n, r) => n + r.mb, 0) <= room, all: room !== null && hour ? room / (hour * 24) : null };
}
/** Before there is a server: days of continuous recording for a disk.  Makers count a terabyte as 1000 gigabytes; a tenth stays free. */
export const daysFor = (tb, cams, mbit) => (tb * 1e12 * 0.9) / ((cams * mbit * 1e6 * 86400) / 8);

// ---- faces ----
/** How many pictures a person has, in three steps (0: none). */
export const strength = (n) => (n >= 20 ? 3 : n >= 8 ? 2 : n ? 1 : 0);
/** The people whom somebody hears about: nobody, chosen ones, or everybody. */
export const peopleChoice = (n, all) => (!n.kinds.includes("known") ? [] : n.people === null || n.people === undefined ? all : all.filter((p) => n.people.includes(p)));
/** Is this face good to learn from?  A rough look at the picture itself: night (no colour), small, blur, or ok. */
export function quality(px, w, h) {
  const g = new Float32Array(w * h); let colour = 0;
  for (let i = 0, p = 0; i < g.length; i++, p += 4) { const r = px[p], gr = px[p + 1], b = px[p + 2]; g[i] = 0.3 * r + 0.59 * gr + 0.11 * b; colour += Math.max(r, gr, b) - Math.min(r, gr, b); }
  if (colour / g.length < 6) return "night";
  if (Math.min(w, h) < 48) return "small";
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, v = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4 * g[i]; sum += v; sq += v * v; n++; }
  return sq / n - (sum / n) ** 2 < 40 ? "blur" : "ok";
}

/** Is this point inside the area?  Frigate asks the same of the point between the feet. */
export function inArea(points, [x, y]) {
  let on = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [a, b] = points[i], [c, d] = points[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) on = !on; }
  return on;
}
/** Do two sides of the area cross each other? */
export function crossed(points) {
  const n = points.length, side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = points[i], b = points[i + 1], c = points[j], d = points[(j + 1) % n];
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
  }
  return false;
}
/** What one person chose for one camera: "all" like the general choice, "own", or "no". */
export const camMode = (n, id) => (n.cameras && !n.cameras.includes(id) ? "no" : !n.each?.[id]?.kinds ? "all" : n.each[id].kinds.length ? "own" : "no");
/** The choice after one change.  The older list of cameras becomes a choice for each camera. */
export function camChoice(n, ids, id, change) {
  const each = { ...(n.each || {}) };
  if (n.cameras) for (const c of ids) if (!n.cameras.includes(c)) each[c] = { kinds: [], zones: [] };
  each[id] = { kinds: null, zones: [], ...(each[id] || {}), ...change };
  return { ...n, cameras: null, each };
}

/** The last recorded moment before `t`; null when there is none that day. */
export function recordedBefore(gaps, t, start) {
  for (const [a, b] of [...gaps].sort((x, y) => y[0] - x[0])) if (t > a && t <= b + 2) t = a - 1;
  return t > start ? t : null;
}
