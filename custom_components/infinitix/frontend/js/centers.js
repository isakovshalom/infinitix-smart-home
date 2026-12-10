// Camera center and energy center (0.26.0). Both only read what the person may already read; the camera center reuses the existing
// camera cards (snapshot and live stream), the energy center reads Home Assistant's own power / energy / battery sensors.

import { esc } from "./util.js";
import { icon } from "./cards.js";
import { lazyGrid } from "./dashboard.js";
import { UNASSIGNED, roomName, visibleEntities, visibleRooms } from "./logic.js";
import { floorBarHTML, onFloor } from "./floors.js";

// ------------------------------------------------------------------ camera center
export const cameras = (cfg) => visibleEntities(cfg).filter((e) => e.pref.card === "camera");

export function cameraCenterHTML(app) {
  const { t } = app, cfg = app._vcfg(), all = cameras(cfg), rooms = visibleRooms(cfg);
  const shownRooms = new Set(onFloor(app, rooms).map((r) => r.id));
  const list = all.filter((e) => shownRooms.has(e.pref.room || UNASSIGNED) || (!app._space && !e.pref.room));
  const byRoom = new Map();
  for (const e of list) (byRoom.get(e.pref.room || UNASSIGNED) || byRoom.set(e.pref.room || UNASSIGNED, []).get(e.pref.room || UNASSIGNED)).push(e);
  const groups = rooms.filter((r) => byRoom.has(r.id));
  return `<div class="page cc-page"><div class="row spread"><h1>${esc(t("cc_title"))}</h1>${all.length ? `<button class="btn" data-act="cc-refresh">${icon("mdi:refresh", "generic")} ${esc(t("cc_refresh"))}</button>` : ""}</div>
    ${all.length ? `${floorBarHTML(app, rooms)}${groups.length ? groups.map((r) => `<h2 class="cc-room">${esc(roomName(r, t))}</h2>${lazyGrid(app, byRoom.get(r.id), "cam-grid")}`).join("") : `<p class="muted">${esc(t("cc_none_floor"))}</p>`}
      <p class="muted small">${esc(t("cc_note"))}</p>` : `<div class="empty">${esc(t("cc_none"))}</div>`}</div>`;
}

/** Reload every snapshot on the screen (a changing query string makes the browser fetch it again; the picture URL itself is Home Assistant's signed one). */
export function refreshCameras(app) {
  const stamp = Date.now();
  for (const img of app._app.querySelectorAll("img[data-cam]")) {
    const base = img.dataset.src || img.src;
    img.src = `${base}${base.includes("?") ? "&" : "?"}_=${stamp}`;
  }
}

// ------------------------------------------------------------------ energy center
const KINDS = { power: "power", energy: "energy", battery: "battery" };
const POWER_UNITS = { W: 1, kW: 1000, MW: 1e6, mW: 0.001 };
const ENERGY_UNITS = { Wh: 0.001, kWh: 1, MWh: 1000 };

const num = (s) => { const n = Number(s); return s !== "" && s != null && Number.isFinite(n) ? n : null; };

/** Power, energy and battery sensors the person may read, with live values (no totals: sensors overlap, so adding them up would mislead). */
export function energyData(app) {
  const states = app._hass.states, rooms = new Map((app._cfg?.rooms || []).map((r) => [r.area_id, r]));
  const power = [], energy = [], battery = [];
  for (const e of app._inv?.entities || []) {
    const kind = KINDS[e.device_class];
    if (e.domain !== "sensor" || !kind || e.disabled || e.default_hidden) continue;
    const st = states[e.entity_id];
    if (!st) continue;
    const unit = st.attributes?.unit_of_measurement || e.unit || "", v = num(st.state);
    const row = { eid: e.entity_id, name: st.attributes?.friendly_name || e.name || e.entity_id, area: e.area_id ? rooms.get(e.area_id)?.name || "" : "", unit, value: v, raw: st.state };
    if (kind === "power") power.push({ ...row, watts: v != null && unit in POWER_UNITS ? v * POWER_UNITS[unit] : null });
    else if (kind === "energy") energy.push({ ...row, kwh: v != null && unit in ENERGY_UNITS ? v * ENERGY_UNITS[unit] : null });
    else if (unit === "%") battery.push({ ...row, pct: v });
  }
  power.sort((a, b) => (b.watts ?? -1) - (a.watts ?? -1) || a.name.localeCompare(b.name));
  energy.sort((a, b) => a.name.localeCompare(b.name));
  battery.sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
  return { power, energy, battery };
}

export const hasEnergy = (app) => { const d = energyData(app); return d.power.length + d.energy.length + d.battery.length > 0; };
export const fmtWatts = (w) => (w >= 1000 ? `${(w / 1000).toFixed(w >= 10000 ? 1 : 2).replace(/\.?0+$/, "")} kW` : `${Math.round(w)} W`);

const rowHTML = (r, main, bar = "") => `<li class="en-row"><div class="en-name"><span class="en-t">${esc(r.name)}</span>${r.area ? `<span class="muted small">${esc(r.area)}</span>` : ""}</div>${bar}<b class="en-v" dir="ltr">${esc(main)}</b></li>`;

export function energyCenterHTML(app) {
  const { t } = app, d = energyData(app);
  if (!d.power.length && !d.energy.length && !d.battery.length) return `<div class="page en-page"><h1>${esc(t("en_title"))}</h1><div class="empty">${esc(t("en_none"))}</div></div>`;
  const max = Math.max(1, ...d.power.map((p) => p.watts || 0));
  const power = d.power.map((p) => rowHTML(p, p.watts != null ? fmtWatts(p.watts) : `${p.raw} ${p.unit}`.trim(), p.watts != null ? `<span class="en-bar" aria-hidden="true"><i style="inline-size:${Math.round(((p.watts || 0) / max) * 100)}%"></i></span>` : "")).join("");
  const energy = d.energy.map((p) => rowHTML(p, `${p.raw} ${p.unit}`.trim())).join("");
  const battery = d.battery.map((p) => `<li class="en-row ${p.pct != null && p.pct <= 20 ? "low" : ""}"><div class="en-name"><span class="en-t">${esc(p.name)}</span>${p.area ? `<span class="muted small">${esc(p.area)}</span>` : ""}</div><span class="en-bar" aria-hidden="true"><i style="inline-size:${Math.max(0, Math.min(100, p.pct ?? 0))}%"></i></span><b class="en-v" dir="ltr">${p.pct != null ? `${Math.round(p.pct)}%` : esc(p.raw)}</b></li>`).join("");
  const sec = (title, body, note = "") => body ? `<section class="en-sec"><h2>${esc(title)}</h2>${note ? `<p class="muted small">${esc(note)}</p>` : ""}<ul class="en-list">${body}</ul></section>` : "";
  const hasPanel = !!app._hass.panels?.energy;
  return `<div class="page en-page" data-energy><h1>${esc(t("en_title"))}</h1>
    ${sec(t("en_power"), power, t("en_power_note"))}${sec(t("en_energy"), energy)}${sec(t("en_battery"), battery)}
    ${hasPanel ? `<p><a class="btn" href="/energy" target="_top">${esc(t("en_ha"))}</a></p>` : ""}<p class="muted small">${esc(t("en_note"))}</p></div>`;
}

/** Live update: the energy screen redraws itself when a value changes. */
export function refreshEnergy(app) {
  const cur = app._app.querySelector("[data-energy]");
  if (!cur) return;
  const tpl = document.createElement("template");
  tpl.innerHTML = energyCenterHTML(app);
  const next = tpl.content.firstElementChild;
  if (next && next.outerHTML !== cur.outerHTML) cur.replaceWith(next);
}
