// Signature device cards: the level / mode attributes the CSS relies on.  Run:  node --test tests/js/
import test from "node:test";
import assert from "node:assert/strict";
import { cardHTML } from "../../custom_components/infinitix/frontend/js/cards.js";

const ctx = (states, caps = {}) => ({ t: (k) => k, hass: { states, config: {}, hassUrl: (u) => u }, invMap: new Map(Object.entries(caps).map(([k, c]) => [k, { capabilities: c }])), edit: false });
const card = (eid, type, st, caps = []) => cardHTML(ctx({ [eid]: st }, { [eid]: caps }), eid, { card: type, size: "m" });
const attr = (html, a) => html.match(new RegExp(`${a}="([^"]*)"`))?.[1];

test("light level follows brightness, off is 0", () => {
  assert.equal(attr(card("light.a", "light", { state: "on", attributes: { brightness: 128 } }, ["brightness"]), "style"), "--lvl:50");
  assert.equal(attr(card("light.a", "light", { state: "off", attributes: {} }), "style"), "--lvl:0");
  assert.equal(attr(card("light.a", "light", { state: "on", attributes: {} }), "style"), "--lvl:100");
});
test("cover level is the position (open without position = 100)", () => {
  assert.equal(attr(card("cover.a", "cover", { state: "open", attributes: { current_position: 30 } }, ["position"]), "style"), "--lvl:30");
  assert.equal(attr(card("cover.a", "cover", { state: "open", attributes: {} }), "style"), "--lvl:100");
  assert.equal(attr(card("cover.a", "cover", { state: "closed", attributes: {} }), "style"), "--lvl:0");
});
test("climate mode prefers what it is doing, alarm and media carry their state", () => {
  assert.equal(attr(card("climate.a", "climate", { state: "heat_cool", attributes: { hvac_action: "cooling" } }), "data-mode"), "cooling");
  assert.equal(attr(card("climate.a", "climate", { state: "heat", attributes: { hvac_action: "idle" } }), "data-mode"), "heat");
  assert.equal(attr(card("alarm_control_panel.a", "alarm", { state: "triggered", attributes: {} }), "data-mode"), "triggered");
  assert.equal(attr(card("media_player.a", "media_player", { state: "playing", attributes: {} }), "data-mode"), "playing");
});
test("unavailable devices get no glow or mode", () => {
  const h = card("light.a", "light", { state: "unavailable", attributes: { brightness: 255 } });
  assert.equal(attr(h, "style"), "--lvl:0"); assert.equal(attr(h, "data-mode"), "");
});
