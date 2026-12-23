import test from "node:test";
import assert from "node:assert/strict";
import { accessPanel, techPasswordPanel } from "../../custom_components/infinitix/frontend/js/techlogin.js";
import { TECH_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_tech.js";

const app = (access, tech = { admin: true, has_password: true }) => ({ t: (k) => k, _access: access, _tech: tech });

test("without a super code the panel offers to set one and nothing else", () => {
  const h = accessPanel(app({ has_super: false, super: false }));
  assert.match(h, /sp_not_set/); assert.match(h, /data-act="acc-set"/);
  assert.doesNotMatch(h, /acc-roles|acc-remove|acc-login/);
});

test("with a super code but outside super mode only the sign-in is offered", () => {
  const h = accessPanel(app({ has_super: true, super: false }));
  assert.match(h, /data-act="acc-login"/);
  assert.doesNotMatch(h, /acc-roles|acc-set|acc-remove/);
});

test("in super mode the roles, change, remove and leave buttons appear", () => {
  const h = accessPanel(app({ has_super: true, super: true }));
  for (const a of ["acc-roles", "acc-set", "acc-remove", "acc-lock"]) assert.match(h, new RegExp(`data-act="${a}"`));
  assert.doesNotMatch(h, /acc-login/);
});

test("the technician password cannot be changed or removed outside super mode once a super code exists", () => {
  const locked = techPasswordPanel(app({ has_super: true, super: false }));
  assert.match(locked, /sp_pw_managed/); assert.doesNotMatch(locked, /tl-set|tl-remove/);
  assert.match(techPasswordPanel(app({ has_super: true, super: true })), /tl-set/);
  assert.match(techPasswordPanel(app({ has_super: false, super: false })), /tl-set/);
});

test("every senior-technician string exists in Hebrew, English and Russian", () => {
  const keys = (l) => Object.keys(TECH_STRINGS[l]).filter((k) => k.startsWith("sp_")).sort();
  assert.deepEqual(keys("en"), keys("he")); assert.deepEqual(keys("ru"), keys("he"));
  assert.ok(keys("he").length >= 30);
});

import fs from "node:fs";
test("no access action shares its name with an action that app.js handles earlier (the spaces selector once swallowed a button)", () => {
  const js = "custom_components/infinitix/frontend/js/";
  const appSrc = fs.readFileSync(js + "app.js", "utf8");
  const taken = new Set([...appSrc.matchAll(/act === "([a-z0-9-]+)"/g)].map((m) => m[1]));
  const mine = new Set();
  for (const f of ["techlogin.js", "menu.js"]) for (const m of fs.readFileSync(js + f, "utf8").matchAll(/(?:data-act="|case "|item\(")((?:acc|sp)-[a-z]+)"/g)) mine.add(m[1]);
  assert.ok(mine.size >= 5);
  for (const a of mine) { assert.ok(a.startsWith("acc-"), a); assert.ok(!taken.has(a), `${a} is already handled in app.js`); }
  assert.match(appSrc, /act\.startsWith\("acc-"\)\) return techAct/);
});

import { techNav } from "../../custom_components/infinitix/frontend/js/techdash.js";
test("the technician menu has a users and permissions entry between the tools and the settings", () => {
  const h = techNav({ t: (k) => k, _tech: { has_password: false } }, "users");
  const order = ["td_tools", "td_users", "td_settings"].map((k) => h.indexOf(k));
  assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], order.join());
  assert.match(h, /data-tab="users"[^>]*aria-current="page"|aria-current="page"[^>]*data-tab="users"/);
});

test("the notifications tab sits after users and permissions in the technician menu", () => {
  const h = techNav({ t: (k) => k, _tech: { has_password: false } }, "notify");
  const order = ["td_users", "td_notify", "td_settings"].map((k) => h.indexOf(k));
  assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], order.join());
  const src = fs.readFileSync("custom_components/infinitix/frontend/js/settings.js", "utf8");
  const tab = (name) => src.slice(src.indexOf(`    ${name}: \``), src.indexOf("`,", src.indexOf(`    ${name}: \``)));
  assert.match(tab("notify"), /renderPush\(app\)[\s\S]*renderShopNotify\(app\)[\s\S]*s-mynotify/);
  assert.doesNotMatch(tab("tools"), /renderPush|renderShopNotify/);
  assert.doesNotMatch(tab("assets"), /s-mynotify/);
});
