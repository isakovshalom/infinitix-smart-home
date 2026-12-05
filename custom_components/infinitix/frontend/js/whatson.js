// "Now at home": one calm card listing what is switched on, grouped by room.
// Reads only live Home Assistant states of entities the dashboard already shows; it changes nothing by itself.

import { esc } from "./util.js";
import { UNASSIGNED, roomName, visibleEntities, visibleRooms } from "./logic.js";

const OFF = new Set(["off", "unavailable", "unknown", "idle", "standby", "closed", "locked", "docked", "paused", "disarmed", ""]);
const MAX_ROOMS = 6;

/** What an entity is "doing" right now, or null when it is at rest. {kind, label}. */
export function activity(app, eid, st) {
  if (!st) return null;
  const dom = eid.split(".")[0], s = st.state, t = app.t;
  switch (dom) {
    case "light": return s === "on" ? { kind: "light" } : null;
    case "switch": case "input_boolean": return s === "on" ? { kind: "switch" } : null;
    case "fan": return s === "on" ? { kind: "fan" } : null;
    case "climate": {
      if (OFF.has(s)) return null;
      const m = t(`wo_hvac_${s}`);
      const target = st.attributes?.temperature;
      return { kind: "climate", label: `${m && !m.startsWith("wo_hvac_") ? m : s}${target != null ? ` ${target}°` : ""}` };
    }
    case "media_player": return s === "playing" ? { kind: "media", label: st.attributes?.media_title || "" } : null;
    case "lock": return s === "unlocked" || s === "open" ? { kind: "lock" } : null;
    case "vacuum": return s === "cleaning" ? { kind: "vacuum" } : null;
    case "cover": return s === "open" || s === "opening" ? { kind: "cover" } : null;
    default: return null;
  }
}

const ICON = { light: "💡", switch: "🔌", fan: "🌀", climate: "❄", media: "♪", lock: "🔓", vacuum: "🧹", cover: "⇡" };

/** [{room, parts:[{kind,count,label}]}] for rooms that have something on, in room order. */
export function whatsOn(app, cfg) {
  const byRoom = new Map();
  for (const { eid, pref } of visibleEntities(cfg)) {
    const a = activity(app, eid, app._hass.states[eid]);
    if (!a) continue;
    const key = pref.room || UNASSIGNED;
    const parts = byRoom.get(key) || byRoom.set(key, []).get(key);
    const name = pref.name || app._hass.states[eid]?.attributes?.friendly_name || eid;
    const same = parts.find((p) => p.kind === a.kind && !a.label);
    if (same) same.count++; else parts.push({ kind: a.kind, count: 1, label: a.label || "", name });
  }
  const rooms = visibleRooms(cfg);
  return rooms.filter((r) => byRoom.has(r.id)).map((r) => ({ room: r, parts: byRoom.get(r.id) }));
}

function partText(t, p) {
  const base = t(`wo_${p.kind}`);
  if (p.kind === "climate" || p.kind === "media") return `${base}${p.label ? `: ${p.label}` : ""}`;
  return p.count > 1 ? `${base} ×${p.count}` : base;
}

export function whatsOnHTML(app, cfg) {
  if (app._wiz) return "";
  const { t } = app, list = whatsOn(app, cfg);
  const total = list.reduce((n, r) => n + r.parts.reduce((m, p) => m + p.count, 0), 0);
  const open = app._woAll ? list : list.slice(0, MAX_ROOMS);
  const body = list.length
    ? `<ul class="wo-list">${open.map(({ room, parts }) => `<li><div class="wo-room">
        <span class="wo-name">${esc(roomName(room, t))}</span>
        <span class="wo-chips">${parts.map((p) => `<span class="wo-chip wo-${p.kind}"><span aria-hidden="true">${ICON[p.kind]}</span>${esc(partText(t, p))}</span>`).join("")}</span></div></li>`).join("")}</ul>
      ${list.length > MAX_ROOMS ? `<button class="linkbtn" data-act="wo-more">${esc(app._woAll ? t("wo_less") : t("wo_more", { n: list.length - MAX_ROOMS }))}</button>` : ""}`
    : `<p class="wo-calm"><span aria-hidden="true">✓</span> ${esc(t("wo_none"))}</p>`;
  return `<section class="panel wo" data-whatson data-act="sx-on" role="button" tabindex="0" aria-label="${esc(t("wo_title"))}">
    <div class="row spread"><h2 style="margin:0">${esc(t("wo_title"))}</h2>${total ? `<span class="badge">${esc(t("wo_count", { n: total }))}</span>` : ""}</div>${body}
    ${total ? `<p class="muted small wo-hint">${esc(t("wo_tap"))}</p>` : ""}</section>`;
}

/** Live refresh from _onHass: swap the card when its content changed. */
export function refreshWhatsOn(app, cfg) {
  const cur = app._app.querySelector("[data-whatson]");
  if (!cur) return;
  const tpl = document.createElement("template");
  tpl.innerHTML = whatsOnHTML(app, cfg);
  const next = tpl.content.firstElementChild;
  if (next && next.outerHTML !== cur.outerHTML) cur.replaceWith(next);
}

export function whatsOnAct(app, act) {
  if (act === "wo-more") { app._woAll = !app._woAll; return app.render(); }
}
