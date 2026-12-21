import test from "node:test";
import assert from "node:assert/strict";
import { cardHTML } from "../../custom_components/infinitix/frontend/js/cards.js";
import { makeT } from "../../custom_components/infinitix/frontend/js/i18n.js";

const mk = (state, images, card = "switch", eid = "switch.spot") => ({
  ctx: { t: makeT("he"), invMap: new Map(), images, hass: { states: { [eid]: { entity_id: eid, state, attributes: { friendly_name: "ספוט" } } }, config: {} } }, eid, pref: { card, size: "s" } });

test("a chosen catalog picture shows on a switch card and follows on/off", () => {
  const images = { "light:switch.spot": { scene: { kind: "preset", style: "island" } } };
  for (const card of ["switch", "outlet", "light"]) {
    const on = mk("on", images, card), off = mk("off", images, card);
    assert.match(cardHTML(on.ctx, on.eid, on.pref), /island_on\.jpg/, card);
    assert.match(cardHTML(off.ctx, off.eid, off.pref), /island_off\.jpg/, card);
  }
});
test("a switch without a chosen picture shows no picture; a light keeps its default lamp", () => {
  const sw = mk("on", {});
  assert.doesNotMatch(cardHTML(sw.ctx, sw.eid, sw.pref), /lt-scene/);
  const lt = mk("on", {}, "light");
  assert.match(cardHTML(lt.ctx, lt.eid, lt.pref), /lamp-light\.jpg/);
});
test("TV picture has no on version: the off picture is used", () => {
  const images = { "light:switch.spot": { scene: { kind: "preset", style: "tv" } } };
  const on = mk("on", images);
  assert.match(cardHTML(on.ctx, on.eid, on.pref), /tv_off\.jpg/);
});
