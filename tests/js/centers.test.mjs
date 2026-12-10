// Camera center and energy center (0.26.0): what the energy screen reads, how it sorts and what it refuses to add up.
import test from "node:test";
import assert from "node:assert/strict";
import { energyData, fmtWatts, energyCenterHTML, hasEnergy } from "../../custom_components/infinitix/frontend/js/centers.js";
import { SCENARIO_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_scenarios.js";

const ent = (id, dc, unit, extra = {}) => ({ entity_id: id, name: id, domain: id.split(".")[0], device_class: dc, unit, disabled: false, default_hidden: false, area_id: null, ...extra });
const st = (state, dc, unit, name) => ({ state, attributes: { device_class: dc, unit_of_measurement: unit, friendly_name: name } });
const app = (entities, states) => ({ t: (k) => k, _inv: { entities }, _cfg: { rooms: [{ area_id: "living", name: "Living" }] }, _hass: { states, panels: {} } });

test("energy data is sorted, converted and filtered", () => {
  const a = app([ent("sensor.a", "power", "W"), ent("sensor.b", "power", "kW"), ent("sensor.hid", "power", "W", { default_hidden: true }), ent("sensor.off", "power", "W", { disabled: true }),
    ent("sensor.e", "energy", "Wh"), ent("sensor.low", "battery", "%", { area_id: "living" }), ent("sensor.hi", "battery", "%"), ent("sensor.t", "temperature", "°C"), ent("light.x", "power", "W")],
  { "sensor.a": st("500", "power", "W", "A"), "sensor.b": st("1.2", "power", "kW", "B"), "sensor.e": st("2500", "energy", "Wh", "E"), "sensor.low": st("12", "battery", "%", "Low"), "sensor.hi": st("90", "battery", "%", "Hi") });
  const d = energyData(a);
  assert.deepEqual(d.power.map((p) => p.eid), ["sensor.b", "sensor.a"]);          // 1200 W before 500 W, hidden/disabled/other domains out
  assert.equal(d.energy[0].kwh, 2.5);
  assert.deepEqual(d.battery.map((b) => b.eid), ["sensor.low", "sensor.hi"]);     // lowest first
  assert.equal(d.battery[0].area, "Living");
  assert.ok(hasEnergy(a));
});

test("unavailable values do not break it and no total is ever shown", () => {
  const a = app([ent("sensor.a", "power", "W"), ent("sensor.b", "power", "W")], { "sensor.a": st("unavailable", "power", "W", "A"), "sensor.b": st("300", "power", "W", "B") });
  const html = energyCenterHTML(a);
  assert.ok(html.includes("300 W") && html.includes("unavailable"));
  assert.ok(!/total/i.test(html.replace(/en_power_note/g, "")));
  assert.equal(fmtWatts(1500), "1.5 kW");
  assert.equal(fmtWatts(999.4), "999 W");
  assert.equal(fmtWatts(12000), "12 kW");
});

test("empty state explains what is needed", () => {
  assert.ok(energyCenterHTML(app([], {})).includes("en_none"));
});

test("camera and energy strings exist in he, en and ru", () => {
  const keys = Object.keys(SCENARIO_STRINGS.he).filter((k) => /^(cc_|en_)/.test(k));
  assert.ok(keys.length >= 12);
  for (const lang of ["en", "ru"]) for (const k of keys) assert.ok(SCENARIO_STRINGS[lang][k], `${lang}:${k}`);
});
