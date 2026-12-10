// Fixed phone navigation (0.21.0): which button is lit for which view, and that the bar always has the same five buttons.
import test from "node:test";
import assert from "node:assert/strict";
import { phoneBarHTML, tabOf } from "../../custom_components/infinitix/frontend/js/tabs.js";

const app = (view) => ({ t: (k) => k, _view: { name: view } });

test("each view lights the right button", () => {
  assert.equal(tabOf("home"), "home");
  assert.equal(tabOf("rooms"), "rooms");
  assert.equal(tabOf("room"), "rooms");
  assert.equal(tabOf("scenes"), "scenes");
  assert.equal(tabOf("secretary"), "secretary");
  assert.equal(tabOf("security"), "systems");  // 0.28.0: the Security page lives under Systems
  for (const v of ["more", "settings", "shopping", "design", "mynotify", "prices", "media", "alarm"]) assert.equal(tabOf(v), "more", v);
});

test("the bar has six fixed buttons (0.27.0: Systems added) and marks exactly one as current", () => {
  for (const v of ["home", "room", "systems", "system", "scenes", "secretary", "security", "settings"]) {
    const h = phoneBarHTML(app(v));
    assert.equal((h.match(/class="tab"/g) || []).length, 6);
    assert.equal((h.match(/aria-current="page"/g) || []).length, 1);
  }
});
