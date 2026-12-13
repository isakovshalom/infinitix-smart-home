// Groups and toggle in scenarios (0.42.0): the pure parts of the screens.
import test from "node:test";
import assert from "node:assert/strict";
import { liveCounts, groupsHTML } from "../../custom_components/infinitix/frontend/js/groups.js";
import { splitForSave } from "../../custom_components/infinitix/frontend/js/scenarios.js";

const app = (states, data) => ({
  _hass: { states: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, { state: v, attributes: {} }])) },
  _cfg: {}, _view: { name: "home" }, _invMap: new Map(), _grp: { loaded: true, data },
  t: (k, p) => (p ? `${k}:${JSON.stringify(p)}` : k), render() {},
});
const G = { id: "g-1", name: "Hall", icon: "", members: ["light.a", "light.b", "switch.c", "light.gone"] };

test("live counts: on, unavailable and missing members are told apart", () => {
  const c = liveCounts(app({ "light.a": "on", "light.b": "off", "switch.c": "unavailable" }, null), G);
  assert.deepEqual(c, { on: 1, unavailable: 1, missing: 1, total: 4, available: 2 });
});

test("the home screen shows groups only while the feature is on", () => {
  const states = { "light.a": "on", "light.b": "off", "switch.c": "on", "light.gone": "on" };
  assert.equal(groupsHTML(app(states, { enabled: false, groups: [G] })), "");
  assert.equal(groupsHTML(app(states, { enabled: true, groups: [] })), "");
  const html = groupsHTML(app(states, { enabled: true, groups: [G] }));
  assert.match(html, /grp_on_of:\{&quot;on&quot;:3,&quot;total&quot;:4\}/);        // "3 of 4 on" before the press
  assert.match(html, /grp_press_off/);                          // and what the press will do
  assert.match(html, /data-action="on"/); assert.match(html, /data-action="off"/); assert.match(html, /data-action="toggle"/);
});

test("nothing available: the tile says so and promises no action", () => {
  const html = groupsHTML(app({ "light.a": "unavailable", "light.b": "unavailable", "switch.c": "unavailable", "light.gone": "unavailable" }, { enabled: true, groups: [G] }));
  assert.match(html, /grp_none_available/); assert.doesNotMatch(html, /grp_press_/);
});

test("saving splits ordinary and extended scenarios; moves are explicit", () => {
  let n = 0;
  const id = (p) => `${p}_n${++n}`;
  const old = { id: "sc_1", behavior: "run", actions: [{ entity_id: "light.a", op: "off" }] };
  const gains = { id: "sc_2", behavior: "run", actions: [{ entity_id: "light.a", op: "toggle" }] };
  const keeps = { id: "x-abc", behavior: "run", actions: [{ group_id: "g-1", op: "on" }] };
  const loses = { id: "x-old", behavior: "run", actions: [{ entity_id: "light.a", op: "on" }] };
  const alert = { id: "sc_9", behavior: "notify", actions: [] };
  const r = splitForSave([old, gains, keeps, loses, alert], id);
  assert.deepEqual(r.plain.map((x) => x.id), ["sc_1", "sc_n2", "sc_9"]);   // an extended scenario that lost its toggle gets a new ordinary id
  assert.deepEqual(r.extra.map((x) => x.id), ["x-n1", "x-abc"]);          // an ordinary one that gained toggle moves under a new x- id
  assert.deepEqual(r.replaces, ["sc_2"]);                                   // and the original is named for removal
});
