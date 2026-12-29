import test from "node:test";
import assert from "node:assert/strict";
import { camState, camerasAct, renderCameras } from "../../custom_components/infinitix/frontend/js/cameras.js";

const mk = (extra = {}) => {
  const went = [];
  const title = { scrollIntoView: () => went.push("scroll"), focus: () => went.push("focus") };
  const app = { t: (k) => k, _cfg: { rooms: [], entities: {} }, _app: { querySelector: (s) => (s === "#cam-form" ? title : null) }, render: () => went.push("render"), toast() {}, callWS: async () => ({}), ...extra };
  Object.assign(camState(app), { brands: [{ id: "uniview", name: "Uniview", methods: ["onvif", "rtsp"], port: 80, fields: { onvif: ["host", "port"] } }], searched: true,
    devices: [{ name: "A", host: "10.0.0.5", port: 80 }, { name: "B", host: "10.0.0.5", port: 8080 }] });
  return { app, went };
};
const row = (i) => ({ closest: () => ({ dataset: { dev: String(i) } }) });

test("choosing a found camera fills the form, goes to it and marks that camera only", async () => {
  const { app, went } = mk();
  await camerasAct(app, "c-pick", row(1));
  assert.deepEqual(went, ["render", "scroll", "focus"]);
  assert.equal(camState(app).form.port, 8080);
  const html = renderCameras(app);
  assert.equal(html.match(/cam_picked/g).length, 1); assert.match(html, /cam_add_picked/); assert.match(html, /id="cam-form"/);
});
test("manual and brand also go to the form; cancel clears the mark", async () => {
  const { app, went } = mk();
  await camerasAct(app, "c-manual", {}); await camerasAct(app, "c-brand", { dataset: { brand: "uniview" } });
  assert.equal(went.filter((w) => w === "scroll").length, 2);
  await camerasAct(app, "c-pick", row(0)); await camerasAct(app, "c-cancel", {});
  assert.doesNotMatch(renderCameras(app), /cam_picked/);
});
test("a failed search shows its reason even when no form is open", async () => {
  const { app } = mk({ callWS: async () => { throw Object.assign(new Error("boom"), { code: "discovery_failed" }); } });
  await camerasAct(app, "c-discover", {});
  assert.match(renderCameras(app), /role="alert"/);
});
