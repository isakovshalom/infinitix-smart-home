import test from "node:test";
import assert from "node:assert/strict";
import { suitability, entityStatus, overallStatus, habitProgress, HABIT_DAYS } from "../../custom_components/infinitix/frontend/js/energyhealth.js";

test("energy sensors need device_class, state_class and unit", () => {
  assert.deepEqual(suitability("energy", { device_class: "energy", state_class: "total_increasing", unit_of_measurement: "kWh" }), []);
  assert.deepEqual(suitability("energy", { device_class: "energy", state_class: "measurement", unit_of_measurement: "kWh" }), ["state_class"]);
  assert.deepEqual(suitability("energy", { unit_of_measurement: "kW" }), ["device_class", "state_class", "unit"]);
  assert.deepEqual(suitability("power", { device_class: "power", state_class: "measurement", unit_of_measurement: "W" }), []);
  assert.deepEqual(suitability("light", {}), []);
});

test("entity statuses", () => {
  const ok = { exists: true, state: "on", kind: "light", attrs: {}, hasHistory: true };
  assert.equal(entityStatus(ok).code, "ok");
  assert.equal(entityStatus({ ...ok, exists: false }).code, "missing");
  assert.equal(entityStatus({ ...ok, state: "unavailable" }).code, "unavailable");
  assert.equal(entityStatus({ ...ok, hasHistory: false, othersHaveHistory: true }).code, "excluded");
  assert.equal(entityStatus({ ...ok, hasHistory: false, othersHaveHistory: false }).code, "no_history");
  const e = entityStatus({ exists: true, state: "5", kind: "energy", attrs: { device_class: "energy" }, hasHistory: true });
  assert.equal(e.code, "unsuitable"); assert.deepEqual(e.problems, ["state_class", "unit"]);
});

test("overall status", () => {
  assert.equal(overallStatus({ recorderOn: false, anyHistory: true, days: 50 }), "inactive");
  assert.equal(overallStatus({ recorderOn: true, anyHistory: false, days: 0 }), "no_data");
  assert.equal(overallStatus({ recorderOn: true, anyHistory: true, days: 0.3 }), "insufficient");
  assert.equal(overallStatus({ recorderOn: true, anyHistory: true, days: 3 }), "ok");
});

test("no habit is suggested before the minimum number of days", () => {
  assert.equal(HABIT_DAYS, 10);
  assert.deepEqual(habitProgress(6.4), { days: 6, of: 10, ready: false });
  assert.equal(habitProgress(9.99).ready, false);
  assert.equal(habitProgress(10).ready, true);
  assert.equal(habitProgress(undefined).days, 0);
});
