// INFINITIX CAMERA: the timeline under the live pictures.  One line for all pictures on the screen: dragging it shows light previews in every
// picture, letting go plays the recordings of that moment in the same places, and one button goes back to live.
import { esc } from "./util.js";
import { S, D, isPhone, clock, errorText, mountNvr } from "./nvr.js";
import { LAG, lineHTML, hm, time, fmt, span } from "./nvrrec.js";
import { ZOOMS, dayOf, moveDay, pastWindow, recordedFrom, videoAt, nextEvent, commonGaps, gapAt, previewAt, fullSet, seekable } from "./nvrlogic.js";

const TICK = 200, PATIENCE = 4000, REFRESH = 60000;
const now = () => Date.now() / 1000;
const q = (app, x) => app._app.querySelector(x);
const P = (app) => (S(app).past ||= { on: false, play: false, drag: false, at: now(), day: dayOf(now()), zoom: ZOOMS[1], win: null, cams: {}, gaps: [], events: [], layers: new Map(), full: [], key: "", till: 0, loaded: 0 });
const here = (app) => app._view.name === "nvr" && S(app).tab === "live" && !S(app).cam;
const last = (p) => Math.min(p.day.end, now() - LAG);
const url = (app, x) => (app._hass.hassUrl ? app._hass.hassUrl(x) : x);
const limit = (app) => (isPhone(app) ? 1 : 4);
export const pastOn = (app) => !!S(app).past?.on;

/** What lies over one picture of the wall while it shows the past: the light preview, and the recording above it. */
class Layer {
  constructor(app, tile) {
    this.app = app; this.tile = tile; this.id = tile.id;
    const make = (tag, cls) => { const x = document.createElement(tag); x.className = cls; x.hidden = true; if (tag === "video") { x.muted = true; x.playsInline = true; x.preload = "auto"; } tile.el.insertBefore(x, tile.tag); return x; };
    this.pv = make("video", "nv-pv"); this.pf = make("img", "nv-pf"); this.pf.alt = ""; this.rv = make("video", "nv-rv"); this.msg = make("span", "nv-off");
    this.pv.addEventListener("loadeddata", () => { this.pvOk = true; this.step(); });
    this.pv.addEventListener("seeked", () => this.step());
    this.pv.addEventListener("error", () => { if (this.pv.getAttribute("src")) { this.pvBad = this.pvUrl; this.words("nt_nopv"); } });
    for (const ev of ["load", "error"]) this.pf.addEventListener(ev, () => { this.pfBusy = false; if (ev === "load" && this.want === "frame") { this.pf.hidden = false; this.pv.hidden = true; this.words(""); } if (this.pfNext) this.frame(this.pfNext); });
    this.rv.addEventListener("loadedmetadata", () => { if (this.src) this.src.ready = true; });
    this.rv.addEventListener("error", () => { if (!this.src || !this.rv.getAttribute("src")) return; if (this.src.hls) P(app).noHls = true; else this.dead = true; this.release(); });
  }
  words(key) { this.msg.hidden = !key; this.msg.textContent = key ? this.app.t(key) : ""; }
  /** The light preview of a moment.  While a video still looks for one moment, only the newest wish is kept. */
  look(t) {
    const c = P(this.app).cams[this.id]; if (!c) { this.blank("nv_loading"); return; }
    if (gapAt(c.gaps, t)) { this.blank("nt_none"); return; }
    const x = previewAt(c, t);
    if (!x) { this.blank("nt_nopv"); return; }
    if (x.frame !== undefined) { this.want = "frame"; this.frame(url(this.app, `${c.base}/f${x.frame}.webp`)); return; }
    this.want = "video"; this.pfNext = ""; const src = url(this.app, `${c.base}/p${x.clip}.mp4`);
    if (src === this.pvBad) { this.blank("nt_nopv"); return; }
    this.goal = x.at; if (this.pvUrl !== src) { this.pvUrl = src; this.pvOk = false; this.pv.src = src; }
    this.step();
  }
  step() {
    if (!this.pvOk || this.want !== "video") return;
    if (this.pv.seeking) return;
    const to = Math.min(this.goal, Math.max(0, (this.pv.duration || 0) - 0.05));
    if (Math.abs(this.pv.currentTime - to) > 0.2) { this.pv.currentTime = to; return; }
    this.pv.hidden = false; this.pf.hidden = true; this.words("");
  }
  frame(u) { if (u === this.pfUrl) { this.pfNext = ""; if (!this.pfBusy) { this.pf.hidden = false; this.pv.hidden = true; this.words(""); } return; } if (this.pfBusy) { this.pfNext = u; return; } this.pfNext = ""; this.pfUrl = u; this.pfBusy = true; this.pf.src = u; }
  blank(key) { this.want = ""; this.pfNext = ""; this.pv.hidden = this.pf.hidden = true; this.words(key); }
  async open(t) {
    const p = P(this.app), me = this.job = {}; this.src = null; this.rv.hidden = true; this.rv.pause();
    const hls = !p.noHls && !!this.rv.canPlayType("application/vnd.apple.mpegurl"), end = Math.min(t + span(hls), last(p));
    let got; try { got = end - t > 1 ? await this.app.callWS({ type: "infinitix/nvr/play", camera: this.id, start: t, end }) : { pieces: [] }; } catch { got = null; }
    if (this.job !== me) return; this.job = null;
    if (!got) { this.dead = true; return; }
    if (!got.pieces.length) { const c = p.cams[this.id]; if (c) { c.gaps.push([t - 1, end]); p.gaps = commonGaps(Object.values(p.cams).map((x) => x.gaps)); } return; }
    this.src = { pieces: got.pieces, start: t, end, hls, ready: false }; this.rv.src = url(this.app, hls ? got.hls : got.mp4);
  }
  /** Keeps the recording at the common time.  True while it is not ready for it. */
  follow(t, play, speed) {
    if (this.dead) return false;
    if (this.job) return true;
    if (!this.src || t < this.src.start - 1 || t > this.src.end) { this.open(t); return true; }
    if (!this.src.ready) return true;
    const v = this.rv, to = videoAt(this.src.pieces, t);
    if (to === null) { v.pause(); v.hidden = true; return false; }   // a small hole inside the recording: the preview says so
    if (v.seeking) return true;
    const off = v.currentTime - to;
    if (Math.abs(off) > 0.7) { if (!seekable(v, to)) { this.open(t); return true; } v.currentTime = to; return true; }
    v.hidden = v.readyState < 2; v.playbackRate = speed * (off > 0.12 ? 0.94 : off < -0.12 ? 1.06 : 1);
    if (play && v.paused) v.play()?.catch(() => {}); else if (!play && !v.paused) v.pause();
    return v.readyState < 3;
  }
  release() { this.job = null; this.src = null; this.rv.hidden = true; if (this.rv.getAttribute("src")) { this.rv.pause(); this.rv.removeAttribute("src"); this.rv.load(); } }
  remove() { this.release(); this.pvUrl = ""; this.pv.removeAttribute("src"); this.pv.load(); for (const x of [this.pv, this.pf, this.rv, this.msg]) x.remove(); }
}

// ---- what the server knows about the day, for the cameras on the screen ----
async function load(app, ids) {
  const p = P(app), key = `${ids.join()}|${p.day.start}`, fresh = key !== p.key;
  if (!ids.length || !D(app).online) return;
  if (!fresh && (p.busy || Date.now() - p.loaded < (p.on ? 20000 : REFRESH) || (p.on && (p.at < p.till - 20 || p.till >= p.day.end)))) return;
  p.key = key; p.busy = true; p.loaded = Date.now(); p.err = ""; if (fresh) { p.cams = {}; p.gaps = []; p.events = []; line(app); }
  const till = Math.min(p.day.end, now());
  try {
    const got = await app.callWS({ type: "infinitix/nvr/scene", cameras: ids, start: p.day.start, end: p.day.end }); if (p.key !== key) return;
    Object.assign(p, { cams: got.cameras, events: got.events, till, gaps: commonGaps(Object.values(got.cameras).map((c) => c.gaps)) });
  } catch (e) { if (p.key !== key) return; p.err = errorText(app, e); }
  p.busy = false; line(app);
}
const shown = (app) => (q(app, "[data-nvwall]")?.dataset.nvwall || "").split(" ").filter(Boolean);

// ---- between live and the past ----
function enter(app) {
  const p = P(app); if (p.on) return;
  p.on = true; for (const x of S(app).tiles.values()) { x.stop(); }
  dress(app);
}
/** Puts the pictures on the screen into the right state, without drawing the page again (a finger may be on the line). */
function dress(app) {
  const p = P(app), ids = shown(app), { tiles } = S(app);
  for (const [id, x] of p.layers) if (!p.on || !ids.includes(id) || x.tile !== tiles.get(id)) { x.remove(); p.layers.delete(id); }
  for (const [, x] of tiles) { x.past = p.on; x.el.classList.toggle("past", p.on); x.show(x.cam); }
  if (p.on) for (const id of ids) if (!p.layers.has(id) && tiles.has(id)) { const x = new Layer(app, tiles.get(id)); p.layers.set(id, x); x.look(p.at); }
  clearInterval(p.timer); p.last = performance.now(); if (p.on) p.timer = setInterval(() => tick(app), TICK);
  controls(app);
}
function leave(app) { const p = P(app); Object.assign(p, { on: false, play: false, drag: false, at: now(), day: dayOf(now()), full: [] }); p.win = pastWindow(p.at, p.zoom, p.day, now()); dress(app); }
export function pastStop(app) { if (S(app).past?.on) leave(app); }
/** After every redraw of the wall. */
export function pastMount(app) {
  if (!S(app).past && !q(app, "[data-nvltl]")) return;
  const p = P(app);
  if (!here(app) || !D(app).online) { pastStop(app); return; }
  if (document.hidden) { clearInterval(p.timer); for (const x of p.layers.values()) x.rv.pause(); return; }
  if (p.on) dress(app);
  load(app, shown(app));
}
/** Every three seconds while the wall is live. */
export function pastIdle(app) {
  const p = S(app).past; if (!p || p.on || !here(app)) return;
  const t = now(); if (t >= p.day.end) p.day = dayOf(t);
  p.at = t; if (t > p.win.to) p.win = pastWindow(t, p.zoom, p.day, now()); mark(app); load(app, shown(app));
}

// ---- the clock that all pictures follow ----
function go(app, t) {
  const p = P(app), to = recordedFrom(p.gaps, Math.max(p.day.start, t), last(p));
  p.held = 0;
  if (to === null) { p.at = Math.min(Math.max(t, p.day.start), last(p)); p.play = false; app.toast(app.t(t >= now() - LAG - 5 ? "nr_now" : "nr_nothing")); } else { if (to - t > 2) app.toast(app.t("nr_skipped", { t: hm(app, to) })); p.at = to; }
  if (p.at < p.win.from || p.at > p.win.to) { p.win = pastWindow(p.at, p.zoom, p.day, now()); line(app); }
  p.seen = 0; controls(app); tick(app);
}
function tick(app) {
  const p = P(app), t = performance.now(), dt = Math.min(1, (t - p.last) / 1000); p.last = t;
  if (!p.on || p.drag || !here(app)) return;
  load(app, shown(app));
  if (!Object.keys(p.cams).length) return;
  if (p.play && gapAt(p.gaps, p.at)) { go(app, p.at); return; }
  const ids = shown(app), open = (id) => p.layers.has(id) && p.cams[id] && !p.layers.get(id).dead && !gapAt(p.cams[id].gaps, p.at);
  p.full = fullSet(ids.filter(open), p.full, limit(app));
  let wait = false;
  for (const [id, x] of p.layers) { if (p.full.includes(id)) wait = x.follow(p.at, p.play && !p.held, 1) || wait; else if (x.src || x.job) x.release(); }
  // the others wait for the slowest one, but not for ever
  if (!wait) { p.held = 0; p.since = 0; } else { p.since ||= t; p.held = t - p.since < PATIENCE ? 1 : 0; }
  if (p.play && !p.held) { p.at += dt; if (p.at >= last(p)) { p.play = false; app.toast(app.t("nr_now")); controls(app); } }
  if (!p.seen || t - p.seen > 1000) { p.seen = t; for (const x of p.layers.values()) if (x.rv.hidden) x.look(p.at); else x.words(""); }
  mark(app);
}

// ---- what is on the screen ----
const X = (p, t) => Math.max(0, Math.min(100, ((t - p.win.from) / (p.win.to - p.win.from)) * 100));
function mark(app) {
  const p = P(app), el = q(app, "[data-nvltl]"); if (!el) return;
  if (!p.drag && (p.at < p.win.from || p.at > p.win.to)) { p.win = pastWindow(p.at, p.zoom, p.day, now()); line(app); return; }
  el.querySelector(".now").style.left = `${X(p, p.at)}%`; el.setAttribute("aria-valuenow", Math.round(p.at - p.day.start)); el.setAttribute("aria-valuetext", time(app, p.at));
  const c = q(app, "[data-nvlclock]"); if (c) c.textContent = time(app, p.at);
}
const draw = (app, p) => lineHTML(app, { ...p, cam: "", motion: [], busy: p.busy && !Object.keys(p.cams).length }, "data-nvltl", app.t("nt_line"));
function line(app) { const b = q(app, "[data-nvlbox]"); if (!b) return; if (P(app).drag) return; const f = app.shadowRoot.activeElement?.matches?.("[data-nvltl]"); b.innerHTML = draw(app, P(app)); if (f) q(app, "[data-nvltl]").focus(); mark(app); const e = q(app, "[data-nvlerr]"); if (e) { e.hidden = !P(app).err; e.textContent = P(app).err || ""; } }
const dayText = (app, p) => (p.day.start === dayOf(now()).start ? app.t("nr_today") : fmt(app, p.day.start + 43200, { weekday: "long", day: "numeric", month: "long" }));
function controls(app) {
  const p = P(app), box = q(app, "[data-nvlive]"); if (!box) return;
  box.classList.toggle("past", p.on); q(app, "[data-nvwall]")?.classList.toggle("past", p.on);
  box.querySelectorAll("[data-pastonly]").forEach((x) => { x.hidden = !p.on; });
  const mode = box.querySelector("[data-nvlmode]"); mode.textContent = app.t(p.on ? "nt_rec" : "nv_live");
  box.querySelector("[data-nvlday]").textContent = dayText(app, p);
  box.querySelector("[data-act=nv-lplay]").textContent = app.t(p.play ? "nr_pause" : "nv_play");
  box.querySelector('[data-act=nv-lday][data-d="1"]').disabled = p.day.end > now();
  box.querySelectorAll("[data-act=nv-lzoom]").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.v) === p.zoom)));
}
export function pastHTML(app) {
  const { t } = app, p = P(app), h = p.on ? "" : "hidden"; if (!p.on) { p.at = now(); p.day = dayOf(p.at); } p.win = p.win && p.at >= p.win.from && p.at <= p.win.to ? p.win : pastWindow(p.at, p.zoom, p.day, now());
  return `<div class="panel nv-live ${p.on ? "past" : ""}" data-nvlive><div class="row spread"><div class="row"><span class="nv-mode" data-nvlmode>${esc(t(p.on ? "nt_rec" : "nv_live"))}</span><b class="nv-clock" data-nvlclock>${esc(time(app, p.at))}</b> <span class="muted" data-nvlday>${esc(dayText(app, p))}</span></div>
      <button class="btn primary" data-act="nv-lback" data-pastonly ${h}>${esc(t("nt_back"))}</button></div>
    <p class="note" role="alert" data-nvlerr ${p.err ? "" : "hidden"}>${esc(p.err || "")}</p><div data-nvlbox>${draw(app, p)}</div>
    <div class="row nv-keys" data-pastonly ${h}><button class="btn" data-act="nv-lev" data-d="-1">${esc(t("nr_prev"))}</button><button class="btn" data-act="nv-lskip" data-d="-10">${esc(t("nr_back10"))}</button><button class="btn primary" data-act="nv-lplay">${esc(t(p.play ? "nr_pause" : "nv_play"))}</button><button class="btn" data-act="nv-lskip" data-d="10">${esc(t("nr_on10"))}</button><button class="btn" data-act="nv-lev" data-d="1">${esc(t("nr_next"))}</button></div>
    <div class="row spread"><div class="row"><button class="btn" data-act="nv-lday" data-d="-1">${esc(t("nt_day_back"))}</button><button class="btn" data-act="nv-lday" data-d="1" ${p.day.end > now() ? "disabled" : ""}>${esc(t("nt_day_on"))}</button></div>
      <div class="row" role="group" aria-label="${esc(t("nr_zoom"))}">${ZOOMS.map((z, i) => `<button class="chip" data-act="nv-lzoom" data-v="${z}" aria-pressed="${p.zoom === z}">${esc(t(`nr_z${i}`))}</button>`).join("")}</div></div>
    <p class="muted small">${esc(t("nt_d"))} <span data-pastonly ${h}>${esc(t(limit(app) === 1 ? "nt_one" : "nt_few", { n: limit(app) }))}</span></p></div>`;
}
export function pastAct(app, what, el) {
  const p = P(app), n = Number(el.dataset.d || el.dataset.v || 0);
  switch (what) {
    case "nv-lback": leave(app); line(app); return mountNvr(app);
    case "nv-lplay": p.play = !p.play; controls(app); return p.play ? go(app, p.at) : tick(app);
    case "nv-lskip": return go(app, p.at + n);
    case "nv-lev": { const t = nextEvent(p.events, "", p.at, n); if (t === undefined) return app.toast(app.t("nr_no_more")); p.play = true; return go(app, t); }
    case "nv-lzoom": p.zoom = n; p.win = pastWindow(p.at, n, p.day, now()); controls(app); return line(app);
    case "nv-lday": { const start = moveDay(p.day.start, n); if (start > now()) return undefined; const into = p.at - p.day.start; p.day = dayOf(start + 3600); p.at = Math.max(p.day.start, Math.min(p.day.start + into, last(p))); p.win = pastWindow(p.at, p.zoom, p.day, now()); p.play = true; enter(app); controls(app); line(app); for (const x of p.layers.values()) { x.release(); x.blank("nv_loading"); } return load(app, shown(app)); }
  }
  return undefined;
}
export function pastBind(app) {
  let g = null; const root = app._app;
  const to = (e) => { const p = P(app), b = g.el.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); p.at = Math.max(p.day.start, Math.min(p.win.from + x * (p.win.to - p.win.from), last(p))); mark(app); for (const l of p.layers.values()) l.look(p.at); };
  const done = (e, ok) => { if (!g || e.pointerId !== g.id) return; const p = P(app); g = null; p.drag = false; line(app); if (ok && p.on) { p.play = true; go(app, p.at); } };
  root.addEventListener("pointerdown", (e) => { const el = e.target.closest?.("[data-nvltl]"); if (!el || e.button || g || !D(app).online) return; g = { el, id: e.pointerId }; enter(app); const p = P(app); p.drag = true; for (const l of p.layers.values()) { l.rv.pause(); l.rv.hidden = true; } try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ } to(e); });
  root.addEventListener("pointermove", (e) => { if (g && e.pointerId === g.id) to(e); });
  root.addEventListener("pointerup", (e) => done(e, true));
  root.addEventListener("pointercancel", (e) => done(e, true));
  root.addEventListener("keydown", (e) => {
    if (!e.target.matches?.("[data-nvltl]")) return; const p = P(app), n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 12, PageDown: -12 }[e.key];
    if (e.key === "Escape" && p.on) { leave(app); line(app); mountNvr(app); return; }
    if (n && D(app).online) { e.preventDefault(); enter(app); p.play = true; go(app, p.at + (n * (p.win.to - p.win.from)) / 288); }
  });
}
/** The moment the wall shows, for opening one camera there. */
export const pastAt = (app) => (pastOn(app) ? P(app).at : 0);
