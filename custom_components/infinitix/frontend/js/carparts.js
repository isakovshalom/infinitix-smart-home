// INFINITIX CAR, the parts of the page: icons, drawings and cards.  Everything is live HTML/SVG; the pictures are only the car itself.
import { esc } from "./util.js";
import { has, missing, num, day, when, minutes, pressure, openings, fromHome, connection } from "./carlogic.js";
import { pictureHTML, topOf } from "./carpicture.js";

const B = (n) => new URL(`../brand/car/${n}`, import.meta.url).href;
const P = {
  car: '<path d="M4 16v2.4M20 16v2.4M3.2 16h17.6v-3.6l-2-1.9-1.7-4.3A1.8 1.8 0 0 0 15.4 5H8.600a1.800 1.800 0 0 0-1.700 1.200L5.200 10.500l-2 1.900zM5.200 10.500h13.600M6.300 13.200h2M15.700 13.200h2"/>',
  bolt: '<path d="M13.200 2.500 5 13.500h6L10.400 21.500 19 10.200h-6.200z"/>',
  fuel: '<path d="M4.500 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h13M7 6.500h5v4H7zM14.500 12h1.500a1.500 1.500 0 0 1 1.500 1.500v3a1.500 1.500 0 0 0 3 0V9l-3-3"/>',
  road: '<path d="M8 4 3.500 20M16 4l4.500 16M12 4.500v3M12 10.500v3M12 16.500v3"/>',
  plug: '<path d="M9 3v5M15 3v5M6.500 8h11v3.500a5.500 5.500 0 0 1-11 0zM12 17v4"/>',
  gauge: '<path d="M4.500 18.500a9 9 0 1 1 15 0zM12 14.500l3.500-5M7 13.500h.01M12 8h.01M17 13.500h.01"/>',
  battery: '<path d="M3 7.500h18v11.500H3zM5.500 7.500V5h3v2.500M15.500 7.500V5h3v2.500M6 13h4M14.500 13h4M16.500 11v4"/>',
  pin: '<path d="M12 21.500s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z"/><circle cx="12" cy="9.500" r="2.500"/>',
  fan: '<circle cx="12" cy="12" r="1.600"/><path d="M12 10.400c-1-3 .2-6.900 3-6.900 2.900 0 2.600 4.200-1.600 7.700M13.600 12c3-1 6.900.2 6.900 3 0 2.900-4.200 2.600-7.700-1.600M12 13.600c1 3-.2 6.900-3 6.900-2.900 0-2.600-4.200 1.600-7.700M10.400 12c-3 1-6.900-.2-6.900-3 0-2.900 4.200-2.600 7.700 1.600"/>',
  wrench: '<path d="M14.500 6.500a4.500 4.500 0 0 1 5.800-3.300l-2.800 2.800 2.500 2.500 2.800-2.800a4.500 4.500 0 0 1-6 5.600L8 20a2.500 2.500 0 0 1-3.500-3.500l8.700-8.700" transform="translate(-1 .5)"/>',
  chart: '<path d="M5 20v-6h3v6zM10.500 20V9h3v11zM16 20V4h3v16z"/>',
  auto: '<circle cx="12" cy="6" r="3"/><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M10.500 8.600 7.500 14.400M13.500 8.600l3 5.800M9 17h6"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><path d="M10.300 3h3.400l.5 2.600 1.700 1 2.500-.9 1.700 2.900-2 1.700v2l2 1.700-1.700 2.900-2.500-.9-1.700 1-.5 2.600h-3.400l-.5-2.600-1.700-1-2.500.9-1.700-2.900 2-1.700v-2l-2-1.700 1.700-2.900 2.500.9 1.700-1z" transform="translate(0 .2)"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 20.500a2.200 2.200 0 0 0 4 0M12 5V3"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.200"/>', chev: '<path d="m9 5 7 7-7 7"/>', down: '<path d="m6 9 6 6 6-6"/>',
  wifi: '<path d="M3 9.500a13 13 0 0 1 18 0M6.200 13a8.500 8.500 0 0 1 11.600 0M9.300 16.300a4 4 0 0 1 5.400 0M12 19.500h.01"/>',
  cloud: '<path d="M7 18.500a4.500 4.500 0 0 1-.4-9 6 6 0 0 1 11.300 1.200A4 4 0 0 1 17.500 18.500z"/>', tower: '<path d="M12 9v3M9 21l3-9 3 9M10 18h4M8.500 12a5 5 0 0 1 0-6.500M15.500 12a5 5 0 0 0 0-6.500M6 14.500a8.500 8.500 0 0 1 0-11.500M18 14.500a8.500 8.500 0 0 0 0-11.500"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.300-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.300 4L20 15M20 20v-5h-5"/>',
  lock: '<path d="M5 11h14v10H5zM8 11V7.500a4 4 0 0 1 8 0V11M12 15v2.500"/>', unlock: '<path d="M5 11h14v10H5zM8 11V7.500a4 4 0 0 1 7.700-1.500M12 15v2.500"/>',
  hood: '<path d="M2.500 15.500v-2.500l4-1.500 3-3.500h6l3.500 3.500 2.500 1v3H19M5 15.500h-2.500M9 15.500h6M3 11l5-3.500"/><circle cx="7" cy="16" r="1.900"/><circle cx="17" cy="16" r="1.900"/>',
  trunk: '<path d="M2.500 15.500v-2.500l4-1.500 3-3.500h6l3.500 3.500 2.500 1v3H19M5 15.500h-2.500M9 15.500h6M16.500 8l4.500-2.500"/><circle cx="7" cy="16" r="1.900"/><circle cx="17" cy="16" r="1.900"/>',
  doors: '<path d="M5 20V11l5.500-7H19v16zM5 11.500h14M14.500 15H17"/>', windows: '<path d="M4 18v-6l5-6h11v12zM4 13.500h16"/>',
  tire: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.500"/><circle cx="12" cy="12" r="1.500"/><path d="M12 6.500v4M6.800 10.300l3.800 1.200M8.800 16.500l2.300-3.300M15.200 16.500l-2.300-3.300M17.200 10.300l-3.800 1.200"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.300 2.800 2.800L16 9.500"/>', warn: '<path d="M12 3.500 22 20.500H2zM12 10v4.500M12 17.500h.01"/>', cal: '<path d="M4 6h16v14.500H4zM4 10.500h16M8 3.500V7M16 3.500V7M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>',
  doc: '<path d="M5 3.500h10l4 4v13H5zM8.500 9h4M8.500 13h7M8.500 17h7"/>', shield: '<path d="M12 3 4.500 6v5.500c0 5 3.500 8 7.500 9.500 4-1.500 7.500-4.500 7.500-9.500V6zM8.800 11.800l2.300 2.300 4.200-4.300"/>', power: '<path d="M12 3v8M7 6.500a8 8 0 1 0 10 0"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M5.300 18.700 7 17M17 7l1.700-1.700"/>', moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>', home: '<path d="m3 11 9-7.500 9 7.500M5.500 9.500V20h13V9.500M10 20v-6h4v6"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.500l3.500 2"/>',
};
export const ic = (n, cls = "") => `<svg class="ci ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ""}</svg>`;
const box = (n, tone = "") => `<span class="cbox ${tone}">${ic(n)}</span>`;
const FLAG = '<svg class="cflag" viewBox="0 0 44 32" role="img" aria-label="Israel"><rect width="44" height="32" rx="3" fill="#fff"/><path d="M0 4h44v5H0zM0 23h44v5H0z" fill="#0b4fc4"/><path d="m22 10.500 4.800 8.300h-9.600zM22 21.500l-4.800-8.300h9.600z" fill="none" stroke="#0b4fc4" stroke-width="1.300"/></svg>';

const old = (x, v) => (v?.q === "stale" ? `<i class="cold" title="${esc(x.t("car_stale"))}">${ic("clock")}<span class="sr">${esc(x.t("car_stale"))}</span></i>` : "");
const miss = (x, v) => `<span class="cmiss">${esc(missing(v, x.t))}</span>`;
const n = (x, v, unit = "", d = 0) => (has(v) ? `<bdi>${esc(num(v.v, x.lang, d))}</bdi>${unit ? ` <small>${esc(unit)}</small>` : ""}${old(x, v)}` : miss(x, v));
const pct = (x, v) => (has(v) ? `<bdi dir="ltr">${esc(num(v.v, x.lang))}%</bdi>${old(x, v)}` : miss(x, v));
const temp = (x, v) => (has(v) ? `<bdi dir="ltr">${esc(num(v.v, x.lang))}°C</bdi>${old(x, v)}` : miss(x, v));
const unitVal = (x, v, unit, d = 1) => (has(v) ? `<bdi dir="ltr">${esc(num(v.v, x.lang, d))} ${unit}</bdi>${old(x, v)}` : miss(x, v));
const src = (x, v) => (v?.src === "manual" ? x.t("car_manual") : v?.src === "calc" ? x.t("car_calc") : v?.src || "");
const srcs = (x, ...vs) => { const s = [...new Set(vs.filter(has).map((v) => src(x, v)))].join(" + "); return s ? `<span class="csrc">${esc(s)}</span>` : ""; };
/** A card.  `tab` makes the whole card open its page. */
const card = (cls, body, tab = "") => `<section class="ccard ${cls}">${body}${tab ? `<button class="cgo" data-act="car-tab" data-tab="${tab[0]}" aria-label="${esc(tab[1])}"></button>` : ""}</section>`;
const T = (x, k) => esc(x.t(k));

// ---- header parts
export const logo = (x) => `<button class="clogo" data-act="go-home" aria-label="INFINITIX"><img src="${new URL(`../brand/infinitix-logo${x.dark ? "-dark" : ""}.png`, import.meta.url).href}" alt=""><span dir="ltr">${T(x, "car_tagline")}</span></button>`;
export const bell = (x) => `<button class="cib" data-act="car-tab" data-tab="maint" aria-label="${T(x, "car_maint")}">${ic("bell")}${x.car?.alerts.length ? `<b class="cdot">${x.car.alerts.length}</b>` : ""}</button>`;
export const themeBtn = (x) => `<button class="cib" data-act="car-look" aria-label="${T(x, "car_theme_btn")}">${ic(x.dark ? "sun" : "moon")}</button>`;

const conState = { ok: ["good", "car_c_ok"], partly: ["warn", "car_c_partly"], offline: ["bad", "car_c_offline"], none: ["idle", "car_c_none"] };
export const conPill = (x) => { const [tone, k] = conState[connection(x.car)]; return `<span class="cpill ${tone}"><i></i>${T(x, k)}</span>`; };
const conRow = (x, c, name = false) => {
  const tone = { ok: "good", stale: "warn", offline: "bad", missing: "idle" }[c.state];
  return `<div class="ccon ${tone}"><i></i><bdi>${esc(c.name)}</bdi>${name ? `<b>${T(x, `car_c_${c.state}`)}</b>` : `<span class="sr">${T(x, `car_c_${c.state}`)}</span>`}${ic(c.name === "iPointer" ? "tower" : "cloud")}</div>`;
};
export const conList = (x, name) => x.car.connections.map((c) => conRow(x, c, name)).join("");
export const updated = (x) => `<div class="cupd"><span>${esc(x.car.updated ? x.t("car_updated", { w: when(x.car.updated, x.t) }) : x.t("car_never"))}</span><button class="cib sm" data-act="car-read" aria-label="${T(x, "car_refresh")}">${ic("sync")}</button></div>`;
export const title = (x) => {
  const c = x.car, sub = [c.make_name, c.model, c.year].filter(Boolean).join(" ");
  const name = x.cars.length > 1 ? `<label class="cpick"><span class="sr">${T(x, "car_pick")}</span><select data-act="car-pick">${x.cars.map((o) => `<option value="${esc(o.id)}" ${o.id === c.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>${ic("down")}</label>` : `<h1>${esc(c.name)}</h1>`;
  return `<div class="cttl">${name}<div class="csub"><bdi>${esc(sub)}</bdi>${c.connections.some((k) => k.name === "Chery Connect") ? FLAG : ""}</div>${c.demo ? `<span class="cdemo">${T(x, "car_demo")}</span>` : ""}</div>`;
};
export const maker = (x) => `<div class="cmaker" dir="ltr">${esc(x.car.make_name.toUpperCase())}</div>`;   // text, not the maker's logo: the logo file belongs to the maker
export const picture = (x) => pictureHTML(x.car, { dark: x.dark, wide: x.kind === "wide", photo: x.photo });

// ---- cards
const bar = (v, tone) => `<div class="cbar ${tone} ${has(v) ? "" : "none"}" ${has(v) ? `role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v.v}"` : ""}><i style="transform:scaleX(${has(v) ? v.v / 100 : 0})"></i></div>`;
const level = (x, cls, icon, head, en, v, range, rangeKey, tone) => card(`lv ${cls}`, `<header>${box(icon, x.dark ? tone : tone)}<div><h2>${T(x, head)}</h2>${x.dark && x.kind !== "phone" ? "" : srcs(x, v)}</div></header>
  <div class="cbig">${pct(x, v)}</div>${bar(v, has(v) && v.v <= (cls === "bat" ? 20 : 10) ? "low" : tone)}<p>${T(x, rangeKey)}: ${n(x, range, x.t("car_km"))}</p>`, [cls === "bat" ? "charge" : "energy", x.t(head)]);
export const battery = (x) => (x.v.battery ? level(x, "bat", "bolt", "car_battery", "", x.v.battery, x.v.ev_range, "car_ev_range", "green") : "");
export const fuel = (x) => (x.v.fuel ? level(x, "fue", "fuel", "car_fuel", "", x.v.fuel, x.v.fuel_range, "car_fuel_range", "blue") : "");
const chargeText = (x) => { const v = x.v.charging; return has(v) ? `<span class="cchip ${v.v ? "good" : ""}">${T(x, v.v ? "car_ch_on" : "car_ch_off")}</span>` : miss(x, v); };
const dash = (x, v, f) => (has(v) && !(x.v.charging && has(x.v.charging) && !x.v.charging.v) ? f(v) : has(v) ? "—" : v?.q === "unsupported" ? miss(x, v) : "—");   // not charging: there is no power or time to tell
const power = (x) => dash(x, x.v.charge_power, (v) => unitVal(x, v, "kW")), left = (x) => dash(x, x.v.charge_left, (v) => esc(minutes(v.v, x.t)));
export const range = (x) => card("rng", `<header>${box("road")}<h2>${T(x, "car_total_range")}</h2></header><div class="cbig">${n(x, x.v.total_range, x.t("car_km"))}</div>`, ["energy", x.t("car_total_range")]);
export const charging = (x) => (!x.v.charging ? "" : x.dark
  ? card("chg", `<div class="a"><header>${box("plug")}<div><h2>${T(x, "car_charging")}</h2>${chargeText(x)}</div></header></div><div class="b"><p>${T(x, "car_charge_power")}</p><b>${power(x)}</b><hr><p>${T(x, "car_charge_left")} <b>${left(x)}</b></p></div>`, ["charge", x.t("car_charging")])
  : card("chg", `<div class="m"><header>${box("plug", "blue")}<div><h2>${T(x, "car_charging")}</h2>${chargeText(x)}</div></header><div class="k"><div><p>${T(x, "car_charge_power")}</p><b>${power(x)}</b></div><div><p>${T(x, "car_charge_left")}</p><b>${left(x)}</b></div></div></div><img src="${B("charger-light.webp")}" alt="" loading="lazy">`, ["charge", x.t("car_charging")]));

const gLabel = { hood: ["car_closed", "car_open"], trunk: ["car_closed", "car_open"], doors: ["car_closed_fp", "car_open_fp"], windows: ["car_closed_mp", "car_open_mp"], lock: ["car_locked", "car_unlocked"] };
const stText = (x, k, g) => (g.st === "quiet" ? T(x, "car_none_open") : g.st === "open" && !g.n && ["doors", "windows"].includes(k) ? T(x, "car_open_some") : g.st === "closed" ? T(x, gLabel[k][0]) : g.st === "open" || g.st === "alert" ? esc(x.t(gLabel[k][1], { n: g.n })) : esc(missing(g.v, x.t)));
const row = (x, k, g) => `<div class="cst ${g.st}">${ic(k === "lock" && g.st === "open" ? "unlock" : k)}<span><b>${T(x, `car_${k}`)}</b><em>${stText(x, k, g)}${old(x, g.v)}</em></span></div>`;
/** The car from above.  The picture is only the body; every mark is drawn from the live value. */
export function topCar(x, g) {
  const s = (k) => { const v = x.v[k]; return !v || v.q === "unsupported" ? "none" : !has(v) ? "unknown" : v.v ? (g.doors.st === "alert" ? "alert" : "open") : "closed"; };
  const door = (k, right, y) => { const o = ["open", "alert"].includes(s(`door_${k}`)); return `<rect class="mk ${s(`door_${k}`)}" x="${right ? 350 : -4}" y="${y}" width="14" height="92" rx="7" ${o ? `transform="rotate(${right ? -34 : 34} ${right ? 352 : 8} ${y})"` : ""}/>`; };
  const win = (k, right, y) => `<path class="wn ${s(`window_${k}`)}" d="M${right ? 324 : 36} ${y}v64"/>`;
  return `<svg class="ctop" viewBox="-60 -14 480 748" role="img" aria-label="${T(x, "car_status")}"><image href="${topOf(x.car)}" width="360" height="720"/>
    <path class="ol ${g.hood.st}" d="M22 120C26 40 60 6 180 4s154 36 158 116"/><path class="ol ${g.trunk.st}" d="M34 640c10 58 52 78 146 78s136-20 146-78"/>
    ${door("fl", 0, 330)}${door("fr", 1, 330)}${door("rl", 0, 446)}${door("rr", 1, 446)}${win("fl", 0, 344)}${win("fr", 1, 344)}${win("rl", 0, 460)}${win("rr", 1, 460)}</svg>`;
}
export function status(x, inner = "") {
  const g = openings(x.v), r = (k) => row(x, k, g[k]);
  const L = x.dark && x.kind === "phone" ? ["hood", "doors", "trunk", "windows"] : x.kind === "wide" && !x.dark ? ["doors", "windows", "trunk", "hood"] : ["hood", "doors", "trunk"];
  if (x.ev) {   // an electric car: the car on the left, one list beside it, and only what this car reports
    const all = ["lock", "doors", "windows", "trunk", "hood"], some = all.filter((k) => g[k].st !== "none");
    return card("sta one", `<header>${box("car", "plain")}<h2>${T(x, "car_status")}</h2></header><div class="cs3">${topCar(x, g)}<div>${(some.length ? some : all).map((k) => (k === "hood" ? r(k).replace(T(x, "car_hood"), T(x, "car_frunk")) : r(k))).join("")}</div></div>`, ["status", x.t("car_status")]);
  }
  const R = ["lock", "windows"].filter((k) => !L.includes(k));
  return card("sta", `<header class="${x.dark && x.kind === "phone" ? "sr" : ""}">${x.dark ? "" : box("car", "plain")}<h2>${T(x, "car_status")}</h2></header><div class="cs3"><div>${L.map(r).join("")}</div>${topCar(x, g)}<div>${R.map(r).join("")}${inner}</div></div>`, ["status", x.t("car_status")]);
}
const ghost = (x, wheel) => `<svg class="cgh" viewBox="-22 0 244 350" aria-hidden="true"><path class="o" d="M100 6c44 0 74 8 82 36 5 18 4 60 4 96v110c0 40-2 62-10 76-8 14-36 20-76 20s-68-6-76-20c-8-14-10-36-10-76V138c0-36-1-78 4-96 8-28 38-36 82-36z"/><path class="g" d="M34 92c30-20 102-20 132 0l-12 44c-26-8-82-8-108 0z"/><path class="f" d="M46 142c26-8 82-8 108 0v108c-26 6-82 6-108 0z"/><path class="g" d="M44 262c30 7 82 7 112 0l8 40c-30 14-98 14-128 0z"/><path class="g" d="M26 116l12 34v92l-12 28zM174 116l-12 34v92l12 28z"/>
  ${wheel("fl", -8, 70)}${wheel("fr", 180, 70)}${wheel("rl", -8, 222)}${wheel("rr", 180, 222)}</svg>`;
export function tires(x) {
  const st = (w) => { const v = x.v[`tire_${w}`]; return !has(v) ? "none" : v.q === "stale" || !v.st ? "plain" : v.st; };
  const cell = (w) => {
    const v = x.v[`tire_${w}`], p = has(v) && pressure(v.v, x.unit), b = has(v) && x.unit !== "bar" && pressure(v.v, "bar"), s = st(w);
    return `<div class="ctp ${s}"><div>${p ? `<bdi dir="ltr"><b>${p.n}</b> ${p.u}</bdi>${old(x, v)}` : miss(x, v)}</div>${x.dark && x.kind === "wide" && b ? `<small dir="ltr">(${b.n} ${b.u})</small>` : ""}<span class="${x.dark ? "sr" : ""}">${T(x, `car_w_${w}`)}</span>${s === "low" || s === "high" ? `<em>${T(x, `car_tire_${s}`)}</em>` : ""}</div>`;
  };
  return card("tir", `<header>${box("tire", "plain")}<h2>${T(x, "car_tires")}</h2></header><div class="cs3 t"><div>${cell("fl")}${cell("rl")}</div>${ghost(x, (w, a, b) => `<rect class="wh ${st(w)}" x="${a}" y="${b}" width="28" height="54" rx="9"/>`)}<div>${cell("fr")}${cell("rr")}</div></div>`, ["status", x.t("car_tires")]);
}
const v12Pill = (x) => { const v = x.v.v12; return has(v) && v.q === "ok" ? `<span class="cchip ${v.v < 11.8 ? "warn" : "good"}">${T(x, v.v < 11.8 ? "car_v12_low" : "car_v12_in")}</span>` : ""; };
export const v12 = (x, pic = false) => card("v12", `${box("battery", "green")}<div><h2>${T(x, "car_v12")}</h2><div class="cmid">${unitVal(x, x.v.v12, "V")}</div>${v12Pill(x)}</div>${pic ? `<img src="${B("battery-dark.webp")}" alt="" loading="lazy">` : ""}`, ["status", x.t("car_v12")]);
export const odo = (x) => card("odo", `${box("gauge")}<div><h2>${T(x, "car_odometer")}</h2><div class="cmid">${n(x, x.v.odometer, x.t("car_km"))}</div></div>`, ["energy", x.t("car_odometer")]);
/** Charging of an electric car: plugged, charging, and what is left. */
export function plugState(x) {
  const c = x.v.charging, p = x.v.plugged;
  if (has(c) && c.v) return ["good", x.t("car_ch_on")];
  if (has(p)) return p.v ? ["good", x.t("car_plugged_in")] : ["", x.t("car_not_plugged")];
  return ["", has(c) ? x.t("car_ch_off") : missing(c, x.t)];
}
export const evCharge = (x) => { const [tone, text] = plugState(x), on = tone && x.v.charging?.v; return card("evc", `<header>${box("plug", on ? "green" : "blue")}<div><h2>${T(x, "car_charging")}</h2><div class="cmid ${tone}">${esc(text)}${old(x, x.v.charging)}</div></div></header><p>${on ? `${T(x, "car_charge_left")}: ${left(x)}${has(x.v.charge_power) ? ` • ${power(x)}` : ""}` : `${T(x, "car_charge_power")}: ${power(x)}`}${has(x.v.charge_limit) ? ` • ${T(x, "car_charge_limit")} ${pct(x, x.v.charge_limit)}` : ""}</p>`, ["charge", x.t("car_charging")]); };
/** Awake or asleep.  Shown instead of a 12V card, which not every car has. */
export const awake = (x) => { const a = x.v.awake, s = x.v.sentry; return card("awk", `${box(has(a) && !a.v ? "moon" : "power", has(a) && a.v ? "green" : "blue")}<div><h2>${T(x, "car_awake")}</h2><div class="cmid">${has(a) ? `${T(x, a.v ? "car_is_awake" : "car_is_asleep")}${old(x, a)}` : miss(x, a)}</div>${has(s) ? `<span class="cchip ${s.v ? "good" : ""}">${T(x, "car_sentry")}: ${T(x, s.v ? "car_on" : "car_offs")}</span>` : ""}</div>`, ["status", x.t("car_awake")]); };
const word = (x, v) => (["off", "low", "medium", "high", "on", "auto", "dog", "camp", "keep"].includes(v) ? T(x, `car_lv_${v}`) : esc(v));
const pairs = (x, cls, icon, head, list) => { const rows = list.filter(([k]) => x.v[k] && !["unsupported", "unset"].includes(x.v[k].q)); return rows.length ? card(cls, `<header>${box(icon, "plain")}<h2>${T(x, head)}</h2></header><ul class="cpl">${rows.map(([k, f]) => `<li><span>${T(x, `car_${k}`)}</span><b>${has(x.v[k]) ? f(x.v[k].v) : miss(x, x.v[k])}${old(x, x.v[k])}</b></li>`).join("")}</ul>`) : ""; };
const onOff = (x) => (v) => T(x, v ? "car_on" : "car_offs");
export const software = (x) => pairs(x, "sfw", "sync", "car_software_h", [["software", (v) => `<bdi dir="ltr">${esc(v)}</bdi>`], ["update_ready", (v) => T(x, v ? "car_yes" : "car_no")], ["awake", (v) => T(x, v ? "car_is_awake" : "car_is_asleep")], ["shift", (v) => esc(v.toUpperCase())]]);
export const security = (x) => pairs(x, "sec", "shield", "car_security_h", [["sentry", onOff(x)], ["keeper", (v) => word(x, v)], ["cabin_protect", onOff(x)], ["seat_l", (v) => word(x, v)], ["seat_r", (v) => word(x, v)], ["wheel_heat", (v) => word(x, v)]]);
export const controls = (x) => (x.car.controls?.could.length ? card("ctl w", `<header>${box("power", "plain")}<h2>${T(x, "car_controls")}</h2></header><p class="cnote">${T(x, "car_controls_off")}</p><div class="cbtns">${x.car.controls.could.map((k) => `<button class="cbtn" disabled>${T(x, `car_ct_${k}`)}</button>`).join("")}</div>`) : "");
/** Current running to the car, only while a fresh value says that it is charging. */
export const flow = (x) => (has(x.v.charging) && x.v.charging.v && x.v.charging.q === "ok" ? `<svg class="cflow" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 44C50 44 70 30 110 30S170 34 200 30"/><path class="b" d="M0 52C60 52 80 38 120 36S180 38 200 36"/></svg>` : "");

// ---- garage and charging centre
const mini = (tone, v, x, label) => `<div class="gl"><span>${T(x, label)}</span><b>${pct(x, v)}</b>${bar(v, tone)}</div>`;
export function garageCard(x, i, count) {
  const c = x.car, l = openings(x.v).lock, g = x.v.location, chips = [];
  if (x.v.charging) { const [tone, text] = plugState(x); chips.push(`<span class="cchip ${tone}">${esc(text)}</span>`); }
  if (l.st !== "none") chips.push(`<span class="cchip ${l.st === "closed" ? "good" : l.st === "open" ? "warn" : ""}">${l.st === "closed" ? T(x, "car_locked") : l.st === "open" ? T(x, "car_unlocked") : `${T(x, "car_lock")}: ${esc(missing(l.v, x.t))}`}</span>`);
  if (has(g)) chips.push(`<span class="cchip">${esc(place(x, g.v.zone))}</span>`);
  if (c.alerts.length) chips.push(`<span class="cchip warn">${esc(alertText(x, c.alerts[0]))}</span>`);
  return `<article class="ccard gar" data-car="${esc(c.id)}" draggable="true"><div class="gp">${flow(x)}${picture(x)}</div><div class="gh"><div>${maker(x)}<h2>${esc(c.name)}</h2>${c.demo ? `<span class="cdemo">${T(x, "car_demo")}</span>` : ""}</div>${conPill(x)}</div>
    <div class="gb">${x.v.battery ? mini("green", x.v.battery, x, "car_battery") : ""}${x.v.fuel ? mini("blue", x.v.fuel, x, "car_fuel") : ""}</div><p>${T(x, "car_total_range")}: <b>${n(x, x.v.total_range, x.t("car_km"))}</b></p><div class="gc">${chips.join("")}</div><small>${esc(c.updated ? x.t("car_updated", { w: when(c.updated, x.t) }) : x.t("car_never"))}</small>
    <button class="cgo" data-act="car-choose" data-id="${esc(c.id)}" aria-label="${esc(c.name)}"></button>${count > 1 ? `<div class="gm">${i === 0 ? `<span class="cchip good">${T(x, "car_main")}</span>` : `<button class="cbtn" data-act="car-move" data-id="${esc(c.id)}" data-to="0">${T(x, "car_make_main")}</button>`}<span class="ga"><button class="cib" data-act="car-move" data-id="${esc(c.id)}" data-to="${i - 1}" ${i === 0 ? "disabled" : ""} aria-label="${T(x, "car_earlier")}">${ic("chev", x.rtl ? "" : "flip")}</button><button class="cib" data-act="car-move" data-id="${esc(c.id)}" data-to="${i + 1}" ${i === count - 1 ? "disabled" : ""} aria-label="${T(x, "car_later")}">${ic("chev", x.rtl ? "flip" : "")}</button></span></div>` : ""}</article>`;
}
export function centre(x, list, s, price) {
  const kwh = (v) => `<bdi dir="ltr">${num(v, x.lang, 1)} kWh</bdi>`, money = (v) => (price?.kwh ? `<bdi dir="ltr">${num(v * price.kwh, x.lang, 2)} ${esc(price.currency)}</bdi>` : "");
  const tile = (k, m, e) => `<section class="ccard ctile"><h2>${T(x, k)}</h2><div class="cbig">${kwh(m)}</div>${money(m) ? `<p>${T(x, "car_cost")}: <b>${money(m)}</b></p>` : ""}${e ? `<p class="cnote">${T(x, "car_plus_est")}: ${kwh(e)}</p>` : ""}</section>`;
  const max = Math.max(1, ...s.cars.map((c) => c.kwh + c.est));
  const live = list.map((y) => { const [tone, text] = plugState(y), on = has(y.v.charging) && y.v.charging.v; return `<li><span class="nm"><b>${esc(y.car.name)}</b><small>${esc(text)}${on && has(y.v.charge_left) ? ` • ${T(x, "car_charge_left")} ${esc(minutes(y.v.charge_left.v, x.t))}` : ""}</small></span><span class="lv2 ${tone}">${bar(y.v.battery, "green")}</span><b>${pct(y, y.v.battery)}</b><span>${on ? unitVal(y, y.v.charge_power, "kW") : "—"}</span></li>`; }).join("");
  const cmp = s.cars.map((c) => `<li><span>${esc(c.name)}</span><span class="hb"><i style="width:${(c.kwh / max) * 100}%"></i><i class="est" style="width:${(c.est / max) * 100}%"></i></span><b>${kwh(c.kwh + c.est)}</b></li>`).join("");
  const how = { car: "car_how_car", power: "car_how_power", level: "car_how_level" };
  const rows = s.rows.slice(0, 30).map((r) => `<tr><th>${esc(when(r.end, x.t))}</th><td>${esc(r.car)}</td><td>${r.from !== null && r.to !== null && r.from !== undefined ? `<bdi dir="ltr">${num(r.from, x.lang)}% → ${num(r.to, x.lang)}%</bdi>` : ""}</td><td><b>${r.kwh === null ? T(x, "car_na") : kwh(r.kwh)}</b></td><td>${r.how ? T(x, how[r.how]) : ""}</td>${price?.kwh ? `<td>${r.kwh === null ? "" : money(r.kwh)}</td>` : ""}</tr>`).join("");
  return `${tile("car_c_today", s.today, s.todayEst)}${tile("car_c_month", s.month, s.monthEst)}<section class="ccard w"><h2>${T(x, "car_c_now")}</h2><ul class="cnow">${live}</ul></section><section class="ccard w"><h2>${T(x, "car_c_compare")}</h2><ul class="ccmp">${cmp}</ul>${s.monthEst ? `<p class="cnote"><i class="kest"></i>${T(x, "car_how_level")}</p>` : ""}</section>
    <section class="ccard ctab w"><h2>${T(x, "car_c_history")}</h2>${rows ? `<div class="cscr"><table><tbody>${rows}</tbody></table></div>` : `<p class="cmiss">${T(x, "car_c_none_yet")}</p>`}</section><p class="cnote w">${T(x, price && !price.kwh ? "car_c_noprice" : "car_c_note")}</p>`;
}

export const quick = (x, icon, k, body, tab) => card("qk", `${ic(icon)}<h2>${T(x, k)}</h2><div>${body}</div>`, [tab, x.t(k)]);
export const quickRow = (x) => {
  const ch = x.v.charging && quick(x, "plug", "car_charging", `${has(x.v.charging) ? T(x, x.v.charging.v ? "car_ch_on" : "car_ch_off") : miss(x, x.v.charging)}${!x.dark && has(x.v.charge_power) ? `<small dir="ltr">${num(x.v.charge_power.v, x.lang, 1)} kW</small>` : ""}`, "charge");
  const rest = [quick(x, "road", "car_total_range", n(x, x.v.total_range, x.t("car_km")), "energy"), quick(x, "gauge", "car_odometer", n(x, x.v.odometer, x.t("car_km")), "energy")];
  return x.dark ? [ch, x.v.charge_power && quick(x, "bolt", "car_charge_power", unitVal(x, x.v.charge_power, "kW"), "charge"), ...rest] : [ch, ...rest, quick(x, "battery", "car_v12", `${unitVal(x, x.v.v12, "V")}${v12Pill(x)}`, "status")];
};
const acState = (x) => (has(x.v.climate) ? `${T(x, x.v.climate.v ? "car_on" : "car_offs")}${old(x, x.v.climate)}` : esc(missing(x.v.climate, x.t)));
const spin = (x) => (has(x.v.climate) && x.v.climate.q === "ok" && x.v.climate.v ? "spin" : "");   // the fan turns only when the car says it is on
export const climateMini = (x) => `<div class="cst acm ${has(x.v.climate) && x.v.climate.v ? "closed" : ""}">${ic("fan", spin(x))}<span><b>${T(x, "car_climate")}</b><em>${acState(x)}</em></span><strong>${temp(x, x.v.temp_in)}</strong><small>${T(x, "car_temp_in")}</small></div>`;
export const climate = (x) => card("cli", `<header>${box("fan", `blue ${spin(x)}`)}<h2>${T(x, "car_climate")}</h2></header><div class="c2"><div><b>${temp(x, x.v.temp_in)}</b><p>${T(x, "car_temp_in")}</p></div><div><b>${temp(x, x.v.temp_out)}</b><p>${T(x, "car_temp_out")}</p></div></div><div class="cline">${ic("power")}<span>${T(x, "car_mode")}: <b>${acState(x)}</b></span></div>`, ["status", x.t("car_climate")]);

/** No map tiles are loaded: a real car is placed by its true distance and direction from home; streets are drawn only for the demo car. */
export function mapBox(x, big = false) {
  const l = x.v.location;
  if (!has(l)) return `<div class="cmap none">${ic("pin")}</div>`;
  const dot = (cx, cy) => `<g class="here" transform="translate(${cx} ${cy})"><circle class="p" r="17"/><circle r="7"/></g>`;
  if (l.v.demo) return `<div class="cmap ${big ? "big" : ""}"><svg viewBox="0 0 130 95" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="s" d="M-5 60 50 30 140 70M20-5l30 35 25 70M90-5 70 100M-5 20l60-8 80 22M-5 85l70-22 70 40M110-5l-5 100M30 100 45 55"/><path class="s2" d="M-5 40 75 50 140 25M60-5l5 100"/>${dot(65, 48)}</svg></div>`;
  const f = fromHome(x.home, l.v), away = f && f.km > 0.15, k = away ? 33 : 0, a = away ? (f.deg * Math.PI) / 180 : 0;
  return `<div class="cmap ${big ? "big" : ""}"><svg viewBox="0 0 130 95" aria-hidden="true"><g class="rg"><circle cx="65" cy="48" r="16"/><circle cx="65" cy="48" r="33"/><path d="M65 8v80M25 48h80"/></g>${away ? `<g class="hm" transform="translate(57 40) scale(.68)">${P.home}</g>` : ""}${dot(65 + k * Math.sin(a), 48 - k * Math.cos(a))}</svg></div>`;
}
export const place = (x, z) => (z === "home" ? x.t("car_z_home") : z === "not_home" || !z ? x.t("car_z_away") : x.zone(z));
export function location(x, big = false) {
  const l = x.v.location, f = has(l) && !l.v.demo && fromHome(x.home, l.v);
  return card("loc", `<div class="tx"><header>${box("pin", "plain")}<h2>${T(x, "car_location")}</h2></header>${has(l) ? `<b>${esc(place(x, l.v.zone))}${l.v.address ? ` – ${esc(l.v.address)}` : ""}${old(x, l)}</b>${f && f.km > 0.15 ? `<p>${esc(x.t("car_from_home", { n: num(f.km, x.lang, 1) }))}</p>` : ""}<p>${esc(when(l.at, x.t))}</p>` : miss(x, l)}</div>${mapBox(x, big)}`, big ? "" : ["location", x.t("car_location")]);
}
export function trips(x, count = 3) {
  const rows = x.car.trips.slice(0, count).map((r) => `<li><span dir="auto">${esc(when(r.start, x.t))}</span><span><bdi>${esc(num(r.km, x.lang, 1))}</bdi> ${T(x, "car_km")}</span><span>${esc(minutes(r.min, x.t))}</span>${count > 3 && r.to !== undefined ? `<span class="rt">${esc(place(x, r.from))} ${x.rtl ? "←" : "→"} ${esc(place(x, r.to))}</span>` : ""}</li>`).join("");
  return card("trp", `<header>${box("road", "plain")}<h2>${T(x, "car_trips")}</h2></header>${rows ? `<ul>${rows}</ul>` : `<p class="cmiss">${T(x, x.car.track ? "car_no_trips" : "car_private")}</p>`}`, count > 3 ? "" : ["location", x.t("car_trips")]);
}
export const alertText = (x, a) => (a.k.startsWith("tire_") && a.wheel ? `${x.t(a.k === "tire_low" ? "car_tire_low" : "car_tire_high")}: ${x.t(`car_w_${a.wheel}`)}, ${pressure(a.n, x.unit).n} ${pressure(a.n, x.unit).u}` : a.k === "tire_warn" ? x.t("car_tire_warn") : a.k === "v12_low" ? x.t("car_a_v12_low", { n: a.n }) : a.k === "service_km" ? x.t("car_a_service_km") : `${x.t(`car_${a.k}`)}: ${x.t(a.days < 0 ? "car_expired" : "car_days", { n: Math.abs(a.days) })}`);
export const alertRows = (x, max = 9) => (x.car.alerts.length ? x.car.alerts.slice(0, max).map((a) => `<li class="${a.level}">${ic("warn")}<span>${esc(alertText(x, a))}</span></li>`).join("") : `<li class="fine">${ic("check")}<span>${T(x, "car_no_alerts")}</span></li>`);
const docRow = (x, k, icon) => { const v = x.v[k]; return has(v) ? `<li>${ic(icon)}<span>${T(x, `car_${k}`)}: <bdi>${day(v.v)}</bdi>${v.src === "manual" && !x.car.demo ? ` <small>(${T(x, "car_manual")})</small>` : ""}</span></li>` : `<li class="dim">${ic(icon)}<span>${T(x, `car_${k}`)}: ${esc(missing(v, x.t))}</span></li>`; };
export function maint(x, all = false) {
  const s = x.v.service_left, brief = x.kind === "phone" && !all, sd = x.v.service_date;
  const sv = has(s) ? `<li>${ic("cal")}<span>${esc(x.t(s.v < 0 ? "car_service_late" : "car_service_left", { n: num(Math.abs(s.v), x.lang) }))}${has(sd) ? ` <small>(<bdi>${day(sd.v)}</bdi>)</small>` : ""}</span></li>` : docRow(x, "service_date", "cal");
  const none = (k) => x.ev && !all && (!x.v[k] || x.v[k].q === "unsupported");   // an electric car whose integration has no dates: no empty rows
  const up = has(x.v.update_ready) && x.v.update_ready.v ? `<li>${ic("sync")}<span>${T(x, "car_update_now")}</span></li>` : "";
  return card("mnt", `<header>${box("wrench", "plain")}<h2>${T(x, "car_maint")}</h2></header><ul>${alertRows(x, all ? 9 : 1)}${up}${none("service_date") && !has(s) ? "" : sv}${brief ? "" : (none("licence_date") ? "" : docRow(x, "licence_date", "doc")) + (none("insurance_date") ? "" : docRow(x, "insurance_date", "shield"))}</ul>`, all ? "" : ["maint", x.t("car_maint")]);
}
export const energy = (x) => {
  const cell = (k, u, icon) => (x.v[k] ? `<div>${x.dark ? "" : ic(icon)}<b>${has(x.v[k]) ? `<bdi>${num(x.v[k].v, x.lang, 1)}</bdi>` : miss(x, x.v[k])}</b><p>${has(x.v[k]) ? `${T(x, u)}<br>` : ""}(${T(x, `car_${k}`)})</p></div>` : "");
  return card("eng", `<header>${box(x.dark ? "bolt" : "chart", x.dark ? "blue" : "plain")}<h2>${T(x, "car_energy")}</h2></header><div class="c2">${cell("cons_l", "car_per_l", "fuel")}${cell("cons_kwh", "car_per_kwh", "bolt")}</div>`, ["energy", x.t("car_energy")]);
};

/** Every value with its source and time: nothing on the page is without an origin. */
export function table(x, keys) {
  const u = { "%": "%", km: x.t("car_km"), "km/h": x.t("car_kmh") };
  const val = (k, v) => {
    if (!has(v)) return miss(x, v);
    if (k.startsWith("tire_") && k !== "tire_warn") { const p = pressure(v.v, x.unit); return `<bdi dir="ltr">${p.n} ${p.u}</bdi>`; }
    if (k === "locked") return T(x, v.v ? "car_locked" : "car_unlocked");
    if (k === "charging") return T(x, v.v ? "car_ch_on" : "car_ch_off");
    if (["climate", "engine"].includes(k)) return T(x, v.v ? "car_on" : "car_offs");
    if (typeof v.v === "boolean") return T(x, v.v ? "car_yes" : "car_no");
    if (["seat_l", "seat_r", "wheel_heat", "keeper"].includes(k)) return word(x, v.v);
    if (k === "charge_left") return esc(minutes(v.v, x.t));
    if (/_date$/.test(k)) return `<bdi>${day(v.v)}</bdi>`;
    return typeof v.v === "number" ? (u[v.u] && v.u !== "%" ? `<bdi>${esc(num(v.v, x.lang, 1))}</bdi> ${esc(u[v.u])}` : `<bdi dir="ltr">${esc(num(v.v, x.lang, 1))}${v.u === "%" || v.u === "°C" ? "" : " "}${esc(v.u || "")}</bdi>`) : esc(v.v);
  };
  const label = (k) => (k.startsWith("tire_") ? (k === "tire_warn" ? "car_tires" : `car_w_${k.slice(5)}`) : `car_${k === "locked" ? "lock" : k === "service_left" ? "service_by_km" : k}`);
  const rows = keys.filter((k) => x.v[k] && x.v[k].q !== "unsupported" && x.v[k].q !== "unset").map((k) => `<tr><th>${T(x, label(k))}</th><td>${val(k, x.v[k])}${old(x, x.v[k])}</td><td>${esc(src(x, x.v[k]))}</td><td>${x.v[k].at ? esc(when(x.v[k].at, x.t)) : ""}</td></tr>`).join("");
  return card("ctab", `<h2>${T(x, "car_all_values")}</h2>${rows ? `<table><thead><tr><td></td><th>${T(x, "car_value")}</th><th>${T(x, "car_src")}</th><th>${T(x, "car_time")}</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="cmiss">${T(x, "car_unsupported")}</p>`}`);
}
export function line(x, pts) {
  if (!pts) return `<p class="cmiss">…</p>`;
  if (pts.length < 2) return `<p class="cmiss">${T(x, "car_no_hist")}</p>`;
  const ys = pts.map((p) => p[1]), lo = Math.floor((Math.min(...ys) - 0.2) * 2) / 2, hi = Math.ceil((Math.max(...ys) + 0.2) * 2) / 2, t0 = pts[0][0], t1 = pts.at(-1)[0];
  const X = (t) => 34 + ((t - t0) / (t1 - t0 || 1)) * 360, Y = (v) => 110 - ((v - lo) / (hi - lo)) * 96;
  return `<svg class="cln" viewBox="0 0 400 130" role="img" aria-label="${T(x, "car_v12_hist")}">${[lo, (lo + hi) / 2, hi].map((v) => `<path class="gr" d="M34 ${Y(v)}h360"/><text x="0" y="${Y(v) + 4}">${v.toFixed(1)}</text>`).join("")}<path class="ln" d="M${pts.map((p, i) => `${i ? `H${X(p[0]).toFixed(1)}V` : `${X(p[0]).toFixed(1)} `}${Y(p[1]).toFixed(1)}`).join("")}"/><text x="34" y="127">${day(new Date(t0).toISOString())}</text><text x="394" y="127" text-anchor="end">${day(new Date(t1).toISOString())}</text></svg>`;
}
