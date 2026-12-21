import test from "node:test";
import assert from "node:assert/strict";
import { currentAlerts } from "../../custom_components/infinitix/frontend/js/bell.js";
import { SCENARIO_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_scenarios.js";

const cfg = { entities: { "alarm_control_panel.a": { order: 1 }, "lock.l": { order: 2, name: "דלת" }, "binary_sensor.d": { order: 3 }, "light.x": { order: 4 }, "light.gone": { order: 5 }, "switch.ok": { order: 6 } }, rooms: [], _personal: {} };
const NOW = Date.parse("2026-12-21T10:00:00Z");
const hass = { states: {
  "alarm_control_panel.a": { state: "triggered", attributes: {} }, "lock.l": { state: "jammed", attributes: {} },
  "binary_sensor.d": { state: "on", attributes: { device_class: "door", friendly_name: "כניסה" } },
  "light.x": { state: "unavailable", last_changed: "2026-12-21T09:00:00Z", attributes: {} },
  "switch.ok": { state: "on", attributes: {} } } };

test("bell: alarm, jam, open door and a device that stayed offline become alerts", () => {
  const a = currentAlerts(hass, cfg, NOW, 60000);
  assert.deepEqual(a.map((x) => x.key).sort(), ["alarm:alarm_control_panel.a", "door:binary_sensor.d", "jam:lock.l", "off:light.gone", "off:light.x"]);
});
test("bell: a device that just went offline, or is unknown right after start, is not reported yet", () => {
  const h = { states: { ...hass.states, "light.x": { state: "unavailable", last_changed: "2026-12-21T09:59:30Z", attributes: {} } } };
  assert.deepEqual(currentAlerts(h, cfg, NOW, 5000).filter((x) => x.kind === "off"), []);
});
test("bell: every language has the texts", () => {
  for (const l of ["he", "en", "ru"]) for (const k of ["bl_title", "bl_empty", "bl_clear", "bl_label", "bl_label_new", "bl_alarm", "bl_jam", "bl_door", "bl_off"]) assert.ok(SCENARIO_STRINGS[l][k], `${l}.${k}`);
});
