// Smart secretary 0.28.0: the Hebrew request parser and the signals the home itself gives.
import test from "node:test";
import assert from "node:assert/strict";
import { parseRequest } from "../../custom_components/infinitix/frontend/js/secretary_parse.js";
import { homeSignals, recommendations, weatherNow, shabbatTimes } from "../../custom_components/infinitix/frontend/js/secretary_signals.js";

const TODAY = "2026-12-10"; // a Thursday

test("event with tomorrow and a time, and a shopping list, in one request", () => {
  const d = parseRequest("מחר ב-17:00 תור לרופא; קניות: חלב, ביצים", TODAY);
  assert.equal(d.length, 2);
  assert.deepEqual({ ...d[0] }, { type: "item", kind: "doctor", title: "תור לרופא", date: "2026-12-11", time: "17:00", lead: 0 });
  assert.deepEqual(d[1], { type: "shop", names: ["חלב", "ביצים"] });
});

test("reminders, tasks, weekdays and dates", () => {
  const [a, b, c, e] = parseRequest("תזכורת: להתקשר לסבתא מחר 09:30\nמשימה לשלם ארנונה\nביום ראשון חוג שחייה 16:00\nיום הולדת לנועה 25/12", TODAY);
  assert.equal(a.kind, "task"); assert.equal(a.lead, 15); assert.equal(a.date, "2026-12-11"); assert.equal(a.time, "09:30"); assert.equal(a.title, "להתקשר לסבתא");
  assert.equal(b.kind, "task"); assert.equal(b.title, "לשלם ארנונה"); assert.equal(b.date, "");
  assert.equal(c.kind, "sport"); assert.equal(c.date, "2026-12-13"); assert.equal(c.time, "16:00");
  assert.equal(e.kind, "birthday"); assert.equal(e.date, "2026-12-25");
});

test("a past day-month rolls to next year; empty and junk are ignored; the number of drafts is capped", () => {
  assert.equal(parseRequest("אירוע ארוחה 1/3", TODAY)[0].date, "2027-03-01");
  assert.deepEqual(parseRequest("  ;; \n ", TODAY), []);
  assert.equal(parseRequest("33/13 משהו", TODAY)[0].date, "");
  assert.equal(parseRequest(Array.from({ length: 30 }, (_, i) => `משימה ${i}`).join(";"), TODAY).length, 12);
});

const st = (state, attributes = {}) => ({ state, attributes });
const app = (entities, states) => ({ _cfg: { entities }, _hass: { states } });

test("signals only come from real states", () => {
  const a = app({ "sensor.door_battery": {}, "sensor.ok_battery": {}, "camera.yard": {}, "binary_sensor.front": {}, "light.a": {}, "light.hid": { hidden: true }, "cover.s": {} },
    { "sensor.door_battery": st("14", { device_class: "battery", friendly_name: "Door" }), "sensor.ok_battery": st("80", { device_class: "battery" }), "camera.yard": st("unavailable", { friendly_name: "Yard" }),
      "binary_sensor.front": st("on", { device_class: "door", friendly_name: "Front" }), "light.a": st("on"), "light.hid": st("on"), "cover.s": st("open", { device_class: "shutter" }) });
  const s = homeSignals(a);
  assert.deepEqual(s.lowBattery.map((x) => [x.name, x.pct]), [["Door", 14]]);
  assert.deepEqual(s.unavailable.map((x) => x.name), ["Yard"]);
  assert.equal(s.openDoors.length, 1); assert.equal(s.lightsOn, 1); assert.equal(s.coversOpen, 1);
  const r = recommendations(a, s, (k, v) => `${k}:${v?.name ?? v?.pct ?? ""}`);
  assert.deepEqual(r.map((x) => x.key), ["bat:sensor.door_battery", "off:camera.yard", "open:binary_sensor.front"]);
});

test("weather and Shabbat times are shown only when the home has them", () => {
  assert.equal(weatherNow(app({}, {})), null);
  assert.deepEqual(weatherNow(app({}, { "weather.home": st("sunny", { temperature: 21.4, temperature_unit: "°C" }) })), { state: "sunny", temp: 21.4, unit: "°C" });
  assert.equal(shabbatTimes(app({}, {})), null);
  const t = shabbatTimes(app({}, { "sensor.jewish_calendar_upcoming_candle_lighting": st("2026-12-11T15:57:00+02:00") }));
  assert.ok(t.candle instanceof Date && t.havdalah === null);
});
