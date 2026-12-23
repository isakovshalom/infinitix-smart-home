import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { bootHTML, inApp } from "../../custom_components/infinitix/frontend/js/splash.js";
const JS = "custom_components/infinitix/frontend/js/";

test("the opening screen is white in a browser and dark in the app, with one logo, a bar and no slogan", () => {
  const web = bootHTML(false), app = bootHTML(true);
  assert.match(web, /class="splash boot light"/); assert.match(web, /infinitix-logo\.png/);
  assert.match(app, /class="splash boot in-app"/); assert.match(app, /infinitix-logo-dark\.png/);
  for (const h of [web, app]) { assert.equal(h.match(/<img/g).length, 1); assert.match(h, /splash-bar/); assert.doesNotMatch(h, /splash-t"/); }
});

test("the app is recognised by its message channel or its user agent, a browser is not", () => {
  const win = (ua) => ({ navigator: { userAgent: ua } });
  assert.equal(inApp({ _hass: { auth: { external: {} } } }, win("x")), true);
  assert.equal(inApp({ _hass: {} }, win("INFINITIXPro/1")), true);
  assert.equal(inApp({ _hass: { auth: {} } }, win("Mozilla/5.0")), false);
});

test("the home appears as soon as it is drawn: no fixed delay without a chosen picture, and the app is told", () => {
  const src = fs.readFileSync(JS + "splash.js", "utf8");
  const show = src.slice(src.indexOf("export function showSplash"));
  assert.match(show.split("\n")[1], /!entryOf\(app, "home:splash"\)\) return;/);
  assert.match(src, /fireMessage\(\{ type: "infinitix\/ready" \}\)/);
  assert.match(fs.readFileSync(JS + "app.js", "utf8"), /if \(boot\) leaveBoot\(this, boot\);/);
});
