// Energy overview tab (0.38.0): KPIs, charts and a date range from Home Assistant's own statistics.
// Sources: the grid energy sensors the technician picked here, or else the Energy dashboard's grid sources.  Nothing is made up:
// a figure that cannot be computed shows "—" and the page says which data is missing.

import { esc } from "./util.js";
import { guideHTML, healthOf } from "./energyhealth.js";
import { energyData, fmtWatts } from "./centers.js";
import { CATEGORIES, rangeOf, sumSeries, sumBetween, pctChange, forecastMonth, peakHour, topConsumers, byCategory, cumulativeByDay, hourlyOfDay, barsSVG, linesSVG, guessCategory, DAY } from "./energycalc.js";

const RANGES = ["today", "yesterday", "7d", "30d", "month", "custom"];
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

export const ovState = (s) => (s.ov ||= { range: RANGES.includes(store.get("ix_em_range", "")) ? store.get("ix_em_range", "") : "today", from: "", to: "", data: undefined, editing: false });

const LTR = (x) => `\u2066${x}\u2069`;  // keeps "89.3 kWh", "+13%" and "18:00" in reading order inside Hebrew text
const kwhFmt = (v) => (v == null ? "—" : LTR(`${v.toFixed(v < 10 ? 2 : 1)} kWh`));
const pctFmt = (v) => (v == null ? "—" : LTR(`${v > 0 ? "+" : ""}${v.toFixed(0)}%`));

/** Ids to read: the technician's own pick, else the Energy dashboard.  Also the per-device statistics (for the top list and categories). */
async function sources(app, tar) {
  const picked = tar.sources || { grid: [], power: [], cats: {} };
  let prefs = null;
  try { prefs = await app.callWS({ type: "energy/get_prefs" }); } catch { /* Energy dashboard not set up */ }
  const grid = (prefs?.energy_sources || []).filter((x) => x.type === "grid");
  const fromPrefs = grid.flatMap((x) => (x.flow_from || []).map((f) => f.stat_energy_from)).filter(Boolean);
  const rates = grid.flatMap((x) => (x.flow_from || []).map((f) => f.stat_rate)).filter(Boolean);
  const devices = (prefs?.device_consumption || []).map((d) => ({ id: d.stat_consumption, name: d.name || "" })).filter((d) => d.id);
  return { grid: picked.grid.length ? picked.grid : fromPrefs, gridFrom: picked.grid.length ? "tech" : "ha", power: picked.power.length ? picked.power : rates, devices, cats: picked.cats || {}, haPrefs: !!prefs };
}

const stats = (app, ids, start, end, period) => ids.length
  ? app.callWS({ type: "recorder/statistics_during_period", start_time: start.toISOString(), end_time: end.toISOString(), statistic_ids: ids, period, types: ["change"], units: { energy: "kWh" } })
  : Promise.resolve({});

export async function loadOverview(app, s) {
  const o = ovState(s), tar = s.data.tariff, now = new Date();
  o.data = null; o.err = "";
  try {
    const src = await sources(app, tar);
    if (!src.grid.length) { o.data = { src, empty: true }; return app.render(); }
    const r = rangeOf(o.range, now, { from: o.from, to: o.to });
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1), prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const dayFrom = new Date(Math.min(prevMonthStart, r.prevStart, new Date(now - 31 * DAY)));
    const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
    const devIds = src.devices.map((d) => d.id);
    const [hourly, daily, dev] = await Promise.all([stats(app, src.grid, new Date(t0 - DAY), now, "hour"), stats(app, src.grid, dayFrom, now, "day"), stats(app, devIds, r.start, r.end, "day")]);
    const hs = sumSeries(hourly), ds = sumSeries(daily);
    const pick = (a, b) => (r.hourly ? sumBetween(hs, a, b) : sumBetween(ds, a, b));
    const cur = pick(r.start, r.end), prev = pick(r.prevStart, r.prevEnd);
    const month = sumBetween(ds, monthStart, now), prevMonthSame = sumBetween(ds, prevMonthStart, new Date(Math.min(prevMonthStart.getTime() + (now - monthStart), monthStart.getTime())));
    const items = Object.entries(dev).map(([id, rows]) => ({ id, name: src.devices.find((d) => d.id === id)?.name || app._hass.states[id]?.attributes?.friendly_name || id, kwh: [...sumSeries({ [id]: rows }).values()].reduce((a, v) => a + v, 0) }));
    o.data = { src, r, cur, prev, month, prevMonthSame, hs, ds, now, today: hourlyOfDay(hs, t0), yesterday: hourlyOfDay(hs, new Date(t0 - DAY)), items, monthStart, prevMonthStart };
  } catch (e) { o.data = null; o.err = e?.code === "unknown_command" ? app.t("eo_no_recorder") : (e?.message || "error"); }
  app.render();
}

const card = (label, value, sub = "", cls = "") => `<div class="em-card ${cls}"><small>${esc(label)}</small><b>${value}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
const chartCard = (title, body, note = "") => `<section class="em-chart"><h3>${esc(title)}</h3>${body}${note ? `<p class="muted small">${esc(note)}</p>` : ""}</section>`;

function empty(app, s, d) {
  const { t } = app, missing = [t("eo_miss_grid"), ...(d.src.power.length ? [] : [t("eo_miss_power")])];
  return `<div class="em-empty"><h2>${esc(t("eo_empty_t"))}</h2><p>${esc(t("eo_empty_d"))}</p>
    <p><b>${esc(t("eo_missing"))}</b></p><ul>${missing.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>
    <div class="row"><a class="btn" href="/config/energy" target="_top">${esc(t("en_ha"))}</a><button class="btn primary" data-act="em-src-edit">${esc(t("eo_pick"))}</button></div></div>`;
}

function picker(app, s) {
  const { t } = app, tar = s.data.tariff, d = energyData(app), sel = tar.sources || { grid: [], power: [], cats: {} };
  const li = (cls, id, name, on) => `<label class="row" style="min-height:44px"><input type="checkbox" class="chk ${cls}" value="${esc(id)}" ${on ? "checked" : ""}> <span>${esc(name)} <small class="muted">${esc(id)}</small></span></label>`;
  const devs = (ovState(s).data?.src?.devices) || [];
  return `<div class="panel"><h3>${esc(t("eo_pick"))}</h3><p class="muted small">${esc(t("eo_pick_note"))}</p>
    <h4>${esc(t("eo_grid_sensors"))}</h4>${d.energy.length ? d.energy.map((e) => li("eo-grid", e.eid, e.name, sel.grid.includes(e.eid))).join("") : `<p class="muted">${esc(t("eo_none_found"))}</p>`}
    <h4>${esc(t("eo_power_sensors"))}</h4>${d.power.length ? d.power.map((e) => li("eo-power", e.eid, e.name, sel.power.includes(e.eid))).join("") : `<p class="muted">${esc(t("eo_none_found"))}</p>`}
    ${devs.length ? `<h4>${esc(t("eo_cats"))}</h4><p class="muted small">${esc(t("eo_cats_note"))}</p>${devs.map((v) => `<label class="row" style="min-height:44px;gap:8px"><span style="flex:1">${esc(v.name || v.id)}</span><select class="eo-cat" data-id="${esc(v.id)}"><option value="">${esc(t("eo_cat_auto"))}: ${esc(t("eo_cat_" + guessCategory(v.name)))}</option>${CATEGORIES.map((c) => `<option value="${c}" ${sel.cats[v.id] === c ? "selected" : ""}>${esc(t("eo_cat_" + c))}</option>`).join("")}</select></label>`).join("")}` : ""}
    <div class="row"><button class="btn primary" data-act="em-src-save">${esc(t("eg_save"))}</button><button class="btn" data-act="em-src-cancel">${esc(t("cancel"))}</button></div></div>`;
}

export function overviewHTML(app, s) {
  const { t } = app, o = ovState(s), tar = s.data.tariff, price = tar.price;
  if (o.data === undefined) { o.data = null; loadOverview(app, s); }
  const rangeBar = `<div class="pm-seg em-ranges" role="group" aria-label="${esc(t("eo_range"))}">${RANGES.map((k) => `<button data-act="em-range" data-r="${k}" aria-pressed="${o.range === k}">${esc(t("eo_r_" + k))}</button>`).join("")}</div>
    ${o.range === "custom" ? `<div class="row"><label>${esc(t("eo_from"))} <input type="date" class="input" id="eo-from" value="${esc(o.from)}"></label><label>${esc(t("eo_to"))} <input type="date" class="input" id="eo-to" value="${esc(o.to)}"></label><button class="btn" data-act="em-range-apply">${esc(t("eo_apply"))}</button></div>` : ""}`;
  if (o.editing) return picker(app, s);
  const hh = healthOf(s);
  if (hh?.status === "inactive") return guideHTML(app);   // no Recorder: no charts, comparisons or forecasts, and nothing invented
  if (o.err) return `${rangeBar}<div class="empty">${esc(o.err)}</div>`;
  if (!o.data) return `${rangeBar}<div class="em-cards em-skel" aria-busy="true">${Array.from({ length: 6 }, () => `<div class="em-card"><small>&nbsp;</small><b>&nbsp;</b></div>`).join("")}</div>`;
  const d = o.data;
  if (d.empty) return `${rangeBar}${empty(app, s, d)}`;
  const cost = (k) => (price && k != null ? LTR(`${(k * price).toFixed(k * price < 10 ? 2 : 1)} ${tar.currency || "₪"}`) : "—");
  const fc = forecastMonth(d.month, d.now), live = d.src.power.map((id) => ({ id, w: energyData(app).power.find((p) => p.eid === id)?.watts })).filter((x) => x.w != null);
  const allPower = energyData(app).power, active = allPower.filter((p) => p.watts != null && p.watts >= 5).length;
  const change = pctChange(d.cur, d.prev), mchange = pctChange(d.month, d.prevMonthSame);
  const tone = (v) => (v == null ? "" : v > 5 ? "bad" : v < -5 ? "good" : "");
  const kpis = [
    card(t("eo_k_now"), live.length ? esc(LTR(fmtWatts(live.reduce((a, x) => a + x.w, 0)))) : "—", live.length ? "" : t("eo_k_now_none")),
    card(t("eo_k_used"), esc(kwhFmt(d.cur)), t("eo_r_" + d.r.key)),
    card(t("eo_k_cost"), esc(cost(d.cur)), price ? "" : t("eo_set_price")),
    card(t("eo_k_month_cost"), esc(cost(d.month)), esc(kwhFmt(d.month))),
    card(t("eo_k_forecast"), esc(cost(fc)), fc == null ? t("eo_fc_none") : `${esc(kwhFmt(fc))} · ${t("eo_estimate")}`, fc == null ? "" : "est"),
    card(t("eo_k_vs_prev"), esc(pctFmt(change)), t("eo_vs_prev_d"), tone(change)),
    card(t("eo_k_vs_month"), esc(pctFmt(mchange)), t("eo_vs_month_d"), tone(mchange)),
    card(t("eo_k_active"), String(active), t("eo_active_d")),
  ].join("");
  const ek = { esc }, hours = Array.from({ length: 24 }, (_, i) => String(i));
  const pk = peakHour(d.hs);
  const dayLab = (ms) => new Date(ms).toLocaleDateString(app.lang || "he", { day: "numeric", month: "numeric" });
  const last7 = [...d.ds.entries()].sort((a, b) => a[0] - b[0]).slice(-7), rangeDays = [...d.ds.entries()].filter(([ts]) => ts >= d.r.start.getTime() && ts < d.r.end.getTime()).sort((a, b) => a[0] - b[0]);
  const thisM = cumulativeByDay(d.ds, d.monthStart, d.now.getDate()), prevM = cumulativeByDay(d.ds, d.prevMonthStart, 31);
  const { total, top } = topConsumers(d.items, 5), cats = byCategory(d.items, d.src.cats), catTotal = Object.values(cats).reduce((a, v) => a + v, 0);
  const charts = [
    chartCard(t("eo_c_today_yday"), `${linesSVG([{ values: d.yesterday, cls: "prev" }, { values: d.today, cls: "cur" }], hours, { ...ek, every: 3, title: t("eo_c_today_yday") })}<p class="em-legend"><i class="cur"></i>${esc(t("eo_today"))} <i class="prev"></i>${esc(t("eo_yesterday"))}</p>`, pk ? t("eo_peak", { h: LTR(String(pk.h).padStart(2, "0") + ":00"), v: LTR(pk.v.toFixed(2)) }) : t("eo_peak_none")),
    chartCard(t("eo_c_7d"), last7.length ? barsSVG(last7.map(([, v]) => v), last7.map(([ts]) => dayLab(ts)), { ...ek, title: t("eo_c_7d") }) : `<p class="muted">${esc(t("eo_no_data"))}</p>`),
    ...(d.r.hourly ? [] : [chartCard(t("eo_c_range"), rangeDays.length ? barsSVG(rangeDays.map(([, v]) => v), rangeDays.map(([ts]) => dayLab(ts)), { ...ek, every: Math.ceil(rangeDays.length / 8), title: t("eo_c_range") }) : `<p class="muted">${esc(t("eo_no_data"))}</p>`)]),
    chartCard(t("eo_c_month"), thisM.some((v) => v > 0) || prevM.some((v) => v > 0) ? `${linesSVG([{ values: prevM, cls: "prev" }, { values: thisM, cls: "cur" }], prevM.map((_, i) => String(i + 1)), { ...ek, every: 5, title: t("eo_c_month") })}<p class="em-legend"><i class="cur"></i>${esc(t("eo_this_month"))} <i class="prev"></i>${esc(t("eo_last_month"))}</p>` : `<p class="muted">${esc(t("eo_no_data"))}</p>`),
    chartCard(t("eo_c_top"), top.length ? `<ul class="em-top">${top.map((x) => `<li><span>${esc(x.name)}</span><i style="inline-size:${Math.max(3, Math.round(x.share * 100))}%"></i><b>${esc(kwhFmt(x.kwh))}</b></li>`).join("")}</ul>` : `<p class="muted">${esc(t("eo_no_devices"))}</p>`),
    chartCard(t("eo_c_cats"), catTotal ? `<ul class="em-top">${CATEGORIES.filter((c) => cats[c] > 0).map((c) => `<li><span>${esc(t("eo_cat_" + c))}</span><i style="inline-size:${Math.max(3, Math.round((cats[c] / catTotal) * 100))}%"></i><b>${esc(kwhFmt(cats[c]))}</b></li>`).join("")}</ul>` : `<p class="muted">${esc(t("eo_no_devices"))}</p>`, catTotal ? t("eo_cats_guess") : ""),
  ].join("");
  const gridNote = d.src.gridFrom === "tech" ? t("eo_src_tech", { n: d.src.grid.length }) : t("eo_src_ha", { n: d.src.grid.length });
  return `${rangeBar}<div class="em-cards">${kpis}</div><div class="em-charts">${charts}</div>
    <p class="muted small">${esc(gridNote)} <button class="btn" data-act="em-src-edit">${esc(t("eo_pick"))}</button></p>`;
}

export function overviewAct(app, s, act, el) {
  const o = ovState(s), r = app.shadowRoot;
  if (act === "em-range") { o.range = el.dataset.r; store.set("ix_em_range", o.range); if (o.range !== "custom") { o.data = undefined; } return app.render(); }
  if (act === "em-range-apply") { o.from = r.getElementById("eo-from")?.value || ""; o.to = r.getElementById("eo-to")?.value || ""; if (!o.from || !o.to || o.to < o.from) return app.toast(app.t("eo_bad_range"), true); o.data = undefined; return app.render(); }
  if (act === "em-src-edit") { o.editing = true; return app.render(); }
  if (act === "em-src-cancel") { o.editing = false; return app.render(); }
  if (act === "em-src-save") return true;
  return false;
}

export const sourcesFromDOM = (r) => ({
  grid: [...r.querySelectorAll(".eo-grid:checked")].map((i) => i.value), power: [...r.querySelectorAll(".eo-power:checked")].map((i) => i.value),
  cats: Object.fromEntries([...r.querySelectorAll(".eo-cat")].filter((x) => x.value).map((x) => [x.dataset.id, x.value])),
});
