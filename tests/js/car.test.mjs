import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../../custom_components/infinitix/frontend/js/carlogic.js";
import * as C from "../../custom_components/infinitix/frontend/js/carparts.js";
import { CAR_STRINGS } from "../../custom_components/infinitix/frontend/js/i18n_car.js";
import { makeT } from "../../custom_components/infinitix/frontend/js/i18n.js";

const t = makeT("he"), ok = (v, more = {}) => ({ v, q: "ok", src: "Chery Connect", at: new Date().toISOString(), ...more });
const X = (v, more = {}) => ({ t, lang: "he", rtl: true, dark: true, kind: "wide", unit: "psi", home: { latitude: 32, longitude: 35 }, zone: (z) => z, cars: [], v, car: { values: v, trips: [], alerts: [], track: true, connections: [], tire: {}, make_name: "Chery" }, ...more });
const U = { q: "unsupported" };

test("the three languages have the same keys and placeholders", () => {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const l of ["en", "ru"]) { assert.deepEqual(Object.keys(CAR_STRINGS[l]).sort(), Object.keys(CAR_STRINGS.he).sort()); for (const k in CAR_STRINGS.he) assert.equal(ph(CAR_STRINGS[l][k]), ph(CAR_STRINGS.he[k]), `${l}.${k}`); }
});
test("a missing value is a word, never a number", () => {
  assert.equal(L.missing({ q: "unsupported" }, t), "לא נתמך"); assert.equal(L.missing({ q: "offline" }, t), "החיבור נותק"); assert.equal(L.missing({ q: "unavailable" }, t), "ממתין לעדכון"); assert.equal(L.missing(undefined, t), "לא זמין");
  const h = C.battery(X({ battery: { q: "unavailable" }, ev_range: U }));
  assert.match(h, /ממתין לעדכון/); assert.doesNotMatch(h, /0%|NaN|undefined|aria-valuenow/);
});
test("openings: open wins, one gap is unknown, unsupported stays unsupported", () => {
  const k = ["door_fl", "door_fr"];
  assert.equal(L.group({ door_fl: ok(false), door_fr: ok(false) }, k).st, "closed"); assert.equal(L.group({ door_fl: ok(true), door_fr: { q: "offline" } }, k).st, "open");
  assert.equal(L.group({ door_fl: ok(false), door_fr: { q: "offline" } }, k).st, "unknown"); assert.equal(L.group({ door_fl: U, door_fr: U }, k).st, "none");
  assert.equal(L.openings({ trunk: ok(true), speed: ok(40) }).trunk.st, "alert"); assert.equal(L.openings({ locked: ok(false) }).lock.st, "open"); assert.equal(L.openings({}).lock.st, "none");
});
test("a tire is green only against a recommended pressure and only when the value is fresh", () => {
  const v = (st, q = "ok") => X({ tire_fl: { ...ok(34, st && { st }), q }, tire_fr: U, tire_rl: U, tire_rr: U });
  assert.match(C.tires(v("ok")), /wh ok/); assert.doesNotMatch(C.tires(v(null)), /wh ok/); assert.doesNotMatch(C.tires(v("ok", "stale")), /wh ok/); assert.match(C.tires(v("low")), /לחץ נמוך/);
  assert.deepEqual(L.pressure(34, "bar"), { n: "2.34", u: "Bar" }); assert.equal(L.pressure(34, "kpa").n, "234");
});
test("the fan turns only for a fresh, confirmed on", () => {
  const f = (c) => C.climate(X({ climate: c, temp_in: U, temp_out: U }));
  assert.match(f(ok(true)), /spin/); assert.doesNotMatch(f(ok(false)), /spin/); assert.doesNotMatch(f({ ...ok(true), q: "stale" }), /spin/); assert.doesNotMatch(f(U), /spin/);
});
test("no street map for a real car, and nothing at all when the place is private", () => {
  const real = C.mapBox(X({ location: ok({ lat: 32.1, lon: 35, zone: "not_home" }) }));
  assert.doesNotMatch(real, /class="s"/); assert.match(real, /class="rg"/); assert.match(C.location(X({ location: { q: "private" } })), /מוסתר/);
  const d = L.fromHome({ latitude: 32, longitude: 35 }, { lat: 32.1, lon: 35 }); assert.ok(Math.abs(d.km - 11.1) < 0.1 && d.deg < 1);
});
test("names from outside are escaped", () => { const h = C.location(X({ location: ok({ lat: 1, lon: 1, zone: "home", address: "<img onerror=1>" }) })); assert.doesNotMatch(h, /<img/); });
test("dates, minutes and the demo car", () => {
  assert.equal(L.day("2027-04-15"), "15.04.2027"); assert.equal(L.minutes(72, t), "1:12 שע׳"); assert.equal(L.minutes(58, t), "58 דק׳");
  const c = L.demoCar(); assert.ok(c.demo && c.values.battery.v === 78 && c.values.total_range.v === c.values.ev_range.v + c.values.fuel_range.v);
  assert.equal(L.connection({ connections: [{ state: "ok" }, { state: "missing" }] }), "ok"); assert.equal(L.connection({ connections: [] }), "none"); assert.equal(L.connection({ connections: [{ state: "ok" }, { state: "offline" }] }), "partly");
});
test("one answer for all doors: nothing reported open is not called closed", () => {
  const g = (v, d = {}) => L.openings({ doors_any: v, ...d }).doors.st;
  assert.equal(g(ok(false)), "quiet"); assert.equal(g(ok(true)), "open"); assert.equal(g({ q: "offline" }), "unknown"); assert.equal(g(U), "none"); assert.equal(g(ok(false), { door_fl: ok(true) }), "open");
  const h = C.status(X({ doors_any: ok(false), windows_any: ok(true) })); assert.match(h, /אין דיווח על פתיחה/); assert.match(h, /יש פתח פתוח/);
});
test("the picture follows the model, and no car gets another model's picture", async () => {
  const { pictureHTML, bodyOf } = await import("../../custom_components/infinitix/frontend/js/carpicture.js");
  const h = (make, model, color = "white", o = {}) => pictureHTML({ make, model, color, name: "<b>" }, { dark: true, wide: true, ...o });
  assert.match(h("chery", "Tiggo 8 PHEV"), /hero-tablet-dark\.webp/);
  for (const c of [["chery", "Tiggo 8 PHEV", "blue"], ["chery", "Tiggo 7"], ["byd", "Tiggo 8"], ["byd", "Atto 3"], ["byd", "Seal U DM-i", "silver"], ["byd", "Seal", "silver"], ["tesla", "Model Y", "red"], ["tesla", "Model 3"]]) { assert.match(h(...c), /<svg/); assert.doesNotMatch(h(...c), /webp|<b>/); }
  assert.match(h("byd", "Seal U EV", "silver"), /front-byd-seal-u\.webp/); assert.match(h("tesla", "Model Y Long Range"), /front-tesla-model-y\.webp/);
  assert.match(h("chery", "Tiggo 8 PHEV", "white", { photo: "PHOTO" }), /PHOTO/);
  assert.deepEqual(["Seal", "Seal U DM-i", "Sealion 7", "Dolphin Surf", "Model 3", "Model Y", "Model S", "Han", "Atto 3", "Tiggo 4"].map(bodyOf), ["sedan", "suv", "suv", "hatch", "sedan", "suv", "sedan", "sedan", "suv", "suv"]);
  assert.notEqual(h("byd", "Atto 3", "blue"), h("byd", "Atto 3", "red"));
});
test("an electric car has no fuel card and hides what it does not report", () => {
  const [chery, byd, tesla] = L.demoCars(), ctx = (c) => X(c.values, { car: c, ev: !c.values.fuel, kind: "wide" });
  assert.equal(C.fuel(ctx(byd)), ""); assert.equal(C.fuel(ctx(tesla)), ""); assert.notEqual(C.fuel(ctx(chery)), "");
  assert.deepEqual([byd.values.battery.v, byd.values.ev_range.v, byd.values.charge_left.v, tesla.values.battery.v, tesla.values.odometer.v, tesla.values.tire_rl.v], [82, 420, 84, 76, 28712, 41]);
  assert.ok(!tesla.values.v12 && [chery, byd, tesla].every((c) => c.demo));
  const h = C.status(X({ locked: ok(true), trunk: U, hood: U, doors_any: U, windows_any: U }, { ev: true })); assert.match(h, /נעול/); assert.doesNotMatch(h, /לא נתמך/);
  assert.match(C.evCharge(ctx(byd)), /7\.2 kW/); assert.match(C.evCharge(ctx(tesla)), /לא מחובר/); assert.match(C.awake(ctx(tesla)), /ישן/);
  assert.doesNotMatch(C.maint(ctx(tesla)), /לא נתמך|לא זמין/); assert.match(C.maint(ctx(tesla)), /עדכון תוכנה זמין/);
});
test("current flows to the car only while a fresh value says it is charging", () => {
  assert.match(C.flow(X({ charging: ok(true) })), /cflow/); assert.equal(C.flow(X({ charging: ok(false) })), ""); assert.equal(C.flow(X({ charging: { ...ok(true), q: "stale" } })), ""); assert.equal(C.flow(X({ charging: U })), "");
});
test("remote controls are only listed, and every button is off", () => {
  const h = C.controls(X({}, { car: { controls: { enabled: false, could: ["lock", "horn"] } } })); assert.equal((h.match(/<button/g) || []).length, 2); assert.equal((h.match(/disabled/g) || []).length, 2); assert.doesNotMatch(h, /data-act/);
});
test("charges: measured and estimated are never one number, and the month is the calendar month", () => {
  const now = new Date(2026, 11, 30, 21), at = (d, m = 11) => new Date(2026, m, d, 8).toISOString(), row = (end, kwh, how) => ({ end, kwh, how });
  const s = L.chargeStats([{ id: "a", name: "A", charges: [row(at(30), 5, "car"), row(at(2), 7, "power"), row(at(3), 10, "level"), row(at(30, 10), 99, "car"), row(at(4), null, null)] }], now);
  assert.deepEqual([s.today, s.month, s.monthEst, s.unknown, s.rows.length], [5, 12, 10, 1, 5]); assert.equal(s.rows[0].end, at(30));
});
test("the order of the garage", () => {
  assert.deepEqual(L.ordered([{ id: "a" }, { id: "b" }, { id: "c" }], ["c", "x"]).map((c) => c.id), ["c", "a", "b"]); assert.deepEqual(L.moved(["a", "b", "c"], "c", 0), ["c", "a", "b"]); assert.deepEqual(L.moved(["a", "b", "c"], "a", 1), ["b", "a", "c"]);
});
