// Two floating windows opened from the home page:
//  - "On now": only the devices that are on, with their normal controls.
//  - "System log": what happened at home (a light turned on in the kitchen ...), from Home Assistant's own logbook.
// The log is read through Home Assistant's `logbook/get_events` command; nothing is stored by INFINITIX.

import { esc } from "./util.js";
import { cardHTML } from "./cards.js";
import { UNASSIGNED, roomName, visibleEntities, visibleRooms, GROUP_OF_CARD } from "./logic.js";
import { activity } from "./whatson.js";

const HOURS = 24, MAX_EVENTS = 150, CACHE_MS = 15000;
const IGNORE = new Set(["unavailable", "unknown", ""]);
const FILTERS = { all: null, light: ["lighting"], climate: ["climate"], security: ["security"], media: ["media"], covers: ["covers"] };
const ICON = { lighting: "💡", covers: "⇡", climate: "❄", media: "♪", security: "🔒", sensors: "◦", scenes: "▶", lists: "☰" };

// ------------------------------------------------------------------ the "on now" window
function onEntities(app, cfg) {
  const byRoom = new Map();
  for (const e of visibleEntities(cfg)) {
    if (!activity(app, e.eid, app._hass.states[e.eid])) continue;
    const k = e.pref.room || UNASSIGNED;
    (byRoom.get(k) || byRoom.set(k, []).get(k)).push(e);
  }
  return visibleRooms(cfg).filter((r) => byRoom.has(r.id)).map((r) => ({ room: r, items: byRoom.get(r.id) }));
}
export const onKey = (app) => onEntities(app, app._cfg).flatMap((g) => g.items.map((e) => e.eid)).join(",");

function onBody(app) {
  const { t } = app, groups = onEntities(app, app._cfg);
  if (!groups.length) return `<p class="wo-calm"><span aria-hidden="true">✓</span> ${esc(t("wo_none"))}</p>`;
  return groups.map(({ room, items }) => `<h3 class="sx-room">${esc(roomName(room, t))}</h3><div class="grid" data-sx-grid="${esc(items.map((e) => e.eid).join(","))}"></div>`).join("");
}

// ------------------------------------------------------------------ the log window
const fmtTime = (ms, lang) => new Date(ms).toLocaleTimeString(lang === "he" ? "he-IL" : lang === "ru" ? "ru-RU" : "en-GB", { hour: "2-digit", minute: "2-digit" });
const dayKey = (ms) => new Date(ms).toDateString();

function verb(app, eid, state) {
  const t = app.t, dom = eid.split(".")[0];
  const k = `lg_s_${dom}_${state}`, g = `lg_s_${state}`;
  for (const key of [k, g]) { const v = t(key); if (v && v !== key) return v; }
  if (dom === "climate") { const m = t(`wo_hvac_${state}`); return t("lg_s_climate_on", { m: m && m !== `wo_hvac_${state}` ? m : state }); }
  return state;
}

export async function loadLog(app, force = false) {
  const L = (app._lg ||= { events: null, at: 0, busy: false, err: null, filter: "all" });
  if (L.busy || (!force && L.events && Date.now() - L.at < CACHE_MS)) return;
  L.busy = true;
  try {
    const ids = visibleEntities(app._cfg).filter((e) => {
      const g = GROUP_OF_CARD[e.pref.card] || "sensors";
      return g !== "scenes" && g !== "lists" && g !== "sensors" || e.pref.card === "binary_sensor";
    }).map((e) => e.eid);
    const start = new Date(Date.now() - HOURS * 3600e3).toISOString();
    const res = await app.callWS({ type: "logbook/get_events", start_time: start, entity_ids: ids.slice(0, 400) });
    const list = Array.isArray(res) ? res : res?.events || [];
    L.events = list.filter((x) => x.entity_id && x.state != null && !IGNORE.has(String(x.state))).map((x) => ({ ms: Math.round(Number(x.when) * (Number(x.when) < 1e11 ? 1000 : 1)), eid: x.entity_id, state: String(x.state) })).sort((a, b) => b.ms - a.ms).slice(0, MAX_EVENTS);
    L.err = null; L.at = Date.now();
  } catch (err) { L.err = err?.message || String(err); L.events ||= []; }
  L.busy = false;
  if (app._sheet === "log" || app._view?.name === "home") app._refreshSheet?.();
}

export function lastEventText(app) {
  const e = app._lg?.events?.[0];
  if (!e) return "";
  return `${fmtTime(e.ms, app.lang)} · ${entName(app, e.eid)} ${verb(app, e.eid, e.state)}`;
}
const entName = (app, eid) => app._cfg.entities[eid]?.name || app._hass.states[eid]?.attributes?.friendly_name || eid;
const roomOf = (app, eid) => { const r = app._cfg.entities[eid]?.room; const room = r && app._cfg.rooms.find((x) => x.id === r); return room ? roomName(room, app.t) : ""; };

function logBody(app) {
  const { t } = app, L = app._lg;
  if (!L?.events) return `<p class="muted">…</p>`;
  const groups = FILTERS[L.filter];
  const rows = L.events.filter((e) => !groups || groups.includes(GROUP_OF_CARD[app._cfg.entities[e.eid]?.card] || "sensors"));
  const chips = Object.keys(FILTERS).map((k) => `<button class="chip" data-act="sx-filter" data-f="${k}" aria-pressed="${L.filter === k}">${esc(t(`lg_f_${k}`))}</button>`).join("");
  let out = `<div class="row" style="flex-wrap:wrap;gap:6px;margin-block-end:var(--ix-sp-3)">${chips}<button class="linkbtn" data-act="sx-refresh">${esc(t("lg_refresh"))}</button></div>`;
  if (L.err) out += `<p class="note" role="alert">${esc(t("lg_unavail"))}</p>`;
  if (!rows.length) return out + (L.err ? "" : `<p class="muted">${esc(t("lg_empty"))}</p>`);
  const today = dayKey(Date.now()), yest = dayKey(Date.now() - 864e5);
  let cur = "";
  out += `<ol class="lg-list">`;
  for (const e of rows) {
    const dk = dayKey(e.ms);
    if (dk !== cur) { cur = dk; out += `<li class="lg-day">${esc(dk === today ? t("lg_today") : dk === yest ? t("lg_yesterday") : new Date(e.ms).toLocaleDateString(app.lang))}</li>`; }
    const g = GROUP_OF_CARD[app._cfg.entities[e.eid]?.card] || "sensors";
    const room = roomOf(app, e.eid);
    out += `<li class="lg-row"><span class="lg-time">${esc(fmtTime(e.ms, app.lang))}</span><span class="lg-ic" aria-hidden="true">${ICON[g] || "◦"}</span>
      <span class="lg-txt"><b>${esc(entName(app, e.eid))}</b> ${esc(verb(app, e.eid, e.state))}${room ? ` <span class="muted">· ${esc(room)}</span>` : ""}</span></li>`;
  }
  return out + `</ol><p class="muted small">${esc(t("lg_note", { h: HOURS }))}</p>`;
}

// ------------------------------------------------------------------ shell
export function sheetHTML(app) {
  if (!app._sheet || app._wiz || !app._cfg) return "";
  const { t } = app, log = app._sheet === "log";
  return `<div class="dm-back" data-act="sx-close"></div>
  <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(t(log ? "lg_title" : "wo_sheet_title"))}">
    <div class="row spread"><div><h2 style="margin:0">${esc(t(log ? "lg_title" : "wo_sheet_title"))}</h2><p class="muted small" style="margin:2px 0 0">${esc(t(log ? "lg_sub" : "wo_sheet_hint"))}</p></div>
      <button class="iconbtn" data-act="sx-close" aria-label="${esc(t("close"))}">✕</button></div>
    <div class="sheet-body">${log ? logBody(app) : onBody(app)}</div>
  </section>`;
}

/** After render: fill the control cards of the "on now" window. */
export function fillSheet(app) {
  if (app._sheet !== "on") return;
  const ctx = app._ctx();
  app._app.querySelectorAll("[data-sx-grid]").forEach((g) => {
    g.innerHTML = g.dataset.sxGrid.split(",").map((eid) => cardHTML(ctx, eid, app._cfg.entities[eid])).join("");
    app._bindCards(g);
  });
  app._sheetKey = onKey(app);
}

export function sheetAct(app, act, el) {
  switch (act) {
    case "sx-on": app._sheet = "on"; return app.render();
    case "sx-log": app._sheet = "log"; app.render(); return loadLog(app, true);
    case "sx-close": app._sheet = null; return app.render();
    case "sx-filter": app._lg.filter = el.dataset.f; return app.render();
    case "sx-refresh": return loadLog(app, true);
    default:
  }
}

export function logCardHTML(app) {
  if (app._wiz || !app._cfg) return "";
  const { t } = app;
  loadLog(app);
  const last = lastEventText(app);
  return `<button class="panel lg-card" data-act="sx-log" data-lgcard><span class="lg-card-ic" aria-hidden="true">≡</span>
    <span class="lg-card-t"><b>${esc(t("lg_title"))}</b><span class="muted small">${esc(last || t("lg_sub"))}</span></span></button>`;
}
