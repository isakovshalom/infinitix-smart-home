// Pictures for rooms and scenarios (INFINITIX SIGNATURE).  They live on the Home Assistant server, keyed by the stable room /
// scenario id, so every device shows the same picture and a rename never loses it.  Without a picture the Signature template
// shows an original INFINITIX illustration; the other templates stay as they were until somebody chooses a picture.

import { esc } from "./util.js";
import { icon } from "./cards.js";
import { scene, KINDS, STYLES, sceneName, defaultKind, PRESETS, presetName, presetUrl } from "./scenes.js";

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif";
const MAX = 12 * 1024 * 1024;
const blobs = new Map(); // server file name -> Promise<object URL>; the names are random and never reused, so caching is safe

export const entryOf = (app, key) => app._cfg?.images?.[key] || null;
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const vars = (p) => `--z:${num(p.zoom, 1)};--x:${num(p.x, 0)};--y:${num(p.y, 0)};--b:${num(p.bright, 1)};--o:${num(p.overlay, 0.35)}`;

/** The picture layer of a tile / header.  "" when nothing should be drawn (so the old look is untouched). */
const PH = (n) => new URL(`../brand/${n}`, import.meta.url).href;
const DEFAULT_PHOTO = { facade: PH("home-hero.jpg"), living: PH("room-living.jpg"), bedroom: PH("room-bedroom.jpg") };
export function bgHTML(app, key, { kind = null, thumb = true, plain = false } = {}) {
  const e = entryOf(app, key);
  const photo = !e && !plain && app._prefs?.home2 !== false ? DEFAULT_PHOTO[kind] : null;   // the new home design ships three pictures (hero, living room, bedroom)
  if (photo) return `<span class="ix-bg ix-photo" aria-hidden="true"><img src="${photo}" alt="" decoding="async" draggable="false"></span>`;
  if (!e && !(kind && app._tpl() === "signature")) return "";
  const p = e || {};
  let media;
  if (e?.file) media = `<img data-img="${esc(e.file)}${thumb ? "_t" : ""}.webp" alt="" decoding="async" draggable="false">`;
  else if (e?.scene) media = scene(e.scene.kind, e.scene.style);
  else media = scene(kind, app.classList.contains("dark") ? "dark" : "modern");
  return `<span class="ix-bg" style="${vars(p)}" aria-hidden="true">${media}</span>`;
}

export const canEdit = (app) => !!app.can?.("design");

/** Pencil button, a sibling of the tile (a button cannot sit inside a button).  Only the design settings ask for it (`inSettings`);
 *  the dashboard tiles stay clean, the pictures are changed from Settings → Design. */
export function editBtn(app, key, name, kind, inSettings = false) {
  if (!inSettings || !canEdit(app)) return "";
  return `<button class="ig-edit" data-act="ig-edit" data-ik="${esc(key)}" data-in="${esc(name)}" data-kind="${esc(kind || "")}" aria-label="${esc(app.t("ig_edit"))}" title="${esc(app.t("ig_edit"))}">${icon("mdi:pencil-outline", "generic")}</button>`;
}

/** Give every <img data-img> its picture.  The browser cannot send the HA token with a plain <img src>, so each file is fetched once. */
export function hydrate(app, root = app._app) {
  const f = app._hass?.fetchWithAuth;
  if (!f) return;
  root.querySelectorAll("img[data-img]:not([src])").forEach((img) => {
    const name = img.dataset.img;
    let p = blobs.get(name);
    if (!p) {
      p = f.call(app._hass, `/api/infinitix/image/${name}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then((b) => URL.createObjectURL(b));
      blobs.set(name, p);
      p.catch(() => blobs.delete(name));
    }
    p.then((u) => { if (img.isConnected) img.src = u; }).catch(() => img.closest(".ix-bg")?.classList.add("broken"));
  });
}

/** Another device changed a picture: re-read the configuration (it carries the pictures) and redraw. */
export function subscribeImages(app) {
  if (app._unsubImg || app._hass.__demo) return;
  app._hass.connection.subscribeMessage(() => {
    clearTimeout(app._imgT);
    app._imgT = setTimeout(async () => {
      if (app._modal || app._wiz) return;
      try {
        const r = await app.callWS({ type: "infinitix/get_config" });
        app._cfg.images = r.config.images || {};
        if (["home", "room", "design", "system", "systems", "rooms", "scenes", "security"].includes(app._view.name)) app.render();
      } catch { /* the next change or reload fixes it */ }
    }, 400);
  }, { type: "infinitix/image/subscribe" }).then((u) => { app._unsubImg = u; }).catch(() => {});
}

// ------------------------------------------------------------------ editor
const S = (app) => app._ig;

function previewHTML(app) {
  const s = S(app);
  let media = "";
  if (s.sel.url) media = `<img src="${esc(s.sel.url)}" alt="" draggable="false">`;
  else if (s.sel.file) media = `<img data-img="${esc(s.sel.file)}.webp" alt="" draggable="false">`;
  else if (s.sel.scene) media = scene(s.sel.scene.kind, s.sel.scene.style);
  else media = scene(s.kind, "modern");
  return `<div class="ig-prev" data-ig-prev style="${vars(s.p)}"><span class="ix-bg">${media}</span><div class="ig-prev-t"><b>${esc(s.name)}</b></div></div>`;
}

function body(app) {
  const { t } = app, s = S(app), L = app.lang;
  const range = (k, lo, hi, st) => `<label class="ig-r"><span>${esc(t(`ig_${k}`))}</span><input type="range" min="${lo}" max="${hi}" step="${st}" value="${s.p[k]}" data-ig="${k}"></label>`;
  const kinds = Object.keys(KINDS).map((k) => `<button class="chip ${s.gk === k ? "on" : ""}" data-ig-kind="${k}">${esc(sceneName(k, L))}</button>`).join("");
  const styles = Object.keys(STYLES).map((st) => `<button class="ig-th ${s.sel.scene?.kind === s.gk && s.sel.scene?.style === st ? "on" : ""}" data-ig-pick="${st}" aria-label="${esc(sceneName(st, L))}">${scene(s.gk, st)}<span>${esc(sceneName(st, L))}</span></button>`).join("");
  const mine = [...new Set([...(s.lib || []), ...Object.values(app._cfg.images || {}).map((v) => v?.file).filter(Boolean)])]; // the library = what is on the server disk, not only what a room uses now
  const mineHTML = mine.length ? `<h3 class="ig-mine-h">${esc(t("ig_mine"))}</h3><div class="ig-ths">${mine.map((f) => `<button class="ig-th ${s.sel.file === f && !s.sel.pending ? "on" : ""}" data-ig-use="${esc(f)}" aria-label="${esc(t("ig_mine"))}"><span class="ix-bg"><img data-img="${esc(f)}_t.webp" alt="" draggable="false"></span></button>`).join("")}</div>` : "";
  const gallery = `${mineHTML}<div class="ig-kinds">${kinds}</div><div class="ig-ths">${styles}</div><p class="muted small">${esc(t("ig_gal_note"))}</p>`;
  const catalog = `<div class="ig-pre">${PRESETS.map((id) => `<button class="ig-pr ${s.sel.scene?.kind === "preset" && s.sel.scene?.style === id ? "on" : ""}" data-ig-preset="${id}" aria-label="${esc(presetName(id, L))}"><span class="ig-pr-i"><img src="${presetUrl(id, false)}" alt="" loading="lazy"><img src="${presetUrl(id, true)}" alt="" loading="lazy"></span><span>${esc(presetName(id, L))}</span></button>`).join("")}</div><p class="muted small">${esc(t("ig_cat_note"))}</p>`;
  const photo = `<div class="ig-drop" data-ig-drop><p>${esc(t("ig_drop"))}</p>
      <div class="row"><label class="btn">${esc(t("ig_upload"))}<input type="file" accept="${ACCEPT}" data-ig-file hidden></label>
      <label class="btn">${esc(t("ig_camera"))}<input type="file" accept="image/*" capture="environment" data-ig-file hidden></label></div>
      <p class="muted small">${esc(t("ig_limits"))}</p></div>`;
  return `${previewHTML(app)}
    <div class="ig-tabs"><button class="chip ${s.tab === "gallery" ? "on" : ""}" data-ig-tab="gallery">${esc(t("ig_gallery"))}</button><button class="chip ${s.tab === "catalog" ? "on" : ""}" data-ig-tab="catalog">${esc(t("ig_catalog"))}</button><button class="chip ${s.tab === "photo" ? "on" : ""}" data-ig-tab="photo">${esc(t("ig_photo"))}</button></div>
    ${s.tab === "gallery" ? gallery : s.tab === "catalog" ? catalog : photo}
    <div class="ig-ranges">${range("zoom", 1, 3, 0.05)}${range("x", -1, 1, 0.02)}${range("y", -1, 1, 0.02)}${range("bright", 0.5, 1.5, 0.02)}${range("overlay", 0, 0.9, 0.05)}</div>`;
}

const redraw = (app) => { app._modal.body = body(app); app._renderModal(); hydrate(app, app._overlay); };

export function openEditor(app, key, name, kind) {
  const e = entryOf(app, key);
  const k = kind || defaultKind(name);
  app._ig = { key, name, kind: k, tab: e?.file ? "photo" : e?.scene?.kind === "preset" ? "catalog" : "gallery", gk: e?.scene?.kind || k, busy: false,
    sel: { file: e?.file || null, scene: e?.scene || null, url: null, pending: null },
    p: { zoom: num(e?.zoom, 1), x: num(e?.x, 0), y: num(e?.y, 0), bright: num(e?.bright, 1), overlay: num(e?.overlay, 0.35) } };
  app.openModal({
    title: app.t("ig_title", { name }), wide: true, body: body(app),
    actions: [{ id: "cancel", label: app.t("cancel") }, ...(e ? [{ id: "reset", label: app.t("ig_reset"), cls: "danger" }] : []), { id: "save", label: app.t("save"), cls: "primary" }],
    onAction: (id) => save(app, id),
  });
  hydrate(app, app._overlay);
  const mineNow = app._ig;
  app.callWS({ type: "infinitix/image/library" }).then((r) => { if (app._ig === mineNow && app._modal) { mineNow.lib = (r.files || []).map((x) => x.file); redraw(app); } }).catch(() => {});
}

async function save(app, id) {
  const s = S(app);
  if (id === "cancel") { if (s.sel.url) URL.revokeObjectURL(s.sel.url); app._ig = null; return true; }
  try {
    if (id === "reset") await app.callWS({ type: "infinitix/image/clear", key: s.key });
    else if (s.sel.pending) {
      const form = new FormData();
      form.append("key", s.key); form.append("params", JSON.stringify(s.p)); form.append("file", s.sel.pending);
      const r = await app._hass.fetchWithAuth("/api/infinitix/image/upload", { method: "POST", body: form });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || `${app.t("ig_err")} (${r.status})`);
    } else if (s.sel.file && s.sel.file !== entryOf(app, s.key)?.file) {
      await app.callWS({ type: "infinitix/image/use_file", key: s.key, file: s.sel.file, params: s.p });
    } else if (s.sel.scene && (s.sel.scene.kind !== entryOf(app, s.key)?.scene?.kind || s.sel.scene.style !== entryOf(app, s.key)?.scene?.style || !entryOf(app, s.key)?.scene)) {
      await app.callWS({ type: "infinitix/image/set_scene", key: s.key, scene: s.sel.scene, params: s.p });
    } else if (entryOf(app, s.key)) await app.callWS({ type: "infinitix/image/params", key: s.key, params: s.p });
    else if (!s.sel.scene && !s.sel.file) return true;
    if (s.sel.url) URL.revokeObjectURL(s.sel.url);
    app._ig = null;
    await app._reloadConfig();
    app.toast(app.t("ig_saved"));
    return true;
  } catch (err) {
    app.toast(err?.message || app.t("ig_err"), true);
    return false;
  }
}

function takeFile(app, f) {
  const s = S(app);
  if (!f) return;
  let file = f;
  if (!file.type && /\.(heic|heif)$/i.test(file.name)) file = new File([f], f.name, { type: "image/heic" });
  if (file.size > MAX) { app.toast(app.t("ig_big"), true); return; }
  if (s.sel.url) URL.revokeObjectURL(s.sel.url);
  s.sel = { file: null, scene: null, pending: file, url: /heic|heif/.test(file.type) ? null : URL.createObjectURL(file) };
  s.p = { ...s.p, zoom: 1, x: 0, y: 0 };
  s.tab = "photo";
  redraw(app);
  if (!s.sel.url) app.toast(app.t("ig_heic"), false, 6000);
}

/** One set of listeners on the modal overlay (the editor is the only modal that uses data-ig attributes). */
export function bindEditor(app) {
  const o = app._overlay;
  o.addEventListener("input", (e) => {
    const k = e.target.dataset?.ig, s = S(app);
    if (!k || !s) return;
    s.p[k] = Number(e.target.value);
    o.querySelector("[data-ig-prev]")?.setAttribute("style", vars(s.p));
  });
  o.addEventListener("click", (e) => {
    const s = S(app);
    if (!s || !app._modal) return;
    const el = e.target.closest("[data-ig-tab],[data-ig-kind],[data-ig-pick],[data-ig-use],[data-ig-preset]");
    if (!el) return;
    if (el.dataset.igUse) { if (s.sel.url) URL.revokeObjectURL(s.sel.url); s.sel = { file: el.dataset.igUse, pending: null, url: null, scene: null }; }
    else if (el.dataset.igPreset) { if (s.sel.url) URL.revokeObjectURL(s.sel.url); s.sel = { file: null, pending: null, url: null, scene: { kind: "preset", style: el.dataset.igPreset } }; }
    else if (el.dataset.igTab) s.tab = el.dataset.igTab;
    else if (el.dataset.igKind) s.gk = el.dataset.igKind;
    else if (el.dataset.igPick) { if (s.sel.url) URL.revokeObjectURL(s.sel.url); s.sel = { file: null, pending: null, url: null, scene: { kind: s.gk, style: el.dataset.igPick } }; }
    redraw(app);
  });
  o.addEventListener("change", (e) => { if (e.target.matches?.("[data-ig-file]") && S(app)) { takeFile(app, e.target.files?.[0]); e.target.value = ""; } });
  o.addEventListener("dragover", (e) => { if (e.target.closest?.("[data-ig-drop]")) e.preventDefault(); });
  o.addEventListener("drop", (e) => { if (e.target.closest?.("[data-ig-drop]") && S(app)) { e.preventDefault(); takeFile(app, e.dataTransfer?.files?.[0]); } });
  // drag the preview to move the picture
  let drag = null;
  o.addEventListener("pointerdown", (e) => { const pv = e.target.closest?.("[data-ig-prev]"); if (pv && S(app)) { drag = { x: e.clientX, y: e.clientY, p: { ...S(app).p }, w: pv.clientWidth, h: pv.clientHeight }; pv.setPointerCapture?.(e.pointerId); } });
  o.addEventListener("pointermove", (e) => {
    if (!drag || !S(app)) return;
    const s = S(app), c = (v) => Math.max(-1, Math.min(1, v));
    s.p.x = c(drag.p.x + ((e.clientX - drag.x) / drag.w) * 4); s.p.y = c(drag.p.y + ((e.clientY - drag.y) / drag.h) * 4);
    o.querySelector("[data-ig-prev]")?.setAttribute("style", vars(s.p));
    o.querySelectorAll("[data-ig=x],[data-ig=y]").forEach((i) => { i.value = s.p[i.dataset.ig]; });
  });
  o.addEventListener("pointerup", () => { drag = null; });
}

export function imageAct(app, act, el) {
  if (act === "ig-edit") { const d = el.dataset; openEditor(app, d.ik, d.in, d.kind); }
}
