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
