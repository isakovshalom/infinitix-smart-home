// Home status band (0.23.0): the verdict follows the live states, and every chip text exists in all three languages.
import test from "node:test";
import assert from "node:assert/strict";
import { SCENARIO_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_scenarios.js";

test("status and room-tile strings exist in he, en and ru", () => {
  const keys = Object.keys(SCENARIO_STRINGS.he).filter((k) => k.startsWith("st_") || k.startsWith("rt_"));
  assert.ok(keys.length >= 25);
  for (const lang of ["en", "ru"]) for (const k of keys) assert.ok(SCENARIO_STRINGS[lang][k], `${lang}:${k}`);
  for (const k of ["st_ok", "st_notice", "st_alert"]) assert.ok(SCENARIO_STRINGS.he[k]);
});

import { homeStatus } from "../../custom_components/infinitix/frontend/js/status.js";

test("homeStatus lists which devices are unavailable and why", () => {
  const cfg = { entities: { "light.a": { order: 1, name: "אור סלון", room: "r1" }, "switch.b": { order: 2 }, "sensor.gone": { order: 3 }, "light.ok": { order: 4 } }, rooms: [], _personal: {} };
  const app = { _hass: { states: { "light.a": { state: "unavailable", attributes: {} }, "switch.b": { state: "unavailable", attributes: { friendly_name: "מתג B" } }, "light.ok": { state: "on", attributes: {} } } } };
  const s = homeStatus(app, cfg);
  assert.equal(s.unavailable, 3);
  assert.deepEqual(s.offline.map((d) => [d.label, d.missing]), [["אור סלון", false], ["מתג B", false], ["sensor.gone", true]]);
});
