// Technician dashboard (0.29.0): the landing of the technician settings.  Hero with the property name, numbers computed from the
// real configuration, the setup wizard as the "active task", and the technician's tools grouped under a side menu.

import { esc } from "./util.js";
import { UNASSIGNED } from "./logic.js";
import { STAGES, stagesDone } from "./wizard_stages.js";

const TILES = [
  ["s-wizard", "✦", "td_t_wizard", "td_t_wizard_d"], ["s-manage", "☰", "manage_entities", "td_t_manage_d"], ["s-cameras", "📷", "cam_add_btn", "td_t_cam_d"],
  ["s-pairing", "⌁", "pr_title", "td_t_pair_d"], ["s-media", "♪", "md_title", "td_t_media_d"], ["s-alarm", "🛡", "al_title", "td_t_alarm_d"],
  ["s-scenarios", "▶", "sc_title", "td_t_scn_d"], ["s-energymgmt", "⚡", "em_title", "td_t_em_d"], ["s-histhealth", "🩺", "eh_title", "td_t_hh_d"], ["s-groups", "💡", "grp_tile_t", "grp_tile_d"], ["cs-open", "🚗", "cs_title", "car_manage_d"], ["ns-open", "📹", "nv_title", "ns_tile_d"], ["s-edit", "✎", "edit_mode", "td_t_edit_d"], ["s-handover", "⇩", "ho_btn", "td_t_ho_d"],
];

const tile = (t, [act, ic, title, desc]) => `<button class="td-tile" data-act="${act}"><span aria-hidden="true">${ic}</span><b>${esc(t(title))}</b><small>${esc(t(desc))}</small></button>`;

/** Screen blocking recorded on this device (see app._watchLongTasks): helps to pin down "the screen froze for a moment". */
function perfNote(app) {
  const p = app._perf; if (!p || !p.n) return "";
  const last = p.log.slice(-5).map((e) => `${e.at.slice(11, 19)} ${e.ms} ms (${e.view})`).join(" · ");
  return `<div class="note"><b>${esc(app.t("td_perf"))}</b> – ${esc(app.t("td_perf_d", { n: p.n, ms: p.worst }))}<br><small>${esc(last)}</small></div>`;
}

/** The technician side menu; shared with the setup wizard so it stays visible there (`tab` "wizard" marks the wizard entry). */
export function techNav(app, tab) {
  const { t } = app;
  const navBtn = (key, label, act = "s-td") => `<button class="td-nav ${tab === key ? "on" : ""}" data-act="${act}" data-tab="${key}" ${tab === key ? 'aria-current="page"' : ""}>${esc(label)}</button>`;
  return `<nav class="td-side" aria-label="${esc(t("st_tech"))}">${navBtn("dash", t("td_title"))}<button class="td-nav ${tab === "wizard" ? "on" : ""}" data-act="s-wizard" ${tab === "wizard" ? 'aria-current="page"' : ""}>${esc(t("reopen_wizard"))}</button>
    ${navBtn("assets", t("td_assets"))}${navBtn("users", t("td_users"))}${navBtn("notify", t("td_notify"))}${navBtn("voice", t("td_voice"))}${navBtn("logs", t("td_logs"))}${navBtn("settings", t("td_settings"))}
    ${app._tech?.has_password ? `<button class="td-nav" data-act="tl-lock">${esc(t("tl_leave"))}</button>` : `<button class="td-nav" data-act="s-tab" data-tab="">${esc(t("back"))}</button>`}</nav>`;
}

export function renderTechDashboard(app, panels) {
  const { t } = app, c = app._cfg, tab = app._tdTab || "dash";
  const done = stagesDone(c.wizard), total = STAGES.length;
  const names = t("wst_names");
  const ents = Object.values(c.entities || {});
  const free = ents.filter((p) => !p.room || p.room === UNASSIGNED).length;
  const pct = Math.round((done / total) * 100);
  const nav = techNav(app, tab);
  if (app._pairSt === undefined) { // LANBON (and other pairing) state, fetched once; a banner appears only when a panel needs attention
    app._pairSt = null;
    app.callWS({ type: "infinitix/pairing/status" }).then((r) => { app._pairSt = r; if (r?.lanbon?.problem) app.render(); }).catch(() => {});
  }
  const lbBad = app._pairSt?.lanbon?.problem ? `<div class="note" role="alert"><b>LANBON</b> – ${esc(t("td_lb_problem"))} <button class="btn" data-act="s-pairing">${esc(t("td_lb_open"))}</button></div>` : "";
  let main;
  if (tab === "dash") {
    const next = done < total ? names[done] : "";
    main = `<section class="td-hero"><h1>${esc(t("td_title"))}</h1><p>${esc(c.home.name || t("td_noname"))} · ${esc(t("td_sub"))}</p></section>
      ${lbBad}${perfNote(app)}<div class="td-kpis"><div class="td-kpi"><b>${ents.length}</b><span>${esc(t("td_k_devices"))}</span></div><div class="td-kpi"><b>${free}</b><span>${esc(t("td_k_free"))}</span></div>
        <div class="td-kpi"><b>${done}</b><span>${esc(t("td_k_done"))}</span></div><div class="td-kpi"><b>${total - done}</b><span>${esc(t("td_k_open"))}</span></div></div>
      <div class="panel"><h2 style="margin-block-start:0">${esc(t("td_active"))}</h2>
        <p>${esc(done >= total ? t("td_complete") : t("td_stage", { n: done + 1, total, name: next }))}</p>
        <div class="td-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
        <button class="btn primary" data-act="s-wizard">${esc(done >= total ? t("reopen_wizard") : t("td_continue"))}</button></div>
      <div class="panel"><h2 style="margin-block-start:0">${esc(t("td_tools"))}</h2><div class="td-tiles">${TILES.map((x) => tile(t, x)).join("")}</div></div>`;
  } else main = panels[tab] || "";
  return `<div class="page td"><div class="td-grid">${nav}<div class="td-main">${main}</div></div></div>`;
}
