// INFINITIX CAMERA: the timeline itself, used by the recordings screen and under the live pictures.  The whole day, or closer and closer down
// to seconds.  The whole day stands still and the mark moves; closer, the mark stands still and the time moves under it, like a tape.
import { esc, locale } from "./util.js";
import { isPhone } from "./nvr.js";
import { DAYS, PRESETS, kindOf, tickStep, ticks, tapeWindow, clampZoom, widthText } from "./nvrlogic.js";

const now = () => Date.now() / 1000;
export const LAG = 40;   // Frigate writes a recording in pieces: the last moments are not there yet
export const lastOf = (r) => Math.min(r.day.end, now() - LAG);
export const fmt = (app, t, o) => new Intl.DateTimeFormat(locale(app.lang), o).format(new Date(t * 1000));
export const hm = (app, t) => fmt(app, t, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const time = (app, t) => fmt(app, t, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

const X = (r, t) => ((t - r.win.from) / (r.win.to - r.win.from)) * 100;
/** `frac`: where on the line the mark stands when it is closer than a day. */
/** With seconds the words are wider, and a phone is narrow: what does not fit is not written. */
const step = (app, r) => tickStep(r.win.to - r.win.from, Math.max(2, Math.min(5, Math.floor((r.px || (isPhone(app) ? 300 : 700)) / (r.win.to - r.win.from > 600 ? 56 : 84)))));
const frame = (r) => { r.win = tapeWindow(r.at, r.zoom, r.day, r.frac ?? 0.5); };
function inner(app, r) {
  const { from, to } = r.win, wide = to - from, seg = (a, b, c, extra = "") => { const l = Math.max(-1, X(r, a)), w = Math.min(101, X(r, b)) - l; return w > 0 ? `<i class="${c}" style="left:${l.toFixed(3)}%;width:${w.toFixed(3)}%${extra}"></i>` : ""; };
  const end = Math.max(r.day.start, lastOf(r)), least = wide / 200, every = step(app, r);
  const marks = r.events.filter((e) => !r.cam || e.camera === r.cam).map((e) => [e.start, Math.max(e.end || 0, e.start + least), kindOf(e)]).sort((a, b) => (a[2] === "person") - (b[2] === "person"));
  return `${r.busy ? "" : seg(r.day.start, end, "rec")}${r.gaps.map((g) => seg(g[0], g[1], "gap")).join("")}${r.motion.map(([t, v]) => seg(t, t + 120, "motion", `;height:${Math.round(8 + v * 0.34)}%`)).join("")}${marks.map((m) => seg(m[0], m[1], m[2])).join("")}${seg(from - wide, r.day.start, "later")}${seg(end, Math.max(r.day.end, to + 1), "later")}
    ${ticks(from, to, every / 5, r.day.start).map((t) => `<i class="tick" style="left:${X(r, t).toFixed(3)}%"></i>`).join("")}<i class="now" style="left:${Math.max(0, Math.min(100, X(r, r.at))).toFixed(3)}%"></i>`;
}
function labels(app, r) {
  const { from, to } = r.win;
  return ticks(from, to, step(app, r), r.day.start).map((t) => { const x = X(r, t); return `<span style="left:${x.toFixed(3)}%;transform:translateX(${x < 10 ? 0 : x > 90 ? -100 : -50}%)">${t >= r.day.end - 1 && r.zoom >= DAYS ? "24:00" : to - from > 600 ? hm(app, t) : time(app, t)}</span>`; }).join("");
}
/** The line with its hours.  `mark` is the attribute by which its screen finds it. */
export function lineHTML(app, r, mark, label) {
  frame(r);
  return `<div class="nv-zone"><div class="nv-tl ${r.zoom < DAYS ? "tape" : ""}" ${mark} role="slider" tabindex="0" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${Math.round(r.day.end - r.day.start)}" aria-valuenow="${Math.round(r.at - r.day.start)}" aria-valuetext="${esc(time(app, r.at))}">${inner(app, r)}</div><div class="nv-hours">${labels(app, r)}</div></div>`;
}
/** Paints what changed into the line that is there: a finger may be on it, so the element itself is never replaced. */
export function paintLine(app, el, r, all) {
  if (!el) return; const px = el.clientWidth; if (px && px !== r.px) { r.px = px; all = true; }
  if (all || r.zoom < DAYS) { frame(r); el.classList.toggle("tape", r.zoom < DAYS); el.innerHTML = inner(app, r); el.nextElementSibling.innerHTML = labels(app, r); } else el.querySelector(".now").style.left = `${Math.max(0, Math.min(100, X(r, r.at)))}%`;
  el.setAttribute("aria-valuenow", Math.round(r.at - r.day.start)); el.setAttribute("aria-valuetext", time(app, r.at));
}
/** In the large view the buttons are signs; the words stay for people who listen to the page. */
export const playBtn = (app, act, on) => `<button class="btn primary" data-act="${act}" data-i="${on ? "❚❚" : "▶"}">${esc(app.t(on ? "nr_pause" : "nv_play"))}</button>`;
export function playText(app, el, on) { if (!el) return; el.textContent = app.t(on ? "nr_pause" : "nv_play"); el.dataset.i = on ? "❚❚" : "▶"; }
export const zoomHTML = (app, r, act, bare) => `<div class="row nv-zoom" role="group" aria-label="${esc(app.t("nr_zoom"))}"><span class="nv-step"><button class="btn" data-act="${act}" data-step="-1" aria-label="${esc(app.t("nr_away"))}" title="${esc(app.t("nr_away"))}" ${r.zoom >= DAYS ? "disabled" : ""}>−</button><output>${esc(widthText(app.t, r.zoom))}</output><button class="btn" data-act="${act}" data-step="1" aria-label="${esc(app.t("nr_closer"))}" title="${esc(app.t("nr_closer"))}" ${r.zoom <= 30 ? "disabled" : ""}>+</button></span>${bare ? "" : PRESETS.map((z, i) => `<button class="chip" data-act="${act}" data-v="${z}" aria-pressed="${r.zoom === z}">${esc(app.t(`nr_z${i}`))}</button>`).join("")}</div>`;
/** The buttons say what the line shows, also when fingers or the wheel changed it. */
export function paintZoom(app, box, r) {
  const z = box?.querySelector(".nv-zoom"); if (!z) return;
  z.querySelectorAll("[data-v]").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.v) === r.zoom)));
  z.querySelector("output").textContent = widthText(app.t, r.zoom); z.querySelector('[data-step="-1"]').disabled = r.zoom >= DAYS; z.querySelector('[data-step="1"]').disabled = r.zoom <= 30;
}

/** One finger or the mouse moves the time, a tap goes to a place, two fingers or the wheel come closer or go away.
 *  The line is thin and fingers are not: the hours below it count as the line, and of two fingers only one has to be there.  Two quick taps come closer.
 *  `on`: {state(), ready(), start(), move(t), done(), zoomed(), key(t), leave?()} */
export function bindLine(app, sel, on) {
  const root = app._app, fingers = new Map(), near = new Map(); let g = null, tapped = null;
  const find = (e) => e.target.closest?.(".nv-zone")?.querySelector(sel), limit = (r, t) => Math.max(r.day.start, Math.min(t, lastOf(r)));
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
  const zoom = (el, z) => { const r = on.state(), to = clampZoom(z); if (to === r.zoom) return; r.zoom = to; paintLine(app, el, r, true); paintZoom(app, el.closest(".panel"), r); on.zoomed?.(); };
  const at = (e) => { const r = on.state(), b = g.el.getBoundingClientRect(); return r.zoom >= DAYS ? r.win.from + Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * (r.win.to - r.win.from) : g.at - ((e.clientX - g.x) / b.width) * r.zoom; };
  root.addEventListener("pointerdown", (e) => {
    const touch = e.pointerType === "touch", el = find(e) || (touch && g?.el), me = { x: e.clientX, y: e.clientY };
    if (!el) { if (touch && e.target.closest?.(".panel")?.querySelector(sel)) near.set(e.pointerId, me); return; }
    if (e.button || !on.ready() || fingers.size > 1) return;
    if (!fingers.size && near.size === 1) { const [id, was] = [...near][0]; near.clear(); fingers.set(id, was); try { el.setPointerCapture(id); } catch { /* ignore */ } g = { el, x: was.x, at: on.state().at, moved: false, pinch: null }; }   // the other finger came first, beside the line
    fingers.set(e.pointerId, me); try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (fingers.size === 1) { g = { el, x: e.clientX, at: on.state().at, moved: false, pinch: null }; return; }
    if (!g) return;
    if (g.moved) on.move(limit(on.state(), g.at));   // the first finger only came a little earlier
    g.pinch = { wide: spread(), zoom: on.state().zoom };
  });
  root.addEventListener("pointermove", (e) => {
    const f = fingers.get(e.pointerId); if (!f || !g) { const o = near.get(e.pointerId); if (o) { o.x = e.clientX; o.y = e.clientY; } return; } f.x = e.clientX; f.y = e.clientY;
    if (g.pinch) { if (fingers.size === 2) zoom(g.el, (g.pinch.zoom * g.pinch.wide) / spread()); return; }
    if (!g.moved) { if (Math.abs(e.clientX - g.x) < 5) return; g.moved = true; g.x = e.clientX; on.start(); }
    on.move(limit(on.state(), at(e)));
  });
  const up = (e, ok) => {
    near.delete(e.pointerId); if (!fingers.delete(e.pointerId) || !g) return;
    if (g.pinch) { if (!fingers.size) { const was = g.moved; g = null; if (was) on.done(); } return; }
    const s = g, r = on.state();
    if (!s.moved && ok && tapped && performance.now() - tapped.t < 350 && Math.abs(e.clientX - tapped.x) < 30) { tapped = null; g = null; zoom(s.el, r.zoom / 4); return; }
    tapped = !s.moved && ok ? { t: performance.now(), x: e.clientX } : null;
    if (!s.moved && ok) { const b = s.el.getBoundingClientRect(), t = r.win.from + ((e.clientX - b.left) / b.width) * (r.win.to - r.win.from); on.start(); on.move(limit(r, t)); s.moved = true; }
    g = null; if (s.moved) on.done();
  };
  root.addEventListener("pointerup", (e) => up(e, true));
  root.addEventListener("pointercancel", (e) => up(e, false));
  root.addEventListener("wheel", (e) => { const el = find(e); if (!el || !on.ready() || !e.deltaY) return; e.preventDefault(); zoom(el, on.state().zoom * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.02 : 0.01))); }, { passive: false });
  root.addEventListener("keydown", (e) => {
    if (!e.target.matches?.(sel) || !on.ready()) return; const r = on.state(), n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 12, PageDown: -12 }[e.key];
    if (e.key === "+" || e.key === "-") { e.preventDefault(); zoom(e.target, e.key === "+" ? r.zoom / 2 : r.zoom * 2); return; }
    if (e.key === "Escape") { on.leave?.(); return; }
    if (n) { e.preventDefault(); on.key(r.at + n * (r.zoom >= DAYS ? 300 : r.zoom / 60)); }
  });
}
