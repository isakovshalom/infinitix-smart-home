// User-level automatic scenarios (0.27.2): proposals come from the devices this user sees, never touch locks / garage doors, and skip what exists.
import test from "node:test";
import assert from "node:assert/strict";
import { personalProposals } from "../../custom_components/infinitix/frontend/js/autome.js";
import { SCENARIO_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_scenarios.js";

const st = (state, attrs = {}) => ({ state, attributes: attrs });
const mk = (extra = {}) => ({
  t: (k, v) => (v?.room ? `${k}:${v.room}` : k),
  _cfg: { rooms: [{ id: "r1", name: "Kitchen", visible: true, order: 1 }], entities: {
    "light.a": { room: "r1", card: "light", order: 1 }, "light.b": { room: "r1", card: "light", order: 2 }, "cover.s": { room: "r1", card: "cover", order: 3 },
    "cover.g": { room: "r1", card: "cover", order: 4 }, "lock.front": { room: "r1", card: "lock", order: 5 }, "light.gone": { room: "r1", card: "light", order: 6, hidden: true } } },
  _hass: { states: { "light.a": st("on"), "light.b": st("off"), "cover.s": st("open", { device_class: "shutter" }), "cover.g": st("closed", { device_class: "garage" }), "lock.front": st("locked") } },
  ...extra,
});

test("proposals fit the visible devices and never include locks or garage doors", () => {
  const out = personalProposals(mk());
  const keys = out.map((p) => p.key);
  assert.ok(keys.includes("lights_off") && keys.includes("lights_on") && keys.includes("covers_open") && keys.includes("covers_close"));
  const all = out.flatMap((p) => p.scenario.actions.map((a) => a.entity_id));
  assert.ok(!all.includes("lock.front") && !all.includes("cover.g") && !all.includes("light.gone"));
  assert.deepEqual(out.find((p) => p.key === "lights_off").scenario.actions.map((a) => a.entity_id), ["light.a", "light.b"]);
  for (const p of out) assert.match(p.scenario.id, /^s[A-Za-z0-9_-]{1,40}$/);
});

test("already added scenarios are skipped, and the personal limit holds", () => {
  const out = personalProposals(mk(), [{ id: "sauto_lights_off", name: "x" }, { id: "s1", name: "pa_covers_open" }]);
  assert.ok(!out.some((p) => p.key === "lights_off" || p.key === "covers_open"));
  assert.equal(personalProposals(mk(), Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, name: `n${i}` }))).length, 0);
});

test("every new string exists in all three languages", () => {
  const keys = ["pa_btn", "pa_title", "pa_note", "pa_add", "sc_auto_home", "um_add", "um_lv_guest", "um_lv_member", "um_lv_trusted", "um_lv_admin", "um_lv_admin_d", "um_del_q", "um_pw_note", "um_pw_short"];
  for (const lang of ["he", "en", "ru"]) for (const k of keys) assert.ok(SCENARIO_STRINGS[lang]?.[k], `${lang}.${k}`);
});
