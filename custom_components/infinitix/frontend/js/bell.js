// Notification bell (0.45.4): a small log of things that went wrong at home (alarm triggered, lock jammed, door left open,
// device stopped answering).  Nothing is sent to a server: the log lives on this device (last 50) and fills while the app is open.
// An entry is written when a condition begins, not again while it lasts.  Opening the list marks everything as read.

import { esc } from "./util.js";
import { icon } from "./cards.js";
import { visibleEntities } from "./logic.js";
import { usable } from "./voice.js";
import { alertText } from "./nvrmini.js";
import { openEvent } from "./nvr.js";

const KEY = "infinitix.bell", MAX = 50, DOOR_CLASSES = new Set(["door", "window", "garage_door", "opening"]);
const KIND_ICON = { alarm: "mdi:shield-alert", jam: "mdi:lock-alert", door: "mdi:door-open", off: "mdi:alert-circle-outline", nvr: "mdi:cctv" };
const started = Date.now();

const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || "{}"); return { log: Array.isArray(v.log) ? v.log : [], active: Array.isArray(v.active) ? v.active : [], cams: Number(v.cams) || 0 }; } catch { return { log: [], active: [], cams: 0 }; } };
const save = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode: the bell then works for this session only */ } };

/** Conditions that are true right now: [{key, kind, label}]. Pure, so it can be tested. */
export function currentAlerts(hass, cfg, now = Date.now(), uptime = Date.now() - started) {
  const out = [];
  for (const { eid, pref } of visibleEntities(cfg)) {
    const st = hass.states[eid], dom = eid.split(".")[0];
    const label = pref.name || st?.attributes?.friendly_name || eid;
    if (!st) { if (uptime > 20000) out.push({ key: `off:${eid}`, kind: "off", label }); continue; }
    if (st.state === "unavailable") { if (now - Date.parse(st.last_changed || 0) > 60000) out.push({ key: `off:${eid}`, kind: "off", label }); continue; }
    if (dom === "alarm_control_panel" && st.state === "triggered") out.push({ key: `alarm:${eid}`, kind: "alarm", label });
    else if (dom === "lock" && st.state === "jammed") out.push({ key: `jam:${eid}`, kind: "jam", label });
    else if (dom === "binary_sensor" && DOOR_CLASSES.has(st.attributes?.device_class) && st.state === "on") out.push({ key: `door:${eid}`, kind: "door", label });
  }
  return out;
}

/** Called on every state change: new conditions become unread entries. Returns true when something new was added. */
export function trackAlerts(app, cfg, now = Date.now()) {
  if (!app._hass || !cfg) return false;
  const d = load(), cur = currentAlerts(app._hass, cfg, now), keys = cur.map((a) => a.key);
  const fresh = cur.filter((a) => !d.active.includes(a.key));
  if (!fresh.length && keys.length === d.active.length) return false;
  for (const a of fresh) d.log.unshift({ key: a.key, kind: a.kind, label: a.label, ts: now, read: false });
  d.log = d.log.slice(0, MAX); d.active = keys; save(d);
  return fresh.length > 0;
}

/** What the cameras recognised for this person (the server chose, by their own settings).  `cams`: the newest one taken, so a cleared list stays clear. */
export function takeAlerts(app, alerts, nameOf) {
  const d = load(); let any = false, newest = d.cams;
  for (const a of alerts) {
    const key = `nvr:${a.id}`, was = d.log.find((x) => x.key === key), label = alertText(app.t, a, a.camera ? nameOf(app, a.camera) : "");
    if (was) { if (was.label !== label) { was.label = label; any = true; } continue; }   // a name that came later
    if (a.at <= d.cams) continue;   // when it was told, not when it began: an unknown person is told later
    d.log.unshift({ key, kind: "nvr", label, ts: a.start * 1000, read: false, event: ["off", "norec", "disk"].includes(a.kind) ? "" : a.id }); newest = Math.max(newest, a.at); any = true;
  }
  if (!any) return;
  d.log = d.log.sort((x, y) => y.ts - x.ts).slice(0, MAX); d.cams = newest; save(d); if (app._app) refreshBell(app);
}

export const unreadCount = () => load().log.filter((x) => !x.read).length;

export function bellHTML(app) {
  const { t } = app, n = unreadCount();
  const mic = !app._wiz && usable(app); // the microphone sits in the same corner: the bell goes right beside it
  return `<button class="iconbtn bell${n ? " has-new" : ""}${mic ? " with-mic" : ""}" data-act="bell-open" data-bell aria-label="${esc(t(n ? "bl_label_new" : "bl_label", { n }))}">${icon("mdi:bell-outline", "generic")}<span class="bell-dot" aria-hidden="true"></span></button>`;
}

/** Update every bell on the screen in place (keeps focus and avoids a full render). */
export function refreshBell(app) {
  const n = unreadCount();
  for (const b of app._app.querySelectorAll("[data-bell]")) {
    b.classList.toggle("has-new", n > 0);
    b.setAttribute("aria-label", app.t(n ? "bl_label_new" : "bl_label", { n }));
  }
}

const when = (ts, lang) => { try { return new Date(ts).toLocaleString(lang === "he" ? "he-IL" : lang, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }); } catch { return ""; } };

function listHTML(app, log) {
  const { t } = app;
  if (!log.length) return `<p class="muted">${esc(t("bl_empty"))}</p>`;
  return `<ul class="bell-list">${log.map((x) => `<li class="bell-row${x.read ? "" : " new"}">${icon(KIND_ICON[x.kind] || "mdi:bell", "generic")}<span class="bell-txt"><b>${esc(x.kind === "nvr" ? x.label : t(`bl_${x.kind}`, { name: x.label }))}</b><span class="muted small">${esc(when(x.ts, app.lang))}</span></span>${x.event ? `<button class="btn" data-ma="ev:${esc(x.event)}">${esc(t("nm_watch"))}</button>` : ""}</li>`).join("")}</ul>`;
}

export function openBell(app) {
  const { t } = app, d = load(), shown = d.log.map((x) => ({ ...x })); // the list keeps the "new" look while it is open
  d.log.forEach((x) => { x.read = true; }); save(d); refreshBell(app);
  const hasAny = shown.length > 0;
  app.openModal({ title: t("bl_title"), body: listHTML(app, shown),
    actions: [...(hasAny ? [{ id: "clear", label: t("bl_clear") }] : []), { id: "close", label: t("close"), cls: "primary" }],
    onAction: (id) => { if (id.startsWith("ev:")) { openEvent(app, id.slice(3)); return; } if (id === "clear") { const x = load(); x.log = []; save(x); refreshBell(app); } } });
}
