import test from "node:test";
import assert from "node:assert/strict";
import { weeklyHTML } from "../../custom_components/infinitix/frontend/js/weekly.js";

const t = (k) => ({ wx_title: "תחזית שבועית", wx_today: "היום", wx_humidity: "לחות", wx_wind: "רוח", wx_pressure: "לחץ", wx_rain: "גשם", forecast_none: "אין תחזית", forecast_loading: "טוען" }[k] ?? k);
const day = (n, hi, lo, cond, rain) => ({ datetime: new Date(Date.now() + n * 86400e3).toISOString(), temperature: hi, templow: lo, condition: cond, precipitation_probability: rain });
const mk = (fc) => ({ t, lang: "he", _fc: fc, _hass: { states: { "weather.home": { state: "sunny", attributes: { temperature: 19.4, temperature_unit: "°C", humidity: 61, wind_speed: 12.2, wind_speed_unit: "km/h" } } } } });

test("renders current conditions and a row per forecast day, today first", () => {
  const html = weeklyHTML(mk({ entity: "weather.home", supported: { daily: true, hourly: false }, daily: [day(0, 21, 12, "sunny", 0), day(1, 17, 9, "rainy", 70), day(2, 15, 8, "cloudy", null)] }));
  assert.equal((html.match(/<li class="wx-day/g) || []).length, 3);
  assert.match(html, /היום/); assert.match(html, /19°C/); assert.match(html, /70%/); assert.match(html, /61%/);
});

test("says so when the entity has no daily forecast or it is still loading", () => {
  assert.match(weeklyHTML(mk({ entity: "weather.home", supported: { daily: false, hourly: true }, daily: null })), /אין תחזית/);
  assert.match(weeklyHTML(mk({ entity: "weather.home", supported: { daily: true, hourly: false }, daily: null })), /טוען/);
});

test("does not crash without a weather entity", () => {
  assert.match(weeklyHTML({ t, lang: "he", _fc: null, _hass: { states: {} } }), /אין תחזית/);
});

test("never puts forecast text into markup unescaped", () => {
  const html = weeklyHTML(mk({ entity: "weather.home", supported: { daily: true, hourly: false }, daily: [day(0, 20, 10, "<img src=x onerror=alert(1)>", 10)] }));
  assert.ok(!html.includes("<img src=x"));
});
