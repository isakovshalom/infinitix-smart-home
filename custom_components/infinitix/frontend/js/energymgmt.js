// Energy management page (0.35.0), under System settings (administrators with the technician login).
// Tabs: overview (live power, consumption and cost from Home Assistant statistics), forgotten lights (the guard's settings),
// habits (what was learned for each light) and tariff (price per kWh, and watts per light for estimates).
// Nothing is invented: consumption comes from the energy sensors and the Energy dashboard of Home Assistant; a light without a
// power figure is only estimated from the watts typed in here and is labelled as an estimate.

import { esc } from "./util.js";
import { visibleEntities } from "./logic.js";
import { energyData, fmtWatts } from "./centers.js";
import { runHealth, healthHTML, healthOf, statusBanner, guideHTML, habitProgress } from "./energyhealth.js";
import { overviewHTML, overviewAct, sourcesFromDOM, ovState } from "./energyover.js";

const TABS = ["overview", "guard", "habits", "tariff"];
const savedTab = () => { try { const v = localStorage.getItem("ix_em_tab"); return TABS.includes(v) ? v : "overview"; } catch { return "overview"; } };
const st = (app) => (app._em ||= { tab: savedTab(), data: null, stats: undefined, err: "" });

export function energyMgmtOpen(app) {
  const s = st(app);
  s.data = null; s.stats = undefined; s.err = ""; s.ov = undefined;
  app.callWS({ type: "infinitix/energy/get" }).then((d) => { s.data = d; s.health = null; app.render(); runHealth(app, s); }).catch((e) => { s.err = e?.code === "technician_locked" ? app.t("em_locked") : (e?.message || "error"); app.render(); });
}

const money = (app, v) => (v == null ? "—" : `${v.toFixed(v < 10 ? 2 : 1)} ${esc(st(app).data?.tariff?.currency || "₪")}`);
const kwh = (v) => `${v.toFixed(v < 10 ? 2 : 1)} kWh`;

/** Consumption of the house from the Energy dashboard's grid sources: today, last 7 days, this month (kWh), or null when unknown. */
async function loadStats(app) {
  const s = st(app);
  try {
    const prefs = await app.callWS({ type: "energy/get_prefs" });
    const ids = (prefs.energy_sources || []).filter((x) => x.type === "grid").flatMap((x) => (x.flow_from || []).map((f) => f.stat_energy_from)).filter(Boolean);
    if (!ids.length) { s.stats = { ids: [] }; return app.render(); }
    const now = new Date(), month = new Date(now.getFullYear(), now.getMonth(), 1), week = new Date(now.getTime() - 7 * 864e5);
    const start = new Date(Math.min(month, week)); start.setHours(0, 0, 0, 0);
    const r = await app.callWS({ type: "recorder/statistics_during_period", start_time: start.toISOString(), statistic_ids: ids, period: "day", types: ["change"] });
    const days = new Map();
    for (const rows of Object.values(r)) for (const x of rows) days.set(x.start, (days.get(x.start) || 0) + (x.change || 0));
    const today0 = new Date(now); today0.setHours(0, 0, 0, 0);
    let t = 0, w = 0, m = 0;
    for (const [ts, v] of days) { if (ts >= today0.getTime()) t += v; if (ts >= week.getTime() - 864e5) w += v; if (ts >= month.getTime()) m += v; }
    s.stats = { ids, today: t, week: w, month: m };
  } catch { s.stats = { ids: [], failed: true }; }
  app.render();
}

function overview(app) {
  const { t } = app, s = st(app), d = energyData(app), tar = s.data.tariff, price = tar.price;
  if (s.stats === undefined) { s.stats = null; loadStats(app); }
  const cost = (k) => (price && k != null ? money(app, k * price) : "—");
  let stats = `<p class="muted">${esc(t("em_loading"))}</p>`;
  if (s.stats) {
    stats = s.stats.ids.length
      ? `<div class="em-cards">${[["em_today", s.stats.today], ["em_week", s.stats.week], ["em_month", s.stats.month]].map(([k, v]) => `<div class="em-card"><small>${esc(t(k))}</small><b>${esc(kwh(v))}</b><span>${esc(cost(v))}</span></div>`).join("")}</div>${price ? "" : `<p class="muted small">${esc(t("em_no_price"))}</p>`}`
      : `<p class="muted">${esc(t(s.stats.failed ? "em_stats_fail" : "em_no_prefs"))}</p><p><a class="btn" href="/config/energy" target="_top">${esc(t("en_ha"))}</a></p>`;
  }
  const watts = tar.watts || {}, on = visibleEntities(app._vcfg()).filter((e) => e.pref.card === "light" && app._hass.states[e.eid]?.state === "on");
  const est = on.reduce((a, e) => a + (watts[e.eid] || 0), 0), known = on.filter((e) => watts[e.eid]).length;
  const top = d.power.filter((p) => p.watts != null).slice(0, 6);
  return `<h2>${esc(t("em_consumption"))}</h2>${stats}
    <h2>${esc(t("em_now"))}</h2>
    ${top.length ? `<ul class="en-list">${top.map((p) => `<li class="en-row"><div class="en-name"><span class="en-t">${esc(p.name)}</span>${p.area ? `<span class="muted small">${esc(p.area)}</span>` : ""}</div><b>${esc(fmtWatts(p.watts))}</b></li>`).join("")}</ul>` : `<p class="muted">${esc(t("en_none"))}</p>`}
    <h3>${esc(t("em_lights_on"))}</h3><p>${esc(t("em_lights_n", { n: on.length }))}${known ? ` · ${esc(t("em_est"))}: ${esc(fmtWatts(est))}${price ? ` ≈ ${esc(money(app, (est / 1000) * price))} ${esc(t("em_per_hour"))}` : ""}` : ""}</p>
    ${on.length && known < on.length ? `<p class="muted small">${esc(t("em_watts_hint"))}</p>` : ""}`;
}

function guardTab(app) {
  const { t } = app, s = st(app).data.settings;
  const lights = visibleEntities(app._vcfg()).filter((e) => e.pref.card === "light");
  const num = (id, label, v, min, max) => `<div class="field"><label class="label" for="${id}">${esc(label)}</label><input id="${id}" class="input" type="number" inputmode="numeric" min="${min}" max="${max}" value="${v}"></div>`;
  const sw = (id, label, on, note = "") => `<label class="row lk-sw" style="min-height:48px"><input id="${id}" type="checkbox" class="chk" ${on ? "checked" : ""}> <span>${esc(label)}</span></label>${note ? `<p class="muted small">${esc(note)}</p>` : ""}`;
  const g = st(app).data.status, nm = (eid) => app._hass.states[eid]?.attributes?.friendly_name || eid;
  const status = g ? `<div class="note" role="status"><b>${esc(t("em_status"))}</b>: ${esc(t(s.enabled ? "em_st_on" : "em_st_off"))} · ${esc(t("em_st_watched", { n: g.watched }))} · ${esc(t("em_st_lit", { n: g.on }))}${g.longest ? ` · ${esc(t("em_st_longest", { name: nm(g.longest.eid), m: g.longest.minutes }))}` : ""} · ${esc(t("em_st_sensors", { n: g.sensor_rooms }))}${g.pending ? ` · ${esc(t("em_st_pending", { n: g.pending }))}` : ""}</div>` : "";
  return `${status}<p class="muted small">${esc(t("eg_set_note"))}</p>
    ${sw("eg-on", t("eg_enable"), s.enabled)}${sw("eg-push", t("eg_push"), s.push !== false, t("eg_push_note"))}${sw("eg-learn", t("em_learn_on"), s.learn !== false, t("em_learn_note"))}
    ${num("eg-after", t("eg_after"), s.after_min, 10, 1440)}${num("eg-grace", t("eg_grace"), s.grace_sec, 30, 600)}${num("eg-keep", t("eg_keepmin"), s.keep_min, 10, 720)}
    ${lights.length ? `<h3>${esc(t("eg_exclude"))}</h3><div class="eg-ex">${lights.map((e) => `<label class="row" style="min-height:40px"><input type="checkbox" class="chk eg-exc" value="${esc(e.eid)}" ${s.exclude.includes(e.eid) ? "checked" : ""}> <span>${esc(e.pref.name || app._hass.states[e.eid]?.attributes?.friendly_name || e.eid)}</span></label>`).join("")}</div>` : ""}
    <div class="row"><button class="btn primary" data-act="em-save-guard">${esc(t("eg_save"))}</button></div>`;
}

function habits(app) {
  const { t } = app, s0 = st(app), h = healthOf(s0), d = s0.data;
  if (!h || s0.healthBusy) return `<p class="muted">${esc(t("em_loading"))}</p>`;
  if (h.status === "inactive") return `${guideHTML(app)}<p class="muted small">${esc(t("eh_habits_off"))}</p>`;
  const pr = habitProgress(h.stateDays);
  if (!pr.ready) return `<div class="em-empty" role="status"><h2>${esc(t("eh_learning", { n: pr.days, of: pr.of }))}</h2>
    <div class="td-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${pr.of}" aria-valuenow="${pr.days}"><i style="width:${Math.round((pr.days / pr.of) * 100)}%"></i></div>
    <p>${esc(t("eh_learning_d", { n: pr.of - pr.days }))}</p></div>`;
  return habitsBody(app, d);
}

function habitsBody(app, d0) {
  const { t } = app, d = st(app).data, name = (eid) => app._hass.states[eid]?.attributes?.friendly_name || eid;
  const rows = d.learn.map((l) => `<tr><td>${esc(name(l.eid))}</td><td>${l.n}</td><td>${l.median} ${esc(t("em_min"))}</td><td>${l.p90} ${esc(t("em_min"))}</td><td>${l.threshold != null ? `<b>${l.threshold} ${esc(t("em_min"))}</b>` : `<span class="muted">${esc(t("em_need", { n: d.min_sessions }))}</span>`}</td><td><button class="btn" data-act="em-forget" data-e="${esc(l.eid)}">${esc(t("em_forget"))}</button></td></tr>`).join("");
  return `<p class="muted small">${esc(t("em_habits_note", { n: d.min_sessions }))}</p>
    ${rows ? `<div class="em-tbl"><table><thead><tr><th>${esc(t("em_light"))}</th><th>${esc(t("em_sessions"))}</th><th>${esc(t("em_median"))}</th><th>${esc(t("em_usually_to"))}</th><th>${esc(t("em_warn_after"))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><div class="row"><button class="btn" data-act="em-forget">${esc(t("em_forget_all"))}</button></div>` : `<p class="muted">${esc(t("em_no_habits"))}</p>`}`;
}

function tariff(app) {
  const { t } = app, tar = st(app).data.tariff;
  const lights = visibleEntities(app._vcfg()).filter((e) => e.pref.card === "light");
  return `<div class="field"><label class="label" for="em-price">${esc(t("em_price"))}</label><input id="em-price" class="input" type="number" inputmode="decimal" step="0.01" min="0" value="${tar.price ?? ""}"></div>
    <div class="field"><label class="label" for="em-cur">${esc(t("em_currency"))}</label><input id="em-cur" class="input" maxlength="4" value="${esc(tar.currency)}"></div>
    <h3>${esc(t("em_watts"))}</h3><p class="muted small">${esc(t("em_watts_note"))}</p>
    <div class="em-w">${lights.map((e) => `<label class="row" style="min-height:44px;gap:8px"><span style="flex:1">${esc(e.pref.name || app._hass.states[e.eid]?.attributes?.friendly_name || e.eid)}</span><input class="input em-watt" data-e="${esc(e.eid)}" type="number" inputmode="numeric" min="1" max="5000" style="width:90px" value="${tar.watts?.[e.eid] ?? ""}"> W</label>`).join("") || `<p class="muted">${esc(t("em_no_lights"))}</p>`}</div>
    <div class="row"><button class="btn primary" data-act="em-save-tariff">${esc(t("eg_save"))}</button></div>`;
}

export function energyMgmtHTML(app) {
  const { t } = app, s = st(app);
  if (s.err) return `<div class="page"><h1>${esc(t("em_title"))}</h1><div class="empty">${esc(s.err)}</div></div>`;
  if (!s.data) return `<div class="page"><h1>${esc(t("em_title"))}</h1><p class="muted">${esc(t("em_loading"))}</p></div>`;
  const body = s.tab === "overview" ? overviewHTML(app, s) : { guard: guardTab, habits, tariff }[s.tab](app);
  return `<div class="page em-page"><h1>${esc(t("em_title"))}</h1>
    <div class="pm-seg em-tabs" role="tablist">${TABS.map((k) => `<button role="tab" data-act="em-tab" data-tab="${k}" aria-selected="${k === s.tab}" aria-pressed="${k === s.tab}">${esc(t("em_tab_" + k))}</button>`).join("")}</div>
    ${s.tab === "overview" || s.tab === "habits" ? statusBannerOrNothing(app, s) : ""}${body}</div>`;
}

const statusBannerOrNothing = (app, s) => (s.tab === "habits" && healthOf(s) && healthOf(s).status !== "ok" ? "" : statusBanner(app, s));

export const historyHealthHTML = (app) => healthHTML(app, st(app));

export async function energyMgmtAct(app, act, el) {
  const s = st(app), r = app.shadowRoot, n = (id) => Number(r.getElementById(id)?.value);
  if (act === "em-health-open") return app._go({ name: "histhealth" });
  if (act === "em-health-run") return runHealth(app, s);
  if (act === "em-tab") { s.tab = el.dataset.tab; try { localStorage.setItem("ix_em_tab", s.tab); } catch { /* private mode */ } return app.render(); }
  if (act === "em-src-save") {
    try {
      s.data.tariff = (await app.callWS({ type: "infinitix/energy/tariff_set", tariff: { ...s.data.tariff, sources: sourcesFromDOM(r) } })).tariff;
      ovState(s).editing = false; ovState(s).data = undefined; app.toast(app.t("eg_saved")); app.render();
    } catch (e) { app.toast(e?.message || app.t("eg_err"), true); }
    return;
  }
  if (overviewAct(app, s, act, el) !== false) return;
  try {
    if (act === "em-save-guard") {
      const settings = { enabled: !!r.getElementById("eg-on")?.checked, push: !!r.getElementById("eg-push")?.checked, learn: !!r.getElementById("eg-learn")?.checked, after_min: n("eg-after"), grace_sec: n("eg-grace"), keep_min: n("eg-keep"), exclude: [...r.querySelectorAll(".eg-exc:checked")].map((c) => c.value) };
      s.data.settings = (await app.callWS({ type: "infinitix/energy_guard/set", settings })).settings;
    } else if (act === "em-save-tariff") {
      const watts = {}; r.querySelectorAll(".em-watt").forEach((i) => { if (i.value) watts[i.dataset.e] = Number(i.value); });
      const price = r.getElementById("em-price").value;
      s.data.tariff = (await app.callWS({ type: "infinitix/energy/tariff_set", tariff: { ...s.data.tariff, price: price === "" ? null : Number(price), currency: r.getElementById("em-cur").value, watts } })).tariff;
    } else if (act === "em-forget") {
      await app.callWS({ type: "infinitix/energy/learn_reset", ...(el.dataset.e ? { eid: el.dataset.e } : {}) });
      s.data = await app.callWS({ type: "infinitix/energy/get" });
    } else return;
    app.toast(app.t("eg_saved")); app.render();
  } catch (e) { app.toast(e?.message || app.t("eg_err"), true); }
}
