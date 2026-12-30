// INFINITIX CAR: the page of the home's cars.  It shows what vehicles.py read from the connected integrations; it sends nothing to a car.
import { esc, formatClock, locale } from "./util.js";
import { weatherHTML } from "./dashboard.js";
import { bgHTML, entryOf } from "./images.js";
import { demoCars, has, openings, chargeStats, ordered, moved } from "./carlogic.js";
import * as C from "./carparts.js";

const TABS = [["overview", "car"], ["status", "car"], ["charge", "bolt"], ["location", "pin"], ["maint", "wrench"], ["energy", "chart"], ["auto", "auto"], ["settings", "gear"]];
const PHONE = [["overview", "car"], ["status", "car"], ["charge", "bolt"], ["location", "pin"], ["maint", "wrench"], ["more", "more"]];
const PHONE_EV = PHONE.filter(([k]) => k !== "maint");
const IN_MORE = ["energy", "auto", "settings", "garage", "centre"];
const KEYS = {
  status: ["locked", "tire_fl", "tire_fr", "tire_rl", "tire_rr", "v12", "engine", "power_on", "speed", "climate", "temp_in", "temp_out", "temp_set", "odometer"],
  charge: ["battery", "ev_range", "charging", "charge_state", "charge_power", "charge_left", "charge_energy", "charge_volt", "charge_amp", "plugged", "charge_limit", "port_open", "capacity_left"], energy: ["fuel", "fuel_range", "ev_range", "total_range", "odometer", "dist_today", "dist_month", "cons_kwh", "cons_l"],
  maint: ["service_date", "service_left", "licence_date", "insurance_date"],
};
const keep = (k, v) => { try { return v === undefined ? localStorage.getItem(`infinitix.car.${k}`) : localStorage.setItem(`infinitix.car.${k}`, v); } catch { return null; } };

export async function loadCar(app) {
  if (!app._carOn) return;
  try { app._car = await app.callWS({ type: "infinitix/car/get" }); } catch { app._car ||= { enabled: false, vehicles: [] }; }
  if (!app._hass.__demo && !app._carUnsub) {
    app._carUnsub = () => {};
    app._hass.connection.subscribeMessage((r) => { app._car = r; repaint(app); }, { type: "infinitix/car/subscribe" }).then((u) => { app._carUnsub = u; }).catch(() => { app._carUnsub = null; });
  }
  repaint(app);
}
export const stopCar = (app) => { try { app._carUnsub?.(); } catch { /* ignore */ } app._carUnsub = null; };
/** New values: redraw quietly, but never under a finger (an open list or a focused field). */
function repaint(app) {
  if (app._view.name === "home") { const t = app._app.querySelector(".car-tile"); if (t) t.outerHTML = carTileHTML(app); else if (app._car?.vehicles?.length || app._car?.demo) app.render(); return; }
  if (app._view.name !== "car" || app._modal || app._drawer || app.shadowRoot.activeElement?.tagName === "SELECT") return;
  app._carStill = true; app.render(); app._carStill = false;
}
const cars = (app) => { const d = app._car; return d ? ordered([...d.vehicles, ...(d.demo ? demoCars() : [])], (keep("order") || "").split(",")) : []; };

function context(app, only) {
  const list = cars(app), car = only || list.find((c) => c.id === (app._carId || keep("id"))) || list[0], w = app.getBoundingClientRect().width || window.innerWidth;
  const look = keep("look"), dark = look ? look === "dark" : app.classList.contains("dark"), t = app.t, key = car && `car:${car.id}`;
  return {
    app, t, lang: app.lang, rtl: app.dir === "rtl", dark, ev: !!car && !car.values.fuel && !!car.values.battery, kind: w < 640 ? "phone" : w < 1100 ? "mid" : "wide", cars: list, car, v: car?.values, unit: keep("unit") || "psi", home: app._hass.config,
    zone: (z) => app._hass.states[`zone.${z}`]?.attributes?.friendly_name || z, photo: car && !car.demo && entryOf(app, key)?.file ? bgHTML(app, key, { thumb: false, plain: true }) : "", tab: app._carTab || "overview",
  };
}

const date = (x) => new Intl.DateTimeFormat(locale(x.lang), { weekday: "short", day: "numeric", month: "long", year: "numeric" }).format(new Date());
const sources = (x) => [...new Set((["garage", "centre"].includes(x.tab) ? x.cars : [x.car]).flatMap((c) => c.connections))].filter((c) => c.state !== "missing").map((c) => c.name).filter((n, i, a) => a.indexOf(n) === i).join(" + ");
const evHead = (x) => (x.v.v12 && x.v.v12.q !== "unsupported" ? C.v12(x) : x.v.awake && x.v.awake.q !== "unsupported" ? C.awake(x) : "");
const foot = (x) => `<div class="cfoot">${x.car.demo ? `* ${esc(x.t("car_demo_note"))} • ` : ""}${sources(x) ? esc(x.t("car_sources", { s: sources(x) })) : ""}</div>`;
const nav = (x, items, cls, pre) => `<nav class="${cls}" aria-label="${esc(x.t("car_title"))}">${items.map(([k, i]) => `<button data-act="car-tab" data-tab="${k}" ${x.tab === k || (k === "more" && (IN_MORE.includes(x.tab) || (x.ev && x.tab === "maint"))) ? 'aria-current="page"' : ""}>${C.ic(i)}<span>${esc(x.t(pre + k))}</span></button>`).join("")}</nav>`;
const rows = (...r) => r.map((cards) => `<div class="crow${cards.q ? " q" : ""}" style="${cards.h ? `flex:${cards.h} 1 auto;min-height:calc(var(--u) * ${cards.h})` : ""}">${cards.filter(Boolean).join("")}</div>`).join("");
const H = (h, ...a) => Object.assign(a, { h });

function wideTop(x) {
  const time = `<div class="cclock"><b data-clock>${formatClock(new Date(), x.lang)}</b><span dir="auto">${esc(date(x))}</span></div>`, wx = `<div class="cwx">${weatherHTML(x.app, x.app._vcfg())}</div>`;
  const tools = `${C.bell(x)}<button class="cib" data-act="car-tab" data-tab="settings" aria-label="${esc(x.t("car_t_settings"))}">${C.ic("gear")}</button>${C.themeBtn(x)}`;
  const home = x.cars.length > 1 ? `<button class="chome" data-act="car-tab" data-tab="garage" ${x.tab === "garage" ? 'aria-current="page"' : ""}>${C.ic("car")}<span>${esc(x.t("car_garage"))}</span></button>` : `<button class="chome" data-act="go-home">${C.ic("home")}<span>${esc(x.t("car_home"))}</span></button>`;
  const brand = `<div class="cbrand">${C.logo(x)}<div class="cmod">${x.dark ? "" : C.ic("car")}<span>${x.dark ? "CAR" : esc(x.t("car_module"))}</span></div></div>`;
  return `<header class="ctop1">${x.dark ? `<div class="sd">${time}${wx}</div>${brand}<div class="sd r">${tools}${home}</div>` : `<div class="sd">${home}${tools}</div>${brand}<div class="sd r">${time}${wx}</div>`}</header>`;
}
const conBox = (x) => `<div class="cconbox">${C.conPill(x)}${C.conList(x)}</div>`;

/** An electric car: no fuel card, so the first row is battery, charging, distance and 12V (or awake / asleep). */
function evOverview(x) {
  const pill = `<div class="cconbox">${C.conPill(x)}${C.conList(x)}</div>`;
  if (x.kind === "wide") return `<div class="chero evh">${C.flow(x)}${C.picture(x)}<div class="chinfo">${C.maker(x)}${C.title(x)}<div>${pill}${C.updated(x)}</div></div></div>
    ${rows(H(134, C.battery(x), C.evCharge(x), C.odo(x), evHead(x)), H(210, C.status(x), C.tires(x), C.location(x)), H(182, C.climate(x), C.energy(x), C.trips(x), C.maint(x)))}`;
  const hero = `<div class="cphero evp">${C.maker(x)}${C.title(x)}<div class="evpic">${C.flow(x)}${C.picture(x)}</div><div class="evcon">${C.conPill(x)}${x.car.connections.map((c) => `<span>${C.ic("cloud")}<bdi>${esc(c.name)}</bdi></span>`).join("")}</div>${C.updated(x)}</div>`;
  const two = [C.odo(x), evHead(x)];
  if (x.kind === "mid") return `${hero}${rows([C.battery(x), C.evCharge(x)], two, [C.status(x), C.tires(x)], [C.climate(x), C.location(x)], [C.maint(x), C.trips(x)], [C.energy(x)])}`;
  return `${hero}${rows([C.battery(x)], two, [C.evCharge(x)], [C.status(x), C.tires(x)], [C.climate(x), C.location(x)], [C.maint(x), C.trips(x)])}`;
}
function overview(x) {
  if (x.ev) return evOverview(x);
  if (x.kind === "wide" && x.dark) return `<div class="chero">${C.picture(x)}<div class="chinfo">${C.maker(x)}${C.title(x)}<div>${conBox(x)}${C.updated(x)}</div></div></div>
    ${rows(H(134, C.battery(x), C.fuel(x), C.range(x), C.charging(x)), H(210, C.status(x), C.tires(x), `<div class="cmain" style="flex:481 1 0"><div class="crow" style="flex:1">${C.odo(x)}${C.v12(x)}</div>${C.location(x).replace('class="ccard loc"', 'class="ccard loc" style="flex:1.2 1 auto"')}</div>`), H(182, C.climate(x), C.energy(x), C.trips(x), C.maint(x)))}`;
  if (x.kind === "wide") return `<div class="chero">${C.picture(x)}<div class="chinfo"><div>${C.maker(x)}${C.title(x)}</div><div>${conBox(x)}${C.updated(x)}</div></div><div class="ccard cbigr">${C.range(x)}<div class="cc">${C.odo(x)}${C.v12(x)}</div></div></div>
    ${rows(H(150, C.battery(x), C.fuel(x), C.charging(x)), H(210, C.status(x), C.tires(x), C.climate(x), C.location(x)), H(130, C.energy(x), C.trips(x), C.maint(x)))}`;
  const hero = `<div class="cphero">${C.picture(x)}<div class="cpmod">${C.ic("car")}<span>${esc(x.t("car_module"))}</span></div><div class="in">${C.title(x)}${x.car.connections.length ? `<div class="cconbox">${C.conList(x, x.dark || x.kind === "mid")}</div>` : C.conPill(x)}${C.updated(x)}</div></div>`;
  const q = Object.assign(C.quickRow(x), { q: true });
  if (x.kind === "mid") return `${hero}${rows([C.battery(x), C.fuel(x)], q, [C.status(x), C.tires(x)], [C.climate(x), C.location(x)], x.dark ? [C.v12(x), C.odo(x)] : [], [C.maint(x), C.trips(x)], [C.energy(x), C.charging(x)])}`;
  return `${hero}${rows([C.battery(x), C.fuel(x)], q, [C.status(x, x.dark ? C.climateMini(x) : ""), C.tires(x)], x.dark ? [C.v12(x, true), C.location(x)] : [C.climate(x), C.location(x)], [C.maint(x), C.trips(x)])}`;
}

function history(x) {
  const a = x.app, id = x.car.id;
  if (a._carHist?.id !== id) {
    a._carHist = { id, pts: null };
    const done = (pts) => { if (a._carHist?.id === id) { a._carHist.pts = pts; if (a._view.name === "car") repaint(a); } };
    if (x.car.demo) setTimeout(() => done(Array.from({ length: 28 }, (_, i) => [Date.now() - (27 - i) * 216e5, 12.6 + 0.2 * Math.sin(i / 2) + (i % 5) * 0.03])), 0);
    else if (!x.car.v12_entity) setTimeout(() => done([]), 0);
    else a.callWS({ type: "history/history_during_period", start_time: new Date(Date.now() - 7 * 864e5).toISOString(), entity_ids: [x.car.v12_entity], minimal_response: true, no_attributes: true })
      .then((r) => done((r[x.car.v12_entity] || []).map((p) => [(p.lc ?? p.lu) * 1000, Number(p.s)]).filter((p) => Number.isFinite(p[1])))).catch(() => done([]));
  }
  return `<section class="ccard"><h2>${esc(x.t("car_v12_hist"))}</h2>${C.line(x, a._carHist.pts)}<p class="cnote">${esc(x.t("car_v12_note"))}</p></section>`;
}
const note = (x, k) => `<p class="cnote">${esc(x.t(k))}</p>`;
const NOTIFY = ["charge_done", "low_battery", "low_fuel", "tire", "v12", "docs", "unlocked"];
const seg = (x, act, key, cur, items) => `<section class="ccard"><h2>${esc(x.t(key))}</h2><div class="cbtns" role="group">${items.map(([v, l]) => `<button class="cbtn" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${esc(l)}</button>`).join("")}</div></section>`;
const PAGES = {
  status: (x) => [C.status(x), C.tires(x), C.climate(x), ...(x.ev && (!x.v.v12 || x.v.v12.q === "unsupported") ? [] : [C.v12(x, x.dark), history(x)]), C.software(x), C.security(x), C.table(x, KEYS.status), !x.car.tire.front && !x.car.tire.rear ? note(x, "car_tire_none") : "", note(x, "car_ro")],
  charge: (x) => [C.battery(x), x.ev ? C.evCharge(x) : C.charging(x), x.v.battery ? `<button class="cbtn w" data-act="car-tab" data-tab="centre">${C.ic("bolt")}${esc(x.t("car_t_centre"))}</button>` : "", C.table(x, KEYS.charge).replace("ccard ctab", "ccard ctab w"), note(x, "car_ro")],
  location: (x) => {
    const l = x.v.location;
    return [`<div class="w">${C.location(x, true)}</div>`, has(l) && !l.v.demo ? `<div class="w"><a class="cbtn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=${l.v.lat},${l.v.lon}">${C.ic("pin")}${esc(x.t("car_open_map"))}</a><p class="cnote">${esc(x.t("car_map_note"))}</p></div>` : "", C.trips(x, 20).replace("ccard trp", "ccard trp w"), note(x, "car_trips_note"), note(x, "car_loc_note")];
  },
  maint: (x) => [C.maint(x, true).replace("ccard mnt", "ccard mnt w"), C.software(x).replace("ccard sfw", "ccard sfw w"), C.table(x, KEYS.maint).replace("ccard ctab", "ccard ctab w")],
  energy: (x) => [C.fuel(x) || C.battery(x), C.range(x), C.energy(x), C.odo(x), C.table(x, KEYS.energy).replace("ccard ctab", "ccard ctab w")],
  auto: (x) => [`<section class="ccard cauto w"><p class="cnote">${esc(x.t("car_auto_note"))}</p><ul>${NOTIFY.filter((k) => !(k === "v12" && x.ev && (!x.v.v12 || x.v.v12.q === "unsupported")) && !(k === "low_fuel" && !x.v.fuel) && !(["low_battery", "charge_done"].includes(k) && !x.v.battery)).map((k) => `<li class="${x.car.notify?.[k] === false ? "off" : ""}">${C.ic(x.car.notify?.[k] === false ? "power" : "bell")}<span>${esc(x.t(`car_n_${k}`))}${x.car.notify?.[k] === false ? ` <small>(${esc(x.t("car_auto_off"))})</small>` : ""}</span></li>`).join("")}</ul><div class="cbtns"><button class="cbtn p" data-act="mn-open">${esc(x.t("car_auto_mine"))}</button></div></section>`, C.controls(x), note(x, "car_ro")],
  garage: (x) => x.cars.map((c, i) => C.garageCard({ ...context(x.app, c), kind: "phone" }, i, x.cars.length)).concat(x.cars.some((c) => c.values.battery) ? `<button class="cbtn w" data-act="car-tab" data-tab="centre">${C.ic("bolt")}${esc(x.t("car_t_centre"))}</button>` : "", x.cars.length > 1 ? note(x, "car_garage_note") : ""),
  centre: (x) => { const list = x.cars.filter((c) => c.values.battery); return [C.centre(x, list.map((c) => context(x.app, c)), chargeStats(list), x.app._car?.price)]; },
  settings: (x) => [seg(x, "car-unit", "car_unit", x.unit, [["psi", "PSI"], ["bar", "Bar"], ["kpa", "kPa"]]), seg(x, "car-look", "car_theme", keep("look") || "", [["", x.t("car_th_auto")], ["dark", x.t("car_th_dark")], ["light", x.t("car_th_light")]]),
    `<section class="ccard w"><h2>${esc(x.t("car_manage"))}</h2><p class="cnote">${esc(x.t(x.app._isAdmin ? "car_manage_d" : "car_admin_only"))}</p>${x.app._isAdmin ? `<div class="cbtns"><button class="cbtn p" data-act="cs-open">${C.ic("gear")}${esc(x.t("car_manage"))}</button></div>` : ""}</section>`],
  more: (x) => [...(x.cars.length > 1 ? [["garage", "car"]] : []), ...(x.v.battery ? [["centre", "bolt"]] : []), ...(x.ev ? [["maint", "wrench"]] : []), ["energy", "chart"], ["auto", "auto"], ["settings", "gear"]].map(([k, i]) => `<button class="cbtn w" style="min-height:56px;justify-content:flex-start" data-act="car-tab" data-tab="${k}">${C.ic(i)}${esc(x.t(`car_t_${k}`))}</button>`).concat(`<button class="cbtn w" style="min-height:56px;justify-content:flex-start" data-act="go-home">${C.ic("home")}${esc(x.t("car_home"))}</button>`),
};

/** Swipe between cars on the picture; drag a card in the garage.  Listened to once, on the page itself. */
function bind(app) {
  if (app._carBound) return;
  app._carBound = true;
  const root = app._app, at = (e) => e.target.closest?.(".gar"); let from = null, drag = null;
  root.addEventListener("touchstart", (e) => { from = e.target.closest?.(".cphero,.chero") ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  root.addEventListener("touchend", (e) => {
    if (!from || app._view.name !== "car") return;
    const dx = e.changedTouches[0].clientX - from[0], dy = e.changedTouches[0].clientY - from[1]; from = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
    const x = context(app), i = x.cars.findIndex((c) => c.id === x.car.id) + ((dx > 0) === x.rtl ? 1 : -1);
    if (x.cars[i]) choose(app, x.cars[i].id);
  }, { passive: true });
  root.addEventListener("dragstart", (e) => { drag = at(e)?.dataset.car || null; if (drag) { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", drag); } });
  root.addEventListener("dragover", (e) => { if (drag && at(e)) e.preventDefault(); });
  root.addEventListener("drop", (e) => { const to = at(e)?.dataset.car; if (drag && to && to !== drag) { e.preventDefault(); const ids = cars(app).map((c) => c.id); order(app, moved(ids, drag, ids.indexOf(to))); } drag = null; });
}
const order = (app, ids) => { keep("order", ids.join(",")); app.render(); };
const choose = (app, id) => { app._carId = id; keep("id", id); app.render(); };

export function carPageHTML(app) {
  bind(app);
  const x = context(app), cls = `car ${x.dark ? "dk" : "lt"} ${app._carStill ? "still" : ""}`, open = `<main class="content ${cls}" style="padding:0" data-dir="${app.dir}">`;
  if (!x.car) return `${open}<div class="cin phone"><div class="cphead"><div></div>${C.logo(x)}<div></div></div><div class="cempty" dir="${app.dir}">${C.ic("car")}<h2>${!app._carOn ? esc(app.t("car_off_title")) : app._car ? esc(app.t("car_empty")) : "…"}</h2><p>${app._car || !app._carOn ? esc(app.t("car_empty_d")) : ""}</p>${app._isAdmin ? `<button class="cbtn p" data-act="cs-open">${esc(app.t("car_manage"))}</button>` : ""}<button class="cbtn" data-act="go-home">${esc(app.t("car_home"))}</button></div></div></main>`;
  const body = x.tab === "overview" ? overview(x) : `<div class="cbody"><div class="cttl"><h1>${esc(x.t(x.tab === "more" ? "car_m_more" : `car_t_${x.tab}`))}</h1>${["garage", "centre"].includes(x.tab) ? "" : `<div class="csub">${esc(x.car.name)}</div>`}${x.car.demo ? `<span class="cdemo">${esc(x.t("car_demo"))}</span>` : ""}</div><div class="cgrid g-${x.tab}">${PAGES[x.tab](x).join("")}</div></div>`;
  if (x.kind === "phone") return `${open}<div class="cin phone"><header class="cphead"><div><button class="cib" data-act="dm-open" aria-label="${esc(x.t("dm_menu"))}">${C.ic("menu")}</button>${C.bell(x)}</div>${C.logo(x)}<div>${C.themeBtn(x)}${x.cars.length > 1 ? `<button class="cib" data-act="car-tab" data-tab="garage" aria-label="${esc(x.t("car_garage"))}">${C.ic("car")}</button>` : `<button class="cib" data-act="go-home" aria-label="${esc(x.t("car_home"))}">${C.ic("home")}</button>`}</div></header><div class="cmain">${body}</div>${nav(x, x.ev ? PHONE_EV : PHONE, "cbot", "car_m_")}${foot(x)}</div></main>`;
  return `${open}<div class="cin ${x.kind}">${wideTop(x)}<div class="cwide">${nav(x, TABS, "cside", "car_t_")}<div class="cmain">${body}</div></div>${foot(x)}</div></main>`;
}


/** The way in from the home page: name, charge or fuel, and a warning when there is one. */
export function carTileHTML(app) {
  const c = app._carOn && cars(app)[0];
  if (!c) return "";
  const { t } = app, b = c.values.battery, fl = c.values.fuel, l = openings(c.values).lock;
  const bits = [has(b) ? `${t("car_battery")} ${b.v}%` : "", has(fl) ? `${t("car_fuel")} ${fl.v}%` : "", l.st === "closed" ? t("car_locked") : l.st === "open" ? t("car_unlocked") : ""].filter(Boolean);
  return `<button class="car-tile" data-act="car-open">${C.ic("car")}<span><b>${esc(c.name)}</b>${c.demo ? ` <small style="display:inline">(${esc(t("car_demo"))})</small>` : ""}<small>${esc(c.alerts.length ? C.alertText({ t, unit: keep("unit") || "psi" }, c.alerts[0]) : bits.join(" • ") || t("car_never"))}</small></span></button>`;
}

export function carAct(app, act, el) {
  if (act === "car-open") { app._carTab = "overview"; if (!app._car) loadCar(app); return app._go({ name: "car" }); }
  if (act === "car-tab") { app._carTab = el.dataset.tab; app._viewKey = null; app.render(); return app._app.querySelector(".content")?.scrollTo?.(0, 0); }
  if (act === "car-choose") { app._carTab = "overview"; return choose(app, el.dataset.id); }
  if (act === "car-move") return order(app, moved(cars(app).map((c) => c.id), el.dataset.id, Number(el.dataset.to)));
  if (act === "car-pick") { app._carId = el.value; keep("id", el.value); el.blur(); }
  else if (act === "car-unit") keep("unit", el.dataset.v);
  else if (act === "car-look") keep("look", el.dataset.v ?? (context(app).dark ? "light" : "dark"));
  else if (act === "car-read") { app.toast(app.t("car_refreshed")); return loadCar(app); }
  app.render();
}
