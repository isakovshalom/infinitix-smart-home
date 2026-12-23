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
const SETTINGS = () => fs.readFileSync("custom_components/infinitix/frontend/js/settings.js", "utf8");
const tabSrc = (name) => { const src = SETTINGS(), at = src.indexOf(`    ${name}: \``); assert.ok(at > 0, `tab ${name} missing`); return src.slice(at, src.indexOf("`,", at)); };

test("the technician menu is organised by what the technician wants to do", () => {
  const h = techNav({ t: (k) => k, _tech: { has_password: false } }, "voice");
  const keys = ["td_assets", "td_users", "td_notify", "td_voice", "td_logs", "td_settings"];
  const order = keys.map((k) => h.indexOf(k));
  assert.ok(order.every((i) => i > 0) && order.every((v, i) => !i || order[i - 1] < v), order.join());
  assert.doesNotMatch(h, /td_tools/);  // the old "Technical tools" tab is gone: nothing is left in it
  assert.match(h, /data-tab="voice"[^>]*aria-current="page"|aria-current="page"[^>]*data-tab="voice"/);
});

test("every panel is in exactly one tab", () => {
  const where = {};
  const panels = { renderPermsPanel: "users", accessPanel: "users", techPasswordPanel: "users", renderPush: "notify", renderShopNotify: "notify", renderVoiceSettings: "voice", renderAuditPanel: "logs", renderListsPanel: "assets" };
  for (const [fn, tab] of Object.entries(panels)) {
    const found = ["assets", "users", "notify", "voice", "logs", "settings"].filter((n) => tabSrc(n).includes(`${fn}(app)`));
    assert.deepEqual(found, [tab], `${fn} should be only in ${tab}, found in ${found}`);
  }
  assert.match(tabSrc("notify"), /s-mynotify/); assert.doesNotMatch(tabSrc("assets"), /s-mynotify/);
  assert.match(tabSrc("logs"), /s-export[\s\S]*s-import-pick/);
  assert.doesNotMatch(SETTINGS(), /\n    tools: `/);
});
