// Systems (0.27.0): automatic system of a device, assignment, custom systems, and the space filter.
import test from "node:test";
import assert from "node:assert/strict";
import { autoSystem, systemOf, countBySystem, inSystem, allSystems, newSystemId, knownSystem } from "../../custom_components/infinitix/frontend/js/systems_logic.js";
import { onFloor, spaceFilter, spaceSelectHTML } from "../../custom_components/infinitix/frontend/js/floors.js";
import { SCENARIO_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_scenarios.js";

test("automatic systems by card and device class", () => {
  assert.equal(autoSystem("light"), "lighting");
  assert.equal(autoSystem("cover"), "shading");
  assert.equal(autoSystem("climate"), "climate");
  assert.equal(autoSystem("switch"), "energy");
  assert.equal(autoSystem("sensor", "power"), "energy");
  assert.equal(autoSystem("sensor", "temperature"), "climate");
  assert.equal(autoSystem("sensor", "illuminance"), "sensors");
  assert.equal(autoSystem("binary_sensor", "door"), "security");
  assert.equal(autoSystem("binary_sensor", "connectivity"), "sensors");
  assert.equal(autoSystem("camera"), "security");
  assert.equal(autoSystem("media_player"), "media");
  assert.equal(autoSystem("scene"), null);
  assert.equal(autoSystem("script"), null);
});

test("an assigned system wins; an unknown or deleted one falls back to automatic", () => {
  const cfg = { systems: [{ id: "xpool", name: "Pool", icon: "💧" }] };
  assert.equal(systemOf(cfg, { card: "switch", system: "xpool" }), "xpool");
  assert.equal(systemOf(cfg, { card: "switch", system: "xgone" }), "energy");
  assert.equal(systemOf(cfg, { card: "switch", system: null }), "energy");
  assert.equal(systemOf(cfg, { card: "light", system: "security" }), "security");
  assert.ok(knownSystem(cfg, "xpool") && knownSystem(cfg, "media") && !knownSystem(cfg, "xgone"));
});

test("counts and membership ignore scenes and respect assignment", () => {
  const cfg = { systems: [{ id: "xa", name: "A", icon: "" }] };
  const list = [{ eid: "light.a", pref: { card: "light" } }, { eid: "light.b", pref: { card: "light", system: "xa" } }, { eid: "scene.s", pref: { card: "scene" } }, { eid: "cover.c", pref: { card: "cover" } }];
  const dc = () => null;
  assert.deepEqual(countBySystem(cfg, list, dc), { lighting: 1, xa: 1, shading: 1 });
  assert.deepEqual(inSystem(cfg, list, dc, "xa").map((e) => e.eid), ["light.b"]);
  assert.equal(allSystems(cfg).length, 8);
});

test("new system ids are valid and unique", () => {
  const cfg = { systems: [] };
  const seen = new Set();
  for (let i = 0; i < 50; i++) { const id = newSystemId(cfg); assert.match(id, /^x[a-z0-9]{1,40}$/); cfg.systems.push({ id }); assert.ok(!seen.has(id)); seen.add(id); }
});

const rooms = [{ id: "a", area_id: "ar1", name: "A" }, { id: "b", area_id: "ar2", name: "B" }, { id: "c", area_id: null, name: "C" }];
const app = (space) => ({ t: (k) => k, _space: space, _floors: { floors: [{ id: "f0", name: "Ground" }, { id: "f1", name: "First" }], areas: { ar1: "f0", ar2: "f1" } } });

test("space selection: whole home, a floor, a floor-less room set, or one room", () => {
  assert.equal(onFloor(app(""), rooms).length, 3);
  assert.deepEqual(onFloor(app("f:f1"), rooms).map((r) => r.id), ["b"]);
  assert.deepEqual(onFloor(app("f:none"), rooms).map((r) => r.id), ["c"]);
  assert.deepEqual(onFloor(app("r:a"), rooms).map((r) => r.id), ["a"]);
  const ents = [{ eid: "x", pref: { room: "a" } }, { eid: "y", pref: { room: "b" } }, { eid: "z", pref: {} }];
  assert.deepEqual(spaceFilter(app("r:b"), rooms, ents).map((e) => e.eid), ["y"]);
  assert.equal(spaceFilter(app(""), rooms, ents).length, 3);
});

test("the drop-down lists floors and rooms, marks the choice, and a room page uses the switcher action", () => {
  const html = spaceSelectHTML(app("r:b"), rooms);
  assert.ok(html.includes('data-act="sp-set"') && html.includes('value="r:b" selected') && html.includes('value="f:f0"'));
  assert.ok(spaceSelectHTML(app(""), rooms, { current: "a" }).includes('data-act="sp-room"'));
  assert.equal(spaceSelectHTML({ ...app(""), _floors: { floors: [], areas: {} } }, [rooms[0]]), "");
});

test("system and space strings exist in he, en and ru", () => {
  const keys = Object.keys(SCENARIO_STRINGS.he).filter((k) => /^(sys_|sp_|sc_auto|nav_systems|nav_spaces)/.test(k));
  assert.ok(keys.length >= 30);
  for (const lang of ["en", "ru"]) for (const k of keys) assert.ok(SCENARIO_STRINGS[lang][k], `${lang}:${k}`);
});
