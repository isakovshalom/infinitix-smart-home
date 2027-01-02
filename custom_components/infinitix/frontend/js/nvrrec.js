// INFINITIX CAMERA, recordings: the player behind the screen of one camera (nvrone.js), and its way between live and the past.
// The video element is made once and moved along with every redraw.  While it plays, only what follows the time is repainted.
import { LAG, lastOf as last, hm, bindLine } from "./nvrline.js";
import { S, D, errorText, mountNvr } from "./nvr.js";
import { lock } from "./nvrkept.js";
import { peek } from "./nvrpast.js";
import { clip, openSheet, paintLog, paintOne, paintOneZoom, showUi } from "./nvrone.js";
import { isMax, maxAct } from "./nvrmax.js";
import { PRESETS, dayOf, moveDay, recordedFrom, recordedBefore, gapAt, clockAt, videoAt, nextEvent, seekable, stepZoom } from "./nvrlogic.js";

const HLS = 1800, MP4 = 300;   // seconds asked for at once; an MP4 is put together before it starts, so it stays short
export const span = (hls) => (hls ? HLS : MP4);
const now = () => Date.now() / 1000;
export const R = (app) => (S(app).rec ||= { cam: "", at: 0, live: false, frozen: false, kind: "all", cur: "", loaded: 0, day: { start: 0, end: 0 }, zoom: PRESETS[1], win: null, gaps: [], motion: [], events: [], more: false, days: null, cal: null, speed: 1, on: false, src: null, msg: "", shown: 40, len: 60, drag: false });
/** One camera fills the page: opened from the wall, from an event or a message, or under "Recordings". */
export const oneOn = (app) => app._view.name === "nvr" && (S(app).cam ? S(app).tab === "live" : S(app).tab === "rec" && D(app).rewind);
const here = oneOn;
const q = (app, x) => app._app.querySelector(x);

// ---- what the server knows about a day ----
/** `live`: now, with the log beside it.  Otherwise a moment of the past.  With S.cam it stays the page of that camera, else it is "Recordings". */
export function openRec(app, { cam, at, play = false, event = null, live = false } = {}) {
  const s = S(app), r = R(app), cams = D(app).cameras.map((c) => c.id);
  const was = r.cam; r.cam = cams.includes(cam) ? cam : cams.includes(r.cam) ? r.cam : cams[0] || "";
  if (s.cam) { s.cam = r.cam; s.tab = "live"; } else s.tab = "rec";
  if (!D(app).rewind) live = true;
  const t = live ? now() : at || (r.live || !r.at ? now() - 600 : r.at), day = dayOf(t), other = was !== r.cam || day.start !== r.day.start || !r.days;
  r.live = live; r.frozen = false; r.on = play && !live; r.day = day; r.at = t; clearTimeout(r.soon); r.tries = 0; r.wait = event && now() - LAG < at + 8 ? event : null; poster0(r);
  if (other) { r.events = []; r.gaps = []; r.motion = []; r.more = false; r.shown = 40; r.logTop = 0; }
  if (other || live) drop(app);
  if (!r.cal || at || live) { const d = new Date(t * 1000); r.cal = [d.getFullYear(), d.getMonth()]; }
  if (other) r.busy = D(app).rewind;
  app.render(); showUi(app, !r.on);
  if (!r.cam || !D(app).rewind) return undefined;
  if (was !== r.cam || !r.days) loadDays(app);
  const then = () => (r.live ? undefined : r.wait ? poster(app, r.wait) : seek(app, r.at));
  if (!other && Date.now() - r.loaded < 30000) { then(); return undefined; }   // the day is known: play at once
  return loadDay(app).then((ok) => ok && then());
}
const poster0 = (r) => { if (r.stage) r.stage.style.backgroundImage = ""; };
async function loadDays(app) {
  const r = R(app), cam = r.cam; r.days = new Set();
  try { const got = await app.callWS({ type: "infinitix/nvr/days", camera: cam, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }); if (r.cam !== cam) return; r.days = new Set(got); } catch { return; }
  if (here(app)) app.render();
}
async function loadDay(app, quiet) {
  const r = R(app), key = r.key = {}; r.loaded = Date.now(); r.err = "";
  try { const d = await app.callWS({ type: "infinitix/nvr/day", camera: r.cam, start: r.day.start, end: r.day.end }); if (r.key !== key) return false; Object.assign(r, { gaps: d.gaps, motion: d.motion, events: d.events, more: d.more }); } catch (e) { if (r.key !== key) return false; r.loaded = 0; r.err = errorText(app, e); }
  r.busy = false; if (here(app)) { if (quiet || !r.err) { paintOne(app, true); paintLog(app); } else app.render(); }
  return !r.err;
}

// ---- live and back ----
const dress = (app) => { paintOne(app, true); mountNvr(app); };
/** From live into the past, without drawing the page again: a finger may be on the line. */
function past(app) { const r = R(app); if (!r.live) return; r.live = r.frozen = false; dress(app); }
function toLive(app) {
  const r = R(app), day = dayOf(now()), other = day.start !== r.day.start; clearTimeout(r.soon); r.wait = null; poster0(r); drop(app); r.peek?.blank(); say(app, "");
  Object.assign(r, { live: true, frozen: false, on: false, at: now(), day }); if (other) { r.events = []; r.gaps = []; r.motion = []; r.busy = true; r.logTop = 0; }
  dress(app); showUi(app); return other || Date.now() - r.loaded > 30000 ? loadDay(app, true) : undefined;
}
/** Live the picture can be held for a moment; the time goes on. */
function freeze(app) { const r = R(app), x = S(app).tiles.get(r.cam); r.frozen = !r.frozen; x?.hold(r.frozen); paintOne(app); }

// ---- the player ----
function stage(app) {
  const r = R(app); if (r.stage) return r.stage;
  const el = r.stage = document.createElement("div"); el.className = "nv-big nv-stage";
  el.innerHTML = '<video playsinline preload="auto"></video><p class="nv-msg" role="status" hidden></p>';
  const v = r.video = el.firstChild;
  v.addEventListener("timeupdate", () => { if (r.src?.ready && !r.drag && !v.seeking) { r.at = clockAt(r.src.pieces, v.currentTime); follow(app); } });
  v.addEventListener("seeked", () => { if (r.drag) scrub(app); else if (v.readyState > 1) r.peek?.blank(); });
  v.addEventListener("playing", () => { if (!r.drag) r.peek?.blank(); });
  v.addEventListener("loadeddata", () => { if (!r.drag) r.peek?.blank(); });
  v.addEventListener("loadedmetadata", () => { if (!r.src) return; r.src.ready = true; v.playbackRate = r.speed; say(app, ""); });
  v.addEventListener("ended", () => {
    if (!r.src || !r.on) return; const t = r.src.end + 0.5;
    if (r.day.end > now() && t >= last(r) - 1) { toLive(app); return; }
    if (recordedFrom(r.gaps, t, last(r)) !== null) { seek(app, t); return; }
    r.on = false; follow(app); showUi(app); app.toast(app.t("no_end"));   // the last picture stays
  });
  v.addEventListener("error", () => { const x = r.src; if (!x || !v.getAttribute("src")) return; if (x.hls && !r.noHls) { r.noHls = true; load(app, r.at); } else { r.on = false; say(app, app.t("nv_noplay")); follow(app); } });
  return el;
}
function say(app, text) { const r = R(app), p = r.stage?.lastChild; r.msg = text; if (p) { p.hidden = !text; p.textContent = text; r.video.style.visibility = text ? "hidden" : ""; } }
/** Forgets the video that is open. */
function drop(app) { const r = R(app), v = r.video; r.src = null; r.load = null; if (v?.getAttribute("src")) { v.pause(); v.removeAttribute("src"); v.load(); } }
function run(app) {
  const r = R(app), v = r.video; if (!v) return; v.muted = !S(app).sound; if (!r.on) return;
  v.play()?.catch((e) => { if (e?.name !== "NotAllowedError" || v.muted) return; v.muted = true; v.play().catch(() => { r.on = false; follow(app); }); });   // some phones start a video with sound only on a touch
}
/** A moment that is not written yet: its picture first, and the recording by itself as soon as it is there. */
async function poster(app, e) {
  const r = R(app); stage(app); r.on = false; say(app, app.t("nm_soon")); follow(app);
  const again = () => { r.soon = setTimeout(() => { if (r.wait !== e || !here(app)) return; if (now() - LAG > e.start + 3) { r.wait = null; r.stage.style.backgroundImage = ""; openRec(app, { cam: e.camera, at: e.start - 5, play: true }); } else again(); }, 2000); }; again();
  try { const p = await app._hass.fetchWithAuth(`/api/infinitix/nvr/event/${e.id}?big=1`); if (p.ok && r.wait === e) { const u = URL.createObjectURL(await p.blob()); r.stage.style.backgroundImage = `url("${u}")`; setTimeout(() => URL.revokeObjectURL(u), 120000); } } catch { /* the words stay */ }
}
/** Goes to a moment; where nothing was recorded, to the first recording after it, and when there is none to the last one before it. */
function seek(app, t, empty) {
  const r = R(app), end = last(r), today = r.day.end > now(); if (r.wait) { r.wait = null; clearTimeout(r.soon); poster0(r); }
  if (today && !empty && t >= end - 1) return toLive(app);
  past(app); if (!empty) r.tries = 0;
  let to = recordedFrom(r.gaps, Math.max(r.day.start, Math.min(t, r.day.end)), end);
  if (to === null) {
    const b = r.tries++ < 4 ? recordedBefore(r.gaps, Math.min(t, end), r.day.start) : null;
    if (b === null) { r.on = false; r.at = Math.min(t, end); drop(app); r.peek?.blank(); say(app, app.t("nr_nothing")); return follow(app); }
    to = recordedFrom(r.gaps, Math.max(r.day.start, b - 15), end) ?? b; app.toast(app.t("no_before", { t: hm(app, to) }));
  } else if (to - t > 2 && r.on) app.toast(app.t("nr_skipped", { t: hm(app, to) }));
  r.at = to; follow(app);
  const v = r.video, at = r.src?.ready ? videoAt(r.src.pieces, to) : null;
  if (at !== null && seekable(v, at)) { v.currentTime = at; say(app, ""); return run(app); }
  return load(app, to);
}
async function load(app, t) {
  const r = R(app), me = r.load = {}, v = (stage(app), r.video), hls = !r.noHls && !!v.canPlayType("application/vnd.apple.mpegurl");
  r.src = null; v.pause(); say(app, app.t("nv_loading"));
  const end = Math.min(t + (hls ? HLS : MP4), last(r));
  let got; try { got = end - t > 1 ? await app.callWS({ type: "infinitix/nvr/play", camera: r.cam, start: t, end }) : { pieces: [] }; } catch (e) { if (r.load === me) { r.on = false; say(app, errorText(app, e)); follow(app); } return; }
  if (r.load !== me) return;
  if (!got.pieces.length) { r.gaps.push([t - 1, end]); seek(app, end, true); return; }
  r.src = { pieces: got.pieces, end, hls, ready: false };
  v.src = app._hass.hassUrl ? app._hass.hassUrl(hls ? got.hls : got.mp4) : hls ? got.hls : got.mp4;
  run(app); follow(app);
}
export function recStop(app) { const r = S(app).rec; if (!r) return; r.on = false; clearInterval(r.clock); clearTimeout(r.soon); drop(app); r.peek?.remove(); r.peek = null; }

// ---- what follows the time ----
function follow(app) { if (here(app)) paintOne(app); }
/** Every second: live the time goes on, and now and then the log and the line learn what is new. */
function beat(app) {
  const r = R(app); if (!here(app) || document.hidden || r.drag) return;
  if (r.live && !r.frozen) { const t = now(); if (t >= r.day.end) { toLive(app); return; } r.at = t; follow(app); }
  if (D(app).rewind && D(app).online && !r.busy && r.day.end > now() && Date.now() - r.loaded > (r.live ? 30000 : 60000)) loadDay(app, true);
}
/** After every redraw: the player goes back to its place and goes on. */
export function recMount(app) {
  const r = S(app).rec; if (!r) return;
  const at = here(app) ? app._app.querySelector("[data-nvstage]") : null; clearInterval(r.clock);
  if (!at) { if (r.stage?.isConnected || r.on) { r.on = false; r.video?.pause(); r.stage?.remove(); } return; }
  if (r.stage?.parentElement !== at) { at.append(stage(app)); if (r.src && !r.live) run(app); }
  const log = app._app.querySelector("[data-nolog]"); if (log && r.logTop && log.scrollTop !== r.logTop) log.scrollTop = r.logTop;
  r.clock = setInterval(() => beat(app), 1000);
}
export function recBind(app) {
  app._app.addEventListener("scroll", (e) => { if (e.target.dataset?.nolog !== undefined) R(app).logTop = e.target.scrollTop; }, true);
  bindLine(app, "[data-nvtl]", {
    state: () => R(app), ready: () => !!R(app).cam,
    start: () => { const r = R(app); past(app); r.was = r.on || !r.src; r.drag = true; r.video?.pause(); showUi(app, false); },
    move: (t) => { R(app).at = t; follow(app); scrub(app); },
    done: () => { const r = R(app); r.drag = false; r.on = r.was; seek(app, r.at); if (!r.live) showUi(app, !r.on); },
    zoomed: () => paintOneZoom(app),
    key: (t) => seek(app, t),
    leave: () => toLive(app),
  });
}
/** While a finger moves the time, the picture follows: the recording where it is open already, else the light preview of that moment. */
function scrub(app) {
  const r = R(app), v = r.video; if (!r.drag || !r.stage) return;
  if (gapAt(r.gaps, r.at)) { r.peek?.blank(); say(app, app.t("nr_gap")); return; }
  const to = r.src?.ready ? videoAt(r.src.pieces, r.at) : null;
  if (to !== null && seekable(v, to)) { r.peek?.blank(); say(app, ""); if (!v.seeking && Math.abs(v.currentTime - to) > 0.05) v.currentTime = to; return; }
  say(app, ""); r.peek = peek(app, r.peek, r.stage, r.cam, r.day); r.peek.look(r.at);
}
async function save(app) {
  const r = R(app), { t } = app, { start, end } = clip(r); if (r.saving) return; r.saving = true; app.toast(t("nr_saving"));
  try {
    const { url } = await app.callWS({ type: "infinitix/nvr/download", camera: r.cam, start, end });
    const a = document.createElement("a"); a.href = app._hass.hassUrl ? app._hass.hassUrl(url) : url; a.download = ""; document.body.append(a); a.click(); a.remove(); app.toast(t("nr_saved"));
  } catch (e) { app.toast(e?.code === "invalid" ? t("nr_nothing") : errorText(app, e), true); }
  r.saving = false;
}
function sheet(app, what, n) {
  const r = R(app);
  if (what === "day") { const day = dayOf(n), into = r.at - r.day.start; openRec(app, { cam: r.cam, at: Math.max(day.start, Math.min(day.start + into, day.end - 1, now() - LAG - 60)), play: true }); }
  else if (what === "speed") { r.speed = n; if (r.video) r.video.playbackRate = n; app.render(); }
  else if (what === "save") save(app);
  else if (what === "lock") lock(app, { camera: r.cam, ...clip(r) });
  else if (what === "lockev") { const e = r.events.find((x) => x.id === r.cur); if (e) lock(app, { camera: e.camera, start: e.start - 5, end: Math.min(Math.max(e.end || 0, e.start + 10) + 5, e.start + 1790, last(r)), event: e.id }); }
}
export function recAct(app, what, el) {
  const r = R(app), n = Number(el.dataset.d || el.dataset.v || 0);
  switch (what) {
    case "nv-rcam": return openRec(app, { cam: el.dataset.v, ...(r.live ? { live: true } : { at: r.at, play: r.on }) });
    case "nv-rlive": return r.live && !r.frozen ? undefined : toLive(app);
    case "nv-rtap": if (isMax(app) && r.ui && !S(app).maxBare) { showUi(app, false); return maxAct(app, "nv-maxline"); } if (isMax(app) && S(app).maxBare) maxAct(app, "nv-maxline"); return showUi(app, !r.ui || isMax(app));
    case "nv-rzoom": r.zoom = el.dataset.step ? stepZoom(r.zoom, Number(el.dataset.step)) : n; paintOneZoom(app); return paintOne(app, true);
    case "nv-rplay": showUi(app); if (r.live) return freeze(app); r.on = !r.on; if (!r.on) { r.video?.pause(); return follow(app); } return r.src ? (run(app), follow(app)) : seek(app, r.at);
    case "nv-rskip": showUi(app); if (r.live) r.on = true; return seek(app, r.live ? last(r) + n : r.at + n);
    case "nv-rev": { const t = nextEvent(r.events, r.cam, r.at, n); if (t === undefined) return app.toast(app.t("nr_no_more")); r.on = true; return seek(app, t); }
    case "nv-rdaystep": { const start = moveDay(r.day.start, n); return sheet(app, "day", start + 3600); }
    case "nv-rkind": r.kind = el.dataset.v; r.shown = 40; r.logTop = 0; return app.render();
    case "nv-rmore": r.shown += 60; return paintLog(app);
    case "nv-rsheet": return openSheet(app, el.dataset.v, (k, v) => sheet(app, k, v));
  }
  return undefined;
}
