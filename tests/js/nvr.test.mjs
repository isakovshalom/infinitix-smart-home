import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../../custom_components/infinitix/frontend/js/nvrlogic.js";
import { NVR_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_nvr.js";
import { NVR_CSS } from "../../custom_components/infinitix/frontend/js/nvrstyles.js";
import { makeT } from "../../custom_components/infinitix/frontend/js/i18n.js";
import { LivePlayer } from "../../custom_components/infinitix/frontend/js/nvrlive.js";

const t = makeT("he"), cams = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id }));

test("the three languages have the same keys and placeholders", () => {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const l of ["en", "ru"]) for (const k in NVR_STRINGS.he) assert.equal(ph(NVR_STRINGS[l][k] ?? "missing"), ph(NVR_STRINGS.he[k]), `${l}.${k}`);
});
test("a saved order survives cameras that come and go", () => {
  assert.deepEqual(L.ordered(cams, ["c", "gone", "a"]).map((c) => c.id), ["c", "a", "b", "d", "e"]);
  assert.deepEqual(L.ordered(cams).map((c) => c.id), ["a", "b", "c", "d", "e"]);
});
test("dropping a camera on another swaps the two and moves nobody else", () => {
  assert.deepEqual(L.swapped(["a", "b", "c", "d"], "a", "d"), ["d", "b", "c", "a"]);
  assert.deepEqual(L.swapped(["a", "b"], "a", "x"), ["a", "b"]);
});
test("screens of 1, 4, 8 and 16", () => {
  assert.deepEqual(L.LAYOUTS, [1, 4, 8, 16]); assert.equal(L.pages(5, 4), 2); assert.equal(L.pages(0, 4), 1); assert.deepEqual(L.pageOf(cams, 4, 1).map((c) => c.id), ["e"]);
});
test("the light: a name when known, blue, red and green, and one thin line", () => {
  assert.equal(L.lightText(t, { kind: "person", label: "person", name: "Dana" }), "Dana"); assert.equal(L.lightText(t, { kind: "person", label: "person", name: "" }), "אדם");
  assert.equal(L.lightText(t, { kind: "motion", label: "", name: "" }), "תנועה"); assert.equal(L.lightText(t, { kind: "object", label: "garden_gnome", name: "" }), "garden gnome"); assert.equal(L.lightText(t, null), "");
  for (const k of L.KINDS) assert.match(NVR_CSS, new RegExp(`data-kind=${k}\\]`)); assert.match(NVR_CSS, /0 0 0 1\.5px var\(--k/);
});
test("a recording starts five seconds before the event", () => {
  assert.deepEqual(L.clipOf({ camera: "a", start: 100, end: 120 }, 9999), { camera: "a", start: 95, end: 125 });
  assert.equal(L.clipOf({ camera: "a", start: 100, end: null }, 130).end, 130); assert.equal(L.clipOf({ camera: "a", start: 100, end: 99999 }).end, 695);
});
test("an unknown person is called unknown", () => assert.equal(L.title(t, { label: "person", name: "" }), "אדם לא מזוהה"));
test("without MSE the picture stays, nothing throws", async () => {
  const seen = []; const p = new LivePlayer({ pause() {}, removeAttribute() {}, load() {} }, async () => "ws://x", (s) => seen.push(s)); p.start(); p.stop(); assert.deepEqual(seen, ["still"]);
});
