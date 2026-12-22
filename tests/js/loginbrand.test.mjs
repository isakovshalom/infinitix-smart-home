import test from "node:test";
import assert from "node:assert/strict";
import { loginBrandHTML, loginBrandAct } from "../../custom_components/infinitix/frontend/js/loginbrand.js";

const mk = (admin, status) => {
  const calls = [];
  const app = {
    _hass: { user: { is_admin: admin } }, t: (k) => k, toasts: [], renders: 0,
    callWS: async (m) => { calls.push(m); return { ...status, ...(m.enabled !== undefined ? { enabled: m.enabled } : {}), ...(m.support_url !== undefined ? { support_url: m.support_url } : {}) }; },
    render() { this.renders++; }, toast(x, e) { this.toasts.push([x, e]); }, _app: { querySelector: () => ({ value: " https://example.com " }) },
  };
  return { app, calls };
};
const S = { enabled: true, hook: true, layout_ok: true, support_url: "https://www.infinitix.co.il" };

test("only administrators see the sign-in branding settings, and the status is loaded once", async () => {
  const { app, calls } = mk(false, S);
  assert.equal(loginBrandHTML(app), ""); assert.equal(calls.length, 0);
  const a = mk(true, S);
  assert.equal(loginBrandHTML(a.app), ""); await new Promise((r) => setTimeout(r, 0));
  assert.equal(a.calls.length, 1); assert.equal(a.app.renders, 1);
  const html = loginBrandHTML(a.app);
  assert.match(html, /data-act="lb-toggle" checked/); assert.match(html, /lb_st_on/); assert.match(html, /infinitix\.co\.il/);
  assert.equal(a.calls.length, 1);
});
test("status text says when a restart is needed, when the layout changed, and when it is off", async () => {
  for (const [st, key] of [[{ ...S, hook: false }, "lb_st_restart"], [{ ...S, layout_ok: false }, "lb_st_layout"], [{ ...S, enabled: false }, "lb_st_off"]]) {
    const { app } = mk(true, st); loginBrandHTML(app); await new Promise((r) => setTimeout(r, 0));
    assert.match(loginBrandHTML(app), new RegExp(`data-lb-state="${key}"`));
  }
});
test("toggle and save send the right commands", async () => {
  const { app, calls } = mk(true, S); app._lb = S;
  await loginBrandAct(app, "lb-toggle", { checked: false });
  assert.deepEqual(calls[0], { type: "infinitix/login_brand/set", enabled: false });
  await loginBrandAct(app, "lb-save", {});
  assert.deepEqual(calls[1], { type: "infinitix/login_brand/set", support_url: "https://example.com" });
});
test("the loading-screen switch has its own command and status", async () => {
  const { app, calls } = mk(true, S); app._lb = { ...S, launch_screen: true, launch_hook: true, index_layout_ok: true };
  assert.match(loginBrandHTML(app), /data-act="lb-launch" checked/); assert.match(loginBrandHTML(app), /data-lb-launch-state="lb_ls_on"/);
  app._lb = { ...S, launch_screen: true, launch_hook: true, index_layout_ok: false };
  assert.match(loginBrandHTML(app), /data-lb-launch-state="lb_st_layout"/);
  await loginBrandAct(app, "lb-launch", { checked: false });
  assert.deepEqual(calls[0], { type: "infinitix/login_brand/set", launch_screen: false });
});
