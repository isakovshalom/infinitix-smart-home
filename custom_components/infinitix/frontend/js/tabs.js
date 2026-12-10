// The phone's fixed bottom bar and the four screens behind it: Home, Systems, Spaces, Scenarios, Secretary, More.
// Five buttons that never change with the number of rooms.  Tablet / desktop / kiosk keep their own navigation.

import { esc } from "./util.js";
import { icon } from "./cards.js";
import { addRoomTile } from "./prefs.js";
import { lazyGrid, roomTile } from "./dashboard.js";
import { quickHTML } from "./scenarios.js";
import { menuGroups } from "./menu.js";
import { onFloor, spaceFilter, spaceSelectHTML } from "./floors.js";
import { groupEntities, scenes, visibleEntities, visibleRooms } from "./logic.js";

/** The views that belong to each button (everything else, e.g. settings or the shopping list, lives under More). */
export const TAB_OF_VIEW = { home: "home", rooms: "rooms", room: "rooms", systems: "systems", system: "systems", scenes: "scenes", secretary: "secretary", security: "systems" };
export const tabOf = (view) => TAB_OF_VIEW[view] || "more";

const TABS = [
  ["home", "go-home", "mdi:home-variant-outline", "home"],
  ["systems", "nav-systems", "mdi:tune-variant", "nav_systems"],
  ["rooms", "nav-rooms", "mdi:view-grid-outline", "nav_spaces"],
  ["scenes", "nav-scenes", "mdi:movie-open-play-outline", "nav_scenes"],
  ["secretary", "nav-secretary", "mdi:calendar-check-outline", "nav_secretary"],
  ["more", "nav-more", "mdi:dots-horizontal", "nav_more"],
];

/** The five section buttons.  Phone and tablet show them in a bottom bar; desktop shows them in the top bar. */
export function sectionTabsHTML(app) {
  const cur = tabOf(app._view.name), { t } = app;
  return TABS.map(([id, act, ic, key]) =>
    `<button class="tab" data-act="${act}" aria-current="${cur === id ? "page" : "false"}"><span class="ti" aria-hidden="true">${icon(ic, "generic")}</span><span>${esc(t(key))}</span></button>`).join("");
}

export const phoneBarHTML = (app) => `<nav class="bottombar fixed5" aria-label="${esc(app.t("nav_main"))}">${sectionTabsHTML(app)}</nav>`;

const head = (t, title) => `<div class="row spread" style="margin-block-end:8px"><h1>${esc(title)}</h1></div>`;

export function roomsPageHTML(app, cfg) {
  const { t } = app, allRooms = visibleRooms(cfg), rooms = onFloor(app, allRooms);
  return `<div class="page">${head(t, t("nav_spaces"))}${spaceSelectHTML(app, allRooms)}
    ${rooms.length ? `<div class="grid room-grid">${rooms.map((r) => roomTile(app, cfg, r)).join("")}${addRoomTile(app)}</div>` : `<div class="empty">${esc(t("no_rooms"))}</div>`}</div>`;
}

/** Home scenarios (flagged by an admin), "my" scenarios, and the Home Assistant scenes / scripts the admin put on the dashboard. */
export function scenesPageHTML(app, cfg) {
  const { t } = app, rooms = visibleRooms(cfg), sc = spaceFilter(app, rooms, scenes(cfg)), quick = quickHTML(app);
  // "Add automatic scenarios" needs no technician password (infinitix/scenarios/add, scenes permission); the full templates page stays with the technician
  const adv = app._isAdmin || app._tech?.admin ? `<button class="btn" data-act="sc-quick-new">⚙ ${esc(t("sc_auto_home"))}</button>` : "";
  const auto = app.can?.("scenes") ? `<p class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="sc-auto">⚡ ${esc(t("sc_auto_open"))}</button>${adv}</p>` : "";
  return `<div class="page">${head(t, t("nav_scenes"))}${auto}${spaceSelectHTML(app, rooms)}
    ${quick}
    ${sc.length ? `<h2>${esc(t("g_scenes"))}</h2>${lazyGrid(app, sc)}` : ""}
    ${!quick && !sc.length ? `<div class="empty">${esc(t("nav_scenes_empty"))}</div>` : ""}
    <p class="muted small" style="margin-block-start:16px">${esc(t("nav_scenes_note"))}</p></div>`;
}

/** Alarm, locks and cameras, grouped like on a room page. */
export function securityPageHTML(app, cfg) {
  const { t } = app;
  const rooms = visibleRooms(cfg), items = spaceFilter(app, rooms, visibleEntities(cfg).filter((e) => ["alarm", "lock", "camera"].includes(e.pref.card)));
  const groups = groupEntities(items);
  const cams = items.some((e) => e.pref.card === "camera");
  return `<div class="page">${head(t, t("nav_security"))}${spaceSelectHTML(app, rooms)}${cams ? `<p><button class="btn" data-act="cc-open">${esc(t("cc_title"))}</button></p>` : ""}
    ${groups.length ? groups.map((g) => `<h2>${esc(t(`g_${g.group}`))}</h2>${lazyGrid(app, g.items)}`).join("") : `<div class="empty">${esc(t("nav_security_empty"))}</div>`}</div>`;
}

export function morePageHTML(app) {
  const { t } = app;
  return `<div class="page more-page">${head(t, t("nav_more"))}<div class="more-list">${menuGroups(app, false)}</div></div>`;
}
