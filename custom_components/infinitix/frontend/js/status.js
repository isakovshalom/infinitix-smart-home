// "Home status" (0.23.0): the first thing on the home screen is one sentence about the house, then the few facts behind it.
// It reads only live states of entities the dashboard already shows and changes nothing; a tap opens the existing "what is on" sheet.

import { esc } from "./util.js";
import { icon } from "./cards.js";
import { roomName, visibleEntities } from "./logic.js";
import { whatsOn } from "./whatson.js";

const DOOR_CLASSES = new Set(["door", "window", "garage_door", "opening"]);
const ALARM_RANK = { triggered: 5, pending: 4, arming: 3, armed_home: 2, armed_away: 2, armed_night: 2, armed_vacation: 2, armed_custom_bypass: 2, disarming: 1, disarmed: 0 };

/** Plain data about the house right now (no HTML), so it can be tested. */
export function homeStatus(app, cfg) {
  const states = app._hass.states;
  const s = { alarm: null, locks: 0, locksOpen: 0, jammed: 0, doorsOpen: 0, unavailable: 0, offline: [], lights: 0, climate: [], media: 0, rooms: [], hasLights: false };
  for (const { eid, pref } of visibleEntities(cfg)) {
    const st = states[eid];
    const label = pref.name || st?.attributes?.friendly_name || eid;
    if (!st) { s.unavailable++; s.offline.push({ eid, label, missing: true, room: pref.room || "" }); continue; }
    const dom = eid.split(".")[0];
    if (st.state === "unavailable") { s.unavailable++; s.offline.push({ eid, label, missing: false, room: pref.room || "" }); continue; }
    if (dom === "alarm_control_panel") {
      if (s.alarm === null || (ALARM_RANK[st.state] ?? 0) > (ALARM_RANK[s.alarm] ?? 0)) s.alarm = st.state;
    } else if (dom === "lock") {
      s.locks++;
      if (st.state === "unlocked" || st.state === "open" || st.state === "unlocking") s.locksOpen++;
      if (st.state === "jammed") s.jammed++;
    } else if (dom === "binary_sensor" && DOOR_CLASSES.has(st.attributes?.device_class) && st.state === "on") s.doorsOpen++;
    else if (dom === "light") s.hasLights = true;
  }
  for (const { room, parts } of whatsOn(app, cfg)) {
    s.rooms.push(room);
    for (const p of parts) {
      if (p.kind === "light") s.lights += p.count;
      else if (p.kind === "climate") s.climate.push(p.label);
      else if (p.kind === "media") s.media++;
    }
  }
  s.level = s.alarm === "triggered" || s.jammed ? "alert" : s.locksOpen || s.doorsOpen || s.unavailable ? "notice" : "ok";
  return s;
}

const chip = (cls, ic, type, text, act = "") =>
  act ? `<button class="st-chip ${cls}" data-act="${act}">${icon(ic, type)}<span>${esc(text)}</span></button>`
      : `<span class="st-chip ${cls}">${icon(ic, type)}<span>${esc(text)}</span></span>`;

export function statusHTML(app, cfg) {
  if (app._wiz || !cfg) return "";
  const { t } = app, s = homeStatus(app, cfg);
  const chips = [];
  if (s.alarm !== null) {
    const key = `st_alarm_${s.alarm}`, label = t(key);
    const bad = s.alarm === "triggered", armed = s.alarm.startsWith("armed") || s.alarm === "arming" || s.alarm === "pending";
    chips.push(chip(bad ? "bad" : armed ? "on" : "", "mdi:shield-home", "alarm", label === key ? t("st_alarm_other") : label, "nav-security"));
  }
  if (s.jammed) chips.push(chip("bad", "mdi:lock-alert", "lock", t("st_lock_jammed", { n: s.jammed }), "nav-security"));
  else if (s.locksOpen) chips.push(chip("warn", "mdi:lock-open", "lock", t("st_locks_open", { n: s.locksOpen }), "nav-security"));
  else if (s.locks) chips.push(chip("", "mdi:lock", "lock", t("st_locks_ok"), "nav-security"));
  if (s.doorsOpen) chips.push(chip("warn", "mdi:door-open", "generic", t("st_doors_open", { n: s.doorsOpen }), "nav-security"));
  if (s.unavailable) chips.push(chip("warn", "mdi:alert-circle-outline", "generic", t("st_unavail", { n: s.unavailable }), "st-unavail"));
  if (s.lights) chips.push(chip("on", "mdi:lightbulb", "light", t("st_lights_on", { n: s.lights }), "sx-on"));
  else if (s.hasLights) chips.push(chip("", "mdi:lightbulb-outline", "light", t("st_lights_off"), "sx-on"));
  if (s.climate.length) chips.push(chip("on", "mdi:thermostat", "climate", s.climate[0] || t("st_climate"), "sx-on"));
  if (s.media) chips.push(chip("on", "mdi:speaker", "media_player", t("st_media"), "sx-on"));

  const names = s.rooms.map((r) => roomName(r, t));
  const sub = names.length ? t("st_on_in", { rooms: names.slice(0, 2).join(", ") + (names.length > 2 ? t("st_more", { n: names.length - 2 }) : "") }) : t("st_calm");
  return `<section class="status st-${s.level}" data-status aria-label="${esc(t("st_label"))}">
    <button class="st-main" data-act="sx-on"><span class="st-ring" aria-hidden="true"></span>
      <span class="st-text"><span class="st-verdict">${esc(t(`st_${s.level}`))}</span><span class="st-sub">${esc(sub)}</span></span></button>
    ${chips.length ? `<div class="st-chips">${chips.join("")}</div>` : ""}</section>`;
}

/** Live refresh from _onHass: swap the band when its content changed. */
export function refreshStatus(app, cfg) {
  const cur = app._app.querySelector("[data-status]");
  if (!cur) return;
  const tpl = document.createElement("template");
  tpl.innerHTML = statusHTML(app, cfg);
  const next = tpl.content.firstElementChild;
  if (next && next.outerHTML !== cur.outerHTML) cur.replaceWith(next);
}

/** The "N unavailable" chip: which devices, and why (Home Assistant reports them unavailable, or no longer knows them). */
export function openUnavailable(app) {
  const { t } = app, list = homeStatus(app, app._viewCfg?.() || app._cfg).offline;
  const roomOf = (id) => { const r = (app._cfg.rooms || []).find((x) => x.id === id); return r ? `${roomName(r, t)} · ` : ""; };
  const rows = list.map((d) => `<li class="ua-row"><b>${esc(d.label)}</b><span class="muted small">${esc(roomOf(d.room))}${esc(t(d.missing ? "st_ua_missing" : "st_ua_off"))}</span><code class="small" dir="ltr">${esc(d.eid)}</code></li>`).join("");
  app.openModal({ title: t("st_ua_title", { n: list.length }), wide: true,
    body: `<p class="muted">${esc(t("st_ua_help"))}</p><ul class="ua-list">${rows}</ul>`,
    actions: [{ id: "close", label: t("close"), cls: "primary" }] });
}
