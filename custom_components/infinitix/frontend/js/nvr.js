// INFINITIX CAMERA: the camera wall, one camera, the events and their recordings.
// The browser talks to INFINITIX only (camera/views.py); it never learns the address or the password of the camera server.
import { esc, locale } from "./util.js";
import { LivePlayer } from "./nvrlive.js";
import { openRec, recHTML, recAct, recMount, recBind, recStop } from "./nvrrec.js";
import { pastOn, pastAt, pastHTML, pastMount, pastIdle, pastStop, pastAct, pastBind } from "./nvrpast.js";
import { miniMount, miniPaint, miniStop } from "./nvrmini.js";
import { takeAlerts } from "./bell.js";
import { countUnseen, leftText, watched, loadKept, keptHTML, keptMount, keptAct } from "./nvrkept.js";
import { loadFaces, facesHTML, facesMount } from "./nvrfaces.js";
import { bindMax, enterMax, fitMax, growHTML, maxAct, maxClass } from "./nvrmax.js";
import { LAYOUTS, KINDS, labelName, lightText, ordered, swapped, pages, pageOf, liveLimit, title } from "./nvrlogic.js";

const FILTERS = ["person", "car", "dog", "cat", "package"];
export const S = (app) => (app._nv ||= { tab: "live", cam: "", page: 0, tiles: new Map(), rows: null, more: false, cf: "", lf: "", sound: false });
export const isPhone = (app) => (app.getBoundingClientRect().width || window.innerWidth) < 700;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wsURL = (app, path) => (app._hass.hassUrl ? app._hass.hassUrl(path) : location.origin + path).replace(/^http/, "ws");
export const D = (app) => app._nvr || { enabled: false, online: false, cameras: [], wall: { n: 4, order: [] }, rewind: false };
export const nameOf = (app, id) => D(app).cameras.find((c) => c.id === id)?.name || id;
export const clock = (app, s, full) => new Intl.DateTimeFormat(locale(app.lang), { hour: "2-digit", minute: "2-digit", second: "2-digit", ...(full ? { day: "numeric", month: "numeric" } : {}) }).format(new Date(s * 1000));

export function loadNvr(app) {
  if (!app._nvrOn) { stopNvr(app); app._nvr = null; return; }
  if (app._nvrUnsub) return;
  app._nvrUnsub = () => {};
  app._hass.connection.subscribeMessage((r) => { const first = !app._nvr, was = app._nvr; if (was && S(app).saving) r.wall = was.wall; app._nvr = r;   // a choice that is still on its way to the server is not taken back
    takeAlerts(app, r.alerts || [], nameOf); if (first) openLink(app); if (first || (r.alerts || []).length !== (was.alerts || []).length) countUnseen(app); update(app, first || was.cameras.length !== r.cameras.length || was.online !== r.online || was.enabled !== r.enabled); miniPaint(app); }, { type: "infinitix/nvr/subscribe" })
    .then((u) => { app._nvrUnsub = u; }).catch(() => { app._nvrUnsub = null; });
}
export function stopNvr(app) {
  try { app._nvrUnsub?.(); } catch { /* ignore */ }
  app._nvrUnsub = null;
  for (const x of S(app).tiles.values()) x.stop();
  recStop(app); pastStop(app); miniStop(app); S(app).max = false;
}
/** A new light repaints only the frames: the videos go on. */
function update(app, all) {
  if (app._view.name !== "nvr") { if (all && !app._loading && !app._modal && !app._drawer && ["home", "system", "systems", "security"].includes(app._view.name)) app.render(); return; }
  if (all && !app._modal && !app._drawer) return app.render();
  for (const c of D(app).cameras) S(app).tiles.get(c.id)?.show(c);
  say(app);
}
/** For people who do not see the colours: who came, in words, not more often than every five seconds. */
function say(app) {
  const s = S(app), el = app._app.querySelector("[data-nvsay]");
  const now = D(app).cameras.filter((c) => c.light?.kind === "person").map((c) => `${c.name}: ${lightText(app.t, c.light)}`).join(", ");
  if (el && now !== s.said && Date.now() - (s.saidAt || 0) > 5000) { s.said = now; s.saidAt = Date.now(); el.textContent = now; }
}

// ---- one tile: made once and moved around, so a redraw of the page never restarts a video ----
class Tile {
  constructor(app, cam) {
    this.app = app; this.id = cam.id; this.seen = true;
    const el = this.el = document.createElement("div");
    el.className = "nv-cam"; el.dataset.id = cam.id; el.dataset.act = "nv-cam"; el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-keyshortcuts", "Control+ArrowLeft Control+ArrowRight Control+ArrowUp Control+ArrowDown");
    el.innerHTML = '<img alt="" draggable="false" hidden><video muted playsinline autoplay hidden></video><span class="nv-tag"></span><span class="nv-off" hidden></span><span class="nv-cap"><b></b><i></i></span>';
    [this.img, this.video, this.tag, this.off, this.cap] = el.children;
    this.video.muted = true;
  }
  show(c) {
    const { t } = this.app, k = this.past ? "" : c.light?.kind || "", text = lightText(t, c.light);
    this.cam = c;
    if (this.el.dataset.kind !== k) this.el.dataset.kind = k;
    if (k) this.tag.textContent = text;   // the old word stays while the label fades away
    this.cap.firstChild.textContent = c.name;
    this.cap.lastChild.textContent = this.past ? t("nt_rec") : c.away ? "" : t(this.live ? "nv_live" : "nv_still");
    this.cap.lastChild.className = this.live && !c.away ? "on" : "";
    this.off.hidden = !c.away || !!this.past; this.off.textContent = c.away ? t("nv_away") : "";
    this.el.setAttribute("aria-label", [c.name, this.past ? t("nt_rec") : c.away ? t("nv_away") : text].filter(Boolean).join(", "));
  }
  play(quality, sound) {
    if (this.player && this.quality === quality && this.sound === sound) return;
    this.stop(); this.quality = quality; this.sound = sound; this.video.muted = !sound;
    if (!this.cam.live) return;
    this.player = new LivePlayer(this.video, async () => { const r = await this.app.callWS({ type: "infinitix/nvr/live", camera: this.id, quality }); return r.url ? wsURL(this.app, r.url) : null; },
      (st) => { this.live = st === "live"; this.video.hidden = !this.live; this.show(this.cam); }, { sound });
    this.player.start();
  }
  stop() { this.player?.stop(); this.player = null; this.live = false; this.video.hidden = true; if (this.cam) this.show(this.cam); }
  async picture(big) {
    if (this.past || this.busy || this.live && this.img.src) return;
    this.busy = true;
    try {
      const r = await this.app._hass.fetchWithAuth(`/api/infinitix/nvr/now/${this.id}${big ? "?big=1" : ""}`);
      if (r.ok) { const old = this.img.src; this.img.src = URL.createObjectURL(await r.blob()); this.img.hidden = false; if (old) setTimeout(() => URL.revokeObjectURL(old), 500); }
    } catch { /* the next round tries again */ }
    this.busy = false;
  }
}

/** After every redraw: puts the tiles in their places, starts what is seen and stops what is not. */
export function mountNvr(app) {
  const s = S(app), box = app._view.name === "nvr" && !document.hidden ? app._app.querySelector("[data-nvwall]") : null, cams = D(app).cameras;
  clearInterval(s.timer);
  const want = box ? box.dataset.nvwall.split(" ").filter(Boolean) : [];
  for (const [id, x] of s.tiles) if (!want.includes(id)) { x.stop(); x.el.remove(); if (!cams.some((c) => c.id === id)) s.tiles.delete(id); }
  if (app._view.name === "nvr") pictures(app);
  recMount(app); miniMount(app); keptMount(app); facesMount(app); fitMax(app);
  if (!box) { pastMount(app); return; }
  const past = pastOn(app);
  const limit = liveLimit(isPhone(app)), big = !!s.cam;
  want.forEach((id, i) => {
    const c = cams.find((x) => x.id === id); if (!c) return;
    let x = s.tiles.get(id); if (!x) s.tiles.set(id, x = new Tile(app, c));
    x.show(c); box.append(x.el);
    if (past) x.stop(); else if (i < limit) x.play(big || want.length === 1 ? "main" : "sub", big && s.sound); else x.stop();
    x.picture(big);
  });
  pastMount(app);
  s.timer = setInterval(() => { want.forEach((id) => s.tiles.get(id)?.picture(big)); pastIdle(app); }, 3000);
}

// ---- moving the pictures: grab one and drop it on another; they change places ----
export function bindNvr(app) {
  recBind(app); pastBind(app); bindMax(app);
  let g = null;
  const root = app._app, at = (x, y) => app.shadowRoot.elementFromPoint(x, y)?.closest?.(".nv-wall .nv-cam");
  const lift = () => { g.on = true; g.el.classList.add("drag"); try { g.el.setPointerCapture(g.id); } catch { /* ignore */ } navigator.vibrate?.(15); };
  const end = (drop) => {
    if (!g) return; const { el, on, timer, over } = g; clearTimeout(timer); g = null;
    if (!on) return;
    S(app).dropped = Date.now(); over?.classList.remove("over");
    const from = el.getBoundingClientRect(); el.classList.remove("drag"); el.style.translate = "";
    if (drop && over) move(app, el.dataset.id, over.dataset.id, { [el.dataset.id]: from }); else glide(el, from);
  };
  root.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.(".nv-wall .nv-cam"); if (!el || e.button || g || S(app).cam) return;
    g = { el, id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse" };
    if (g.touch) g.timer = setTimeout(() => g && lift(), 300);   // a quick swipe scrolls, a longer hold picks the picture up
  });
  root.addEventListener("pointermove", (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.on) { if (Math.hypot(dx, dy) < 8) return; if (g.touch) return end(false); lift(); }
    g.el.style.translate = `${dx}px ${dy}px`;
    const o = at(e.clientX, e.clientY), over = o && o !== g.el ? o : null;
    if (over !== g.over) { g.over?.classList.remove("over"); over?.classList.add("over"); g.over = over; }
  });
  root.addEventListener("pointerup", (e) => { if (g && e.pointerId === g.id) end(true); });
  root.addEventListener("pointercancel", (e) => { if (g && e.pointerId === g.id) end(false); });
  root.addEventListener("touchmove", (e) => { if (g?.on) e.preventDefault(); }, { passive: false });
  root.addEventListener("contextmenu", (e) => { if (e.target.closest?.(".nv-wall .nv-cam")) e.preventDefault(); });
  root.addEventListener("keydown", (e) => {
    const el = e.target.closest?.(".nv-cam"); if (!el) return;
    if (e.key === "Escape" && g?.on) return end(false);
    if ((e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); return act(app, "nv-cam", el); }
    const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!step || !e.ctrlKey || S(app).cam) return;
    e.preventDefault(); const r = el.getBoundingClientRect(), o = at(r.x + r.width / 2 + step[0] * (r.width / 2 + 30), r.y + r.height / 2 + step[1] * (r.height / 2 + 30));
    if (o && o !== el) { move(app, el.dataset.id, o.dataset.id); S(app).tiles.get(el.dataset.id)?.el.focus(); }
  });
}
/** Slides a picture from where it was to where it is now. */
function glide(el, from) {
  const to = el.getBoundingClientRect(); if (still() || !to.width || !el.animate) return;
  el.animate([{ transformOrigin: "0 0", transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transformOrigin: "0 0", transform: "none" }], { duration: 320, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
}
function move(app, a, b, from = {}) {
  const s = S(app), d = D(app), ids = swapped(ordered(d.cameras, d.wall.order).map((c) => c.id), a, b);
  const was = Object.fromEntries([...s.tiles].filter(([, x]) => x.el.isConnected).map(([id, x]) => [id, from[id] || x.el.getBoundingClientRect()]));
  d.wall = { ...d.wall, order: ids };
  const box = app._app.querySelector("[data-nvwall]"); if (!box) return save(app);
  const now = pageOf(ids, d.wall.n, s.page); box.dataset.nvwall = now.join(" ");
  // the two nodes change places; the others are not touched, so their videos do not even blink
  const A = s.tiles.get(a)?.el, B = s.tiles.get(b)?.el;
  if (A && B) { const mark = document.createComment(""); A.replaceWith(mark); B.replaceWith(A); mark.replaceWith(B); }
  for (const id of [a, b]) { const x = s.tiles.get(id); if (x?.live) x.video.play().catch(() => {}); if (x && was[id]) glide(x.el, was[id]); }
  save(app);
}
function save(app) {
  const w = D(app).wall; clearTimeout(S(app).saving);
  const mine = S(app).saving = setTimeout(() => app.callWS({ type: "infinitix/nvr/wall", n: w.n, order: w.order }).catch((e) => app.toast(`${app.t("save_failed")}: ${e?.message || e}`, true)).finally(() => { if (S(app).saving === mine) S(app).saving = 0; }), 400);
}

// ---- events and recordings ----
async function loadEvents(app, more) {
  const s = S(app), q = { type: "infinitix/nvr/events", limit: 40 }, cam = s.cam || s.cf, key = s.key = {};
  if (cam) q.cameras = [cam];
  if (s.lf) q.label = s.lf;
  if (s.uf && !s.cam) q.unseen = true;
  if (more && s.rows?.length) q.before = s.rows[s.rows.length - 1].start;
  if (!more) s.rows = null;
  s.err = "";
  try { const r = await app.callWS(q); if (s.key !== key) return; s.rows = more ? [...s.rows, ...r.events] : r.events; s.more = r.more; } catch (e) { if (s.key !== key) return; s.rows ||= []; s.err = errorText(app, e); }
  if (app._view.name === "nvr") app.render();
}
export const errorText = (app, e) => { const k = `nv_e_${String(e?.code || "").replace("nvr_", "")}`, x = app.t(k); return x === k ? e?.message || String(e) : x; };
const thumbs = new Map();
export function pictures(app) {
  app._app.querySelectorAll("img[data-nvev]:not([src])").forEach((img) => {
    const id = img.dataset.nvev; let p = thumbs.get(id);
    if (!p) {
      if (thumbs.size > 300) { const [k, old] = thumbs.entries().next().value; thumbs.delete(k); old.then(URL.revokeObjectURL, () => {}); }
      p = app._hass.fetchWithAuth(`/api/infinitix/nvr/event/${id}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then((b) => URL.createObjectURL(b));
      thumbs.set(id, p); p.catch(() => thumbs.delete(id));
    }
    p.then((u) => { if (img.isConnected) img.src = u; }).catch(() => {});
  });
}
export const row = (app, e, now, day) => `<button class="nv-ev" data-act="nv-play" data-id="${esc(e.id)}" ${now ? 'aria-current="true"' : ""}><img data-nvev="${esc(e.id)}" alt=""><span><b>${e.seen === false ? `<i class="nv-new" title="${esc(app.t("ne_new"))}"><span class="nv-sr">${esc(app.t("ne_new"))}</span></i>` : ""}${esc(title(app.t, e))}${e.locked ? ` <span title="${esc(app.t("nk_locked"))}">🔒</span>` : ""}</b><small>${esc(nameOf(app, e.camera))}${e.zones.length ? `, ${esc(e.zones.map((z) => D(app).cameras.find((c) => c.id === e.camera)?.zones[z] || z).join(", "))}` : ""}</small><small>${e.match ? esc(app.t("nv_match", { n: e.match })) : e.score ? esc(app.t("nv_score", { n: e.score })) : ""}</small></span><time>${esc(clock(app, e.start, !day))}</time></button>`;
const list = (app, s) => `${s.err ? `<p class="note" role="alert">${esc(s.err)}</p>` : ""}${s.rows === null ? `<p class="muted">${esc(app.t("nv_loading"))}</p>` : s.rows.length ? `<div class="nv-list">${s.rows.map((e) => row(app, e)).join("")}</div>${s.more ? `<button class="btn" data-act="nv-more">${esc(app.t("nv_more"))}</button>` : ""}` : s.err ? "" : `<p class="muted">${esc(app.t("nv_none"))}</p>`}`;

// ---- the page ----
const legend = (t) => `<ul class="nv-legend" aria-label="${esc(t("nv_legend"))}">${KINDS.map((k) => `<li data-kind="${k}">${esc(t(`nv_k_${k}`))}</li>`).join("")}</ul>`;
export function nvrPageHTML(app) {
  const { t } = app, s = S(app), d = D(app);
  if (!app._nvrOn || !app._nvr) return `<div class="page nv"><div class="empty">${esc(t(app._nvrOn ? "nv_loading" : "nv_offsite"))}</div></div>`;
  const cams = ordered(d.cameras, d.wall.order), one = s.cam && cams.find((c) => c.id === s.cam);
  const down = d.online ? "" : `<div class="panel nv-down" role="alert"><b>${esc(t("nv_down"))}</b><p class="muted">${esc(t("nv_down_d"))}</p></div>`;
  const setup = app._isAdmin ? `<button class="btn" data-act="ns-open">${esc(t("nv_setup"))}</button>` : "";
  if (one) return `<div class="page nv${maxClass(app)}"><div class="row nv-bar"><button class="btn" data-act="nv-wall">${esc(t("nv_all"))}</button><h1>${esc(one.name)}</h1></div>${down}
    <div class="nv-box"><div class="nv-wall n1" data-nvwall="${esc(one.id)}"></div>${growHTML(app)}</div>${d.rewind && d.online ? pastHTML(app) : ""}
    <div class="row"><button class="btn" data-act="nv-sound" aria-pressed="${s.sound}">${esc(t(s.sound ? "nv_mute" : "nv_listen"))}</button><button class="btn" data-act="nv-full">${esc(t("nv_full"))}</button><button class="btn" data-act="nv-step" data-d="-1">${esc(t("nv_earlier"))}</button><button class="btn" data-act="nv-step" data-d="1">${esc(t("nv_later"))}</button></div>${legend(t)}
    ${d.rewind ? `<h2>${esc(t("nv_recent"))}</h2>${list(app, s)}` : ""}</div>`;
  const tabs = d.rewind ? `<div class="row" role="group" aria-label="${esc(t("nv_title"))}">${["live", "rec", "events", "kept", ...(d.faces ? ["faces"] : [])].map((k) => `<button class="chip" data-act="nv-tab" data-tab="${k}" aria-pressed="${s.tab === k}">${esc(t(`nv_t_${k}`))}${k === "events" ? `<span class="nv-left" dir="ltr" data-nvleft ${s.left ? "" : "hidden"}>${leftText(app)}</span>` : ""}</button>`).join("")}</div>` : "";
  const head = `<div class="row nv-bar"><h1>${esc(t("nv_title"))}</h1>${tabs}${setup}</div>${down}`;
  if (!cams.length) return `<div class="page nv">${head}<div class="empty">${esc(t("nv_nocams"))}</div></div>`;
  if (s.tab === "rec" && d.rewind) return `<div class="page nv nv-wide${maxClass(app)}">${head}${recHTML(app, cams)}</div>`;
  if (s.tab === "kept" && d.rewind) return `<div class="page nv">${head}${keptHTML(app)}</div>`;
  if (s.tab === "faces" && d.faces) return `<div class="page nv nv-wide">${head}${facesHTML(app)}</div>`;
  if (s.tab === "events" && d.rewind) return `<div class="page nv">${head}
    <div class="row"><select class="input" data-act="nv-cf" aria-label="${esc(t("nv_cam"))}"><option value="">${esc(t("nv_allcams"))}</option>${cams.map((c) => `<option value="${esc(c.id)}" ${s.cf === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
    ${["", ...FILTERS].map((l) => `<button class="chip" data-act="nv-lf" data-l="${l}" aria-pressed="${s.lf === l}">${esc(l ? labelName(t, l) : t("nv_any"))}</button>`).join("")}</div>
    <div class="row"><button class="chip" data-act="nv-uf" aria-pressed="${!!s.uf}">${esc(t("ne_unseen"))}</button><button class="btn" data-act="nv-allseen">${esc(t("ne_all"))}</button></div>
    ${list(app, s)}</div>`;
  const n = d.wall.n, count = pages(cams.length, n); s.page = Math.min(s.page, count - 1);
  const shown = pageOf(cams, n, s.page);
  return `<div class="page nv nv-wide${maxClass(app)}">${head}
    <div class="row nv-tools"><div class="row" role="group" aria-label="${esc(t("nv_howmany"))}">${LAYOUTS.map((k) => `<button class="chip" data-act="nv-n" data-n="${k}" aria-pressed="${n === k}">${k}</button>`).join("")}</div>${legend(t)}
    ${count > 1 ? `<div class="row"><button class="chip" data-act="nv-page" data-d="-1" ${s.page ? "" : "disabled"}>${esc(t("nv_prev"))}</button><span>${esc(t("nv_page", { n: s.page + 1, of: count }))}</span><button class="chip" data-act="nv-page" data-d="1" ${s.page < count - 1 ? "" : "disabled"}>${esc(t("nv_next"))}</button></div>` : ""}</div>
    <div class="nv-box"><div class="nv-wall n${Math.min(n, shown.length <= 1 ? 1 : shown.length <= 4 ? 4 : n)}${shown.length === 8 ? " full" : ""}" data-nvwall="${esc(shown.map((c) => c.id).join(" "))}"></div>${growHTML(app)}</div><p class="muted small">${esc(t(isPhone(app) ? "nv_drag_touch" : "nv_drag"))}</p><div class="nv-sr" aria-live="polite" data-nvsay></div>${d.rewind && d.online ? pastHTML(app) : ""}</div>`;
}

export function act(app, what, el) {
  const s = S(app), d = D(app);
  switch (what) {
    case "nv-open": s.cam = ""; s.tab = "live"; return app._go({ name: "nvr" });
    case "nv-cam": if (s.cam && s.max) return maxAct(app, "nv-maxline"); if (s.cam || Date.now() - (s.dropped || 0) < 350) return undefined; if (pastOn(app)) return openRec(app, { cam: el.dataset.id, at: pastAt(app), play: true }); s.cam = el.dataset.id; s.sound = false; s.lf = ""; app.render(); return d.rewind ? loadEvents(app) : undefined;
    case "nv-see": s.tab = "live"; s.cam = el.dataset.id; s.sound = false; s.lf = ""; app._go({ name: "nvr" }); return d.rewind ? loadEvents(app) : undefined;
    case "nv-go": s.cam = ""; s.tab = el.dataset.tab; app._go({ name: "nvr" }); return s.tab === "rec" ? openRec(app) : s.tab === "events" ? loadEvents(app) : undefined;
    case "nv-wall": s.cam = ""; s.sound = false; s.rows = null; return app.render();
    case "nv-tab": s.tab = el.dataset.tab; app.render(); if (s.tab === "rec") return openRec(app); if (s.tab === "kept") return loadKept(app); if (s.tab === "faces") return loadFaces(app, "people"); return s.tab === "events" ? loadEvents(app) : undefined;
    case "nv-uf": s.uf = !s.uf; app.render(); return loadEvents(app);
    case "nv-allseen": return app._confirm(app.t("ne_all_q"), { danger: false }).then(async (r) => { if (!r.ok) return; await countUnseen(app, { all: true }); loadEvents(app); });
    case "nv-n": d.wall = { ...d.wall, n: Number(el.dataset.n) }; s.page = 0; save(app); return app.render();
    case "nv-page": s.page += Number(el.dataset.d); return app.render();
    case "nv-sound": s.sound = !s.sound; return app.render();
    case "nv-full": return enterMax(app);
    case "nv-maxtap": return s.max ? maxAct(app, "nv-maxline") : undefined;
    case "nv-max": case "nv-maxline": case "nv-maxwhole": return maxAct(app, what);
    case "nv-step": { const ids = ordered(d.cameras, d.wall.order).map((c) => c.id), o = ids[ids.indexOf(s.cam) + Number(el.dataset.d)]; if (!o) return undefined; d.wall = { ...d.wall, order: swapped(ids, s.cam, o) }; save(app); return app.toast(app.t("nv_moved", { n: d.wall.order.indexOf(s.cam) + 1 })); }
    case "nv-cf": s.cf = el.value; app.render(); return loadEvents(app);
    case "nv-lf": s.lf = el.dataset.l; app.render(); return loadEvents(app);
    case "nv-more": return loadEvents(app, true);
    case "nv-play": { const e = s.rows?.find((x) => x.id === el.dataset.id) || s.rec?.events.find((x) => x.id === el.dataset.id) || s.recent?.find((x) => x.id === el.dataset.id); if (e) watched(app, e.id); if (e && app._view.name !== "nvr") app._go({ name: "nvr" }); return e && openRec(app, { cam: e.camera, at: e.start - 5, play: true }); }
  }
  if (what.startsWith("nv-l") && what !== "nv-lf") return pastAct(app, what, el);
  if (what.startsWith("nv-k")) return keptAct(app, what, el);
  return what.startsWith("nv-r") ? recAct(app, what, el) : undefined;
}

// ---- a tap on a message of the phone: /infinitix?nvr=<event> ----
/** Takes the event out of the address, so going back or loading again does not open it once more. */
export function openLink(app) {
  const u = new URL(location.href), id = u.searchParams.get("nvr"); if (!id || !app._nvrOn) return;
  u.searchParams.delete("nvr"); history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  if (/^[\w.-]{1,80}$/.test(id)) openEvent(app, id);
}
export async function openEvent(app, id) {
  try { const e = await app.callWS({ type: "infinitix/nvr/event", event: id }); watched(app, e.id); S(app).cam = ""; S(app).tab = "rec"; app._go({ name: "nvr" }); return openRec(app, { cam: e.camera, at: e.start - 5, play: true, event: e }); }
  catch (e) { return app.toast(e?.code === "invalid" || e?.code === "unauthorized" ? app.t("nm_noevent") : errorText(app, e), true); }
}
