// INFINITIX CAMERA: the screen of one camera, for live and for recordings alike.  The picture and the timeline stay where they are; only the log scrolls.
// The player itself is in nvrrec.js, the live picture is the same tile as on the wall (nvr.js); this draws what lies around and on them.
import { esc, locale } from "./util.js";
import { lastOf as last, fmt, time, lineHTML, paintLine, zoomHTML, paintZoom } from "./nvrline.js";
import { S, D, nameOf, pictures, clock } from "./nvr.js";
import { growHTML, isMax } from "./nvrmax.js";
import { R, oneOn } from "./nvrrec.js";
import { SPEEDS, dayOf, isoDay, monthCells, eventAt, kindOf, title } from "./nvrlogic.js";

const now = () => Date.now() / 1000, LENGTHS = [30, 60, 300, 600, 1800], KINDS = ["all", "person", "object"], HIDE = 4000;
const q = (app, x) => app._app.querySelector(x);
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, TEN = '<text x="12" y="16" font-size="8" font-weight="700" text-anchor="middle" stroke="none" fill="currentColor">10</text>';
const ICON = {
  back: I('<path d="M9 5l7 7-7 7"/>'), play: I('<path class="f" d="M7 4.500v15l13-7.500z"/>'), pause: I('<path class="f" d="M6 4.500h4v15H6zM14 4.500h4v15h-4z"/>'),
  b10: I(`<path d="M4.500 9A8.500 8.500 0 1 1 3.500 13M4 4v5h5"/>${TEN}`), f10: I(`<path d="M19.500 9A8.500 8.500 0 1 0 20.500 13M20 4v5h-5"/>${TEN}`),
  prev: I('<path class="f" d="M19 5v14L8 12z"/><path d="M5 5v14"/>'), next: I('<path class="f" d="M5 5v14l11-7z"/><path d="M19 5v14"/>'), full: I('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  mute: I('<path d="M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6"/>'), sound: I('<path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>'),
  day: I('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'), speed: I('<path d="M4 17a8.500 8.500 0 1 1 16 0M12 14l4-5"/>'), save: I('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
};
const going = (r) => (r.live ? !r.frozen : r.on);
const dayText = (app, r) => (r.day.start === dayOf(now()).start ? app.t("nr_today") : fmt(app, r.day.start + 43200, { weekday: "short", day: "numeric", month: "numeric" }));
const badge = (app, r) => `${app.t("nt_rec")}${r.speed === 1 ? "" : ` ×${r.speed}`}`;

// ---- the log of the day ----
function logHTML(app, r) {
  const { t } = app, zones = D(app).cameras.find((c) => c.id === r.cam)?.zones || {}, mine = r.events.filter((e) => e.camera === r.cam && (r.kind === "all" || (kindOf(e) === "person") === (r.kind === "person"))).sort((a, b) => b.start - a.start);
  const rows = mine.slice(0, r.shown).map((e) => `<button class="nv-ev no-ev" data-act="nv-play" data-id="${esc(e.id)}" ${e.id === r.cur ? 'aria-current="true"' : ""}><img data-nvev="${esc(e.id)}" alt=""><span><b>${e.seen === false ? `<i class="nv-new" title="${esc(t("ne_new"))}"><span class="nv-sr">${esc(t("ne_new"))}</span></i>` : ""}${esc(title(t, e))}${e.locked ? ` <span title="${esc(t("nk_locked"))}">🔒</span>` : ""}</b><small>${esc([e.match ? t("nv_match", { n: e.match }) : e.score ? t("nv_score", { n: e.score }) : "", ...e.zones.map((z) => zones[z] || z)].filter(Boolean).join(", "))}</small></span><time>${esc(clock(app, e.start))}</time></button>`).join("");
  const more = mine.length > r.shown ? `<button class="btn" data-act="nv-rmore">${esc(t("nv_more"))}</button>` : `${r.more ? `<p class="muted small">${esc(t("nr_many"))}</p>` : ""}<button class="btn" data-act="nv-rdaystep" data-d="-1">${esc(t("no_before_day"))}</button>`;
  return `${rows || `<p class="muted">${esc(t(r.busy ? "nv_loading" : "nr_quiet"))}</p>`}${r.busy ? "" : more}`;
}
export function paintLog(app) { const el = q(app, "[data-nolist]"); if (!el) return; el.innerHTML = logHTML(app, R(app)); pictures(app); }

// ---- the page ----
export function oneHTML(app, cams, head, down) {
  const { t } = app, s = S(app), r = R(app), d = D(app), cam = s.cam || r.cam, rew = d.rewind && d.online, go = going(r), max = isMax(app);
  r.cur = r.live ? "" : eventAt(r.events, r.cam, r.at)?.id || "";
  const ov = (cls, act, key, icon, more = "") => `<button class="${cls}" data-act="${act}" aria-label="${esc(t(key))}" title="${esc(t(key))}" ${more}>${ICON[icon]}</button>`;
  const key = (act, icon, text, more = "") => `<button data-act="${act}" ${more}>${ICON[icon]}<span>${esc(text)}</span></button>`;
  return `${head}<div class="no-head"><button class="no-back" data-act="nv-wall" aria-label="${esc(t("back"))}">${ICON.back}</button><h1>${esc(nameOf(app, cam))}</h1>${rew ? `<button class="no-live" data-act="nv-rlive" aria-pressed="${!!r.live}">${esc(t(r.live ? "nv_live" : "no_tolive"))}</button>` : ""}</div>${down}
    <div class="no-main"><div class="no-top">${!s.cam && cams.length > 1 ? `<div class="row nv-strip" role="group" aria-label="${esc(t("nv_cam"))}">${cams.map((c) => `<button class="chip" data-act="nv-rcam" data-v="${esc(c.id)}" aria-pressed="${c.id === r.cam}">${esc(c.name)}</button>`).join("")}</div>` : ""}
    <div class="nv-box no-pic ${r.live ? "live" : ""} ${r.ui === false ? "" : "ui"}" data-nobox><div class="nv-wall n1" data-nvwall="${esc(cam)}"></div><div data-nvstage></div><div class="no-tap" data-act="nv-rtap"></div><span class="no-badge" data-nobadge>${esc(badge(app, r))}</span>
      <div class="no-ov">${rew ? ov("", "nv-rskip", "nr_back10", "b10", 'data-d="-10"') : ""}${ov("main", "nv-rplay", go ? "nr_pause" : "nv_play", go ? "pause" : "play")}${rew ? ov("", "nv-rskip", "nr_on10", "f10", `data-d="10" ${r.live ? "disabled" : ""}`) : ""}${ov("c1", "nv-full", "nv_full", "full")}${ov("c2", "nv-sound", s.sound ? "nv_mute" : "nv_listen", s.sound ? "sound" : "mute")}</div>${max ? growHTML(app) : ""}</div>
    ${rew ? `<div class="panel nv-recp no-line"><div class="row"><div class="no-time"><b class="nv-clock" data-nvclock>${esc(time(app, r.at))}</b> <span class="muted" data-noday>${esc(dayText(app, r))}</span></div>${zoomHTML(app, r, "nv-rzoom", true)}</div>
      ${r.err ? `<p class="note" role="alert">${esc(r.err)}</p>` : ""}<div data-nvtlbox>${lineHTML(app, frac(r), "data-nvtl", t("nr_line", { c: nameOf(app, r.cam) }))}</div>
      <div class="no-bar">${key("nv-rev", "prev", t("no_prev"), 'data-d="-1"')}${key("nv-rev", "next", t("no_next"), 'data-d="1"')}${key("nv-rsheet", "day", t("no_day"), 'data-v="day"')}${key("nv-rsheet", "speed", r.speed === 1 ? t("nr_speed") : `×${r.speed}`, `data-v="speed" ${r.live ? "disabled" : ""}`)}${d.download || d.keep ? key("nv-rsheet", "save", t("no_save"), 'data-v="save"') : ""}</div></div>` : ""}</div>
    ${rew ? `<div class="no-log" data-nolog><div class="no-kinds" role="group" aria-label="${esc(t("nr_log"))}">${KINDS.map((k) => `<button class="chip" data-act="nv-rkind" data-v="${k}" aria-pressed="${r.kind === k}">${esc(t(`no_k_${k}`))}</button>`).join("")}</div><div data-nolist>${logHTML(app, r)}</div></div>` : ""}</div>`;
}
/** Where the mark stands on the line: in the middle, and near now further to the end, because after now there is nothing to see. */
export function frac(r) { if (!r.drag) r.frac = r.live ? 0.94 : Math.max(0.5, Math.min(0.94, 0.94 - (now() - r.at) / r.zoom)); return r; }

/** What follows the time.  The page is not drawn again: a finger may be on the line. */
export function paintOne(app, all) {
  const r = R(app), line = q(app, "[data-nvtl]"), box = q(app, "[data-nobox]"), { t } = app; if (!box) return;
  const go = going(r), play = box.querySelector("[data-act=nv-rplay]"), key = go ? "nr_pause" : "nv_play";
  box.classList.toggle("live", !!r.live);
  if (play.dataset.on !== String(go)) { play.dataset.on = String(go); play.innerHTML = ICON[go ? "pause" : "play"]; play.setAttribute("aria-label", t(key)); play.title = t(key); }
  if (!line) return;
  paintLine(app, line, frac(r), all); q(app, "[data-nvclock]").textContent = time(app, r.at); q(app, "[data-noday]").textContent = dayText(app, r);
  const on = box.querySelector('[data-act=nv-rskip][data-d="10"]'), live = q(app, "[data-act=nv-rlive]"), speed = q(app, '[data-act=nv-rsheet][data-v="speed"]');
  on.disabled = speed.disabled = !!r.live; live.setAttribute("aria-pressed", String(!!r.live)); live.textContent = t(r.live ? "nv_live" : "no_tolive"); q(app, "[data-nobadge]").textContent = badge(app, r);
  const e = r.live ? "" : eventAt(r.events, r.cam, r.at)?.id || "";
  if (e !== r.cur) { r.cur = e; app._app.querySelectorAll(".no-ev").forEach((x) => (x.dataset.id === e ? x.setAttribute("aria-current", "true") : x.removeAttribute("aria-current"))); }
}
export const paintOneZoom = (app) => paintZoom(app, q(app, ".no-line"), R(app));
/** The buttons on the picture: shown by a touch, and while something plays they go away by themselves. */
export function showUi(app, on = true) {
  const r = R(app), put = (v) => { r.ui = v; q(app, "[data-nobox]")?.classList.toggle("ui", v); };
  clearTimeout(r.uiTimer); put(on);
  if (on) r.uiTimer = setTimeout(() => { if (!r.drag && going(r) && oneOn(app)) put(false); }, HIDE);
}

// ---- small windows: the day, the speed, saving ----
function calendarHTML(app, r) {
  const { t } = app, [y, m] = r.cal, first = app.lang === "ru" ? 1 : 0, today = isoDay(now()), mine = isoDay(r.day.start + 43200);
  const names = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale(app.lang), { weekday: "narrow" }).format(new Date(2023, 0, 1 + first + i)));
  return `<div class="nv nv-cal"><div class="no-month"><button class="btn" data-ma="m:-1" aria-label="${esc(t("nr_month_back"))}">‹</button><b>${esc(new Intl.DateTimeFormat(locale(app.lang), { month: "long", year: "numeric" }).format(new Date(y, m, 1)))}</b><button class="btn" data-ma="m:1" aria-label="${esc(t("nr_month_on"))}">›</button></div>
    <div class="nv-month">${names.map((n) => `<span aria-hidden="true">${esc(n)}</span>`).join("")}${monthCells(y, m, first).map((d) => { if (!d) return "<span></span>"; const at = new Date(y, m, d, 12) / 1000, iso = isoDay(at), has = r.days?.has(iso); return `<button data-ma="d:${at}" aria-pressed="${iso === mine}" ${iso === today ? 'aria-current="date"' : ""} ${has || iso === today ? "" : "disabled"} aria-label="${esc(fmt(app, at, { day: "numeric", month: "long" }))}, ${esc(t(has ? "nr_has" : "nr_has_not"))}">${d}${has ? "<u></u>" : ""}</button>`; }).join("")}</div></div>`;
}
/** `on(what, value)` does it: day, speed, save, lock, lockev. */
export function openSheet(app, what, on) {
  const { t } = app, r = R(app), chips = (key, list, now_, text) => `<div class="nv row no-chips" role="group">${list.map((v) => `<button class="chip" data-ma="${key}:${v}" aria-pressed="${v === now_}">${esc(text(v))}</button>`).join("")}</div>`;
  const len = (v) => (v < 60 ? t("nr_sec", { n: v }) : t(v === 60 ? "scm_min1" : "scm_min", { n: v / 60 }));
  const body = () => (what === "day" ? calendarHTML(app, r) : what === "speed" ? chips("s", SPEEDS, r.speed, (v) => `×${v}`)
    : `<p class="muted">${esc(t(r.live ? "no_clip_live" : "no_clip_d"))}</p>${chips("l", LENGTHS, r.len, len)}<div class="no-do">${D(app).download ? `<button class="btn primary" data-ma="save">${esc(t("no_phone"))}</button>` : ""}${D(app).keep ? `<button class="btn" data-ma="lock">${esc(t("no_lock"))}</button>${r.cur ? `<button class="btn" data-ma="lockev">${esc(t("nk_lock_ev"))}</button>` : ""}` : ""}</div>`);
  const title_ = what === "day" ? t("no_cal") : what === "speed" ? t("nr_speed") : r.live ? t("no_save") : t("no_clip", { t: time(app, r.at) });
  const again = () => { app._modal.body = body(); app._renderModal(); return false; };
  app.openModal({ title: title_, body: body(), actions: [{ id: "no", label: t("close") }], onAction: (id) => {
    const [k, v] = id.split(":"), n = Number(v);
    if (k === "m") { const d = new Date(r.cal[0], r.cal[1] + n, 1); r.cal = [d.getFullYear(), d.getMonth()]; return again(); }
    if (k === "l") { r.len = n; return again(); }
    if (k !== "no") on(k === "d" ? "day" : k === "s" ? "speed" : k, n);
    return true;
  } });
}
/** What is saved or locked: from the moment on the screen; while it is live the last minutes that are written. */
export function clip(r) { const end = last(r); return r.live ? { start: Math.max(r.day.start, end - r.len), end } : { start: r.at, end: Math.min(r.at + r.len, end) }; }
