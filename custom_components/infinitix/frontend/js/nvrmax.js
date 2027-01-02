// INFINITIX CAMERA: the pictures over the whole screen with the timeline below them.  By the arrow on the pictures, or by turning a phone on its side.
// A browser that can does it with a real full screen (and holds the phone on its side); where it cannot, like an iPhone, the page itself fills the window.
import { esc } from "./util.js";
import { S } from "./nvr.js";
import { fillCells } from "./nvrlogic.js";

const SIDE = "(orientation: landscape) and (max-height: 560px) and (pointer: coarse)";
const side = () => matchMedia(SIDE);
/** The phone was turned: also where the window has not got its new size yet. */
const turned = () => navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) <= 700 && /^landscape/.test(screen.orientation?.type || "");
const fits = (app) => app._view.name === "nvr" && ["live", "rec"].includes(S(app).tab);
export const isMax = (app) => !!S(app).max && fits(app);
/** A phone lying on its side is wide, but it is still a phone. */
export const smallScreen = () => side().matches;

const ARROWS = { whole: "M3 6h18v12H3zM7 9.500v5M17 9.500v5", out: "M4 10V4h6M20 14v6h-6M4 4l7 7M20 20l-7-7", in: "M10 4v6H4M14 20v-6h6M10 10L3 3M14 14l7 7", line: "M3 15h18M5 15v-3M8.500 15v-3M15.500 15v-3M19 15v-3M12 19V6" };
const icon = (k) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ARROWS[k]}"/></svg>`;
/** The buttons that lie on the pictures. */
export function growHTML(app) {
  const { t } = app, s = S(app), max = isMax(app), b = (act, key, k, more = "") => `<button class="nv-ib" data-act="${act}" aria-label="${esc(t(key))}" title="${esc(t(key))}" ${more}>${icon(k)}</button>`;
  return `<div class="nv-grow">${max ? `<button class="nv-ib wide back" data-act="nv-max">${esc(t("nx_back"))}</button>` : ""}${max && S(app).cam ? `<button class="nv-ib wide" data-act="nv-wall">${esc(t("nv_all"))}</button>` : ""}${max && (s.cam || s.tab === "rec") ? b("nv-maxwhole", "nx_whole", "whole", `aria-pressed="${!!s.maxWhole}"`) : ""}${max ? b("nv-maxline", "nx_line", "line", `aria-pressed="${!S(app).maxBare}"`) : ""}${max ? "" : b("nv-max", "nx_out", "out")}</div>`;
}
export const maxClass = (app) => (isMax(app) ? ` nv-max${S(app).maxBare ? " bare" : ""}${S(app).maxWhole ? " whole" : ""}` : "");

export function enterMax(app, auto = false) {
  const s = S(app); if (s.max || !fits(app)) return;
  s.max = true; s.maxAuto = auto; s.maxFull = false;
  const go = full(app, auto);   // before anything else: a browser allows it only in the very moment of a touch or a turn
  app.render(); if (!go) turn(app);
}
function full(app, auto) {
  const s = S(app), go = app.requestFullscreen?.({ navigationUI: "hide" });
  s.maxAsk = !!go; go?.finally(() => { s.maxAsk = false; }).catch(() => {}); go?.then(() => { if (!s.max) { document.exitFullscreen?.().catch(() => {}); return; } s.maxFull = true; if (!auto && matchMedia("(pointer: coarse)").matches) screen.orientation?.lock?.("landscape").catch(() => turn(app)); }).catch(() => turn(app));
  return go;
}
/** Where the phone cannot be held on its side by us, its owner has to turn it. */
function turn(app) { if (S(app).max && !S(app).maxAuto && matchMedia("(pointer: coarse) and (orientation: portrait)").matches) app.toast(app.t("nx_turn")); }
export function leaveMax(app, draw = true) {
  const s = S(app); if (!s.max) return;
  s.max = s.maxAuto = s.maxBare = false; try { screen.orientation?.unlock?.(); } catch { /* ignore */ }
  if (s.maxFull && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  s.maxFull = false; if (draw) app.render();
}
export function bindMax(app) {
  const check = (on) => {
    if (!app.isConnected || !app._nv) return;
    if (!on) { if (isMax(app)) leaveMax(app); return; }
    if (fits(app) && !app._modal && !app._drawer) enterMax(app, true);
  };
  const again = () => { const s = app._nv; if (s?.max && !s.maxFull && !s.maxAsk && !document.fullscreenElement) full(app, true); };
  // the turn itself comes first, and only there a browser lets a page fill the screen without a touch; the size follows
  const turnedNow = () => { if (!(navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) <= 700)) return; const s = app._nv, was = s?.max; check(turned()); if (was && turned() && s.max && !s.maxFull && !document.fullscreenElement) full(app, true); };
  if (screen.orientation?.addEventListener) screen.orientation.addEventListener("change", turnedNow); else addEventListener("orientationchange", turnedNow);
  app._side = side(); app._side.addEventListener("change", (e) => check(e.matches));
  // where that was refused, the first touch does it
  app._app.addEventListener("pointerup", again, true);
  document.addEventListener("fullscreenchange", () => { if (app._nv?.max && app._nv.maxFull && !document.fullscreenElement) leaveMax(app); });   // the back button of the phone, or Escape
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && app._nv?.max && !document.fullscreenElement && !app._modal) leaveMax(app); });
}
/** After every redraw and every change of the size: as large as all pictures can be together. */
export function fitMax(app) {
  const s = S(app); if (s.max && !fits(app)) { leaveMax(app, false); return; }
  const wall = app._app.querySelector(".nv-max [data-nvwall]"); s.maxSize?.disconnect(); if (!wall) return;
  const size = () => arrange(wall); s.maxSize = new ResizeObserver(size); s.maxSize.observe(wall.parentElement); size();   // the line below gets its buttons when the past is shown
}
function arrange(wall) {
  const box = wall.parentElement, n = wall.dataset.nvwall.split(" ").filter(Boolean).length, { cols, width, height } = fillCells(n, box.clientWidth, box.clientHeight, 3);
  wall.style.gridTemplateColumns = `repeat(${cols}, ${width}px)`; wall.style.gridAutoRows = `${height}px`;
}
export function maxAct(app, what) {
  const s = S(app);
  if (what === "nv-maxwhole") { s.maxWhole = !s.maxWhole; return app.render(); }
  if (what === "nv-maxline") { s.maxBare = !s.maxBare; return app.render(); }
  return s.max ? leaveMax(app) : enterMax(app);
}
