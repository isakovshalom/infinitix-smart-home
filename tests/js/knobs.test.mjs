import test from "node:test";
import assert from "node:assert/strict";
import { knobsHTML, knobsAct } from "../../custom_components/infinitix/frontend/js/knobs.js";

const S = { enabled: true, waiting: null, knobs: [{ id: "a0b1c2d3e4f5", name: "<b>x</b>", items: 3, online: true, version: "0.3.0" }] };
const mk = (kn, fail) => {
  const calls = [], toasts = [];
  return { calls, toasts, app: { _kn: kn, _knTimer: 1, t: (k) => k, callWS: async (m) => { calls.push(m); if (fail) throw fail; return S; }, render() {}, toast: (m) => toasts.push(m) } };
};
test("off shows the switch and still lists the knobs", () => {
  const h = knobsHTML(mk({ ...S, enabled: false, waiting: { code: "123456" } }).app);
  assert.doesNotMatch(h, /s-kn-toggle" checked/); assert.doesNotMatch(h, /data-kn-ask/); assert.match(h, /s-kn-ask/);
});
test("names are escaped and a request shows its digits", () => {
  const h = knobsHTML(mk({ ...S, waiting: { code: "349572", known: false } }).app);
  assert.doesNotMatch(h, /<b>x/); assert.match(h, /349 572/); assert.match(h, /data-act="s-kn-approve" data-code="349572"/); assert.match(h, /kn_new/);
  assert.doesNotMatch(knobsHTML(mk({ ...S, waiting: { code: "" } }).app), /data-kn-ask/);
});
test("removing asks first", async () => {
  const { app, calls } = mk(S);
  assert.doesNotMatch(knobsHTML(app), /s-kn-forget/);
  await knobsAct(app, "s-kn-ask", { dataset: { id: "a0b1c2d3e4f5" } });
  assert.match(knobsHTML(app), /s-kn-forget/); assert.equal(calls.length, 0);
  await knobsAct(app, "s-kn-forget", { dataset: { id: "a0b1c2d3e4f5" } });
  assert.deepEqual(calls, [{ type: "infinitix/knobs/set", forget: "a0b1c2d3e4f5" }]);
});
test("approve, refuse and a request that is gone", async () => {
  const a = mk(S);
  await knobsAct(a.app, "s-kn-approve", { dataset: { code: "349572" } });
  await knobsAct(a.app, "s-kn-refuse", { dataset: { code: "349572" } });
  assert.deepEqual(a.calls.map((c) => c.approve || c.refuse), ["349572", "349572"]); assert.deepEqual(a.toasts, ["kn_approved", "kn_refused"]);
  const b = mk(S, { code: "gone" });
  await knobsAct(b.app, "s-kn-approve", { dataset: { code: "1" } });
  assert.equal(b.toasts[0], "kn_gone");
});
