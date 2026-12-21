import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../../custom_components/infinitix/frontend/js/climatelogic.js";
import { CLIMATE_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_climate.js";
import { makeT } from "../../custom_components/infinitix/frontend/js/i18n.js";
import { climateBody } from "../../custom_components/infinitix/frontend/js/climatecard.js";

const st = (state, attributes = {}) => ({ entity_id: "climate.x", state, attributes: { hvac_modes: ["off", "cool", "heat", "dry", "fan_only", "auto"], min_temp: 16, max_temp: 30, temperature: 24, current_temperature: 22, ...attributes } });

test("model maps HA state", () => {
  const m = L.acModel(st("cool", { hvac_action: "cooling" }), "°C");
  assert.equal(m.on, true); assert.equal(m.fam, "cool"); assert.equal(m.tgt, 24); assert.equal(m.cur, 22); assert.equal(m.step, 0.5);
  assert.deepEqual(m.modes, ["cool", "heat", "dry", "fan_only", "auto"]); assert.equal(m.canOff, true);
});
test("off, unavailable and unknown states", () => {
  assert.equal(L.acModel(st("off"), "°C").on, false);
  assert.equal(L.acModel(st("off"), "°C").anim, "off");
  for (const s of ["unavailable", "unknown"]) { const m = L.acModel(st(s), "°C"); assert.equal(m.unavailable, true); assert.equal(L.statusKey(m), "ac_st_unavailable"); }
  assert.equal(L.acModel(null, "°C").unavailable, true);
});
test("Fahrenheit defaults", () => {
  const m = L.acModel({ state: "cool", attributes: { hvac_modes: ["cool"], temperature: 72 } }, "°F");
  assert.equal(m.min, 60); assert.equal(m.max, 86); assert.equal(m.step, 1);
});
test("range-only entity has no single target", () => {
  const m = L.acModel(st("heat_cool", { temperature: null, target_temp_low: 20, target_temp_high: 25 }), "°C");
  assert.equal(m.range, true); assert.equal(m.tgt, null);
});
test("family and animation follow the real action", () => {
  assert.equal(L.animFamily("auto", "heating"), "heat");
  assert.equal(L.animFamily("heat", "idle"), "heat");
  assert.equal(L.animFamily("cool", "drying"), "dry");
  assert.equal(L.family("fan_only"), "fan");
  assert.equal(L.family("dry"), "dry");
  assert.equal(L.family("auto", ""), "auto");
});
test("status keys", () => {
  assert.equal(L.statusKey(L.acModel(st("cool", { hvac_action: "idle" }), "°C")), "ac_st_idle");
  assert.equal(L.statusKey(L.acModel(st("heat"), "°C")), "ac_st_heat");
  assert.equal(L.statusKey(L.acModel(st("off"), "°C")), "ac_st_off");
});
test("snap, step and range", () => {
  assert.equal(L.snap(23.3, 16, 30, 0.5), 23.5);
  assert.equal(L.snap(99, 16, 30, 0.5), 30);
  assert.equal(L.snap(1, 16, 30, 1), 16);
  const m = L.acModel(st("cool"), "°C");
  assert.equal(L.stepTarget(m, null, 1), 24.5);
  assert.equal(L.stepTarget(m, 30, 1), 30);
  assert.equal(L.stepTarget(m, 24.5, -1), 24);
  assert.equal(L.stepTarget({ ...m, tgt: null }, null, 1), null);
});
test("fan mapping", () => {
  assert.equal(L.fanKey("medium"), "ac_fan_medium"); assert.equal(L.fanKey("Mid"), "ac_fan_medium");
  assert.equal(L.fanKey("Strong Wind"), null);
  assert.equal(L.fanBars(["auto", "low", "medium", "high"], "low"), 1);
  assert.equal(L.fanBars(["auto", "low", "medium", "high"], "high"), 5);
  assert.equal(L.fanBars(["auto", "low"], "auto"), 0);
});
test("dial geometry round trip", () => {
  const g = L.GEO.dark || Object.values(L.GEO)[0];
  for (const f of [0.1, 0.5, 0.9]) {
    const [x, y] = L.knobAt(g, f);
    assert.ok(Math.abs(L.fracFromPoint(g, x, y) - f) < 0.02, `f=${f}`);
  }
  assert.equal(L.fracOf(40, 16, 30), 1); assert.equal(L.fracOf(16, 16, 16), 0);
  assert.equal(L.valueOf(0.5, 16, 30, 1), 23);
});
test("turn-on mode choice", () => {
  assert.equal(L.modeForTurnOn(["off", "cool", "heat"], "heat"), "heat");
  assert.equal(L.modeForTurnOn(["off", "heat", "auto"], null), "auto");
  assert.equal(L.modeForTurnOn(["off"], null), null);
});
test("debounce sends only the last value", () => {
  const q = []; const timers = { setTimeout: (f) => { q.push(f); return q.length; }, clearTimeout: (i) => { if (i) q[i - 1] = null; } };
  const got = []; const d = L.debounce((v) => got.push(v), 350, timers);
  d(1); d(2); d(3); q.forEach((f) => f && f());
  assert.deepEqual(got, [3]);
});
test("i18n parity he/en/ru and ru present in merged strings", () => {
  const he = Object.keys(CLIMATE_STRINGS.he).sort();
  assert.deepEqual(Object.keys(CLIMATE_STRINGS.en).sort(), he);
  assert.deepEqual(Object.keys(CLIMATE_STRINGS.ru).sort(), he);
  for (const l of ["he", "en", "ru"]) { const t = makeT(l); for (const k of he) assert.notEqual(t(k), k, `${l}:${k}`); }
});
test("card markup per state", () => {
  const ctx = { t: makeT("en"), hass: { config: { unit_system: { temperature: "°C" } } } };
  const on = climateBody(ctx, "climate.x", st("cool", { hvac_action: "cooling", fan_mode: "low", fan_modes: ["auto", "low", "high"], swing_modes: ["off", "on"], swing_mode: "off" }), "°C", false);
  assert.match(on.body, /data-anim="cool"/); assert.match(on.body, /data-on="1"/); assert.match(on.body, /ac-compact/); assert.match(on.body, /data-act="ac-mode"/); assert.match(on.body, /data-act="ac-fan"/);
  assert.doesNotMatch(on.body, /data-act="ac-sel"/);
  const open = climateBody(ctx, "climate.x", st("cool", { swing_modes: ["off", "on"], swing_mode: "off" }), "°C", true);
  assert.match(open.body, /data-act="ac-sel"/);
  const off = climateBody(ctx, "climate.x", st("off"), "°C", false);
  assert.match(off.body, /data-on="0"/);
  const un = climateBody(ctx, "climate.x", st("unavailable"), "°C", false);
  assert.match(un.body, /data-act="ac-retry"/);
  const rng = climateBody(ctx, "climate.x", st("heat_cool", { temperature: null, target_temp_low: 20, target_temp_high: 25 }), "°C", false);
  assert.doesNotMatch(rng.body, /NaN|undefined/);
});
