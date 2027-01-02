// The Systems screen (0.27.0): lighting, shading, climate, energy, security, media, sensors and the administrator's own systems.
// Choose a space, then a system.  Administrators add systems and assign devices to them in device management (the "manage" page).

import { esc } from "./util.js";
import { icon } from "./cards.js";
import { lazyGrid } from "./dashboard.js";
import { camsHere, securityCamsHTML } from "./nvrmini.js";
import { arranged, editButton, editPanel, editWrap, editing, secCams, sysPref } from "./sysedit.js";
import { UNASSIGNED, roomName, visibleEntities, visibleRooms } from "./logic.js";
import { spaceFilter, spaceSelectHTML, spaceValue, onFloor } from "./floors.js";
import { allSystems, arrange, countBySystem, inSystem, knownSystem, newSystemId, systemOf } from "./systems_logic.js";

const dcOf = (app) => (eid) => app._invMap?.get(eid)?.device_class || app._hass.states[eid]?.attributes?.device_class || null;
const countText = (t, n) => (n === 1 ? t("sys_item1") : t("sys_count", { n }));
const sysName = (app, s) => (s.builtin ? app.t(`sys_${s.id}`) : s.name);
const sysIcon = (s) => (s.builtin ? icon(s.ic, s.fb) : `<span class="sys-emoji" aria-hidden="true">${esc(s.icon || "▣")}</span>`);

/** Entities of the chosen space, with the systems counted. */
function scoped(app, cfg) {
  const rooms = visibleRooms(cfg);
  return { rooms, list: spaceFilter(app, rooms, visibleEntities(cfg)) };
}

export function systemsPageHTML(app, cfg) {
  const { t } = app, { rooms, list } = scoped(app, cfg), dc = dcOf(app), counts = countBySystem(cfg, list, dc);
  const edit = editing(app, "all"), mine = arrange(allSystems(cfg).map((s) => ({ ...s, eid: s.id, pref: {} })), sysPref(app, "all"), edit);
  const tiles = mine.filter((s) => counts[s.id] || (s.id === "security" && camsHere(app).length) || (app._isAdmin && !s.builtin)).map((s) => (edit ? editWrap(app, "all", s.id, sysName(app, s), { hid: s.hid, tile: true }) : (x) => x)(
    `<button class="sys-tile" data-act="sys-open" data-sys="${esc(s.id)}"><span class="sys-ic">${sysIcon(s)}</span><b>${esc(sysName(app, s))}</b><span class="muted">${esc(!counts[s.id] && s.id === "security" && camsHere(app).length ? t("nm_all_short", { n: camsHere(app).length }) : countText(t, counts[s.id] || 0))}</span></button>`)).join("");
  const admin = app._isAdmin ? `<p><button class="btn" data-act="sys-manage">${esc(t("sys_manage"))}</button></p>` : "";
  return `<div class="page sys-page"><div class="row spread"><h1>${esc(t("sys_title"))}</h1>${editButton(app, "all")}</div>${editPanel(app, "all")}<p class="muted sys-sub">${esc(t("sys_sub"))}</p>${spaceSelectHTML(app, rooms)}
    ${tiles ? `<div class="sys-grid">${tiles}</div>` : `<div class="empty">${esc(t("sys_none"))}</div>`}${admin}</div>`;
}

export function systemPageHTML(app, cfg) {
  const { t } = app, id = app._view.sys, sys = allSystems(cfg).find((s) => s.id === id);
  if (!sys || !knownSystem(cfg, id)) return `<div class="page"><div class="empty">${esc(t("sys_none"))}</div></div>`;
  const { rooms, list } = scoped(app, cfg), all = inSystem(cfg, list, dcOf(app), id), items = arranged(app, id, all), flat = sysPref(app, id).flat;
  const back = `<button class="iconbtn" data-act="nav-systems" aria-label="${esc(t("back"))}">${app.dir === "rtl" ? "→" : "←"}</button>`;
  const byRoom = new Map();
  for (const e of items) { const r = e.pref.room || UNASSIGNED; (byRoom.get(r) || byRoom.set(r, []).get(r)).push(e); }
  const shownRooms = rooms.filter((r) => byRoom.has(r.id));
  const cams = id === "security" ? securityCamsHTML(app) : "";
  const body = !items.length && cams ? "" : !items.length ? `<div class="empty">${esc(t(all.length ? "es_allhidden" : "sys_empty"))}</div>`
    : flat || spaceValue(app).startsWith("r:") || shownRooms.length < 2 ? lazyGrid(app, items)
      : shownRooms.map((r) => `<h2 class="cc-room">${esc(roomName(r, t))}</h2>${lazyGrid(app, byRoom.get(r.id))}`).join("");
  const links = [id === "security" && items.some((e) => e.pref.card === "camera") ? `<button class="btn" data-act="cc-open">${esc(t("cc_title"))}</button>` : "",
    id === "energy" ? `<button class="btn" data-act="en-open">${esc(t("en_title"))}</button>` : ""].join("");
  return `<div class="page sys-page"><div class="row">${back}<h1>${esc(sysName(app, sys))}</h1><span style="flex:1"></span>${editButton(app, id)}</div>${editPanel(app, id)}${spaceSelectHTML(app, rooms)}${links ? `<p class="row">${links}</p>` : ""}${secCams(app).end ? body + cams : cams + body}</div>`;
}

// ------------------------------------------------------------------ administrator: add systems, assign devices (device management page)
/** The panel on top of the device management page. */
export function systemsManagerHTML(app) {
  const w = app.workCfg(), { t } = app, own = w.systems || [];
  return `<div class="panel"><div class="row spread"><h2 style="margin-block-start:0">${esc(t("sys_title"))}</h2><button class="btn" data-act="sys-add">+ ${esc(t("sys_add"))}</button></div>
    <p class="muted small">${esc(t("sys_mgr_note"))}</p>
    ${own.length ? `<div class="elist">${own.map((s) => `<div class="erow" data-sysid="${esc(s.id)}"><span class="sys-emoji" aria-hidden="true">${esc(s.icon || "▣")}</span><div class="meta"><div class="nm">${esc(s.name)}</div>
      <div class="id">${esc(countText(t, Object.values(w.entities).filter((p) => p.system === s.id && !p.hidden).length))}</div></div>
      <div class="acts"><button class="btn" data-act="sys-edit">${esc(t("edit"))}</button><button class="btn danger" data-act="sys-del">${esc(t("remove"))}</button></div></div>`).join("")}</div>` : `<p class="muted">${esc(t("sys_mgr_none"))}</p>`}</div>`;
}

/** The "system" drop-down of a device row / the bulk assignment ("" = automatic). */
export function systemOptionsHTML(app, w, current, { bulk = false } = {}) {
  const { t } = app, o = (v, l, sel) => `<option value="${esc(v)}" ${sel ? "selected" : ""}>${esc(l)}</option>`;
  const auto = bulk ? o("", t("sys_bulk"), true) : o("", t("sys_auto"), !current);
  return auto + (bulk ? o("__auto__", t("sys_auto"), false) : "") + allSystems(w).map((s) => o(s.id, sysName(app, s), current === s.id)).join("");
}

function editSystem(app, id) {
  const w = app.workCfg(), { t } = app, cur = (w.systems || []).find((s) => s.id === id) || { name: "", icon: "" };
  app.openModal({
    title: id ? t("sys_edit") : t("sys_add"),
    body: `<div class="field"><label class="label">${esc(t("sys_name"))}</label><input class="input" data-mf="name" maxlength="30" value="${esc(cur.name)}"></div>
      <div class="field"><label class="label">${esc(t("sys_icon"))}</label><input class="input" data-mf="icon" maxlength="2" value="${esc(cur.icon || "")}" placeholder="💧"></div>`,
    actions: [{ id: "cancel", label: t("cancel") }, { id: "ok", label: t("save"), cls: "primary" }],
    onAction: (aid, form) => {
      if (aid !== "ok") return true;
      const name = (form.name || "").trim();
      if (!name) { app.toast(t("sys_need_name"), true); return false; }
      w.systems ||= [];
      if (id) Object.assign(w.systems.find((s) => s.id === id), { name, icon: (form.icon || "").trim() });
      else w.systems.push({ id: newSystemId(w), name, icon: (form.icon || "").trim() });
      app.workChanged(); app.render();
      return true;
    },
  });
}

export function systemsAct(app, act, el) {
  const w = app.workCfg(), id = el?.closest?.("[data-sysid]")?.dataset.sysid;
  switch (act) {
    case "sys-open": return app._go({ name: "system", sys: el.dataset.sys });
    case "sys-add": return editSystem(app, "");
    case "sys-edit": return editSystem(app, id);
    case "sys-del": {
      w.systems = (w.systems || []).filter((s) => s.id !== id);
      for (const p of Object.values(w.entities)) if (p.system === id) p.system = null;  // its devices go back to their automatic system
      app.workChanged(); return app.render();
    }
    case "pk-system": {
      const eid = el.closest("[data-eid]")?.dataset.eid;
      if (w.entities[eid]) w.entities[eid].system = el.value || null;
      app.workChanged(); return undefined;
    }
    default: return undefined;
  }
}
