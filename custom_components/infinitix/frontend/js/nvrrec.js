// INFINITIX CAMERA, recordings: a player, the timeline of a day, a calendar and the log of the day.
// The video element is made once and moved along with every redraw.  While it plays, only what follows the time is repainted.
import { esc, locale } from "./util.js";
import { S, D, nameOf, errorText, pictures, row, clock } from "./nvr.js";
import { ZOOMS, SPEEDS, dayOf, moveDay, isoDay, monthCells, windowAt, recordedFrom, clockAt, videoAt, kindOf, eventAt, nextEvent } from "./nvrlogic.js";

export const LAG = 40;   // Frigate writes a recording in pieces: the last moments are not there yet
const HLS = 1800, MP4 = 300;   // seconds asked for at once; an MP4 is put together before it starts, so it stays short
export const span = (hls) => (hls ? HLS : MP4);
const now = () => Date.now() / 1000;
const R = (app) => (S(app).rec ||= { cam: "", at: 0, day: { start: 0, end: 0 }, zoom: ZOOMS[0], win: null, gaps: [], motion: [], events: [], more: false, days: null, cal: null, speed: 1, on: false, src: null, msg: "", shown: 40, len: 60, drag: false });
const here = (app) => app._view.name === "nvr" && S(app).tab === "rec" && !S(app).cam;
const last = (r) => Math.min(r.day.end, now() - LAG);
const q = (app, x) => app._app.querySelector(x);
export const fmt = (app, t, o) => new Intl.DateTimeFormat(locale(app.lang), o).format(new Date(t * 1000));
export const hm = (app, t) => fmt(app, t, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const time = (app, t) => fmt(app, t, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

// ---- what the server knows about a day ----
export function openRec(app, { cam, at, play = false, event = null } = {}) {
  const s = S(app), r = R(app), cams = D(app).cameras.map((c) => c.id);
  s.tab = "rec"; s.cam = "";
  const was = r.cam; r.cam = cams.includes(cam) ? cam : cams.includes(r.cam) ? r.cam : cams[0] || "";
  const t = at || r.at || now() - 600, day = dayOf(t), other = was !== r.cam || day.start !== r.day.start || !r.days;
  r.on = play; r.day = day; r.at = t; clearTimeout(r.soon); r.wait = event && now() - LAG < at + 8 ? event : null;
  if (other) { r.events = []; r.gaps = []; r.motion = []; r.shown = 40; drop(app); }
  if (!r.cal || at) { const d = new Date(t * 1000); r.cal = [d.getFullYear(), d.getMonth()]; }
  r.win = windowAt(t, r.zoom, day); app.render();
  if (!r.cam) return undefined;
  if (was !== r.cam || !r.days) loadDays(app);
  return loadDay(app).then((ok) => ok && (r.wait ? poster(app, r.wait) : seek(app, r.at)));
}
async function loadDays(app) {
  const r = R(app), cam = r.cam; r.days = new Set();
  try { const got = await app.callWS({ type: "infinitix/nvr/days", camera: cam, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }); if (r.cam !== cam) return; r.days = new Set(got); } catch { return; }
  if (here(app)) app.render();
}
async function loadDay(app) {
  const r = R(app), key = r.key = {}; r.busy = true; r.err = "";
  try { const d = await app.callWS({ type: "infinitix/nvr/day", camera: r.cam, start: r.day.start, end: r.day.end }); if (r.key !== key) return false; Object.assign(r, { gaps: d.gaps, motion: d.motion, events: d.events, more: d.more }); } catch (e) { if (r.key !== key) return false; r.err = errorText(app, e); }
  r.busy = false; if (here(app)) app.render();
  return !r.err;
}

// ---- the player ----
function stage(app) {
  const r = R(app); if (r.stage) return r.stage;
  const el = r.stage = document.createElement("div"); el.className = "nv-big nv-stage";
  el.innerHTML = '<video playsinline preload="auto"></video><p class="nv-msg" role="status" hidden></p>';
  const v = r.video = el.firstChild;
  v.addEventListener("timeupdate", () => { if (r.src?.ready && !r.drag && !v.seeking) { r.at = clockAt(r.src.pieces, v.currentTime); follow(app); } });
  v.addEventListener("loadedmetadata", () => { if (!r.src) return; r.src.ready = true; v.playbackRate = r.speed; say(app, ""); });
  v.addEventListener("ended", () => r.src && r.on && seek(app, r.src.end + 0.5));
  v.addEventListener("error", () => { const x = r.src; if (!x || !v.getAttribute("src")) return; if (x.hls && !r.noHls) { r.noHls = true; load(app, r.at); } else { r.on = false; say(app, app.t("nv_noplay")); follow(app); } });
  return el;
}
function say(app, text) { const r = R(app), p = r.stage?.lastChild; r.msg = text; if (p) { p.hidden = !text; p.textContent = text; r.video.style.visibility = text ? "hidden" : ""; } }
/** Forgets the video that is open. */
function drop(app) { const r = R(app), v = r.video; r.src = null; r.load = null; if (v?.getAttribute("src")) { v.pause(); v.removeAttribute("src"); v.load(); } }
function run(app) {
  const r = R(app), v = r.video; if (!r.on || !v) return;
  v.play()?.catch((e) => { if (e?.name !== "NotAllowedError" || v.muted) return; v.muted = true; v.play().catch(() => { r.on = false; follow(app); }); });   // some phones start a video with sound only on a touch
}
/** A moment that is not written yet: its picture first, and the recording by itself as soon as it is there. */
async function poster(app, e) {
  const r = R(app); stage(app); r.on = false; say(app, app.t("nm_soon")); follow(app);
  const again = () => { r.soon = setTimeout(() => { if (r.wait !== e || !here(app)) return; if (now() - LAG > e.start + 3) { r.wait = null; r.stage.style.backgroundImage = ""; openRec(app, { cam: e.camera, at: e.start - 5, play: true }); } else again(); }, 2000); }; again();
  try { const p = await app._hass.fetchWithAuth(`/api/infinitix/nvr/event/${e.id}?big=1`); if (p.ok && r.wait === e) { const u = URL.createObjectURL(await p.blob()); r.stage.style.backgroundImage = `url("${u}")`; setTimeout(() => URL.revokeObjectURL(u), 120000); } } catch { /* the words stay */ }
}
/** Goes to a moment; where nothing was recorded, to the first recording after it. */
function seek(app, t) {
  const r = R(app); if (r.wait) { r.wait = null; r.stage.style.backgroundImage = ""; }
  const end = last(r), to = recordedFrom(r.gaps, Math.max(r.day.start, Math.min(t, r.day.end)), end);
  if (to === null) { r.on = false; r.at = Math.min(t, r.day.end); drop(app); say(app, app.t(t >= now() - LAG - 5 ? "nr_now" : "nr_nothing")); return follow(app); }
  if (to - t > 2 && r.on) app.toast(app.t("nr_skipped", { t: hm(app, to) }));
  r.at = to; r.win = inside(r, to) ? r.win : windowAt(to, r.zoom, r.day); follow(app);
  const v = r.video, at = r.src?.ready ? videoAt(r.src.pieces, to) : null;
  if (at !== null && [...Array(v.seekable.length).keys()].some((i) => at >= v.seekable.start(i) && at <= v.seekable.end(i))) { v.currentTime = at; say(app, ""); return run(app); }
  return load(app, to);
}
async function load(app, t) {
  const r = R(app), me = r.load = {}, v = (stage(app), r.video), hls = !r.noHls && !!v.canPlayType("application/vnd.apple.mpegurl");
  r.src = null; v.pause(); say(app, app.t("nv_loading"));
  const end = Math.min(t + (hls ? HLS : MP4), last(r));
  let got; try { got = end - t > 1 ? await app.callWS({ type: "infinitix/nvr/play", camera: r.cam, start: t, end }) : { pieces: [] }; } catch (e) { if (r.load === me) { r.on = false; say(app, errorText(app, e)); follow(app); } return; }
  if (r.load !== me) return;
  if (!got.pieces.length) { r.gaps.push([t - 1, end]); seek(app, end); return; }
  r.src = { pieces: got.pieces, end, hls, ready: false };
  v.src = app._hass.hassUrl ? app._hass.hassUrl(hls ? got.hls : got.mp4) : hls ? got.hls : got.mp4;
  run(app); follow(app);
}
export function recStop(app) { const r = S(app).rec; if (r) { r.on = false; drop(app); } }

// ---- what follows the time ----
const inside = (r, t) => r.win && t >= r.win.from && t <= r.win.to;
const X = (r, t) => ((t - r.win.from) / (r.win.to - r.win.from)) * 100;
function follow(app) {
  const r = R(app); if (!here(app)) return;
  if (!r.drag && !inside(r, r.at)) { r.win = windowAt(r.at, r.zoom, r.day); const b = q(app, "[data-nvtlbox]"); if (b) b.innerHTML = lineHTML(app, r); }
  const line = q(app, "[data-nvtl]"); if (!line) return;
  line.querySelector(".now").style.left = `${Math.max(0, Math.min(100, X(r, r.at)))}%`; line.setAttribute("aria-valuetext", time(app, r.at)); line.setAttribute("aria-valuenow", Math.round(r.at - r.day.start));
  q(app, "[data-nvclock]").textContent = time(app, r.at); q(app, "[data-act=nv-rplay]").textContent = app.t(r.on ? "nr_pause" : "nv_play");
  const e = eventAt(r.events, r.cam, r.at)?.id || "";
  if (e !== r.cur) { r.cur = e; app._app.querySelectorAll(".nv-log .nv-ev").forEach((x) => (x.dataset.id === e ? x.setAttribute("aria-current", "true") : x.removeAttribute("aria-current"))); }
}
export function lineHTML(app, r, mark = "data-nvtl", label = app.t("nr_line", { c: nameOf(app, r.cam) })) {
  const { from, to } = r.win, seg = (a, b, c, extra = "") => { const l = Math.max(0, X(r, a)), w = Math.min(100, X(r, b)) - l; return w > 0 ? `<i class="${c}" style="left:${l.toFixed(3)}%;width:${w.toFixed(3)}%${extra}"></i>` : ""; };
  const end = Math.max(r.day.start, last(r)), least = (to - from) / 200;
  const marks = r.events.filter((e) => !r.cam || e.camera === r.cam).map((e) => [e.start, Math.max(e.end || 0, e.start + least), kindOf(e)]).sort((a, b) => (a[2] === "person") - (b[2] === "person"));
  return `<div class="nv-tl" ${mark} role="slider" tabindex="0" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${Math.round(r.day.end - r.day.start)}" aria-valuenow="${Math.round(r.at - r.day.start)}" aria-valuetext="${esc(time(app, r.at))}">
    ${r.busy ? "" : seg(r.day.start, end, "rec")}${r.gaps.map((g) => seg(g[0], g[1], "gap")).join("")}${r.motion.map(([t, v]) => seg(t, t + 120, "motion", `;height:${Math.round(8 + v * 0.34)}%`)).join("")}${marks.map((m) => seg(m[0], m[1], m[2])).join("")}${seg(end, r.day.end, "later")}<i class="now" style="left:${Math.max(0, Math.min(100, X(r, r.at)))}%"></i></div>
    <div class="nv-hours">${[0, 1, 2, 3, 4].map((i) => `<span>${i === 4 && to === r.day.end ? "24:00" : hm(app, from + ((to - from) * i) / 4)}</span>`).join("")}</div>`;
}

// ---- the page ----
function calendarHTML(app, r) {
  const { t } = app, [y, m] = r.cal, first = app.lang === "ru" ? 1 : 0, today = isoDay(now()), mine = isoDay(r.day.start + 43200);
  const names = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale(app.lang), { weekday: "narrow" }).format(new Date(2023, 0, 1 + first + i)));
  return `<div class="panel nv-cal"><div class="row"><button class="btn" data-act="nv-rmonth" data-d="-1" aria-label="${esc(t("nr_month_back"))}">‹</button><h2>${esc(new Intl.DateTimeFormat(locale(app.lang), { month: "long", year: "numeric" }).format(new Date(y, m, 1)))}</h2><button class="btn" data-act="nv-rmonth" data-d="1" aria-label="${esc(t("nr_month_on"))}">›</button></div>
    <div class="nv-month">${names.map((n) => `<span aria-hidden="true">${esc(n)}</span>`).join("")}${monthCells(y, m, first).map((d) => { if (!d) return "<span></span>"; const at = new Date(y, m, d, 12) / 1000, iso = isoDay(at), has = r.days?.has(iso); return `<button data-act="nv-rday" data-t="${at}" aria-pressed="${iso === mine}" ${iso === today ? 'aria-current="date"' : ""} ${has || iso === today ? "" : "disabled"} aria-label="${esc(fmt(app, at, { day: "numeric", month: "long" }))}, ${esc(t(has ? "nr_has" : "nr_has_not"))}">${d}${has ? "<u></u>" : ""}</button>`; }).join("")}</div><p class="muted small">${esc(t("nr_cal_d"))}</p></div>`;
}
export function recHTML(app, cams) {
  const { t } = app, r = R(app); if (!r.cam || !r.win) return `<p class="muted">${esc(t("nv_loading"))}</p>`;
  const cur = eventAt(r.events, r.cam, r.at)?.id; r.cur = cur || "";
  const chip = (act, v, on, text) => `<button class="chip" data-act="${act}" data-v="${v}" aria-pressed="${on}">${esc(text)}</button>`;
  const label = r.day.start === dayOf(now()).start ? t("nr_today") : fmt(app, r.day.start + 43200, { weekday: "long", day: "numeric", month: "long" });
  return `<div class="nv-recs"><section>
    <div class="row nv-strip" role="group" aria-label="${esc(t("nv_cam"))}">${cams.map((c) => chip("nv-rcam", esc(c.id), c.id === r.cam, c.name)).join("")}</div>
    <div data-nvstage></div>
    <div class="panel"><div class="row spread"><div><b class="nv-clock" data-nvclock>${esc(time(app, r.at))}</b> <span class="muted">${esc(label)}</span></div><div class="row" role="group" aria-label="${esc(t("nr_zoom"))}">${ZOOMS.map((z, i) => chip("nv-rzoom", z, r.zoom === z, t(`nr_z${i}`))).join("")}</div></div>
      ${r.err ? `<p class="note" role="alert">${esc(r.err)}</p>` : ""}<div data-nvtlbox>${lineHTML(app, r)}</div>
      <div class="row nv-keys"><button class="btn" data-act="nv-rev" data-d="-1">${esc(t("nr_prev"))}</button><button class="btn" data-act="nv-rskip" data-d="-10">${esc(t("nr_back10"))}</button><button class="btn primary" data-act="nv-rplay">${esc(t(r.on ? "nr_pause" : "nv_play"))}</button><button class="btn" data-act="nv-rskip" data-d="10">${esc(t("nr_on10"))}</button><button class="btn" data-act="nv-rev" data-d="1">${esc(t("nr_next"))}</button></div>
      <div class="row spread"><div class="row" role="group" aria-label="${esc(t("nr_speed"))}">${SPEEDS.map((v) => chip("nv-rspeed", v, r.speed === v, `×${v}`)).join("")}</div><button class="btn" data-act="nv-rfull">${esc(t("nv_full"))}</button></div>
      ${D(app).download ? `<div class="row"><label class="row">${esc(t("nr_save_from"))} <select class="input" data-act="nv-rlen">${[30, 60, 300, 600, 1800].map((v) => `<option value="${v}" ${r.len === v ? "selected" : ""}>${esc(v < 60 ? t("nr_sec", { n: v }) : t("nr_min", { n: v / 60 }))}</option>`).join("")}</select></label><button class="btn" data-act="nv-rsave" ${r.saving ? "disabled" : ""}>${esc(t(r.saving ? "nr_saving" : "nr_save"))}</button></div>` : ""}
      <ul class="nv-legend">${["person", "object", "motion"].map((k) => `<li data-kind="${k}">${esc(t(k === "motion" ? "nr_motion" : `nv_k_${k}`))}</li>`).join("")}<li class="gap">${esc(t("nr_gap"))}</li></ul></div></section>
    <section class="nv-side">${calendarHTML(app, r)}<div class="panel nv-log"><h2>${esc(t("nr_log"))}, ${esc(label)}</h2>${r.busy ? `<p class="muted">${esc(t("nv_loading"))}</p>` : r.events.length ? `<div class="nv-scroll">${r.events.slice(0, r.shown).map((e) => row(app, e, e.id === cur, true)).join("")}${r.events.length > r.shown ? `<button class="btn" data-act="nv-rmore">${esc(t("nv_more"))}</button>` : r.more ? `<p class="muted small">${esc(t("nr_many"))}</p>` : ""}</div>` : `<p class="muted">${esc(t("nr_quiet"))}</p>`}</div></section></div>`;
}
/** After every redraw: the player goes back to its place and goes on. */
export function recMount(app) {
  const r = S(app).rec; if (!r) return;
  const at = here(app) ? q(app, "[data-nvstage]") : null;
  if (!at) { if (r.stage?.isConnected || r.on) { r.on = false; r.video?.pause(); r.stage?.remove(); } return; }
  at.append(stage(app)); if (r.src) run(app);
}
export function recBind(app) {
  let g = null;
  const to = (e) => { const r = R(app), b = g.el.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); r.at = Math.min(r.win.from + x * (r.win.to - r.win.from), Math.max(r.day.start, last(r))); follow(app); };
  const done = (e, ok) => { if (!g || e.pointerId !== g.id) return; const r = R(app); g = null; r.drag = false; if (ok) seek(app, r.at); };
  app._app.addEventListener("pointerdown", (e) => { const el = e.target.closest?.("[data-nvtl]"); if (!el || e.button || g) return; g = { el, id: e.pointerId }; R(app).drag = true; try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ } to(e); });
  app._app.addEventListener("pointermove", (e) => { if (g && e.pointerId === g.id) to(e); });
  app._app.addEventListener("pointerup", (e) => done(e, true));
  app._app.addEventListener("pointercancel", (e) => done(e, false));
  app._app.addEventListener("keydown", (e) => {
    if (!e.target.matches?.("[data-nvtl]")) return; const r = R(app), n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 12, PageDown: -12 }[e.key];
    if (n) { e.preventDefault(); seek(app, r.at + (n * (r.win.to - r.win.from)) / 288); q(app, "[data-nvtl]")?.focus(); }
  });
}
async function save(app) {
  const r = R(app), { t } = app; r.saving = true; app.render();
  try {
    const { url } = await app.callWS({ type: "infinitix/nvr/download", camera: r.cam, start: r.at, end: Math.min(r.at + r.len, last(r)) });
    const a = document.createElement("a"); a.href = app._hass.hassUrl ? app._hass.hassUrl(url) : url; a.download = ""; document.body.append(a); a.click(); a.remove(); app.toast(t("nr_saved"));
  } catch (e) { app.toast(e?.code === "invalid" ? t("nr_nothing") : errorText(app, e), true); }
  r.saving = false; app.render();
}
export function recAct(app, what, el) {
  const r = R(app), n = Number(el.dataset.d || el.dataset.v || 0);
  switch (what) {
    case "nv-rcam": return openRec(app, { cam: el.dataset.v, at: r.at, play: r.on });
    case "nv-rzoom": r.zoom = n; r.win = windowAt(r.at, n, r.day); return app.render();
    case "nv-rspeed": r.speed = n; if (r.video) r.video.playbackRate = n; return app.render();
    case "nv-rplay": r.on = !r.on; if (!r.on) { r.video?.pause(); return follow(app); } return r.src ? (run(app), follow(app)) : seek(app, r.at);
    case "nv-rskip": return seek(app, r.at + n);
    case "nv-rev": { const t = nextEvent(r.events, r.cam, r.at, n); if (t === undefined) return app.toast(app.t("nr_no_more")); r.on = true; return seek(app, t); }
    case "nv-rmonth": { const d = new Date(r.cal[0], r.cal[1] + n, 1); r.cal = [d.getFullYear(), d.getMonth()]; return app.render(); }
    case "nv-rday": { const day = dayOf(Number(el.dataset.t)), t = day.start + (r.at - r.day.start); return openRec(app, { cam: r.cam, at: Math.max(day.start, Math.min(t, day.end - 1, now() - LAG - 60)), play: r.on }); }
    case "nv-rmore": r.shown += 60; app.render(); return pictures(app);
    case "nv-rlen": r.len = Number(el.value); return undefined;
    case "nv-rsave": return save(app);
    case "nv-rfull": { const v = r.stage; const go = v?.requestFullscreen ? v.requestFullscreen() : r.video?.webkitEnterFullscreen?.(); return go?.catch?.(() => {}); }
  }
  return undefined;
}
