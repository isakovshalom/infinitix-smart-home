// Floor selector (0.24.0): the floors come from Home Assistant's own floor registry (infinitix/floors, read-only).
// A room is on the floor of its area; a room without an area, or an area without a floor, is only shown under "All floors" / "No floor".

import { esc } from "./util.js";

export async function loadFloors(app) {
  try { app._floors = await app.callWS({ type: "infinitix/floors" }); } catch { app._floors = { floors: [], areas: {} }; }
}

const floorOf = (app, room) => (room.area_id ? app._floors?.areas?.[room.area_id] || "" : "");

/** Floors that actually have a visible room (several floors are needed for a selector to make sense). */
export function usedFloors(app, rooms) {
  const f = app._floors;
  if (!f?.floors?.length) return [];
  const used = new Set(rooms.map((r) => floorOf(app, r)).filter(Boolean));
  return f.floors.filter((x) => used.has(x.id));
}

/** The chosen space (0.27.0): "" = whole home, "f:<floor id>" / "f:none" = a floor, "r:<room id>" = one room.  One choice for every page. */
export const spaceValue = (app) => app._space || "";

/** Rooms that belong to the chosen space. */
export function onFloor(app, rooms) {
  const sel = spaceValue(app);
  if (!sel) return rooms;
  if (sel.startsWith("r:")) return rooms.filter((r) => r.id === sel.slice(2));
  const f = sel.slice(2);
  return rooms.filter((r) => (f === "none" ? !floorOf(app, r) : floorOf(app, r) === f));
}

/** Whether an entity (by its dashboard pref) is in the chosen space.  Always true for "whole home". */
export function inSpace(app, rooms, pref) {
  if (!spaceValue(app)) return true;
  const ids = new Set(onFloor(app, rooms).map((r) => r.id));
  return ids.has(pref.room || "__unassigned__");
}

export const spaceFilter = (app, rooms, list) => {
  if (!spaceValue(app)) return list;
  const ids = new Set(onFloor(app, rooms).map((r) => r.id));
  return list.filter((e) => ids.has(e.pref.room || "__unassigned__"));
};

/** The drop-down for choosing a space.  `current` (a room id) makes it a switcher on a room page. */
export function spaceSelectHTML(app, rooms, { current = "" } = {}) {
  if (rooms.length < 2 && !usedFloors(app, rooms).length) return "";
  const { t } = app, used = usedFloors(app, rooms), anyOther = rooms.some((r) => !floorOf(app, r));
  const sel = current ? `r:${current}` : spaceValue(app);
  const opt = (v, label) => `<option value="${esc(v)}" ${sel === v ? "selected" : ""}>${esc(label)}</option>`;
  const floors = used.length >= 2 ? `<optgroup label="${esc(t("fl_label"))}">${used.map((f) => opt(`f:${f.id}`, f.name)).join("")}${anyOther ? opt("f:none", t("fl_other")) : ""}</optgroup>` : "";
  const list = rooms.map((r) => opt(`r:${r.id}`, r.name || t("unassigned"))).join("");
  return `<div class="space-pick"><select class="space-select" data-act="${current ? "sp-room" : "sp-set"}" aria-label="${esc(t("sp_label"))}">${opt("", t("sp_all"))}${floors}<optgroup label="${esc(t("sp_rooms"))}">${list}</optgroup></select></div>`;
}

/** Old name, kept so existing pages keep working: the drop-down replaces the floor chips. */
export const floorBarHTML = (app, rooms) => spaceSelectHTML(app, rooms);
