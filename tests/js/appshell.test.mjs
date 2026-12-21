import test from "node:test";
import assert from "node:assert/strict";
import { hideAppSplash, _reset } from "../../custom_components/infinitix/frontend/js/appshell.js";

const win = (ua, hide) => ({ navigator: { userAgent: ua }, Capacitor: hide ? { Plugins: { SplashScreen: { hide } } } : undefined });
test("the launch screen is hidden once, only inside the INFINITIX Pro app", () => {
  _reset(); let n = 0;
  assert.equal(hideAppSplash(win("Mozilla/5.0 Chrome", () => n++)), false);   // a normal browser: nothing happens
  assert.equal(n, 0);
  const w = win("Mozilla/5.0 INFINITIXPro/0.1", () => n++);
  assert.equal(hideAppSplash(w), true);
  assert.equal(hideAppSplash(w), false);                                       // only once
  assert.equal(n, 1);
});
test("no splash plugin or a failing one never breaks the page", () => {
  _reset();
  assert.equal(hideAppSplash(win("INFINITIXPro/0.1", null)), false);
  assert.equal(hideAppSplash(win("INFINITIXPro/0.1", () => { throw new Error("x"); })), false);
});
