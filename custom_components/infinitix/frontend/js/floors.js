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

/** Rooms of the selected floor ("" = all, "none" = rooms without a floor). */
export function onFloor(app, rooms) {
  const sel = app._floor || "";
  if (!sel) return rooms;
  return rooms.filter((r) => (sel === "none" ? !floorOf(app, r) : floorOf(app, r) === sel));
}

export function floorBarHTML(app, rooms) {
  const used = usedFloors(app, rooms);
  if (used.length < 2) return "";
  const { t } = app, sel = app._floor || "", anyOther = rooms.some((r) => !floorOf(app, r));
  const chip = (id, label) => `<button class="chip" data-act="fl-set" data-v="${esc(id)}" aria-pressed="${sel === id}">${esc(label)}</button>`;
  return `<div class="floor-bar row" role="group" aria-label="${esc(t("fl_label"))}">${chip("", t("fl_all"))}${used.map((f) => chip(f.id, f.name)).join("")}${anyOther ? chip("none", t("fl_other")) : ""}</div>`;
}
