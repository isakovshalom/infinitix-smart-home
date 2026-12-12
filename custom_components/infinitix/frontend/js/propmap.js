// Property map dashboard (0.31.0).  The map of a floor is either an automatic isometric drawing made from the floor's rooms
// ("map") or the owner's own picture ("plan", changed with the picture editor).  Devices sit on it where an administrator dropped
// them; everybody signed in sees the map and controls devices according to their own Home Assistant permissions.
// Positions are stored on the server by floor id + entity id (infinitix/propmap/set); nothing here talks to a device except the
// normal Home Assistant services a card would call.

import { esc, formatClock, greetingKey, locale } from "./util.js";
import { icon, translateState } from "./cards.js";
import { visibleEntities, visibleRooms, roomName, UNASSIGNED } from "./logic.js";
import { entryOf, canEdit, editBtn } from "./images.js";
import { displayName, } from "./prefs.js";
import { weatherHTML } from "./dashboard.js";

const ASSET = (n) => new URL(`../brand/dashboard/${n}.png`, import.meta.url).href;
const TYPES = ["light", "cover", "camera", "climate", "lock", "switch", "outlet", "fan"];
const PIN_ICON = { light: "mdi:lightbulb", cover: "mdi:blinds", camera: "mdi:cctv", climate: "mdi:air-conditioner", lock: "mdi:lock", switch: "mdi:toggle-switch-outline", outlet: "mdi:power-socket-eu", fan: "mdi:fan" };
const VB = { w: 1000, h: 640 };
const state = (app) => (app._pm ||= { floor: null, room: "", mode: null, edit: false, zoom: 1, drag: null, pop: null });

/** The tab shown: the one the user chose, else the picture when the floor has one, else the automatic drawing. */
const modeOf = (app) => state(app).mode || (entryOf(app, `map:${currentFloor(app)}`)?.file ? "plan" : "map");
export const mapFloors = (app) => floorList(app);
export const propmapEditOn = (app) => { if (app._isAdmin) state(app).edit = true; };
const floorList = (app) => {
  const f = app._floors?.floors || [];
  if (!f.length) return [{ id: "all", name: "" }];
  // rooms whose area has no floor get a floor of their own, so every room is reachable
  const loose = visibleRooms(app._vcfg()).some((r) => r.id !== UNASSIGNED && floorOfRoom(app, r) === "none");
  return loose ? [...f, { id: "none", name: app.t("fl_other") }] : f;
};
const floorOfRoom = (app, r) => (app._floors?.floors?.length ? (r.area_id ? app._floors.areas?.[r.area_id] || "none" : "none") : "all");
export const currentFloor = (app) => {
  const s = state(app), fl = floorList(app);
  if (!fl.some((f) => f.id === s.floor)) {
    // first visit: open the floor that has the most rooms, so the map is not empty
    const n = (f) => roomsOnFloor(app, app._vcfg(), f.id).length;
    s.floor = fl.reduce((a, f) => (n(f) > n(a) ? f : a), fl[0]).id;
  }
  return s.floor;
};
const roomsOnFloor = (app, cfg, floor) => visibleRooms(cfg).filter((r) => r.id !== UNASSIGNED && floorOfRoom(app, r) === floor);
const mapOf = (app, floor) => app._cfg?.property_map?.[floor] || { plan: {}, img: {} };

// ---------------------------------------------------------------- geometry (pure)
/** Grid for the automatic drawing: cell positions in drawing units for n rooms. */
export function gridFor(n) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.3))), rows = Math.max(1, Math.ceil(n / cols));
  return { cols, rows, cw: 24, ch: 20, gap: 3, W: cols * 27 + 3, D: rows * 23 + 3 };
}
export function iso(g) {
  // fit the whole footprint (and the wall height) into the drawing box with a margin
  const H = 3.4, k = Math.min(900 / (g.W + g.D), 540 / ((g.W + g.D) / 2 + H));
  const ox = VB.w / 2 - ((g.W - g.D) / 2) * k, oy = (VB.h - ((g.W + g.D) / 2 + H) * k) / 2 + H * k;
  return { k, ox, oy, P: (x, y, z = 0) => [ox + (x - y) * k, oy + (x + y) * k * 0.5 - z * k] };
}
/** A point in the drawing's SVG units -> 0..100 plan coordinates (inverse of the projection at height 0). */
export function unproject(g, I, sx, sy) {
  const u = (sx - I.ox) / I.k, v = (sy - I.oy) / (I.k * 0.5);
  return { x: ((u + v) / 2 / g.W) * 100, y: ((v - u) / 2 / g.D) * 100 };
}
export const clamp100 = (n) => Math.max(0, Math.min(100, n));

// ---------------------------------------------------------------- data for the page
function onMapEntities(app, cfg) {
  return visibleEntities(cfg).filter((e) => TYPES.includes(e.pref.card) && app._hass.states[e.eid]);
}
const nameOf = (app, e) => e.pref.name || app._hass.states[e.eid]?.attributes?.friendly_name || e.eid;
const isOn = (st, card) => (card === "cover" ? ["open", "opening"].includes(st.state) : card === "lock" ? st.state === "locked" : card === "camera" ? st.state !== "unavailable" : st.state === "on" || (card === "climate" && st.state !== "off" && st.state !== "unavailable"));

function tiles(app, cfg) {
  const { t } = app, all = visibleEntities(cfg), st = (e) => app._hass.states[e.eid];
  const of = (card) => all.filter((e) => e.pref.card === card && st(e));
  const L = of("light"), C = of("cover"), K = of("camera"), A = of("climate"), S = all.filter((e) => e.pref.card === "scene" && st(e)), AL = of("alarm");
  const lOn = L.filter((e) => st(e).state === "on").length, cOpen = C.filter((e) => ["open", "opening"].includes(st(e).state)).length, aOn = A.filter((e) => st(e).state !== "off" && st(e).state !== "unavailable").length;
  const na = (xs) => xs.length > 0 && xs.every((e) => st(e).state === "unavailable");
  const kOk = K.filter((e) => st(e).state !== "unavailable").length;
  const alarm = AL[0] ? (translateState(t, st(AL[0]).state) ?? st(AL[0]).state) : "";
  return [
    ["nav-systems", "mdi:lightbulb-outline|lighting", t("pmp_t_light"), L.length ? t("pmp_n_on", { n: lOn, total: L.length }) : "", lOn > 0 ? true : na(L) ? "na" : false],
    ["nav-systems", "mdi:blinds|shutters", t("pmp_t_cover"), C.length ? t("pmp_n_open", { n: cOpen, total: C.length }) : "", cOpen > 0 ? true : na(C) ? "na" : false],
    ["cc-open", "mdi:cctv|camera", t("pmp_t_cam"), K.length ? t("pmp_n_ok", { n: kOk, total: K.length }) : "", kOk > 0 ? true : na(K) ? "na" : false],
    ["nav-systems", "mdi:air-conditioner|climate", t("pmp_t_ac"), A.length ? t("pmp_n_run", { n: aOn }) : "", aOn > 0 ? true : na(A) ? "na" : false],
    ["nav-scenes", "mdi:layers-outline|scenes", t("pmp_t_scene"), S.length ? t("pmp_n_scenes", { n: S.length }) : "", false],
    ["nav-security", "mdi:shield-lock-outline|alarm", t("pmp_t_alarm"), alarm, !!AL[0] && st(AL[0]).state === "disarmed"],
  ].filter((x) => x[3] !== "").map(([act, ic, name, sub, ok]) => {
    const [mdi, asset] = ic.split("|");
    return `<button class="pm-tile ${ok === "na" ? "na" : ok ? "on" : ""}" data-act="${act}"><span class="pm-ti"><img src="${ASSET(asset)}" alt="" decoding="async" draggable="false" data-fb="${esc(mdi)}">${icon(mdi, "generic", "pm-fb")}</span><span class="pm-tt"><b>${esc(name)}</b><small class="${ok === true ? "ok" : ""}">${esc(sub)}</small></span><span class="pm-chev" aria-hidden="true">‹</span></button>`;
  }).join("");
}

function recent(app, cfg) {
  const { t } = app;
  return onMapEntities(app, cfg).concat(visibleEntities(cfg).filter((e) => e.pref.card === "alarm" && app._hass.states[e.eid]))
    .map((e) => ({ e, st: app._hass.states[e.eid] })).filter((x) => x.st.last_changed)
    .sort((a, b) => new Date(b.st.last_changed) - new Date(a.st.last_changed)).slice(0, 5).map(({ e, st }) => {
      const d = new Date(st.last_changed), room = cfg.rooms.find((r) => r.id === (e.pref.room || UNASSIGNED));
      const s = translateState(t, st.state) ?? (app._hass.formatEntityState?.(st) ?? st.state);
      return `<li><time>${esc(formatClock(d, app.lang))}</time><i class="${st.state === "unavailable" ? "w" : ""}"></i><div><b>${esc(nameOf(app, e))}: ${esc(s)}</b><small>${esc(room ? roomName(room, t) : "")}</small></div>${icon(e.pref.icon || PIN_ICON[e.pref.card] || "mdi:circle-small", "generic")}</li>`;
    }).join("");
}

// ---------------------------------------------------------------- the drawing
function drawing(app, cfg, rooms, sel) {
  const g = gridFor(Math.max(1, rooms.length)), I = iso(g), { P } = I;
  const poly = (pts, a) => `<polygon points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ")}" ${a}/>`;
  const lit = (r) => visibleEntities(cfg).some((e) => e.pref.card === "light" && (e.pref.room || UNASSIGNED) === r.id && app._hass.states[e.eid]?.state === "on");
  let s = `<defs><radialGradient id="pm-gl" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd37a" stop-opacity=".7"/><stop offset="1" stop-color="#ffd37a" stop-opacity="0"/></radialGradient></defs>`;
  s += poly([P(0, 0), P(g.W, 0), P(g.W, g.D), P(0, g.D)], 'fill="#0a2a24" stroke="rgba(0,202,236,.28)" stroke-width="1.5"');
  const cells = rooms.map((r, i) => ({ r, x: 3 + (i % g.cols) * 27, y: 3 + Math.floor(i / g.cols) * 23 }));
  [...cells].sort((a, b) => a.x + a.y - (b.x + b.y)).forEach(({ r, x, y }) => {
    const w = g.cw, h = g.ch, H = 3.2, on = r.id === sel;
    s += `<g class="pm-room" data-act="pmap" data-pm="room" data-room="${esc(r.id)}" role="button" tabindex="0" aria-label="${esc(roomName(r, app.t))}">`;
    s += poly([P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)], 'fill="#d9c7a8"');
    if (lit(r)) { const [cx, cy] = P(x + w / 2, y + h / 2); s += `<ellipse cx="${cx}" cy="${cy}" rx="${w * I.k * 0.62}" ry="${h * I.k * 0.34}" fill="url(#pm-gl)"/>`; }
    s += poly([P(x, y), P(x + w, y), P(x + w, y, H), P(x, y, H)], 'fill="#e6e1d6"') + poly([P(x, y), P(x, y + h), P(x, y + h, H), P(x, y, H)], 'fill="#cfc9bd"');
    s += poly([P(x + w, y), P(x + w, y + h), P(x + w, y + h, .8), P(x + w, y, .8)], 'fill="#bdb6aa"') + poly([P(x, y + h), P(x + w, y + h), P(x + w, y + h, .8), P(x, y + h, .8)], 'fill="#c9c2b6"');
    if (on) s += poly([P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)], 'fill="rgba(0,202,236,.18)" stroke="#00e1ff" stroke-width="3.5" style="filter:drop-shadow(0 0 8px #00caec)"');
    s += "</g>";
  });
  return { g, I, cells, svg: s };
}

// ---------------------------------------------------------------- page
export function renderPropMap(app) {
  const { t } = app, cfg = app._vcfg(), s = state(app), floor = currentFloor(app), fl = floorList(app);
  const rooms = roomsOnFloor(app, cfg, floor), canMove = app._isAdmin;
  const key = `map:${floor}`, pic = entryOf(app, key);
  const planMode = modeOf(app) === "plan";
  const set = mapOf(app, floor)[planMode ? "img" : "plan"] || {};
  const placed = onMapEntities(app, cfg).filter((e) => set[e.eid]);
  const tray = canMove && s.edit ? onMapEntities(app, cfg).filter((e) => !set[e.eid] && (floorOfRoom(app, cfg.rooms.find((r) => r.id === (e.pref.room || UNASSIGNED)) || {}) === floor || fl.length === 1)) : [];
  const sel = s.room && rooms.some((r) => r.id === s.room) ? s.room : "";
  let stage, geo = null;
  if (planMode) {
    stage = pic?.file ? `<img class="pm-img" data-img="${esc(pic.file)}.webp" alt="" decoding="async" draggable="false">`
      : `<div class="pm-empty">${esc(t("pmp_no_plan"))}${canEdit(app) ? `<button class="btn primary" data-act="ig-edit" data-ik="${esc(key)}" data-in="${esc(t("pmp_tab_plan"))}" data-kind="facade">${esc(t("pmp_add_plan"))}</button>` : ""}</div>`;
  } else {
    const d = drawing(app, cfg, rooms, sel); geo = d;
    const z = s.zoom, w = VB.w / z, h = VB.h / z, vx = (VB.w - w) / 2, vy = (VB.h - h) / 2;
    s.vb = { vx, vy, w, h };
    stage = rooms.length ? `<svg class="pm-svg" viewBox="${vx} ${vy} ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(t("pmp_title"))}">${d.svg}</svg>` : `<div class="pm-empty">${esc(t("pmp_no_rooms"))}</div>`;
  }
  const pos = (e) => {
    const p = set[e.eid];
    if (planMode) return { left: p.x, top: p.y };
    const g = geo.g, [sx, sy] = geo.I.P((p.x / 100) * g.W, (p.y / 100) * g.D, 1), v = s.vb;
    return { left: ((sx - v.vx) / v.w) * 100, top: ((sy - v.vy) / v.h) * 100 };
  };
  const pins = (geo || planMode) ? placed.map((e) => {
    const st = app._hass.states[e.eid], card = e.pref.card, p = pos(e), on = isOn(st, card), ang = set[e.eid].ang || 0;
    const cone = card === "camera" ? `<span class="pm-cone" style="left:${p.left}%;top:${p.top}%;transform:rotate(${ang}deg)"><i></i></span>` : "";
    return `${cone}<button class="pm-pin ${card} ${on ? "on" : ""} ${canMove && s.edit ? "edit" : ""} ${st.state === "unavailable" ? "na" : ""}" data-pin="${esc(e.eid)}" style="left:${p.left}%;top:${p.top}%" aria-label="${esc(nameOf(app, e))}">${icon(e.pref.icon || PIN_ICON[card], card)}<span class="pm-tag">${esc(nameOf(app, e))}</span></button>`;
  }).join("") : "";
  const rot = (() => { const e = canMove && s.edit && s.selPin && placed.find((x) => x.eid === s.selPin && x.pref.card === "camera"); if (!e) return ""; const p = pos(e), a = ((set[e.eid].ang || 0) - 90) * Math.PI / 180; return `<button class="pm-rot" data-rot="${esc(e.eid)}" aria-label="${esc(t("pmp_rotate"))}" style="left:calc(${p.left}% + ${Math.cos(a) * 54}px);top:calc(${p.top}% + ${Math.sin(a) * 54}px)">↻</button>`; })();
  const chips = !planMode && geo ? geo.cells.map(({ r, x, y }) => { const [sx, sy] = geo.I.P(x + geo.g.cw / 2, y + geo.g.ch / 2, 4), v = s.vb; return `<button class="pm-chip ${r.id === sel ? "sel" : ""}" data-act="pmap" data-pm="room" data-room="${esc(r.id)}" style="left:${((sx - v.vx) / v.w) * 100}%;top:${((sy - v.vy) / v.h) * 100}%">${esc(roomName(r, t))}</button>`; }).join("") : "";
  const now = new Date(), name = displayName(app), hebrew = (() => { try { return new Intl.DateTimeFormat("he-IL-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric" }).format(now); } catch { return ""; } })();
  const date = new Intl.DateTimeFormat(locale(app.lang), { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const selRoom = rooms.find((r) => r.id === sel);
  const panel = selRoom ? roomPanel(app, cfg, selRoom) : "";
  const floorTabs = fl.length > 1 ? `<div class="pm-floors" role="group" aria-label="${esc(t("pmp_floor"))}"><span>${esc(t("pmp_floor"))}:</span>${fl.map((f) => `<button data-act="pmap" data-pm="floor" data-floor="${esc(f.id)}" aria-pressed="${f.id === floor}">${esc(f.name)}</button>`).join("")}</div>` : "";
  const trayHTML = canMove && s.edit ? `<aside class="pm-tray" id="pm-tray"><b>${esc(t("pmp_tray"))}</b><p class="muted small">${esc(t("pmp_hint"))}</p>${tray.length ? tray.map((e) => `<div class="pm-dev" data-dev="${esc(e.eid)}" role="button" tabindex="0" aria-label="${esc(nameOf(app, e))}">${icon(e.pref.icon || PIN_ICON[e.pref.card], e.pref.card)}<span>${esc(nameOf(app, e))}</span></div>`).join("") : `<p class="muted small">${esc(t("pmp_all_placed"))}</p>`}</aside>` : "";
  return `<div class="page pm-page"><div class="pm">
    <header class="pm-top"><div class="pm-hi"><b>${esc(t(greetingKey(now.getHours())))}${name ? `, ${esc(name)}` : ""}</b><small class="ok">${esc(t("pmp_connected"))}</small></div>
      <div class="pm-clock">${esc(formatClock(now, app.lang))}</div><div class="pm-date">${esc(date)}<small>${esc(hebrew)}</small></div>${weatherHTML(app, cfg)}</header>
    <div class="pm-grid">
      <aside class="pm-side"><div class="pm-tiles">${tiles(app, cfg)}</div>
        <section class="pm-log" aria-label="${esc(t("pmp_recent"))}"><h2>${esc(t("pmp_recent"))}</h2><ol>${recent(app, cfg) || `<li class="muted">${esc(t("pmp_none"))}</li>`}</ol></section></aside>
      <div class="pm-center">
        <div class="pm-seg" role="group" aria-label="${esc(t("pmp_title"))}"><button data-act="pmap" data-pm="mode" data-mode="map" aria-pressed="${!planMode}">${esc(t("pmp_title"))}</button><button data-act="pmap" data-pm="mode" data-mode="plan" aria-pressed="${planMode}">${esc(t("pmp_tab_plan"))}</button></div>
        <div class="pm-wrap"><nav class="pm-zf" aria-label="${esc(t("pmp_filter"))}"><button data-act="pmap" data-pm="room" data-room="" aria-pressed="${!sel}">${esc(t("pmp_all"))}</button>${rooms.slice(0, 12).map((r) => `<button data-act="pmap" data-pm="room" data-room="${esc(r.id)}" aria-pressed="${r.id === sel}">${esc(roomName(r, t))}</button>`).join("")}</nav>
          <div class="pm-stage" id="pm-stage">${stage}${chips}${pins}${rot}${s.pop || ""}</div>
          <div class="pm-ctl">${planMode ? "" : `<button data-act="pmap" data-pm="zoom" data-d="1" aria-label="+">+</button><button data-act="pmap" data-pm="zoom" data-d="-1" aria-label="−">−</button>`}</div></div>
        <div class="pm-bottom">${panel}${floorTabs}</div>
        <div class="row pm-actions">${canMove ? `<button class="btn" data-act="pmap" data-pm="edit" aria-pressed="${s.edit}">${esc(s.edit ? t("pmp_done") : t("pmp_edit"))}</button>` : ""}${canEdit(app) && s.edit ? `<button class="btn primary" data-act="ig-edit" data-ik="${esc(key)}" data-in="${esc(t("pmp_tab_plan"))}" data-kind="facade">${esc(pic?.file ? t("pmp_replace") : t("pmp_add_plan"))}</button><span class="muted small">${esc(t("pmp_change_plan"))}</span>` : ""}</div>
      </div>${trayHTML}
    </div></div></div>`;
}

function roomPanel(app, cfg, r) {
  const { t } = app, es = visibleEntities(cfg).filter((e) => (e.pref.room || UNASSIGNED) === r.id && app._hass.states[e.eid]);
  const n = (card, f) => es.filter((e) => e.pref.card === card && f(app._hass.states[e.eid])).length, tot = (card) => es.filter((e) => e.pref.card === card).length;
  const lOn = n("light", (s) => s.state === "on"), active = lOn > 0 || n("climate", (s) => s.state !== "off" && s.state !== "unavailable") > 0;
  const temp = (() => { const eid = cfg.room_temp_sensor?.[r.id], s = eid && app._hass.states[eid]; return s && !Number.isNaN(Number(s.state)) ? `${Number(s.state).toFixed(1).replace(/\.0$/, "")}${s.attributes.unit_of_measurement || "°"}` : ""; })();
  const bit = (ic, label, v) => v ? `<span>${icon(ic, "generic")}${esc(label)} <em>${esc(v)}</em></span>` : "";
  return `<section class="pm-room-panel" aria-live="polite"><div class="pm-rp-h"><b>${esc(roomName(r, t))}</b><small class="${active ? "ok" : ""}">${esc(active ? t("pmp_active") : t("pmp_idle"))}</small></div>
    <div class="pm-rp-s">${temp ? `<span>${icon("mdi:thermometer", "generic")}<em>${esc(temp)}</em></span>` : ""}${bit("mdi:lightbulb-outline", t("pmp_t_light"), tot("light") ? t("pmp_n_on", { n: lOn, total: tot("light") }) : "")}${bit("mdi:blinds", t("pmp_t_cover"), tot("cover") ? t("pmp_n_open", { n: n("cover", (s) => ["open", "opening"].includes(s.state)), total: tot("cover") }) : "")}${bit("mdi:air-conditioner", t("pmp_t_ac"), tot("climate") ? t("pmp_n_run", { n: n("climate", (s) => s.state !== "off" && s.state !== "unavailable") }) : "")}</div></section>`;
}

// ---------------------------------------------------------------- popovers and actions
function popFor(app, e) {
  const { t } = app, st = app._hass.states[e.eid], card = e.pref.card, s = state(app);
  const label = translateState(t, st.state) ?? (app._hass.formatEntityState?.(st) ?? st.state);
  let body = "";
  if (card === "light") body = `<button class="pri" data-act="pmap" data-pm="svc" data-d="light" data-s="toggle" data-e="${esc(e.eid)}">${esc(st.state === "on" ? t("pmp_turn_off") : t("pmp_turn_on"))}</button>`;
  else if (card === "cover") body = ["open_cover:act_open", "stop_cover:act_stop", "close_cover:act_close"].map((x) => { const [sv, k] = x.split(":"); return `<button data-act="pmap" data-pm="svc" data-d="cover" data-s="${sv}" data-e="${esc(e.eid)}">${esc(t(k))}</button>`; }).join("");
  else if (["switch", "outlet", "fan"].includes(card)) body = `<button class="pri" data-act="pmap" data-pm="svc" data-d="${esc(e.eid.split(".")[0])}" data-s="toggle" data-e="${esc(e.eid)}">${esc(st.state === "on" ? t("pmp_turn_off") : t("pmp_turn_on"))}</button>`;
  else if (card === "climate") body = `<button class="pri" data-act="pmap" data-pm="svc" data-d="climate" data-s="${st.state === "off" ? "turn_on" : "turn_off"}" data-e="${esc(e.eid)}">${esc(st.state === "off" ? t("pmp_turn_on") : t("pmp_turn_off"))}</button>`;
  else if (card === "camera") body = `<button class="pri" data-act="pmap" data-pm="cam" data-e="${esc(e.eid)}">${esc(t("pmp_view_cam"))}</button>`;
  const edit = app._isAdmin && s.edit ? `<button class="rm" data-act="pmap" data-pm="remove" data-e="${esc(e.eid)}">${esc(t("pmp_remove"))}</button>` : "";
  return `<div class="pm-pop" role="dialog" aria-label="${esc(nameOf(app, e))}"><b>${esc(nameOf(app, e))}</b><small>${esc(label)}</small><div class="pm-pr">${body}</div>${edit}</div>`;
}

async function save(app) {
  const s = state(app), floor = currentFloor(app), m = mapOf(app, floor);
  try {
    const r = await app.callWS({ type: "infinitix/propmap/set", floor, map: m });
    (app._cfg.property_map ||= {})[floor] = r.map;
  } catch (e) { app.toast(e?.message || app.t("pmp_save_err"), true); }
}

export async function propmapAct(app, el) {
  const s = state(app), k = el.dataset.pm, floor = currentFloor(app), cfg = app._vcfg();
  const rerender = () => app.render();
  if (k === "mode") { s.mode = el.dataset.mode; s.pop = null; return rerender(); }
  if (k === "floor") { s.floor = el.dataset.floor; s.room = ""; s.pop = null; return rerender(); }
  if (k === "room") { s.room = el.dataset.room || ""; s.pop = null; return rerender(); }
  if (k === "zoom") { s.zoom = Math.max(0.7, Math.min(2, s.zoom + Number(el.dataset.d) * 0.2)); return rerender(); }
  if (k === "edit") { s.edit = !s.edit; s.pop = null; s.selPin = null; return rerender(); }
  if (k === "svc") { s.pop = null; rerender(); return app._call(el.dataset.e, el.dataset.d, el.dataset.s, { entity_id: el.dataset.e }); }
  if (k === "remove") {
    const m = mapOf(app, floor), set = modeOf(app) === "plan" ? "img" : "plan";
    if (m[set]) delete m[set][el.dataset.e];
    (app._cfg.property_map ||= {})[floor] = m; s.pop = null; s.selPin = null; rerender(); return save(app);
  }
  if (k === "cam") {
    const e = visibleEntities(cfg).find((x) => x.eid === el.dataset.e); s.pop = null; rerender();
    const st = app._hass.states[el.dataset.e], pic = st?.attributes?.entity_picture, src = pic ? app._hass.hassUrl?.(pic) ?? pic : "";
    const eid = el.dataset.e, stream = (app._invMap.get(eid)?.capabilities ?? []).includes("stream");
    return app.openModal({ title: e ? nameOf(app, e) : eid, wide: true, body: `<div class="cam-wrap" data-cam-wrap>${src ? `<img class="cam" src="${esc(src)}" alt="">` : ""}</div>`,
      actions: [...(stream ? [{ id: "live", label: app.t("live") }] : []), { id: "close", label: app.t("close"), cls: "primary" }],
      onAction: (id) => { if (id === "live") { app._camLive(eid, app._overlay); return false; } return true; } });
  }
}

/** Pointer handling for dragging devices onto the map and rotating cameras (administrators in edit mode); a plain click opens the popover. */
export function bindPropMap(app) {
  if (app._pmBound) return;
  app._pmBound = true;
  // a missing picture falls back to the MDI icon that is already in the tile
  app._app.addEventListener("error", (ev) => { const i = ev.target; if (i?.tagName === "IMG" && i.dataset.fb) i.closest(".pm-ti")?.classList.add("nofile"); }, true);
  let drag = null;
  const root = () => app._app;
  const stage = () => root().querySelector("#pm-stage");
  const point = (ev) => {
    const st = stage(); if (!st) return null;
    const r = st.getBoundingClientRect(), s = state(app);
    const fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height;
    const inside = fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1;
    if (modeOf(app) === "plan") return { x: clamp100(fx * 100), y: clamp100(fy * 100), inside };
    const v = s.vb, cfg = app._vcfg(), rooms = roomsOnFloor(app, cfg, currentFloor(app)), g = gridFor(Math.max(1, rooms.length)), I = iso(g);
    const sx = v.vx + fx * v.w, sy = v.vy + fy * v.h;
    // the pin is drawn one unit above the floor; undo that height before reading the floor position
    const p = unproject(g, I, sx, sy + I.k * 1);
    return { x: clamp100(p.x), y: clamp100(p.y), inside };
  };
  const place = (eid, p, extra = {}) => {
    const floor = currentFloor(app), s = state(app), m = mapOf(app, floor), set = modeOf(app) === "plan" ? "img" : "plan";
    m[set] = { ...(m[set] || {}), [eid]: { ...(m[set]?.[eid] || {}), x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, ...extra } };
    (app._cfg.property_map ||= {})[floor] = { plan: m.plan || {}, img: m.img || {} };
  };
  root().addEventListener("pointerdown", (ev) => {
    if (!state(app) || app._view.name !== "propmap") return;
    const s = state(app), dev = ev.target.closest("[data-dev]"), pin = ev.target.closest("[data-pin]"), rot = ev.target.closest("[data-rot]");
    if (rot) { drag = { k: "rot", eid: rot.dataset.rot }; ev.preventDefault(); return; }
    if (dev && s.edit) {
      const g = document.createElement("div"); g.className = "pm-ghost"; g.textContent = "●"; document.body.appendChild(g);
      g.style.left = `${ev.clientX}px`; g.style.top = `${ev.clientY}px`; drag = { k: "new", eid: dev.dataset.dev, g }; ev.preventDefault(); return;
    }
    if (pin) drag = { k: "pin", eid: pin.dataset.pin, sx: ev.clientX, sy: ev.clientY, moved: false, el: pin };
  });
  window.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const s = state(app);
    if (drag.k === "new") { drag.g.style.left = `${ev.clientX}px`; drag.g.style.top = `${ev.clientY}px`; return; }
    if (drag.k === "rot") {
      const el = root().querySelector(`[data-pin="${CSS.escape(drag.eid)}"]`); if (!el) return;
      const r = el.getBoundingClientRect(), ang = Math.round((((Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2)) * 180) / Math.PI + 90 + 360) % 360) / 5) * 5;
      const floor = currentFloor(app), set = modeOf(app) === "plan" ? "img" : "plan", m = mapOf(app, floor);
      if (m[set]?.[drag.eid]) { m[set][drag.eid].ang = ang; drag.moved = true; app.render(); }
      return;
    }
    if (drag.k === "pin" && app._isAdmin && s.edit) {
      if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 6) return;
      drag.moved = true; s.pop = null;
      const p = point(ev); if (!p) return;
      place(drag.eid, p); drag.el.style.left = `${stage() ? ((ev.clientX - stage().getBoundingClientRect().left) / stage().getBoundingClientRect().width) * 100 : 0}%`; drag.el.style.top = `${stage() ? ((ev.clientY - stage().getBoundingClientRect().top) / stage().getBoundingClientRect().height) * 100 : 0}%`;
    }
  });
  window.addEventListener("pointerup", async (ev) => {
    if (!drag) return;
    const d = drag; drag = null; const s = state(app), cfg = app._vcfg();
    if (d.k === "new") {
      d.g.remove(); const p = point(ev);
      if (p?.inside) { place(d.eid, p); s.selPin = d.eid; app.render(); await save(app); } return;
    }
    if (d.k === "rot") { if (d.moved) await save(app); return; }
    if (d.k === "pin") {
      if (d.moved) {
        const tray = root().querySelector("#pm-tray"), t = tray?.getBoundingClientRect();
        if (t && ev.clientX >= t.left && ev.clientX <= t.right && ev.clientY >= t.top && ev.clientY <= t.bottom) {
          const floor = currentFloor(app), set = modeOf(app) === "plan" ? "img" : "plan", m = mapOf(app, floor); delete m[set]?.[d.eid]; s.selPin = null;
        }
        app.render(); await save(app); return;
      }
      const e = visibleEntities(cfg).find((x) => x.eid === d.eid); if (!e) return;
      s.selPin = d.eid; s.pop = popFor(app, e); app.render();
    }
  });
  root().addEventListener("click", (ev) => { if (!ev.target.closest(".pm-pin,.pm-pop") && state(app).pop) { state(app).pop = null; if (app._view.name === "propmap") app.render(); } });
}

/** Live update without redrawing the page: tiles, activity list, and which pins are on.  Called from the hass refresh. */
export function refreshPropMap(app) {
  const v = app._view?.name;
  if (v !== "propmap" && !(v === "home" && app._tpl() === "pro")) return;
  const root = app._app.querySelector(".pm");
  if (!root) return;
  const cfg = app._vcfg(), s = state(app);
  const tilesEl = root.querySelector(".pm-tiles"), logEl = root.querySelector(".pm-log ol");
  const t = tiles(app, cfg), l = recent(app, cfg) || `<li class="muted">${esc(app.t("pmp_none"))}</li>`;
  if (tilesEl && tilesEl.dataset.h !== t) { tilesEl.innerHTML = t; tilesEl.dataset.h = t; }
  if (logEl && logEl.dataset.h !== l) { logEl.innerHTML = l; logEl.dataset.h = l; }
  for (const pin of root.querySelectorAll("[data-pin]")) {
    const st = app._hass.states[pin.dataset.pin], card = ["light", "cover", "camera", "climate", "lock", "switch", "outlet", "fan"].find((c) => pin.classList.contains(c));
    if (!st || !card) continue;
    pin.classList.toggle("on", isOn(st, card)); pin.classList.toggle("na", st.state === "unavailable");
  }
  if (s.pop && !root.querySelector(".pm-pop")) s.pop = null;
}
