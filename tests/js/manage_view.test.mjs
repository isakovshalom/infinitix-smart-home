import test from "node:test";
import assert from "node:assert/strict";
import { filterInventory } from "../../custom_components/infinitix/frontend/js/logic.js";

const inv = { entities: [
  { entity_id: "light.a", name: "A", domain: "light" },
  { entity_id: "light.b", name: "B", domain: "light" },
  { entity_id: "light.c", name: "C", domain: "light", disabled: true },
  { entity_id: "switch.d", name: "D", domain: "switch" },
] };
const cfg = { rooms: [], entities: { "light.a": { hidden: false }, "light.c": { hidden: false }, "switch.d": { hidden: true } } };
const ids = (v) => filterInventory(inv, cfg, { view: v }).map((e) => e.entity_id);

test("active, inactive and all views split the inventory", () => {
  assert.deepEqual(ids("active"), ["light.a"]);                                  // included and usable
  assert.deepEqual(ids("inactive"), ["light.b", "light.c", "switch.d"]);         // not marked, disabled, or switched off
  assert.deepEqual(ids("all"), ["light.a", "light.b", "light.c", "switch.d"]);
  assert.equal(ids("active").length + ids("inactive").length, ids("all").length);
});

test("a marked entity that is unavailable in Home Assistant is inactive; the new view lists new ones", () => {
  const un = new Set(["light.a"]);
  const act = filterInventory(inv, cfg, { view: "active", unavailable: un }).map((e) => e.entity_id);
  const ina = filterInventory(inv, cfg, { view: "inactive", unavailable: un }).map((e) => e.entity_id);
  assert.deepEqual(act, []);
  assert.ok(ina.includes("light.a"));
  assert.deepEqual(filterInventory(inv, cfg, { view: "new" }, new Set(["light.b"])).map((e) => e.entity_id), ["light.b"]);
});

import { stateOf } from "../../custom_components/infinitix/frontend/js/dashmgr.js";
test("dashboard state: never published / published / published with a draft", () => {
  assert.equal(stateOf({ current_version_id: null }, true), "never");
  assert.equal(stateOf({ current_version_id: "v" }, false), "published");
  assert.equal(stateOf({ current_version_id: "v" }, true), "pending");
});
