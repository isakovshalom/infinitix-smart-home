import test from "node:test";
import assert from "node:assert/strict";
import { lightRows, picFilterAct } from "../../custom_components/infinitix/frontend/js/templates.js";
import { makeT } from "../../custom_components/infinitix/frontend/js/i18n.js";

const mk = (f) => ({ t: makeT("he"), _picF: f, _images: {}, _cfg: { rooms: [{ id: "r1", name: "סלון" }, { id: "r2", name: "מטבח" }],
  entities: { "light.a": { card: "light", room: "r1", name: "תאורה א" }, "switch.b": { card: "switch", room: "r2", name: "אי מתג" }, "switch.c": { card: "switch", name: "ללא חלל" }, "sensor.x": { card: "sensor", room: "r1" } } }, _hass: { states: {} } });
test("rooms become chips with counts; rows carry room and picture status", () => {
  const h = lightRows(mk());
  assert.equal((h.match(/data-pic-room=/g) || []).length, 4);   // all + r1 + r2 + unassigned
  assert.equal((h.match(/class="pic-row"/g) || []).length, 3);
  assert.doesNotMatch(h, /sensor\.x/);
  assert.match(h, /3/);
});
test("initial state hides rows that do not match and keeps the count", () => {
  const h = lightRows(mk({ room: "r2", st: "", q: "" }));
  assert.equal((h.match(/class="pic-row" hidden/g) || []).length, 2);
  assert.match(h, /1/);
  assert.match(lightRows(mk({ room: "", st: "", q: "xyz" })), /data-pic-empty >/);
});
test("a room click updates the filter state", () => {
  const app = mk(), box = { querySelectorAll: () => [], querySelector: () => null };
  const el = { dataset: { picRoom: "r1" }, closest: () => box };
  picFilterAct(app, "pic-room", el);
  assert.equal(app._picF.room, "r1");
  picFilterAct(app, "pic-q", { value: "אי", closest: () => box });
  assert.equal(app._picF.q, "אי");
});
