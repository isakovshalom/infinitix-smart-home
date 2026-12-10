// Personal arrangement (INFINITIX Signature, phase 2): every user can, with the `layout` permission, reorder / hide / resize / rename the
// rooms on their own home screen and pick their own template and animation level; with the `rooms` permission they can also make
// personal rooms from devices they are already allowed to use.  Nothing here changes the home for anyone else.

import { esc } from "./util.js";
import { icon } from "./cards.js";
import { UNASSIGNED, roomName, visibleEntities } from "./logic.js";

export const EMPTY = () => ({ template: null, anim: "full", compact: false, name: "", layout: { order: [], hidden: [], size: {}, names: {} }, rooms: [], scenes: [] });
// Every icon a personal space can use, shown as a picture grid (0.28.1) instead of a list of names.
const ICONS = ["mdi:star-outline", "mdi:home", "mdi:sofa", "mdi:bed", "mdi:bed-king", "mdi:baby-face-outline", "mdi:baby-carriage", "mdi:silverware-fork-knife", "mdi:countertop", "mdi:fridge-outline", "mdi:shower", "mdi:toilet", "mdi:bathtub-outline",
  "mdi:desk", "mdi:laptop", "mdi:book-open-variant", "mdi:television", "mdi:movie-open", "mdi:gamepad-variant-outline", "mdi:piano", "mdi:dumbbell", "mdi:yoga", "mdi:door", "mdi:door-open", "mdi:stairs", "mdi:elevator", "mdi:garage", "mdi:car", "mdi:bicycle",
  "mdi:washing-machine", "mdi:iron", "mdi:hanger", "mdi:wardrobe-outline", "mdi:balcony", "mdi:flower", "mdi:tree-outline", "mdi:pool", "mdi:grill-outline", "mdi:sprinkler", "mdi:fence", "mdi:paw", "mdi:fish", "mdi:shield-home-outline", "mdi:cctv", "mdi:lightbulb-outline",
  "mdi:fan", "mdi:air-conditioner", "mdi:radiator", "mdi:water-boiler", "mdi:blinds", "mdi:window-closed-variant", "mdi:lock-outline", "mdi:tools", "mdi:warehouse", "mdi:office-building-outline", "mdi:store-outline", "mdi:weather-sunny", "mdi:weather-night", "mdi:party-popper"];
const iconGrid = (cur) => `<input type="hidden" data-mf="icon" value="${esc(cur)}"><div class="ic-grid" role="group" aria-label="icons">${ICONS.map((i) => `<button type="button" class="ic-b" data-pf-icon="${i}" aria-pressed="${i === cur}" aria-label="${esc(i.replace("mdi:", ""))}">${icon(i, "generic")}</button>`).join("")}</div>`;
const SIZES = ["m", "l", "s"];

export async function loadPrefs(app) {
  if (app._hass.__demo) { app._prefs = app._prefs || EMPTY(); return; }
  try { app._prefs = (await app.callWS({ type: "infinitix/prefs/get" })).prefs; } catch { app._prefs = EMPTY(); }
}

/** The configuration as THIS user sees it: their order, hidden rooms, names and personal rooms laid over the home's. */
export function personalize(cfg, p, edit = false) {
  if (!p || !cfg) return cfg;
  const L = p.layout, hidden = new Set(L.hidden), pos = new Map(L.order.map((id, i) => [id, i]));
  const shape = (r, personal) => {
    const hid = hidden.has(r.id);
    return { ...r, name: L.names[r.id] || r.name, size: L.size[r.id] || "m", personal, hiddenByMe: hid, visible: edit ? r.visible !== false || personal : r.visible !== false && !hid,
      order: pos.has(r.id) ? pos.get(r.id) - 10000 : (r.order ?? 0) + (personal ? 5000 : 0) };
  };
  const rooms = [...cfg.rooms.map((r) => shape(r, false)), ...p.rooms.map((r, i) => shape({ id: r.id, name: r.name, icon: r.icon || "mdi:star-outline", visible: true, order: i }, true))];
  return { ...cfg, rooms, _personal: Object.fromEntries(p.rooms.map((r) => [r.id, new Set(r.entities)])) };
}

export const canArrange = (app) => !!app.can?.("layout");
export const canRooms = (app) => !!app.can?.("rooms");
export const canScenes = (app) => !!app.can?.("scenes");
export const canEditHome = (app) => canArrange(app) || canRooms(app);

async function savePrefs(app, mutate) {
  const before = app._prefs || EMPTY(), next = JSON.parse(JSON.stringify(before));
  mutate(next);
  app._prefs = next;
  app.render();
  try { app._prefs = (await app.callWS({ type: "infinitix/prefs/set", prefs: next })).prefs; app.render(); }
  catch (err) { app._prefs = before; app.render(); app.toast(err?.message || app.t("ed_err"), true); }
}

/** Toolbar of one room tile in edit mode (a sibling of the tile, so no button sits inside a button). */
export function roomTools(app, r) {
  if (!app._pedit || r.id === UNASSIGNED) return "";
  const { t } = app, b = (act, label, tip, extra = "") => `<button class="ed-b" data-act="${act}" data-room="${esc(r.id)}" aria-label="${esc(tip)}" title="${esc(tip)}" ${extra}>${label}</button>`;
  const rtl = app.dir === "rtl";
  const arrange = canArrange(app) ? b("ed-prev", rtl ? "→" : "←", t("ed_earlier")) + b("ed-next", rtl ? "←" : "→", t("ed_later")) + b("ed-hide", r.hiddenByMe ? "👁" : "🚫", r.hiddenByMe ? t("ed_show") : t("ed_hide")) + b("ed-size", "⤢", t("ed_size")) + b("ed-name", "Aa", t("ed_rename")) : "";
  const own = r.personal ? b("ed-room", "☰", t("ed_devices")) + b("ed-del", "🗑", t("ed_delete")) : "";
  return `<div class="ed-bar" role="group" aria-label="${esc(roomName(r, t))}">${arrange}${own}</div>`;
}

export function addRoomTile(app) {
  if (!app._pedit || !canRooms(app)) return "";
  return `<button class="room-tile ed-add" data-act="ed-room" data-room=""><span class="ed-plus" aria-hidden="true">＋</span><span class="rt-name">${esc(app.t("ed_add_room"))}</span></button>`;
}

export function editBanner(app) {
  if (!app._pedit) return "";
  return `<div class="ed-banner" role="status"><span>${esc(app.t("ed_on"))}</span><button class="btn primary" data-act="ed-toggle">${esc(app.t("ed_done"))}</button><button class="btn" data-act="ed-reset">${esc(app.t("ed_reset"))}</button></div>`;
}

function entityRows(app, picked, q = "") {
  const cfg = app._cfg, qq = q.trim().toLowerCase();
  return visibleEntities(cfg).map(({ eid }) => ({ eid, name: app._hass.states[eid]?.attributes?.friendly_name || cfg.entities[eid]?.name || eid }))
    .filter((x) => app._hass.states[x.eid] && (!qq || `${x.name} ${x.eid}`.toLowerCase().includes(qq))).slice(0, 300)
    .map((x) => `<label class="ed-row row"><input type="checkbox" class="chk" data-pf-e="${esc(x.eid)}" ${picked.has(x.eid) ? "checked" : ""}> <span>${esc(x.name)}</span> <span class="muted small" dir="ltr">${esc(x.eid)}</span></label>`).join("") || `<p class="muted">${esc(app.t("ed_none"))}</p>`;
}

function openRoomModal(app, id) {
  const p = app._prefs || EMPTY(), cur = p.rooms.find((r) => r.id === id) || { id: "", name: "", icon: ICONS[0], entities: [] };
  const picked = new Set(cur.entities);
  const t = app.t;
  app._pf = { picked };
  app.openModal({
    title: id ? t("ed_devices") : t("ed_add_room"), wide: true,
    body: `<div class="field"><label class="label">${esc(t("ed_room_name"))}</label><input class="input" data-mf="name" maxlength="40" value="${esc(cur.name)}"></div>
      <div class="field"><label class="label">${esc(t("ed_icon"))}</label>${iconGrid(cur.icon || ICONS[0])}</div>
      <div class="field"><label class="label">${esc(t("ed_pick"))}</label><input class="input" data-pf-q placeholder="${esc(t("search"))}"><div class="ed-list" data-pf-list>${entityRows(app, picked)}</div></div>
      <p class="muted small">${esc(t("ed_pick_note"))}</p>`,
    actions: [{ id: "cancel", label: t("cancel") }, { id: "save", label: t("save"), cls: "primary" }],
    onAction: async (act, form) => {
      if (act !== "save") return true;
      const name = (form.name || "").trim();
      if (!name) { app.toast(t("ed_name_needed"), true); return false; }
      await savePrefs(app, (n) => {
        const ents = [...picked];
        if (id) Object.assign(n.rooms.find((r) => r.id === id) || {}, { name, icon: form.icon, entities: ents });
        else n.rooms.push({ id: `u${Math.random().toString(36).slice(2, 10)}`, name, icon: form.icon, entities: ents });
      });
      return true;
    },
  });
}

/** Drag a room tile onto another one (edit mode) to put it there; the arrow buttons stay for keyboard and touch. */
export function bindDrag(app) {
  let from = null;
  const tile = (e) => e.target.closest?.("[data-drag]");
  app._app.addEventListener("dragstart", (e) => { const t = tile(e); if (!t || !app._pedit) return; from = t.dataset.drag; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", from); t.classList.add("dragging"); });
  app._app.addEventListener("dragend", (e) => { from = null; tile(e)?.classList.remove("dragging"); app._app.querySelectorAll(".drop-on").forEach((x) => x.classList.remove("drop-on")); });
  app._app.addEventListener("dragover", (e) => { const t = tile(e); if (from && t && t.dataset.drag !== from) { e.preventDefault(); app._app.querySelectorAll(".drop-on").forEach((x) => x.classList.remove("drop-on")); t.classList.add("drop-on"); } });
  app._app.addEventListener("drop", (e) => {
    const t = tile(e);
    if (!from || !t || t.dataset.drag === from) return;
    e.preventDefault();
    const id = from, to = t.dataset.drag; from = null;
    const view = personalize(app._cfg, app._prefs || EMPTY(), true), ids = view.rooms.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((r) => r.id);
    ids.splice(ids.indexOf(id), 1); ids.splice(ids.indexOf(to), 0, id);
    savePrefs(app, (n) => { n.layout.order = ids; });
  });
}

export function bindPrefs(app) {
  app._overlay.addEventListener("input", (e) => {
    if (!e.target.matches?.("[data-pf-q]")) return;
    const list = app._overlay.querySelector("[data-pf-list]");
    if (list && app._pf?.acts) list.innerHTML = sceneRows(app, app._pf.acts, e.target.value);
    else if (list && app._pf) list.innerHTML = entityRows(app, app._pf.picked, e.target.value);
  });
  app._overlay.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-pf-icon]");
    if (!b) return;
    const box = b.closest(".field"), hid = box?.querySelector('input[data-mf="icon"]');
    if (hid) hid.value = b.dataset.pfIcon;
    box?.querySelectorAll("[data-pf-icon]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  });
  app._overlay.addEventListener("change", (e) => {
    const d = e.target.dataset || {};
    if (d.pfE && app._pf?.picked) e.target.checked ? app._pf.picked.add(d.pfE) : app._pf.picked.delete(d.pfE);
    if (d.pfS && app._pf?.acts) { const sel = app._overlay.querySelector(`[data-pf-a="${CSS.escape(d.pfS)}"]`); e.target.checked ? app._pf.acts.set(d.pfS, sel?.value || "on") : app._pf.acts.delete(d.pfS); }
    if (d.pfA && app._pf?.acts?.has(d.pfA)) app._pf.acts.set(d.pfA, e.target.value);
  });
}

const move = (arr, id, d) => { const i = arr.indexOf(id), j = i + d; if (i < 0 || j < 0 || j >= arr.length) return arr; const a = [...arr]; [a[i], a[j]] = [a[j], a[i]]; return a; };

export async function editAct(app, act, el) {
  const id = el?.dataset?.room, p = app._prefs || EMPTY();
  if (act === "ed-toggle") { app._pedit = !app._pedit; app._dismissDrawer?.(); app._drawer = false; app._view = { name: "home" }; return app.render(); }
  if (act === "ed-reset-all") {
    const ok = await app._confirm(app.t("dz_reset_q"));
    return ok.ok ? savePrefs(app, (n) => { const rooms = n.rooms; Object.assign(n, EMPTY()); n.rooms = rooms; }) : undefined;
  }
  if (act === "ed-room") return openRoomModal(app, id || null);
  if (act === "ed-reset") {
    const ok = await app._confirm(app.t("ed_reset_q"));
    return ok.ok ? savePrefs(app, (n) => { n.layout = EMPTY().layout; n.rooms = n.rooms; }) : undefined;
  }
  // the order of everything the user sees (hidden ones included, so they can be moved too)
  const view = personalize(app._cfg, p, true), ids = view.rooms.filter((r) => r.id !== UNASSIGNED || view.rooms.length).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((r) => r.id);
  if (act === "ed-prev" || act === "ed-next") return savePrefs(app, (n) => { n.layout.order = move(ids, id, act === "ed-prev" ? -1 : 1); });
  if (act === "ed-hide") return savePrefs(app, (n) => { const h = new Set(n.layout.hidden); h.has(id) ? h.delete(id) : h.add(id); n.layout.hidden = [...h]; });
  if (act === "ed-size") return savePrefs(app, (n) => { const c = n.layout.size[id] || "m"; n.layout.size[id] = SIZES[(SIZES.indexOf(c) + 1) % 3]; });
  if (act === "ed-name") {
    const r = view.rooms.find((x) => x.id === id);
    return app.openModal({ title: app.t("ed_rename"), body: `<div class="field"><input class="input" data-mf="name" maxlength="40" value="${esc(r ? roomName(r, app.t) : "")}"></div>`,
      actions: [{ id: "cancel", label: app.t("cancel") }, { id: "reset", label: app.t("ed_orig") }, { id: "save", label: app.t("save"), cls: "primary" }],
      onAction: async (a, f) => { if (a === "cancel") return true; await savePrefs(app, (n) => { const nm = (f.name || "").trim(); if (a === "reset" || !nm) delete n.layout.names[id]; else n.layout.names[id] = nm; if (n.rooms.some((x) => x.id === id) && nm) n.rooms.find((x) => x.id === id).name = nm; }); return true; } });
  }
  if (act === "ed-del") { const ok = await app._confirm(app.t("ed_delete_q")); return ok.ok ? savePrefs(app, (n) => { n.rooms = n.rooms.filter((r) => r.id !== id); }) : undefined; }
  if (act === "ed-pref") { // design page: my template and animation
    const k = el.dataset.k, v = el.value ?? el.dataset.v;
    return savePrefs(app, (n) => { if (k === "template") n.template = v || null; else if (k === "name") n.name = (el.value || "").trim().slice(0, 30); else if (k === "anim") n.anim = el.checked ? "full" : "off"; else if (k === "compact") n.compact = !!el.checked; });
  }
}

/** First name for the greeting: my own setting, else the Home Assistant person linked to this user (often written in Hebrew), else the user name. */
export function displayName(app) {
  const mine = (app._prefs?.name || "").trim();
  if (mine) return mine;
  const uid = app._hass?.user?.id, st = app._hass?.states || {};
  for (const k in st) if (k.startsWith("person.") && st[k].attributes?.user_id === uid && st[k].attributes.friendly_name) return String(st[k].attributes.friendly_name).split(" ")[0];
  return (app._hass?.user?.name || "").split(" ")[0];
}
export const myTemplate = (app) => app._prefs?.template || null;

// ------------------------------------------------------------------ personal scenarios
// A personal scenario is a short list of "device + on / off / open / close" run by THIS browser with the user's own Home Assistant
// login, so Home Assistant itself refuses anything the user may not control.  Locks, alarms and cameras cannot be added.
const ACT_DOMAINS = ["light", "switch", "fan", "cover", "input_boolean", "scene", "script", "climate", "media_player", "humidifier"];
const SC_ICONS = ["🎬", "🌙", "☀️", "🏠", "🚪", "🎉", "📖", "🍽️"];
const actsFor = (dom) => (dom === "cover" ? ["open", "close"] : dom === "scene" || dom === "script" ? ["on"] : ["on", "off", "toggle"]);

export function myScenesHTML(app) {
  const list = app._prefs?.scenes || [], { t } = app;
  const tiles = list.map((s) => `<div class="rt-wrap sc-wrap"><button class="scn-tile mine" data-act="ed-sc-run" data-sid="${esc(s.id)}"><span class="scn-ic" aria-hidden="true">${esc(s.icon || "✨")}</span><span class="scn-nm">${esc(s.name)}</span></button>${canScenes(app) ? `<button class="ig-edit" data-act="ed-sc-edit" data-sid="${esc(s.id)}" aria-label="${esc(t("ed_edit_sc"))}">✎</button>` : ""}</div>`).join("");
  return tiles;  // 0.27.0: no "new personal scenario" tile any more; scenarios are added automatically or by the administrator
}

function sceneRows(app, acts, q = "") {
  const cfg = app._cfg, qq = q.trim().toLowerCase();
  return visibleEntities(cfg).filter(({ eid }) => ACT_DOMAINS.includes(eid.split(".")[0]) && app._hass.states[eid])
    .map(({ eid }) => ({ eid, name: app._hass.states[eid].attributes.friendly_name || cfg.entities[eid]?.name || eid }))
    .filter((x) => !qq || `${x.name} ${x.eid}`.toLowerCase().includes(qq)).slice(0, 300)
    .map((x) => { const dom = x.eid.split(".")[0], cur = acts.get(x.eid);
      return `<div class="ed-row row"><label class="row" style="gap:8px;flex:1;min-width:0"><input type="checkbox" class="chk" data-pf-s="${esc(x.eid)}" ${cur ? "checked" : ""}> <span>${esc(x.name)}</span></label>
        <select class="input" style="width:auto;min-height:36px" data-pf-a="${esc(x.eid)}" aria-label="${esc(app.t("ed_action"))}">${actsFor(dom).map((a) => `<option value="${a}" ${cur === a ? "selected" : ""}>${esc(app.t(`ed_a_${a}`))}</option>`).join("")}</select></div>`; }).join("") || `<p class="muted">${esc(app.t("ed_none"))}</p>`;
}

function openSceneModal(app, id) {
  const p = app._prefs || EMPTY(), cur = (p.scenes || []).find((s) => s.id === id) || { name: "", icon: SC_ICONS[0], actions: [] }, t = app.t;
  const acts = new Map(cur.actions.map((a) => [a.entity_id, a.action]));
  app._pf = { acts };
  app.openModal({
    title: id ? t("ed_edit_sc") : t("ed_add_sc"), wide: true,
    body: `<div class="field"><label class="label">${esc(t("ed_room_name"))}</label><input class="input" data-mf="name" maxlength="40" value="${esc(cur.name)}"></div>
      <div class="field"><label class="label">${esc(t("ed_icon"))}</label><select class="input" data-mf="icon">${SC_ICONS.map((i) => `<option ${i === cur.icon ? "selected" : ""}>${i}</option>`).join("")}</select></div>
      <div class="field"><label class="label">${esc(t("ed_sc_do"))}</label><input class="input" data-pf-q placeholder="${esc(t("search"))}"><div class="ed-list" data-pf-list>${sceneRows(app, acts)}</div></div>
      <p class="muted small">${esc(t("ed_sc_note"))}</p>`,
    actions: [{ id: "cancel", label: t("cancel") }, ...(id ? [{ id: "del", label: t("ed_delete"), cls: "danger" }] : []), { id: "save", label: t("save"), cls: "primary" }],
    onAction: async (act, form) => {
      if (act === "cancel") return true;
      const name = (form.name || "").trim();
      if (act === "save" && (!name || !acts.size)) { app.toast(t("ed_sc_needed"), true); return false; }
      await savePrefs(app, (n) => {
        n.scenes = n.scenes || [];
        if (act === "del") { n.scenes = n.scenes.filter((s) => s.id !== id); return; }
        const sc = { id: id || `s${Math.random().toString(36).slice(2, 10)}`, name, icon: form.icon, actions: [...acts].map(([entity_id, action]) => ({ entity_id, action })) };
        const i = n.scenes.findIndex((s) => s.id === id);
        i >= 0 ? (n.scenes[i] = sc) : n.scenes.push(sc);
      });
      return true;
    },
  });
}

const SERVICE = { on: ["homeassistant", "turn_on"], off: ["homeassistant", "turn_off"], toggle: ["homeassistant", "toggle"] };
async function runScene(app, id) {
  const sc = (app._prefs?.scenes || []).find((s) => s.id === id), { t } = app;
  if (!sc) return;
  let bad = 0;
  for (const a of sc.actions) {
    const dom = a.entity_id.split(".")[0];
    const [d, s] = dom === "cover" ? ["cover", a.action === "open" ? "open_cover" : "close_cover"] : dom === "scene" || dom === "script" ? [dom, "turn_on"] : SERVICE[a.action] || SERVICE.on;
    try { await app._hass.callService(d, s, { entity_id: a.entity_id }); } catch { bad++; }  // Home Assistant refuses what this user may not control
  }
  app.toast(bad ? t("ed_sc_partial", { bad, n: sc.actions.length }) : t("sc_quick_ran", { name: sc.name }), !!bad);
}

export function sceneAct(app, act, el) {
  if (act === "ed-sc-run") return runScene(app, el.dataset.sid);
  if (act === "ed-sc-edit") return openSceneModal(app, el.dataset.sid || null);
}
