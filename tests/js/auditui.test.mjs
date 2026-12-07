import test from "node:test";
import assert from "node:assert/strict";
import { renderAuditPanel, actionLabel } from "../../custom_components/infinitix/frontend/js/auditui.js";
import { makeT } from "../../custom_components/infinitix/frontend/js/i18n.js";
import { SCENARIO_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_scenarios.js";

const rows = [
  { id: 3, ts: "2026-12-07T10:00:00+00:00", cat: "technician", action: "login_failed", user: "<img src=x onerror=alert(1)>", detail: "", ok: false },
  { id: 2, ts: "2026-12-07T09:00:00+00:00", cat: "config", action: "permissions/set", user: "Dana", detail: "key=scan", ok: true, n: 3 },
  { id: 1, ts: "2026-12-07T08:00:00+00:00", cat: "users", action: "some_future_action", user: null, detail: "", ok: true },
];
const app = (extra = {}) => ({ t: makeT("he"), lang: "he", _isAdmin: true, _view: { name: "settings" }, _au: { cat: "", rows, more: true, total: 3, max: 2000, loading: false, loaded: true, error: null }, ...extra });

test("shows the rows, escapes names, repeat count and failure", () => {
  const html = renderAuditPanel(app());
  assert.ok(!html.includes("<img"), "a user name must never become markup");
  assert.ok(html.includes("&lt;img"));
  assert.ok(html.includes("×3") && html.includes("key=scan"));
  assert.ok(html.includes("data-act=\"au-more\"") && html.includes("data-act=\"au-csv\""));
  assert.ok(!/au-(clear|delete)/.test(html), "the log has no clear/delete button");
});

test("only for administrators; unknown actions fall back to the raw name", () => {
  assert.equal(renderAuditPanel(app({ _isAdmin: false })), "");
  assert.equal(actionLabel(app(), rows[2]), "some_future_action");
  assert.notEqual(actionLabel(app(), rows[1]), "permissions/set");
});

test("the new strings exist in he, en and ru", () => {
  const keys = (l) => Object.keys(SCENARIO_STRINGS[l]).filter((k) => k.startsWith("au_") || k === "about_ha").sort();
  assert.deepEqual(keys("en"), keys("he"));
  assert.deepEqual(keys("ru"), keys("he"));
  assert.ok(keys("he").length > 40);
});
