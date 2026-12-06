// Personal arrangement (INFINITIX Signature, phase 2): every user can, with the `layout` permission, reorder / hide / resize / rename the
// rooms on their own home screen and pick their own template and animation level; with the `rooms` permission they can also make
// personal rooms from devices they are already allowed to use.  Nothing here changes the home for anyone else.

import { esc } from "./util.js";
import { UNASSIGNED, roomName, visibleEntities } from "./logic.js";

export const EMPTY = () => ({ template: null, anim: "full", compact: false, layout: { order: [], hidden: [], size: {}, names: {} }, rooms: [] });
const ICONS = ["mdi:star-outline", "mdi:sofa", "mdi:bed", "mdi:silverware-fork-knife", "mdi:baby-face-outline", "mdi:desk", "mdi:car", "mdi:flower"];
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
export const canEditHome = (app) => canArrange(app) || canRooms(app);

async function save(app, mutate) {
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
      <div class="field"><label class="label">${esc(t("ed_icon"))}</label><select class="input" data-mf="icon">${ICONS.map((i) => `<option value="${i}" ${i === cur.icon ? "selected" : ""}>${i.replace("mdi:", "")}</option>`).join("")}</select></div>
      <div class="field"><label class="label">${esc(t("ed_pick"))}</label><input class="input" data-pf-q placeholder="${esc(t("search"))}"><div class="ed-list" data-pf-list>${entityRows(app, picked)}</div></div>
      <p class="muted small">${esc(t("ed_pick_note"))}</p>`,
    actions: [{ id: "cancel", label: t("cancel") }, { id: "save", label: t("save"), cls: "primary" }],
    onAction: async (act, form) => {
      if (act !== "save") return true;
      const name = (form.name || "").trim();
      if (!name) { app.toast(t("ed_name_needed"), true); return false; }
      await save(app, (n) => {
        const ents = [...picked];
        if (id) Object.assign(n.rooms.find((r) => r.id === id) || {}, { name, icon: form.icon, entities: ents });
        else n.rooms.push({ id: `u${Math.random().toString(36).slice(2, 10)}`, name, icon: form.icon, entities: ents });
      });
      return true;
    },
  });
}

export function bindPrefs(app) {
  app._overlay.addEventListener("input", (e) => {
    if (!e.target.matches?.("[data-pf-q]")) return;
    const list = app._overlay.querySelector("[data-pf-list]");
    if (list && app._pf) list.innerHTML = entityRows(app, app._pf.picked, e.target.value);
  });
  app._overlay.addEventListener("change", (e) => {
    const eid = e.target.dataset?.pfE;
    if (eid && app._pf) e.target.checked ? app._pf.picked.add(eid) : app._pf.picked.delete(eid);
  });
}

const move = (arr, id, d) => { const i = arr.indexOf(id), j = i + d; if (i < 0 || j < 0 || j >= arr.length) return arr; const a = [...arr]; [a[i], a[j]] = [a[j], a[i]]; return a; };

export async function editAct(app, act, el) {
  const id = el?.dataset?.room, p = app._prefs || EMPTY();
  if (act === "ed-toggle") { app._pedit = !app._pedit; app._dismissDrawer?.(); app._drawer = false; app._view = { name: "home" }; return app.render(); }
  if (act === "ed-reset-all") {
    const ok = await app._confirm(app.t("dz_reset_q"));
    return ok.ok ? save(app, (n) => { const rooms = n.rooms; Object.assign(n, EMPTY()); n.rooms = rooms; }) : undefined;
  }
  if (act === "ed-room") return openRoomModal(app, id || null);
  if (act === "ed-reset") {
    const ok = await app._confirm(app.t("ed_reset_q"));
    return ok.ok ? save(app, (n) => { n.layout = EMPTY().layout; n.rooms = n.rooms; }) : undefined;
  }
  // the order of everything the user sees (hidden ones included, so they can be moved too)
  const view = personalize(app._cfg, p, true), ids = view.rooms.filter((r) => r.id !== UNASSIGNED || view.rooms.length).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((r) => r.id);
  if (act === "ed-prev" || act === "ed-next") return save(app, (n) => { n.layout.order = move(ids, id, act === "ed-prev" ? -1 : 1); });
  if (act === "ed-hide") return save(app, (n) => { const h = new Set(n.layout.hidden); h.has(id) ? h.delete(id) : h.add(id); n.layout.hidden = [...h]; });
  if (act === "ed-size") return save(app, (n) => { const c = n.layout.size[id] || "m"; n.layout.size[id] = SIZES[(SIZES.indexOf(c) + 1) % 3]; });
  if (act === "ed-name") {
    const r = view.rooms.find((x) => x.id === id);
    return app.openModal({ title: app.t("ed_rename"), body: `<div class="field"><input class="input" data-mf="name" maxlength="40" value="${esc(r ? roomName(r, app.t) : "")}"></div>`,
      actions: [{ id: "cancel", label: app.t("cancel") }, { id: "reset", label: app.t("ed_orig") }, { id: "save", label: app.t("save"), cls: "primary" }],
      onAction: async (a, f) => { if (a === "cancel") return true; await save(app, (n) => { const nm = (f.name || "").trim(); if (a === "reset" || !nm) delete n.layout.names[id]; else n.layout.names[id] = nm; if (n.rooms.some((x) => x.id === id) && nm) n.rooms.find((x) => x.id === id).name = nm; }); return true; } });
  }
  if (act === "ed-del") { const ok = await app._confirm(app.t("ed_delete_q")); return ok.ok ? save(app, (n) => { n.rooms = n.rooms.filter((r) => r.id !== id); }) : undefined; }
  if (act === "ed-pref") { // design page: my template and animation
    const k = el.dataset.k, v = el.value ?? el.dataset.v;
    return save(app, (n) => { if (k === "template") n.template = v || null; else if (k === "anim") n.anim = el.checked ? "full" : "off"; else if (k === "compact") n.compact = !!el.checked; });
  }
}

export const myTemplate = (app) => app._prefs?.template || null;
