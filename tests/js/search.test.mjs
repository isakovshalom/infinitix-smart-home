// Smart search (0.24.0): matching rules, floors, and string parity for the new screens.
import test from "node:test";
import assert from "node:assert/strict";
import { norm, matches } from "../../custom_components/infinitix/frontend/js/search.js";
import { onFloor, usedFloors } from "../../custom_components/infinitix/frontend/js/floors.js";
import { SCENARIO_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_scenarios.js";

test("matching ignores case, spaces, niqqud and word order", () => {
  assert.equal(norm("  Kitchen   LIGHT "), "kitchen light");
  assert.ok(matches("תאורת סלון · תאורה ומתגים", "סלון תאורה"));
  assert.ok(matches("Living room · Lights", "LIGHTS living"));
  assert.ok(!matches("Kitchen", "bedroom"));
  assert.ok(!matches("anything", "   "));
});

test("floor selector", () => {
  const rooms = [{ id: "a", area_id: "x" }, { id: "b", area_id: "y" }, { id: "c", area_id: null }];
  const app = { _space: "", _floors: { floors: [{ id: "f1", name: "1" }, { id: "f0", name: "0" }], areas: { x: "f1", y: "f0" } } };
  assert.equal(onFloor(app, rooms).length, 3);
  app._space = "f:f1"; assert.deepEqual(onFloor(app, rooms).map((r) => r.id), ["a"]);
  app._space = "f:none"; assert.deepEqual(onFloor(app, rooms).map((r) => r.id), ["c"]);
  assert.deepEqual(usedFloors(app, rooms).map((f) => f.id), ["f1", "f0"]);
  assert.deepEqual(usedFloors({ _floors: { floors: [], areas: {} } }, rooms), []);
});

test("secretary, search and floor strings exist in he, en and ru", () => {
  const keys = Object.keys(SCENARIO_STRINGS.he).filter((k) => /^(sec|ss_|fl_)/.test(k));
  assert.ok(keys.length > 100);
  for (const lang of ["en", "ru"]) for (const k of keys) assert.ok(SCENARIO_STRINGS[lang][k], `${lang}:${k}`);
});
