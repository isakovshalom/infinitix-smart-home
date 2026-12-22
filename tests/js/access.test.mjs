import test from "node:test";
import assert from "node:assert/strict";
import { accessPanel, techPasswordPanel } from "../../custom_components/infinitix/frontend/js/techlogin.js";
import { TECH_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_tech.js";

const app = (access, tech = { admin: true, has_password: true }) => ({ t: (k) => k, _access: access, _tech: tech });

test("without a super code the panel offers to set one and nothing else", () => {
  const h = accessPanel(app({ has_super: false, super: false }));
  assert.match(h, /sp_not_set/); assert.match(h, /data-act="sp-set"/);
  assert.doesNotMatch(h, /sp-roles|sp-remove|sp-login/);
});

test("with a super code but outside super mode only the sign-in is offered", () => {
  const h = accessPanel(app({ has_super: true, super: false }));
  assert.match(h, /data-act="sp-login"/);
  assert.doesNotMatch(h, /sp-roles|sp-set|sp-remove/);
});

test("in super mode the roles, change, remove and leave buttons appear", () => {
  const h = accessPanel(app({ has_super: true, super: true }));
  for (const a of ["sp-roles", "sp-set", "sp-remove", "sp-lock"]) assert.match(h, new RegExp(`data-act="${a}"`));
  assert.doesNotMatch(h, /sp-login/);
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
