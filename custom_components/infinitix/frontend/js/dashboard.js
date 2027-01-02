// Home and room screens.  Used by the live dashboard and by the wizard preview.
// Cards are filled in progressively (lazy jobs) so hundreds of entities stay responsive.

import { esc, formatClock, formatDate, greetingKey } from "./util.js";
import { icon, translateState } from "./cards.js";
import { alertsHTML, quickHTML } from "./scenarios.js";
import { myMusicHTML } from "./music.js";
import { personalCardsHTML } from "./mynotify.js";
import { whatsOnHTML, activity } from "./whatson.js";
import { statusHTML } from "./status.js";
import { onFloor, spaceFilter, spaceSelectHTML } from "./floors.js";
import { secretaryCardHTML } from "./secretary.js";
import { logCardHTML } from "./sheets.js";
import { shopWidgetHTML } from "./shopsmart.js";
import { displayName, addRoomTile, editBanner, roomTools } from "./prefs.js";
import { bgHTML, editBtn } from "./images.js";
import { carTileHTML } from "./car.js";
import { homeCamsHTML } from "./nvrmini.js";
import { defaultKind } from "./scenes.js";
import { UNASSIGNED, entitiesOfRoom, favorites, groupEntities, roomName, scenes, visibleEntities, visibleRooms } from "./logic.js";

let jobId = 0;
/** Placeholder grid whose cards are rendered later by the panel (`app._lazy`). */
export function lazyGrid(app, items, extraClass = "") {
  const id = `lz${++jobId}`;
  app._lazy.push({ id, items });
  return `<div class="grid ${extraClass}" data-lazy="${id}"></div>`;
}

export function roomTempText(app, cfg, roomId) {
  const eid = cfg.room_temp_sensor?.[roomId];
  const st = eid && app._hass.states[eid];
  if (!st || st.state === "unavailable" || st.state === "unknown" || Number.isNaN(Number(st.state))) return "";
  return `${Number(st.state).toFixed(1).replace(/\.0$/, "")}${esc(st.attributes.unit_of_measurement || "°")}`;
}

export function weatherHTML(app, cfg) {
  const eid = cfg.weather_entity;
  const st = eid && app._hass.states[eid];
  if (!st) return "";
  const temp = st.attributes.temperature;
  const cond = translateState(app.t, st.state) ?? (app._hass.formatEntityState?.(st) ?? st.state);
  return `<button type="button" class="weather" data-weather="${esc(eid)}" data-act="wx-open" aria-haspopup="dialog" aria-label="${esc(app.t("wx_title"))}">${icon("mdi:weather-partly-cloudy", "sensor")}<span>${temp != null ? esc(temp) + esc(st.attributes.temperature_unit || "°") : ""}</span><span class="muted small">${esc(cond)}</span></button>`;
}

export function homeHTML(app, cfg, { hero = true, roomsGrid = true } = {}) {
  const { t } = app;
  const now = new Date();
  const first = displayName(app);
  const allRooms = visibleRooms(cfg), rooms = onFloor(app, allRooms);
  const favs = spaceFilter(app, allRooms, favorites(cfg)), sc = spaceFilter(app, allRooms, scenes(cfg));
  const hbg = hero ? bgHTML(app, "home:main", { kind: "facade", thumb: false }) : "";
  return `<div class="page">
    ${hero ? editBanner(app) : ""}
    ${hero ? `<div class="hero ${hbg ? "has-bg hero-img" : ""}">${hbg}${hbg ? editBtn(app, "home:main", cfg.home.name || t("brand"), "facade") : ""}
      <div><div class="greet" data-greet>${esc(t(greetingKey(now.getHours())))}${first ? `, ${esc(first)}` : ""}</div>
        <div class="date" data-date>${esc(formatDate(now, app.lang))}${cfg.home.name ? ` · ${esc(cfg.home.name)}` : ""}</div></div>
      <div class="row" style="gap:16px">${weatherHTML(app, cfg)}<div class="clock" data-clock aria-live="off">${esc(formatClock(now, app.lang))}</div></div>
    </div>` : ""}
    ${app._carOn && hero ? carTileHTML(app) : ""}
    ${alertsHTML(app)}
    ${hero ? homeCamsHTML(app, 0) : ""}
    ${hero ? statusHTML(app, cfg) : ""}
    ${hero || roomsGrid ? `<div class="home-scenes">${quickHTML(app)}</div>` : ""}
    <div class="home-cols">
      <div class="home-side">
        ${hero || roomsGrid ? secretaryCardHTML(app) + whatsOnHTML(app, cfg) + logCardHTML(app) : ""}
        ${hero || roomsGrid ? shopWidgetHTML(app) : ""}
        ${personalCardsHTML(app, !(hero || roomsGrid))}
        ${hero || roomsGrid ? myMusicHTML(app, lazyGrid) : ""}
      </div>
      <div class="home-main">
        ${hero ? homeCamsHTML(app, 1) : ""}
        ${roomsGrid ? `<h2 class="first">${esc(t("nav_spaces"))}</h2>${spaceSelectHTML(app, allRooms)}
        ${rooms.length ? `<div class="grid room-grid">${rooms.map((r) => roomTile(app, cfg, r)).join("")}${addRoomTile(app)}</div>` : `<div class="empty">${esc(t("no_rooms"))}</div>`}` : ""}
        <h2>${esc(t("favorites"))}</h2>
        ${favs.length ? lazyGrid(app, favs) : `<div class="empty">${esc(t("no_favorites"))}</div>`}
        ${sc.length ? `<h2>${esc(t("scenes"))}</h2>${lazyGrid(app, sc, "scene-rail")}` : ""}
        ${hero ? homeCamsHTML(app, 2) : ""}
      </div>
    </div>
  </div>`;
}

/** How many things are on in each room right now ({roomId: n}); computed once per state snapshot. */
export function roomOnMap(app, cfg) {
  const states = app._hass.states, c = app._roomOn;
  if (c && c.states === states && c.cfg === cfg) return c.map;
  const map = {};
  for (const { eid, pref } of visibleEntities(cfg)) {
    if (!activity(app, eid, states[eid])) continue;
    const k = pref.room || UNASSIGNED;
    map[k] = (map[k] || 0) + 1;
  }
  for (const [rid, set] of Object.entries(cfg._personal || {})) {  // a personal room (prefs.js) counts its own entities
    map[rid] = [...set].filter((eid) => activity(app, eid, states[eid])).length;
  }
  app._roomOn = { states, cfg, map };
  return map;
}

/** The small line at the bottom of a room tile: what is on, or how many devices it has. */
export function roomStateHTML(app, cfg, roomId, total) {
  const on = roomOnMap(app, cfg)[roomId] || 0;
  return on ? `<i class="rt-dot" aria-hidden="true"></i>${esc(app.t("rt_on", { n: on }))}` : esc(app.t("rt_devices", { n: total }));
}

export function roomTile(app, cfg, r) {
  const n = entitiesOfRoom(cfg, r.id).length;
  const tmp = roomTempText(app, cfg, r.id), on = roomOnMap(app, cfg)[r.id] || 0;
  const name = roomName(r, app.t), key = `room:${r.id}`, bg = bgHTML(app, key, { kind: defaultKind(name) });
  const tile = `<button class="room-tile ${bg ? "has-bg" : ""} ${on ? "on" : ""} ${app._lastRoom === r.id ? "last" : ""}" data-act="open-room" data-room="${esc(r.id)}">${bg}
    <div class="rt-top"><span class="rt-ic">${icon(r.icon || "mdi:door", "generic")}</span><span class="rt-meta rt-temp" data-room-temp="${esc(r.id)}">${tmp}</span></div>
    <div><div class="rt-name">${esc(name)}</div><div class="rt-meta rt-state" data-room-on="${esc(r.id)}" data-total="${n}">${roomStateHTML(app, cfg, r.id, n)}</div></div></button>`;
  const pen = editBtn(app, key, name, defaultKind(name)), tools = roomTools(app, r);
  return pen || tools || (r.size && r.size !== "m") ? `<div class="rt-wrap sz-${esc(r.size || "m")} ${r.hiddenByMe ? "dimmed" : ""}" ${tools && app.can?.("layout") ? `draggable="true" data-drag="${esc(r.id)}"` : ""}>${tile}${pen}${tools}</div>` : tile;
}

export function roomHTML(app, cfg, roomId, { back = true, title = true } = {}) {
  const { t } = app;
  const room = cfg.rooms.find((r) => r.id === roomId);
  if (!room) return `<div class="page"><div class="empty">${esc(t("none_in_room"))}</div></div>`;
  const groups = groupEntities(entitiesOfRoom(cfg, roomId));
  const tmp = roomTempText(app, cfg, roomId);
  const rname = roomName(room, t), rkey = `room:${roomId}`, rbg = bgHTML(app, rkey, { kind: defaultKind(rname), thumb: false });
  const head = `<div class="row spread" style="margin-block-end:8px">
      <div class="row">${back ? `<button class="iconbtn" data-act="go-home" aria-label="${esc(t("back"))}">${app.dir === "rtl" ? "→" : "←"}</button>` : ""}
        ${title ? `<h1>${esc(rname)}</h1>` : ""}</div>
      <span class="muted" data-room-temp="${esc(roomId)}">${tmp}</span></div>`;
  const pick = back || title ? spaceSelectHTML(app, visibleRooms(cfg), { current: roomId }) : "";
  return `<div class="page">
    ${rbg ? `<div class="rhero has-bg">${rbg}${head}${editBtn(app, rkey, rname, defaultKind(rname))}</div>` : head}${pick}
    ${groups.length ? groups.map((g) => `<h2>${esc(t(`g_${g.group}`))}</h2>${lazyGrid(app, g.items)}`).join("") : `<div class="empty">${esc(t("none_in_room"))}</div>`}
  </div>`;
}
