// What the home itself says today (0.28.0): only real, readable states of the devices on the dashboard.  Nothing is guessed or invented.
const dom = (eid) => eid.split(".")[0];
const num = (v) => { const n = Number.parseFloat(v); return Number.isFinite(n) ? n : null; };

export function homeSignals(app, { max = 4 } = {}) {
  const cfg = app._cfg, st = app._hass?.states || {}, out = { lowBattery: [], unavailable: [], openDoors: [], lightsOn: 0, coversOpen: 0 };
  if (!cfg) return out;
  const name = (eid) => st[eid]?.attributes?.friendly_name || cfg.entities[eid]?.name || eid;
  for (const [eid, pref] of Object.entries(cfg.entities || {})) {
    if (pref.hidden) continue;
    const s = st[eid];
    if (!s) continue;
    const d = dom(eid), dc = s.attributes?.device_class;
    if (s.state === "unavailable" && !["scene", "script"].includes(d)) { out.unavailable.push({ eid, name: name(eid) }); continue; }
    if (d === "sensor" && dc === "battery") { const n = num(s.state); if (n !== null && n <= 20) out.lowBattery.push({ eid, name: name(eid), pct: Math.round(n) }); }
    if (d === "binary_sensor" && ["door", "window", "garage_door", "opening"].includes(dc) && s.state === "on") out.openDoors.push({ eid, name: name(eid) });
    if (d === "light" && s.state === "on") out.lightsOn++;
    if (d === "cover" && ["open", "opening"].includes(s.state) && !["garage", "gate", "door"].includes(dc)) out.coversOpen++;
  }
  out.lowBattery.sort((a, b) => a.pct - b.pct);
  for (const k of ["lowBattery", "unavailable", "openDoors"]) out[`${k}Total`] = out[k].length, out[k] = out[k].slice(0, max);
  return out;
}

/** Task suggestions from those signals: {key, title, detail}.  `key` is stable so a suggestion is not offered again once its task exists. */
export function recommendations(app, signals, t) {
  const rec = [];
  for (const b of signals.lowBattery) rec.push({ key: `bat:${b.eid}`, title: t("sgr_batt", { name: b.name }), detail: t("sgr_batt_d", { pct: b.pct }) });
  for (const u of signals.unavailable) rec.push({ key: `off:${u.eid}`, title: t("sgr_off", { name: u.name }), detail: t("sgr_off_d") });
  for (const o of signals.openDoors) rec.push({ key: `open:${o.eid}`, title: t("sgr_open", { name: o.name }), detail: t("sgr_open_d") });
  return rec;
}

const WEATHER_OK = new Set(["sunny", "clear-night", "cloudy", "partlycloudy", "rainy", "pouring", "snowy", "windy", "fog", "lightning", "lightning-rainy", "hail", "exceptional"]);
/** First weather entity: {state, temp, unit} or null. */
export function weatherNow(app) {
  const st = app._hass?.states || {}, eid = Object.keys(st).find((e) => e.startsWith("weather."));
  if (!eid) return null;
  const s = st[eid];
  return { state: WEATHER_OK.has(s.state) ? s.state : "", temp: num(s.attributes?.temperature), unit: s.attributes?.temperature_unit || "°C" };
}

/** Candle lighting / havdalah, only when the Jewish Calendar integration provides them: {candle, havdalah} as Date|null. */
export function shabbatTimes(app) {
  const st = app._hass?.states || {}, find = (suffix) => { const e = Object.keys(st).find((x) => x.startsWith("sensor.") && x.endsWith(suffix)); const d = e ? new Date(st[e].state) : null; return d && !Number.isNaN(+d) ? d : null; };
  const candle = find("_upcoming_candle_lighting"), havdalah = find("_upcoming_havdalah");
  return candle || havdalah ? { candle, havdalah } : null;
}
