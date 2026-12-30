// INFINITIX CAR, pure logic: how a value of a car is worded, without a page.  A missing value is never shown as zero.
import { locale } from "./util.js";

export const WHEELS = ["fl", "fr", "rl", "rr"];
export const PRESSURE = { psi: [1, 0, "PSI"], bar: [0.0689476, 2, "Bar"], kpa: [6.89476, 0, "kPa"] };
const MISS = { unsupported: "car_unsupported", unset: "car_c_missing", unavailable: "car_wait", offline: "car_offline", private: "car_private" };

export const has = (v) => v?.v !== undefined && v?.v !== null;
export const missing = (v, t) => t(MISS[v?.q] || "car_na");
export const num = (n, lang, digits = 0) => new Intl.NumberFormat(locale(lang), { maximumFractionDigits: digits }).format(n);
export const day = (iso) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${d}.${m}.${y}`; };   // Israeli order in every language of the app
export const clock = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const sameDay = (a, b) => a.toDateString() === b.toDateString();
export function when(iso, t, now = new Date()) {
  const d = new Date(iso), y = new Date(now); y.setDate(y.getDate() - 1);
  const p = (n) => String(n).padStart(2, "0");
  return `${sameDay(d, now) ? t("car_today") : sameDay(d, y) ? t("car_yesterday") : `${p(d.getDate())}.${p(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`} ${clock(d)}`;
}
export const minutes = (m, t) => (m < 60 ? t("car_min", { n: m }) : t("car_hour", { n: `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` }));
export const pressure = (psi, unit) => { const [k, d, name] = PRESSURE[unit] || PRESSURE.psi; return { n: (psi * k).toFixed(d), u: name }; };

/** Several openings as one line: open when any is open, closed only when every one that this car reports is known to be closed. */
export function group(values, keys) {
  const all = keys.map((k) => values[k]).filter((v) => v && v.q !== "unsupported");
  if (!all.length) return { st: "none", n: 0, v: { q: "unsupported" } };
  const n = all.filter((v) => v.v === true).length;
  if (n) return { st: "open", n, v: all.find((v) => v.v) };
  const gap = all.find((v) => !has(v));
  return gap ? { st: "unknown", n: 0, v: gap } : { st: "closed", n: 0, v: all.find((v) => v.q === "stale") || all[0] };
}
export function openings(values) {
  const g = {
    hood: group(values, ["hood"]), doors: group(values, ["door_fl", "door_fr", "door_rl", "door_rr"]), trunk: group(values, ["trunk"]),
    windows: group(values, ["window_fl", "window_fr", "window_rl", "window_rr"]),
  };
  for (const [k, any] of [["doors", values.doors_any], ["windows", values.windows_any]]) {   // the car gives one answer for all: "nothing open" is not a promise that all are closed
    if (g[k].st === "none" && any && any.q !== "unsupported") g[k] = { st: !has(any) ? "unknown" : any.v ? "open" : "quiet", n: 0, v: any };
  }
  const l = values.locked;
  g.lock = { st: !l || l.q === "unsupported" ? "none" : !has(l) ? "unknown" : l.v ? "closed" : "open", v: l || { q: "unsupported" }, n: 0 };
  if (has(values.speed) && values.speed.q === "ok" && values.speed.v > 5) for (const k of ["hood", "doors", "trunk"]) if (g[k].st === "open") g[k].st = "alert";   // open while driving
  return g;
}

/** Where the car is, seen from home: distance in km and direction in degrees (0 = north). */
export function fromHome(home, loc) {
  if (!home || home.latitude === undefined) return null;
  const r = Math.PI / 180, a1 = home.latitude * r, a2 = loc.lat * r, dl = (loc.lon - home.longitude) * r;
  const h = Math.sin((a2 - a1) / 2) ** 2 + Math.cos(a1) * Math.cos(a2) * Math.sin(dl / 2) ** 2;
  return { km: 12742 * Math.asin(Math.min(1, Math.sqrt(h))), deg: (Math.atan2(Math.sin(dl) * Math.cos(a2), Math.cos(a1) * Math.sin(a2) - Math.sin(a1) * Math.cos(a2) * Math.cos(dl)) / r + 360) % 360 };
}
export function connection(car) {
  const s = car.connections.filter((c) => c.state !== "missing").map((c) => c.state);
  return !s.length ? "none" : s.every((x) => x === "ok") ? "ok" : s.every((x) => x === "offline") ? "offline" : "partly";
}


/** Charges of one month (and of today) for a list of cars.  Measured energy and estimates are never added together. */
export function chargeStats(cars, now = new Date()) {
  const month = (d) => d.getFullYear() * 12 + d.getMonth(), out = { today: 0, month: 0, todayEst: 0, monthEst: 0, unknown: 0, cars: [], rows: [] };
  for (const c of cars) {
    const one = { id: c.id, name: c.name, kwh: 0, est: 0 };
    for (const r of c.charges || []) {
      const d = new Date(r.end);
      out.rows.push({ ...r, car: c.name });
      if (month(d) !== month(now)) continue;
      if (r.kwh === null || r.kwh === undefined) { out.unknown++; continue; }
      const est = r.how === "level";
      one[est ? "est" : "kwh"] += r.kwh; out[est ? "monthEst" : "month"] += r.kwh;
      if (sameDay(d, now)) out[est ? "todayEst" : "today"] += r.kwh;
    }
    out.cars.push(one);
  }
  out.rows.sort((a, b) => (a.end < b.end ? 1 : -1));
  return out;
}
/** The order of the garage is this device's own; the first car is the main one.  New cars go to the end. */
export const ordered = (cars, order) => { const at = (c) => { const i = order.indexOf(c.id); return i < 0 ? order.length : i; }; return [...cars].sort((a, b) => at(a) - at(b)); };
export function moved(ids, id, to) { const rest = ids.filter((x) => x !== id); rest.splice(Math.max(0, Math.min(rest.length, to)), 0, id); return rest; }

/** The demonstration car.  It never mixes with real entities and is always marked on the page. */
export function demoCar(now = new Date()) {
  const at = new Date(now); at.setMinutes(at.getMinutes() - 1);
  const iso = at.toISOString(), V = (v, u, src = "Chery Connect", more = {}) => ({ v, u, src, q: "ok", at: iso, ...more });
  const trip = (back, h, m, km, min, from, to) => { const s = new Date(now); s.setDate(s.getDate() - back); s.setHours(h, m, 0, 0); return { start: s.toISOString(), end: new Date(+s + min * 6e4).toISOString(), km, min, from, to }; };
  const ip = "iPointer", values = {
    battery: V(78, "%", ip), ev_range: V(72, "km", ip), fuel: V(65, "%"), fuel_range: V(640, "km"), total_range: V(712, "km", "calc"), odometer: V(12458, "km"), speed: V(0, "km/h"),
    charging: V(false, "", ip), charge_power: V(0, "kW", ip), charge_left: { q: "unavailable", src: ip }, v12: V(12.8, "V"), engine: V(false), locked: V(true),
    tire_fl: V(34, "psi", undefined, { st: "ok" }), tire_fr: V(34, "psi", undefined, { st: "ok" }), tire_rl: V(33, "psi", undefined, { st: "ok" }), tire_rr: V(34, "psi", undefined, { st: "ok" }),
    temp_in: V(23, "°C"), temp_out: V(31, "°C"), climate: V(false), cons_kwh: V(18.4), cons_l: V(5.8), dist_today: V(42.7, "km"), dist_month: V(864, "km"),
    location: V({ lat: 32.08, lon: 34.78, zone: "home", address: "תל אביב", demo: true }), service_left: V(8542, "km", "calc"),
    service_date: V("2027-04-15", "", "manual"), licence_date: V("2027-09-20", "", "manual"), insurance_date: V("2027-09-30", "", "manual"),
  };
  for (const k of ["hood", "trunk", ...WHEELS.flatMap((w) => [`door_${w}`, `window_${w}`])]) values[k] = V(false);
  return {
    id: "demo", demo: true, make: "chery", make_name: "Chery", model: "Tiggo 8 PHEV", year: 2026, type: "phev", name: "צ׳רי טיגו 8 PHEV", color: "white", track: true, tire: { front: 34, rear: 34, tolerance: 3 },
    values, alerts: [], notify: {}, updated: iso, v12_entity: null, connections: [{ name: "Chery Connect", state: "ok" }, { name: "iPointer", state: "ok" }],
    trips: [trip(1, 18, 37, 42.7, 58, "not_home", "home"), trip(2, 8, 21, 36.1, 51, "home", "not_home"), trip(3, 17, 5, 68.9, 72, "not_home", "home")],
    charges: demoCharges(now, [[1, 9.6, "power"], [4, 11.2, "power"]]), controls: { enabled: false, could: [] },
  };
}
const demoCharges = (now, list) => list.map(([back, kwh, how]) => { const s = new Date(now); s.setDate(s.getDate() - back); s.setHours(back ? 22 : 1, 10, 0, 0); return { start: s.toISOString(), end: new Date(+s + kwh * 5e5).toISOString(), kwh, how, from: 30, to: 80 }; });
/** One demonstration car of each make, with the numbers of the design brief. */
export function demoCars(now = new Date()) {
  const chery = demoCar(now), iso = chery.updated;
  const make = (src, base, o, drop) => {
    const V = (v, u = "", from = src, more = {}) => ({ v, u, src: from, q: "ok", at: iso, ...more }), values = {};
    for (const [k, v] of Object.entries(chery.values)) if (!["fuel", "fuel_range", "cons_l", "engine", ...drop].includes(k)) values[k] = has(v) && !["calc", "manual"].includes(v.src) ? { ...v, src } : v;
    return { ...chery, type: "ev", ...base, connections: [{ name: src, state: "ok" }], values: Object.assign(values, o(V)) };
  };
  const tires = (V, a) => Object.fromEntries(WHEELS.map((w, i) => [`tire_${w}`, V(a[i], "psi", undefined, { st: "ok" })]));
  const byd = make("BYD Vehicle", { id: "demo-byd", make: "byd", make_name: "BYD", model: "Seal U EV", name: "BYD Seal U EV", color: "silver", charges: demoCharges(now, [[0, 8.4, "power"], [2, 31.5, "power"], [6, 24.1, "level"]]) }, (V) => ({
    ...tires(V, [34, 34, 33, 34]), battery: V(82, "%"), ev_range: V(420, "km"), total_range: V(420, "km", "calc"), odometer: V(12458, "km"), charging: V(true), plugged: V(true), charge_power: V(7.2, "kW"), charge_left: V(84, "min"),
    temp_in: V(23, "°C"), temp_out: V(31, "°C"), cons_kwh: V(16.8), v12: V(12.8, "V"),
  }), []);
  const tesla = make("Tesla Fleet", { id: "demo-tesla", make: "tesla", make_name: "Tesla", model: "Model Y Long Range", name: "Tesla Model Y", color: "white", tire: { front: 42, rear: 42, tolerance: 3 }, charges: demoCharges(now, [[3, 38.2, "car"], [9, 41.7, "car"]]),
    controls: { enabled: false, could: ["lock", "climate", "seat_heat", "charge", "charge_limit", "charge_port", "sentry", "lights", "horn"] } }, (V) => ({
    ...tires(V, [42, 42, 41, 42]), battery: V(76, "%"), ev_range: V(441, "km"), total_range: V(441, "km", "calc"), odometer: V(28712, "km"), charging: V(false), plugged: V(false), charge_power: V(0, "kW"), charge_limit: V(80, "%"), port_open: V(false),
    temp_in: V(22, "°C"), temp_out: V(30, "°C"), cons_kwh: V(15.2), awake: V(false), sentry: V(true), keeper: V("off"), cabin_protect: V(true), seat_l: V("off"), seat_r: V("off"), wheel_heat: V("off"), software: V("2026.44.3"), update_ready: V(true),
    location: V({ lat: 32.07, lon: 34.82, zone: "not_home", address: "רמת גן", demo: true }),
  }), ["v12", "service_left", "service_date", "licence_date", "insurance_date"]);
  byd.trips = byd.trips.map((r, i) => ({ ...r, km: [42.7, 36.1, 68.9][i] })); tesla.trips = tesla.trips.map((r, i) => ({ ...r, km: [53.4, 47.8, 62.1][i] }));
  return [chery, byd, tesla];
}
