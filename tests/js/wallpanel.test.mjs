import test from "node:test";
import assert from "node:assert/strict";
import { wallPanelHTML, wallPanelAct } from "../../custom_components/infinitix/frontend/js/wallpanel.js";

const S = { enabled: true, mqtt: true, running: true, listed: 3, choices: [{ entity_id: "cover.a", name: "<b>A</b>", chosen: true }, { entity_id: "cover.b", name: "B", chosen: false }], blocked: ["Gate"] };
const mk = (wp) => {
  const calls = [];
  return { calls, app: { _wp: wp, t: (k, v) => (v ? `${k} ${JSON.stringify(v)}` : k), callWS: async (m) => { calls.push(m); return S; }, render() {}, toast() {} } };
};

test("off shows only the switch, unchecked", () => {
  const html = wallPanelHTML(mk({ ...S, enabled: false, running: false }).app);
  assert.match(html, /data-wp-state="wp_off"/);
  assert.doesNotMatch(html, /s-wp-toggle" checked/); assert.doesNotMatch(html, /s-wp-cover/);
});
test("on lists the covers without a type and names what is blocked, escaped", () => {
  const html = wallPanelHTML(mk(S).app);
  assert.match(html, /s-wp-toggle" checked/); assert.match(html, /data-e="cover\.a" checked/); assert.doesNotMatch(html, /data-e="cover\.b" checked/);
  assert.match(html, /data-wp-blocked/); assert.doesNotMatch(html, /<b>A/);
});
test("missing MQTT and a broker that does not answer yet are told apart", () => {
  assert.match(wallPanelHTML(mk({ ...S, mqtt: false, running: false }).app), /data-wp-state="wp_no_mqtt"/);
  assert.match(wallPanelHTML(mk({ ...S, running: false }).app), /data-wp-state="wp_wait"/);
});
test("the switch and the marks send the right commands", async () => {
  const { app, calls } = mk(S);
  await wallPanelAct(app, "s-wp-toggle", { checked: false });
  await wallPanelAct(app, "s-wp-cover", { checked: true, dataset: { e: "cover.b" } });
  await wallPanelAct(app, "s-wp-cover", { checked: false, dataset: { e: "cover.a" } });
  assert.deepEqual(calls, [{ type: "infinitix/wall_panel/set", enabled: false }, { type: "infinitix/wall_panel/set", covers: ["cover.a", "cover.b"] }, { type: "infinitix/wall_panel/set", covers: [] }]);
});
