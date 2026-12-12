// History health (0.38.1): is Home Assistant's Recorder running, and do the entities the energy pages rely on have history?
// Home Assistant's own recorder / history / statistics WebSocket commands are the only source: nothing is read from the database
// file and no copy of the history is kept here.  When the Recorder is off, charts, habits, comparisons and forecasts are switched off
// (never replaced by made-up data) and a how-to-enable screen is shown; real-time actions keep working.

import { esc } from "./util.js";
import { energyData } from "./centers.js";
import { visibleEntities } from "./logic.js";

export const HABIT_DAYS = 10;       // days of history before a habit may be suggested
export const ENERGY_DAYS = 1;       // at least a full day before comparisons and forecasts are shown
const ENERGY_UNITS = ["kWh", "Wh", "MWh"], POWER_UNITS = ["W", "kW", "MW"], STATE_CLASSES = ["measurement", "total", "total_increasing"];
const DAY = 864e5;

/** Is this sensor usable for long-term statistics?  Returns the list of problems (empty = suitable).  Pure. */
export function suitability(kind, attrs = {}) {
  const bad = [], dc = attrs.device_class, sc = attrs.state_class, u = attrs.unit_of_measurement;
  if (kind === "energy") {
    if (dc !== "energy") bad.push("device_class");
    if (!["total", "total_increasing"].includes(sc)) bad.push("state_class");
    if (!ENERGY_UNITS.includes(u)) bad.push("unit");
  } else if (kind === "power") {
    if (dc !== "power") bad.push("device_class");
    if (!STATE_CLASSES.includes(sc)) bad.push("state_class");
    if (!POWER_UNITS.includes(u)) bad.push("unit");
  }
  return bad;
}

/** Status of one entity.  `hasHistory`: any state history or statistics found; `othersHaveHistory`: some other selected entity has. Pure. */
export function entityStatus({ exists, state, kind, attrs, hasHistory, othersHaveHistory }) {
  if (!exists) return { code: "missing", problems: [] };
  const problems = suitability(kind, attrs);
  if (problems.length) return { code: "unsuitable", problems };
  if (state === "unavailable" || state === "unknown") return { code: "unavailable", problems: [] };
  if (!hasHistory) return { code: othersHaveHistory ? "excluded" : "no_history", problems: [] };
  return { code: "ok", problems: [] };
}

/** Overall status: inactive | no_data | insufficient | ok.  `days` = days covered by the oldest record found. Pure. */
export function overallStatus({ recorderOn, anyHistory, days }) {
  if (!recorderOn) return "inactive";
  if (!anyHistory) return "no_data";
  if (days < ENERGY_DAYS) return "insufficient";
  return "ok";
}

export const habitProgress = (days) => ({ days: Math.min(HABIT_DAYS, Math.floor(days || 0)), of: HABIT_DAYS, ready: (days || 0) >= HABIT_DAYS });

const call = (app, msg) => app.callWS(msg);

/** Run every check.  Each call is an official Home Assistant command; any one failing marks only its own part unknown. */
export async function checkHealth(app, tar) {
  const now = new Date(), out = { at: now.getTime(), recorder: "unknown", entities: [], first: null, last: null, days: 0, statDays: 0, status: "inactive", err: "" };
  let info = null;
  try { info = await call(app, { type: "recorder/info" }); out.recorder = info?.recording === false ? "stopped" : "active"; out.info = { backlog: info?.backlog ?? null, thread: info?.thread_running ?? null }; }
  catch (e) { out.recorder = e?.code === "unknown_command" ? "inactive" : "unknown"; out.err = e?.message || ""; }
  if (out.recorder !== "active") { out.status = out.recorder === "unknown" ? "no_data" : "inactive"; return out; }

  const src = tar?.sources || { grid: [], power: [], cats: {} }, d = energyData(app), states = app._hass.states;
  const rows = new Map();  // id -> {id, kind, role}
  const add = (id, kind, role) => { if (id && !rows.has(id) && rows.size < 80) rows.set(id, { id, kind, role }); };
  src.grid.forEach((id) => add(id, "energy", "grid")); src.power.forEach((id) => add(id, "power", "power"));
  try { const p = await call(app, { type: "energy/get_prefs" }); (p.energy_sources || []).filter((x) => x.type === "grid").forEach((x) => (x.flow_from || []).forEach((f) => { add(f.stat_energy_from, "energy", "grid"); add(f.stat_rate, "power", "power"); })); (p.device_consumption || []).forEach((x) => add(x.stat_consumption, "energy", "device")); } catch { /* no Energy dashboard */ }
  visibleEntities(app._vcfg()).filter((e) => e.pref.card === "light").slice(0, 60).forEach((e) => add(e.eid, "light", "light"));
  void d;

  const ids = [...rows.keys()], energyIds = ids.filter((i) => rows.get(i).kind !== "light"), lightIds = ids.filter((i) => rows.get(i).kind === "light");
  let stats = {}, hist = {}, listed = [];
  try { listed = await call(app, { type: "recorder/list_statistic_ids" }); } catch { /* optional */ }
  try { if (energyIds.length) stats = await call(app, { type: "recorder/statistics_during_period", start_time: new Date(now - 400 * DAY).toISOString(), end_time: now.toISOString(), statistic_ids: energyIds, period: "day", types: ["change"] }); } catch { /* handled below */ }
  try { if (lightIds.length) hist = await call(app, { type: "history/history_during_period", start_time: new Date(now - 30 * DAY).toISOString(), end_time: now.toISOString(), entity_ids: lightIds, include_start_time_state: false, significant_changes_only: false, minimal_response: true, no_attributes: true }); } catch { /* handled below */ }
  const listedSet = new Set((listed || []).map((x) => x.statistic_id));

  const first = [], last = [], statFirst = [];
  const prelim = ids.map((id) => {
    const r = rows.get(id), s = states[id], st = stats[id] || [], h = hist[id] || [];
    const hasHistory = r.kind === "light" ? h.length > 0 : st.length > 0 || listedSet.has(id) && st.length > 0;
    if (r.kind === "light" && h.length) { first.push(h[0].lu * 1000); last.push(h[h.length - 1].lu * 1000); }
    if (r.kind !== "light" && st.length) { statFirst.push(st[0].start); last.push(st[st.length - 1].start); }
    return { ...r, exists: !!s, state: s?.state, attrs: s?.attributes || {}, name: s?.attributes?.friendly_name || id, hasHistory, changes: r.kind === "light" ? Math.max(0, h.length - 1) : null, statRows: st.length, listed: listedSet.has(id) };
  });
  const anyHistory = prelim.some((x) => x.hasHistory);
  out.entities = prelim.map((x) => ({ ...x, ...entityStatus({ ...x, othersHaveHistory: prelim.some((y) => y !== x && y.hasHistory) }) }));
  const all = [...first, ...statFirst].filter(Boolean);
  out.first = all.length ? Math.min(...all) : null;
  out.last = last.length ? Math.max(...last) : null;
  out.days = out.first ? (now - out.first) / DAY : 0;
  out.stateDays = first.length ? (now - Math.min(...first)) / DAY : 0;   // lights: what habit detection can use
  out.statDays = statFirst.length ? (now - Math.min(...statFirst)) / DAY : 0;
  out.status = overallStatus({ recorderOn: true, anyHistory, days: out.days });
  return out;
}

/** The cached result, or null; the energy pages read this to decide what to switch off. */
export const healthOf = (s) => s.health || null;

export async function runHealth(app, s) {
  s.health = null; s.healthBusy = true; app.render();
  try { s.health = await checkHealth(app, s.data?.tariff); } catch (e) { s.health = { status: "no_data", recorder: "unknown", entities: [], err: e?.message || "error", at: Date.now() }; }
  s.healthBusy = false; app.render();
}

const fmtDate = (ms, lang) => (ms ? new Date(ms).toLocaleString(lang || "he", { dateStyle: "short", timeStyle: "short" }) : "—");

/** How to turn the Recorder on (shown when it is off).  Short steps, no long paragraphs. */
export function guideHTML(app) {
  const { t } = app;
  return `<div class="em-empty" role="status"><h2>${esc(t("eh_off_t"))}</h2><p>${esc(t("eh_off_d"))}</p>
    <ol><li>${esc(t("eh_step1"))}</li><li><code dir="ltr">recorder:</code> ${esc(t("eh_step2"))}</li><li>${esc(t("eh_step3"))}</li><li>${esc(t("eh_step4"))}</li></ol>
    <p class="muted small">${esc(t("eh_off_keep"))}</p></div>`;
}

export function statusBanner(app, s) {
  const { t } = app, h = healthOf(s);
  if (!h) return "";
  const tone = h.status === "ok" ? "good" : h.status === "inactive" ? "bad" : "warn";
  return `<div class="note em-health ${tone}" role="status"><b>${esc(t("eh_s_" + h.status))}</b> <button class="btn" data-act="em-health-open">${esc(t("eh_title"))}</button></div>`;
}

export function healthHTML(app, s) {
  const { t } = app, h = healthOf(s);
  if (s.healthBusy || !h) return `<div class="page"><h1>${esc(t("eh_title"))}</h1><div class="em-cards em-skel" aria-busy="true">${Array.from({ length: 4 }, () => `<div class="em-card"><small>&nbsp;</small><b>&nbsp;</b></div>`).join("")}</div></div>`;
  const lang = app.lang, mark = (c) => esc(t("eh_e_" + c));
  const bad = h.entities.filter((e) => e.code !== "ok");
  const sect = (title, list, extra) => list.length ? `<section class="em-chart"><h3>${esc(title)}</h3><ul class="eh-list">${list.map((e) => `<li><b>${esc(e.name)}</b> <small class="muted" dir="ltr">${esc(e.id)}</small>${extra ? ` <span>${esc(extra(e))}</span>` : ""}</li>`).join("")}</ul></section>` : "";
  const by = (c) => h.entities.filter((e) => e.code === c);
  const why = (e) => e.problems.map((p) => t("eh_p_" + p)).join(" · ");
  return `<div class="page em-page"><div class="row spread"><h1>${esc(t("eh_title"))}</h1><button class="btn primary" data-act="em-health-run">${esc(t("eh_recheck"))}</button></div>
    ${statusBanner(app, s)}
    <div class="em-cards">
      <div class="em-card"><small>${esc(t("eh_recorder"))}</small><b>${esc(t("eh_r_" + h.recorder))}</b></div>
      <div class="em-card"><small>${esc(t("eh_days"))}</small><b>${esc(h.first ? String(Math.floor(h.days)) : "0")}</b><span>${esc(t("eh_days_d"))}</span></div>
      <div class="em-card"><small>${esc(t("eh_first"))}</small><b class="eh-date">${esc(fmtDate(h.first, lang))}</b></div>
      <div class="em-card"><small>${esc(t("eh_last"))}</small><b class="eh-date">${esc(fmtDate(h.last, lang))}</b></div>
    </div>
    ${h.status === "inactive" ? guideHTML(app) : ""}
    ${h.recorder === "active" ? `<p class="muted small">${esc(t("eh_retention"))}</p>
      ${h.entities.length ? "" : `<div class="em-empty"><p>${esc(t("eh_none_selected"))}</p></div>`}
      ${sect(t("eh_g_nohist"), [...by("no_history"), ...by("excluded")], (e) => (e.code === "excluded" ? t("eh_excl_hint") : t("eh_nohist_hint")))}
      ${sect(t("eh_g_unavail"), by("unavailable"))}
      ${sect(t("eh_g_unsuit"), by("unsuitable"), why)}
      ${sect(t("eh_g_missing"), by("missing"))}
      ${bad.length ? "" : `<p>${esc(t("eh_all_ok", { n: h.entities.length }))}</p>`}
      <section class="em-chart"><h3>${esc(t("eh_g_all"))}</h3><ul class="eh-list">${h.entities.map((e) => `<li><b>${esc(e.name)}</b> <small class="muted" dir="ltr">${esc(e.id)}</small> <span>${mark(e.code)}${e.changes != null ? ` · ${esc(t("eh_changes", { n: e.changes }))}` : ""}</span></li>`).join("")}</ul></section>` : ""}
  </div>`;
}
