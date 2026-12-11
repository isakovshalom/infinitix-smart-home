import { test } from "node:test";
import assert from "node:assert/strict";
import { STAGES, TOTAL_STEPS, stageOfStep, stagesDone, DRAFT_VERSION } from "../../custom_components/infinitix/frontend/js/wizard_stages.js";
import { applyTemplate, cleanFloors, newProp } from "../../custom_components/infinitix/frontend/js/wizard_property.js";

test("stages cover every wizard step once, in order", () => {
  assert.deepEqual(STAGES.flat(), [...Array(TOTAL_STEPS).keys()]);
  assert.equal(STAGES.length, 7);
  assert.equal(stageOfStep(0), 0); assert.equal(stageOfStep(2), 0); assert.equal(stageOfStep(3), 1); assert.equal(stageOfStep(11), 6);
});

test("stages done: completed wizard = 7; old drafts = 0; current draft = stage index", () => {
  assert.equal(stagesDone({ completed: true }), 7);
  assert.equal(stagesDone({ completed: false, step: 6, draft: {} }), 0);
  assert.equal(stagesDone({ completed: false, step: 6, draft: { v: DRAFT_VERSION } }), 3);
  assert.equal(stagesDone(null), 0);
});

test("templates fill floors; cleanFloors trims, drops empties and duplicates", () => {
  const t = (k) => k, p = newProp();
  applyTemplate(t, p, "villa");
  assert.equal(p.floors.length, 2);
  assert.deepEqual(p.floors[1].rooms[0].zones, ["pr2_n_closet"]);
  const c = cleanFloors([{ name: " A ", rooms: [{ name: "x", zones: ["z", " z ", ""] }, { name: "X", zones: [] }, { name: "", zones: [] }] }, { name: "", rooms: [] }]);
  assert.equal(c.length, 1); assert.equal(c[0].name, "A"); assert.equal(c[0].rooms.length, 1); assert.deepEqual(c[0].rooms[0].zones, ["z"]);
});
