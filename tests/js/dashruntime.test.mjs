// Applying a published dashboard (0.41.0): pure rules only — what is shown, never what is allowed (the server decides that).
import test from "node:test";
import assert from "node:assert/strict";
import { active, kioskLocked, overlayCfg, tabsFor, startScreen, isBlocked } from "../../custom_components/infinitix/frontend/js/dashruntime.js";

const TYPES = ["home", "floors", "rooms", "cameras", "security", "energy", "settings"];
const views = (over = {}) => TYPES.map((t, i) => ({ id: t, type: t, title: "", icon: "", order: i, visible: true, ...(over[t] || {}) }));
const rt = (o = {}, content = {}) => ({ applied: true, kiosk_mode: false, kiosk_exempt: false, content: { views: views(o), default_view: "home", theme: {}, kiosk: {}, ...content } });
const TABS = [["home", "go-home", "mdi:home", "home"], ["systems", "nav-systems", "mdi:shield", "systems"], ["rooms", "nav-rooms", "mdi:door", "rooms"], ["scenes", "nav-scenes", "mdi:play", "scenes"], ["secretary", "nav-secretary", "mdi:mic", "sec"], ["more", "nav-more", "mdi:dots", "more"]];
const names = (x) => x.map((t) => t[0]);

test("nothing is applied unless the server says so and the dashboard is usable", () => {
  assert.equal(active(null), null);
  assert.equal(active({ applied: false, content: rt().content }), null);          // flag off / fallback: old layout
  assert.equal(active({ applied: true, content: null }), null);
  assert.equal(active(rt({ home: { visible: false }, floors: { visible: false }, rooms: { visible: false }, cameras: { visible: false }, security: { visible: false }, energy: { visible: false }, settings: { visible: false } })), null);
  assert.equal(active(rt({ home: { visible: false } })), null);                    // default view hidden -> refuse, never a blank screen
  assert.ok(active(rt()));
});

test("without a dashboard the app's own tabs, config and screens are untouched", () => {
  const cfg = { template: "x", theme: { mode: "auto", accent: null, layout: "mosaic" }, tablet: {} };
  assert.equal(overlayCfg(cfg, null), cfg);
  assert.equal(tabsFor(TABS, null), TABS);
  assert.equal(startScreen(null, {}), null);
  assert.equal(isBlocked(null, "energy", {}), false);
});

test("theme, accent, layout and hide-navigation are laid over a copy of the configuration", () => {
  const cfg = { template: "soft", theme: { mode: "light", accent: "#111", layout: "mosaic" }, tablet: { hide_nav: false, x: 1 } };
  const out = overlayCfg(cfg, rt({}, { theme: { template: "night", mode: "dark", accent: "#00caec", layout: "rail" }, kiosk: { hide_nav: true } }));
  assert.deepEqual([out.template, out.theme.mode, out.theme.accent, out.theme.layout, out.tablet.hide_nav, out.tablet.x], ["night", "dark", "#00caec", "rail", true, 1]);
  assert.equal(cfg.theme.mode, "light");  // the original is never changed
});

test("tabs follow the dashboard's order, names and icons; hidden views disappear; unmapped buttons stay", () => {
  const r = rt({ rooms: { order: 0, title: "החדרים שלי" }, security: { order: 1, visible: false }, home: { order: 2 }, settings: { order: 3, icon: "mdi:cog" } });
  const out = tabsFor(TABS, r);
  assert.deepEqual(names(out), ["rooms", "home", "scenes", "secretary", "more"].map((x) => x));  // systems hidden
  assert.equal(out.find((t) => t[0] === "rooms")[4], "החדרים שלי");
  assert.equal(out.find((t) => t[0] === "more")[2], "mdi:cog");
});

test("an administrator never loses the way to the settings; a locked kiosk has no More", () => {
  const r = rt({ settings: { visible: false } });
  assert.ok(names(tabsFor(TABS, r, { isAdmin: true })).includes("more"));
  assert.ok(!names(tabsFor(TABS, r, { isAdmin: false })).includes("more"));
  assert.ok(!names(tabsFor(TABS, rt(), { isAdmin: true, locked: true })).includes("more"));
});

test("hidden views block their screens, home never, and a hidden settings view never blocks an admin", () => {
  const r = rt({ cameras: { visible: false }, energy: { visible: false }, settings: { visible: false }, security: { visible: false } });
  assert.equal(isBlocked(r, "cameracenter", {}), true);
  assert.equal(isBlocked(r, "energy", {}), true);
  assert.equal(isBlocked(r, "systems", {}), true);
  assert.equal(isBlocked(r, "more", {}), true);
  assert.equal(isBlocked(r, "more", { isAdmin: true }), false);
  assert.equal(isBlocked(r, "home", {}), false);
  assert.equal(isBlocked(r, "rooms", {}), false);
});

test("user preferences cannot bring back a hidden view: the block is checked on the dashboard, not on preferences", () => {
  const r = rt({ energy: { visible: false } });
  assert.equal(isBlocked(r, "energy", { isAdmin: false, locked: false }), true);
});

test("start screen is the default view, mapped to a real screen, never a blocked one", () => {
  assert.equal(startScreen(rt({}, { default_view: "rooms" }), {}), "rooms");
  assert.equal(startScreen(rt({}, { default_view: "security" }), {}), "security");
  assert.equal(startScreen(rt({}, { default_view: "cameras" }), {}), "cameracenter");
  assert.equal(startScreen(rt({}, { default_view: "settings" }), {}), "more");
  assert.equal(startScreen(rt({}, { default_view: "floors" }), {}), "home");
});

test("kiosk: locks only when the server applied it and nobody is exempt or has left it", () => {
  const k = { ...rt(), kiosk_mode: true };
  assert.equal(kioskLocked(k), true);
  assert.equal(kioskLocked({ ...k, kiosk_exempt: true }), false);   // administrator with the technician login open
  assert.equal(kioskLocked(k, true), false);                        // left with the technician password
  assert.equal(kioskLocked({ ...k, applied: false }), false);       // fallback: never a lock without a dashboard
  assert.equal(kioskLocked(rt()), false);
});

test("a locked kiosk opens only household screens, never management ones", () => {
  const k = { ...rt(), kiosk_mode: true };
  for (const s of ["settings", "dashmgr", "techdash", "wizard", "manage", "more"]) assert.equal(isBlocked(k, s, { locked: true }), true, s);
  for (const s of ["home", "rooms", "room", "systems", "security", "scenes", "cameracenter", "energy"]) assert.equal(isBlocked(k, s, { locked: true }), false, s);
});
