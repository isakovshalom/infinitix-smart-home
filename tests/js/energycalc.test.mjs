import test from "node:test";
import assert from "node:assert/strict";
import { rangeOf, sumSeries, sumBetween, pctChange, forecastMonth, peakHour, guessCategory, topConsumers, byCategory, cumulativeByDay, hourlyOfDay, barsSVG, linesSVG } from "../../custom_components/infinitix/frontend/js/energycalc.js";

const now = new Date(2026, 11, 12, 15, 0, 0);  // 12 Dec 2026, 15:00 local
test("ranges: today, 7d, month and their previous periods", () => {
  const t = rangeOf("today", now);
  assert.equal(t.start.getHours(), 0); assert.ok(t.hourly); assert.equal(t.prevEnd.getTime(), t.start.getTime());
  const w = rangeOf("7d", now);
  assert.equal(Math.round((w.end - w.start) / 864e5 * 10) / 10, 6.6); assert.equal(w.prevEnd.getTime(), w.start.getTime());
  const m = rangeOf("month", now);
  assert.equal(m.start.getDate(), 1); assert.equal(m.prevStart.getMonth(), 10); assert.ok(m.prevEnd <= m.start);
  assert.equal(rangeOf("custom", now, { from: "2026-12-05", to: "2026-12-03" }).key, "today");  // invalid custom falls back
  const c = rangeOf("custom", now, { from: "2026-12-01", to: "2026-12-03" });
  assert.equal(c.key, "custom"); assert.equal((c.end - c.start) / 864e5, 3);
});

test("series: resets and gaps are not consumption; sums add up", () => {
  const s = sumSeries({ a: [{ start: 1, change: 2 }, { start: 2, change: -5 }, { start: 3, change: NaN }], b: [{ start: 1, change: 1.5 }] });
  assert.equal(s.get(1), 3.5); assert.equal(s.has(2), false); assert.equal(s.has(3), false);
  assert.equal(sumBetween(s, new Date(0), new Date(5)), 3.5); assert.equal(sumBetween(s, new Date(10), new Date(20)), null);
});

test("percent change and forecast are null when they cannot be computed", () => {
  assert.equal(pctChange(10, 0), null); assert.equal(pctChange(null, 5), null); assert.equal(Math.round(pctChange(12, 10)), 20);
  assert.equal(forecastMonth(null, now), null);
  assert.equal(forecastMonth(5, new Date(2026, 11, 1, 6)), null);  // less than a day
  const f = forecastMonth(120, new Date(2026, 11, 11, 0, 0));      // 10 days elapsed of 31
  assert.equal(Math.round(f), 372);
});

test("peak hour, categories, top consumers", () => {
  const s = new Map([[new Date(2026, 11, 12, 7).getTime(), 1], [new Date(2026, 11, 12, 19).getTime(), 3]]);
  assert.deepEqual(peakHour(s), { h: 19, v: 3 }); assert.equal(peakHour(new Map()), null);
  assert.equal(guessCategory("מזגן סלון"), "ac"); assert.equal(guessCategory("Boiler"), "boiler"); assert.equal(guessCategory("xyz"), "other"); assert.equal(guessCategory("EV charger"), "ev");
  const items = [{ id: "sensor.a", name: "מזגן", kwh: 5 }, { id: "sensor.b", name: "תאורה", kwh: 2 }, { id: "sensor.c", name: "x", kwh: 3 }, { id: "sensor.d", name: "neg", kwh: -1 }];
  const { total, top } = topConsumers(items, 2);
  assert.equal(total, 10); assert.equal(top.length, 2); assert.equal(top[0].id, "sensor.a"); assert.equal(top[0].share, 0.5);
  const c = byCategory(items, { "sensor.c": "kitchen" });
  assert.equal(c.ac, 5); assert.equal(c.light, 2); assert.equal(c.kitchen, 3); assert.equal(c.other, 0);
});

test("cumulative month and hourly day", () => {
  const d = (day, v) => [new Date(2026, 11, day).getTime(), v];
  const cum = cumulativeByDay(new Map([d(1, 2), d(2, 3), d(4, 1)]), new Date(2026, 11, 1), 5);
  assert.deepEqual(cum, [2, 5, 5, 6, 6]);
  const h = hourlyOfDay(new Map([[new Date(2026, 11, 12, 3).getTime(), 1.5], [new Date(2026, 11, 11, 3).getTime(), 9]]), new Date(2026, 11, 12));
  assert.equal(h[3], 1.5); assert.equal(h[4], null);
});

test("svg charts render and escape labels", () => {
  const b = barsSVG([1, 2, null], ["<a>", "b", "c"], { esc: (s) => s.replace(/</g, "&lt;"), title: "t" });
  assert.match(b, /^<svg/); assert.ok(b.includes("&lt;a>")); assert.equal((b.match(/<rect/g) || []).length, 2);
  const l = linesSVG([{ values: [1, null, 3], cls: "cur" }], ["1", "2", "3"], {});
  assert.match(l, /class="ch-line cur"/);
});
