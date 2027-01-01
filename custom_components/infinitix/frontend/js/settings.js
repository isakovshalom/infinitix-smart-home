// Settings (admin), "manage entities" editor, export / import with re-mapping.

import { systemsManagerHTML } from "./systems.js";
import { renderAuditPanel } from "./auditui.js";
import { techPasswordPanel, techLoginModal, accessPanel } from "./techlogin.js";
import { resetScenarios } from "./scenarios.js";
import { esc, clone } from "./util.js";
import { LANGUAGES } from "./i18n.js";
import { resetCameras } from "./cameras.js";
import { downloadHandover } from "./handover.js";
import { renderShopNotify } from "./shopping.js";
import { renderListsPanel } from "./lists.js";
import { renderPermsPanel } from "./perms.js";
import { renderTechDashboard } from "./techdash.js";
import { renderVoiceSettings } from "./voicesettings.js";
import { renderPush } from "./push.js";
import { initPicker, renderPicker, renderPickerList, pickerAct, setField, setRowField } from "./picker.js";
import { wallPanelHTML, wallPanelAct } from "./wallpanel.js";
import { knobsHTML, knobsAct } from "./knobs.js";
import { mergeProposal, startWizard, ensureUnassigned } from "./wizard.js";
import { roomName, UNASSIGNED } from "./logic.js";

const FRONTEND_VERSION = "0.68.1"; // fallback (demo); in Home Assistant the version comes from the panel config = const.py, see `ver()`
const ver = (app) => app?._panelCfg?.config?.version || FRONTEND_VERSION;

export async function openSettings(app) {
  app._stTab = ""; app._view = { name: "settings" };
  app.render();
  refreshSuggestions(app);
}

export async function refreshSuggestions(app) {
  if (!app._isAdmin) return;
  try {
    const r = await app.callWS({ type: "infinitix/scan" });
    app._inv = r.inventory;
    app._rebuildInvMap();
    app._suggest = { newIds: r.new_entities, missing: r.missing_entities, proposal: r.proposal };
    if (app._view.name === "settings") app.render();
  } catch (err) {
    console.warn("INFINITIX: scan failed", err);
  }
}

// ------------------------------------------------------------------ settings view
/** Settings have two levels: "User settings" (everyone: my spaces, automatic scenarios, design) and "Technician settings"
 *  (administrator with the technician login open: everything that configures the home). */
export function renderSettings(app) {
  const tab = app._stTab === "tech" && app._isAdmin ? "tech" : app._stTab === "user" ? "user" : "";
  if (tab === "user") return renderUserSettings(app);
  if (tab === "tech") return renderTechSettings(app);
  const { t } = app, locked = !app._isAdmin && app._tech?.admin, off = !app._isAdmin && !app._tech?.admin;
  const card = (tab, ic, title, note, extra = "", dis = false) => `<button class="panel st-card" data-act="s-tab" data-tab="${tab}" ${dis ? "disabled" : ""}><span class="st-ic" aria-hidden="true">${ic}</span><span class="st-tx"><b>${esc(title)}</b><span class="muted small">${esc(note)}</span>${extra}</span></button>`;
  return `<div class="page"><h1>${esc(t("settings"))}</h1><div class="st-cards">
    ${card("user", "👤", t("st_user"), t("st_user_d"))}
    ${card("tech", "🔧", t("st_tech"), t(off ? "st_tech_off" : "st_tech_d"), locked ? `<span class="badge warn">🔒 ${esc(t("st_tech_locked"))}</span>` : app._isAdmin && app._tech?.has_password ? `<span class="badge ok">🔓 ${esc(t("st_tech_open"))}</span>` : "", off)}
    </div><p class="muted small">${esc(t("version"))}: ${ver(app)}</p></div>`;
}

function renderUserSettings(app) {
  const { t } = app, rooms = app._prefs?.rooms || [], canR = !!app.can?.("rooms");
  return `<div class="page"><div class="row spread"><h1>${esc(t("st_user"))}</h1><button class="btn" data-act="s-tab" data-tab="">${esc(t("back"))}</button></div>
    <div class="panel"><h2 style="margin-block-start:0">${esc(t("st_spaces"))}</h2><p class="muted">${esc(t("st_spaces_d"))}</p>
      ${rooms.length ? `<div class="elist">${rooms.map((r) => `<div class="erow"><span></span><div class="meta"><div class="nm">${esc(r.name)}</div><div class="id">${esc(t("st_n_dev", { n: r.entities.length }))}</div></div><div class="acts"><button class="btn" data-act="ed-room" data-room="${esc(r.id)}">${esc(t("st_assign"))}</button><button class="btn danger" data-act="ed-del" data-room="${esc(r.id)}" aria-label="${esc(t("ed_delete"))}">🗑</button></div></div>`).join("")}</div>` : `<p class="muted">${esc(t("st_no_spaces"))}</p>`}
      ${canR ? `<button class="btn primary" data-act="ed-room" data-room="">＋ ${esc(t("ed_add_room"))}</button>` : `<p class="note">${esc(t("st_need_rooms"))}</p>`}</div>
    <div class="panel"><h2 style="margin-block-start:0">${esc(t("sc_auto"))}</h2><p class="muted">${esc(t("st_auto_d"))}</p>
      <button class="btn primary" data-act="sc-quick-new">⚡ ${esc(t("sc_auto_open"))}</button></div>
    <div class="panel"><h2 style="margin-block-start:0">${esc(t("dz_title"))}</h2><p class="muted">${esc(t("dz_note"))}</p><button class="btn" data-act="tpl-open">${esc(t("dz_title"))}</button></div></div>`;
}

/** Settings → System: open INFINITIX first on every device (Home Assistant's system-wide default dashboard). */
function defaultPanelPanel(app) {
  const t = app.t, d = app._dp;
  if (d === undefined) {
    app._dp = null;
    app.callWS({ type: "infinitix/default_panel/get" }).then((r) => { app._dp = r; app.render(); }).catch(() => { app._dp = { supported: false }; app.render(); });
  }
  if (!d) return "";
  const body = !d.supported
    ? `<p class="muted small">${esc(t("dp_unsupported"))}</p>`
    : `<p class="muted small">${esc(t("dp_note"))}</p><p>${esc(d.enabled ? t("dp_on") : t("dp_off"))}</p><button class="btn primary" data-act="s-dp-toggle">${esc(d.enabled ? t("dp_turn_off") : t("dp_turn_on"))}</button>`;
  return `<div class="panel"><h2 style="margin-block-start:0">${esc(t("dp_title"))}</h2>${body}</div>`;
}

function techPanels(app) {
  const { t } = app, c = app._cfg;
  const s = app._suggest;
  const opts = (items, cur) => items.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`).join("");
  return {
    settings: `    <div class="panel"><h2 style="margin-block-start:0">${esc(t("dz_title"))}</h2><p class="muted">${esc(t("dz_note"))}</p><button class="btn primary" data-act="tpl-open">${esc(t("dz_title"))}</button></div>
    <div class="panel"><h2 style="margin-block-start:0">${esc(t("s_general"))}</h2>
      <div class="field"><label class="label" for="s-name">${esc(t("home_name"))}</label><input id="s-name" class="input" data-field="s.home.name" value="${esc(c.home.name)}" maxlength="60"></div>
      <div class="field"><label class="label">${esc(t("language"))}</label><select data-act="s-lang">${opts(LANGUAGES, c.home.language)}</select></div>
      <div class="field"><label class="label">${esc(t("screen_type"))}</label><select data-act="s-screen">${opts([["mobile", t("screen_mobile")], ["tablet", t("screen_tablet")], ["desktop", t("screen_desktop")]], c.home.screen)}</select></div>
      <div class="field"><label class="row"><input type="checkbox" class="chk" data-act="s-alarmv" ${c.home.alarm_verify !== false ? "checked" : ""}> ${esc(t("av_setting"))}</label><p class="muted small">${esc(t("av_setting_d"))}</p>
        <label class="label">${esc(t("av_fallback"))}</label><select data-act="s-alarmvf">${opts([["allow", t("av_fb_allow")], ["block", t("av_fb_block")]], c.home.alarm_verify_fallback || "allow")}</select></div>
      <div class="field"><label class="label">${esc(t("theme"))}</label><select data-act="s-theme">${opts([["auto", t("theme_auto")], ["light", t("theme_light")], ["dark", t("theme_dark")]], c.theme.mode)}</select></div>
      <div class="field"><label class="label">${esc(t("layout"))}</label><select data-act="s-layout">${opts(["mosaic", "rows", "rail", "stage"].map((l) => [l, t(`layout_${l}`)]), c.theme.layout)}</select></div>
      <div class="field"><label class="label" for="s-accent">${esc(t("accent"))}</label><input id="s-accent" type="color" class="input" data-field="s.theme.accent" value="${esc(c.theme.accent || "#00caec")}" style="width:96px;padding:4px"></div></div>

    <div class="panel"><h2 style="margin-block-start:0">${esc(t("s_tablet"))}</h2>
      <label class="row"><input type="checkbox" class="chk" data-act="s-hidenav" ${c.tablet.hide_nav ? "checked" : ""}> ${esc(t("hide_nav"))}</label>
      <p class="muted small">${esc(t("sidebar_hint"))}</p>
      ${app._access?.may_open_ha === false ? "" : `<button class="btn" data-act="tl-ha">${esc(t("tl_ha"))}</button>`}</div>
    ${defaultPanelPanel(app)}
    ${wallPanelHTML(app)}
    ${knobsHTML(app)}
    <div class="panel"><h2 style="margin-block-start:0">${esc(t("hd_title"))}</h2><p class="muted">${esc(t("hd_note"))}</p><button class="btn primary" data-act="s-ha-dash">${esc(t("hd_btn"))}</button></div>
    <p class="muted small">${esc(t("version"))}: ${ver(app)}</p>
    <p class="muted small">${esc(t("about_ha"))}</p>`,
    voice: `    ${renderVoiceSettings(app)}`,
    logs: `    ${renderAuditPanel(app)}

    <div class="panel"><h2 style="margin-block-start:0">${esc(t("export"))} / ${esc(t("import"))}</h2>
      <div class="row"><button class="btn" data-act="s-export" data-structure="0">${esc(t("export_design"))}</button>
        <button class="btn" data-act="s-export" data-structure="1">${esc(t("export_all"))}</button>
        <button class="btn" data-act="s-import-pick">${esc(t("import"))}</button>
        <input type="file" accept="application/json,.json" data-act="s-import-file" hidden></div></div>
    ${app._import ? renderImport(app) : ""}`,
    notify: `    <div class="panel"><h2 style="margin-block-start:0">${esc(t("td_notify"))}</h2><p class="muted">${esc(t("td_notify_note"))}</p></div>
    ${renderPush(app)}
    ${renderShopNotify(app)}
    <div class="panel"><div class="row" style="justify-content:space-between;gap:10px;flex-wrap:wrap"><div><h2 style="margin:0">${esc(t("mn_title"))}</h2><p class="muted small" style="margin:4px 0 0">${esc(t("td_notify_mine"))}</p></div><button class="btn" data-act="s-mynotify">${esc(t("td_notify_open"))}</button></div></div>`,
    users: `    <div class="panel"><h2 style="margin-block-start:0">${esc(t("td_users"))}</h2><p class="muted">${esc(t("td_users_note"))}</p></div>
    ${renderPermsPanel(app)}
    ${accessPanel(app)}
    ${techPasswordPanel(app)}`,
    assets: `    <div class="panel"><h2 style="margin-block-start:0">${esc(t("manage_entities"))}</h2>
      <div class="row"><button class="btn primary" data-act="s-manage">${esc(t("manage_entities"))}</button>
        <button class="btn" data-act="s-wizard">${esc(t("reopen_wizard"))}</button>
        <button class="btn" data-act="s-cameras">${esc(t("cam_add_btn"))}</button>
        <button class="btn" data-act="s-pairing">${esc(t("pr_title"))}</button>
        <button class="btn" data-act="s-energymgmt">${esc(t("em_title"))}</button>
        <button class="btn" data-act="s-media">${esc(t("md_title"))}</button>
        <button class="btn" data-act="s-alarm">${esc(t("al_title"))}</button>
        <button class="btn" data-act="s-scenarios">${esc(t("sc_title"))}</button>
        <button class="btn" data-act="s-handover">${esc(t("ho_btn"))}</button></div>
      <p class="muted small">${esc(t("reopen_note"))}</p>
      ${s?.newIds?.length ? `<div class="row"><span class="badge ok">${esc(t("new_entities", { n: s.newIds.length }))}</span>
        <button class="btn" data-act="s-add-new">${esc(t("add_new"))}</button><button class="btn" data-act="s-dismiss-new">${esc(t("dismiss"))}</button></div>` : ""}
      ${s?.missing?.length ? `<div class="row" style="margin-block-start:8px"><span class="badge warn">${esc(t("missing_entities", { n: s.missing.length }))}</span>
        <button class="btn" data-act="s-remove-missing">${esc(t("remove"))}</button></div>` : ""}</div>
    ${renderListsPanel(app)}
`,
  };
}

function renderTechSettings(app) {
  return renderTechDashboard(app, techPanels(app));
}

// ------------------------------------------------------------------ manage entities
export function openManage(app, roomFilter = "") {
  app._manage = { draft: clone(app._cfg) };
  app._manage.saved = JSON.stringify(app._manage.draft);
  clearInterval(app._amT);
  app._amT = setInterval(() => autosave(app), 1500);   // every change is saved by itself; there is no Save button to forget
  initPicker(app, { room: roomFilter });
  // open on the active entities; a house with none yet starts on the full list so something can be marked
  app._pk.view = app.workCfg().entities && Object.values(app.workCfg().entities).some((p) => !p.hidden) ? "active" : "all";
  app._newSet = new Set(app._suggest?.newIds || []);
  app._view = { name: "manage" };
  app.render();
}

/** Save the manage draft when it differs from what the server has.  Runs every 1.5 s while the page is open, and once more when
 *  leaving it, so every edit is kept without pressing anything.  Returns true when nothing is left unsaved. */
export async function autosave(app, leaving = false) {
  const m = app._manage;
  if (!m) { clearInterval(app._amT); return true; }
  const stay = app._view.name === "manage";
  if (!stay && !leaving) { clearInterval(app._amT); }
  const mark = (state, msg = "") => {
    const n = app._app?.querySelector("[data-autosave]");
    if (n) { n.dataset.state = state; n.textContent = state === "saving" ? app.t("am_saving") : state === "saved" ? app.t("am_saved") : `${app.t("am_error")}${msg ? `: ${msg}` : ""}`; }
  };
  if (m.busy) return false;
  const sig = JSON.stringify(m.draft);
  if (sig === m.saved) return true;
  if (m.retryAt && Date.now() < m.retryAt && !leaving) return false;
  m.busy = true; mark("saving");
  try {
    const draft = ensureUnassigned(clone(m.draft));
    draft.seen_entities = app._inv.entities.map((e) => e.entity_id);
    const r = await app.callWS({ type: "infinitix/save_config", config: draft });
    app._cfg = r.config; m.saved = sig; m.retryAt = 0;
    mark("saved");
    return true;
  } catch (err) {
    m.retryAt = Date.now() + 10000;
    mark("error", err?.message || "");
    return false;
  } finally { m.busy = false; }
}

export function renderManage(app) {
  const { t } = app;
  app._postRender = () => renderPickerList(app);
  return `<div class="page"><div class="row spread am-bar"><h1>${esc(t("manage_entities"))}</h1>
    <div class="row"><span class="am-status muted" data-autosave data-state="saved" role="status" aria-live="polite">${esc(t("am_saved"))}</span><button class="btn primary" data-act="m-save">${esc(t("am_done"))}</button></div></div>
    ${systemsManagerHTML(app)}<div class="panel">${renderPicker(app)}</div></div>`;
}

// ------------------------------------------------------------------ import
function renderImport(app) {
  const { t } = app, im = app._import;
  const roomOpt = (r) => {
    const cur = im.roomMap[r.room.id];
    const val = cur.action === "map" ? `area:${cur.area_id}` : cur.action;
    const areas = im.areas.map((a) => `<option value="area:${esc(a.id)}" ${val === `area:${a.id}` ? "selected" : ""}>${esc(a.name)}</option>`).join("");
    return `<select data-act="i-room" aria-label="${esc(r.room.name || "")}"><option value="create" ${val === "create" ? "selected" : ""}>${esc(t("import_create_room"))}</option>${areas}<option value="skip" ${val === "skip" ? "selected" : ""}>${esc(t("import_skip"))}</option></select>`;
  };
  const matchBadge = (p) => {
    const tgt = im.entityMap[p.entity.entity_id];
    if (!tgt) return `<span class="badge warn">${esc(t("import_no_match"))}</span>`;
    return `<span class="badge ${p.match === "same_name" ? "ok" : "warn"}">${esc(p.match === "same_id" ? t("import_match_same_id") : t("import_match_same_name"))}</span>`;
  };
  return `<div class="panel"><h2 style="margin-block-start:0">${esc(t("import_title"))}</h2><p class="muted">${esc(t("import_note"))}</p>
    <h3>${esc(t("import_rooms"))}</h3><div class="elist">${im.plan.rooms.map((r) => `<div class="erow" data-iroom="${esc(r.room.id)}"><span></span><div class="meta"><div class="nm">${esc(r.room.name || t("unassigned"))}</div></div><div class="acts">${r.room.id === UNASSIGNED ? "" : roomOpt(r)}</div></div>`).join("")}</div>
    <h3 style="margin-block-start:16px">${esc(t("import_entities"))} (${im.plan.entities.filter((p) => !p.entity.weather_only).length})</h3>
    <div class="elist">${im.plan.entities.filter((p) => !p.entity.weather_only).slice(0, im.limit).map((p) => {
      const tgt = im.entityMap[p.entity.entity_id];
      const tgtItem = tgt && im.entities.find((e) => e.entity_id === tgt);
      return `<div class="erow" data-ient="${esc(p.entity.entity_id)}"><span></span>
        <div class="meta"><div class="nm">${esc(p.entity.name || p.entity.name_hint || p.entity.entity_id)}</div><div class="id">${esc(p.entity.entity_id)} → ${esc(tgt || "—")}</div>
        <div class="tags">${matchBadge(p)}${tgtItem ? `<span class="badge">${esc(tgtItem.name)}</span>` : ""}</div></div>
        <div class="acts"><button class="btn" data-act="i-change">${esc(t("edit"))}</button></div></div>`;
    }).join("")}${im.plan.entities.length > im.limit ? `<button class="btn" data-act="i-more">+</button>` : ""}</div>
    <div class="row" style="margin-block-start:16px"><button class="btn" data-act="i-cancel">${esc(t("cancel"))}</button><button class="btn primary" data-act="i-apply">${esc(t("import_apply"))}</button></div></div>`;
}

async function startImport(app, file) {
  const { t } = app;
  let doc;
  try { doc = JSON.parse(await file.text()); } catch { app.toast(t("import_invalid"), true); return; }
  try {
    const r = await app.callWS({ type: "infinitix/import_plan", document: doc });
    const roomMap = {}, entityMap = {};
    for (const p of r.plan.rooms) roomMap[p.room.id] = { action: p.action, area_id: p.area_id };
    for (const p of r.plan.entities) entityMap[p.entity.entity_id] = p.target;
    app._import = { doc, plan: r.plan, areas: r.areas, entities: r.entities, roomMap, entityMap, limit: 80 };
    app.render();
  } catch (err) {
    app.toast(err?.code === "not_an_infinitix_export" || err?.code === "unsupported_version" ? t("import_invalid") : `${t("failed")}: ${err?.message || err}`, true);
  }
}

// ------------------------------------------------------------------ events
export function settingsField(app, field, el) {
  if (field.startsWith("pk.")) return setField(app, field, el);
  if (field.startsWith("pkr.")) return setRowField(app, field, el);
  if (field === "s.home.name") app._cfg.home.name = el.value;
  else if (field === "s.theme.accent") { app._cfg.theme.accent = el.value; app.applyTheme(); }
  app.persistSoon();
}

export async function settingsAct(app, act, el) {
  const c = app._cfg, { t } = app;
  if (app._view.name === "manage" && pickerAct(app, act, el)) return;
  switch (act) {
    case "s-edit": app._edit = true; app._view = { name: "home" }; return app.render();  // from the technician dashboard: open the home in edit mode
    case "s-td":
      app._tdTab = el.dataset.tab || "dash";
      if (app._view.name === "wizard") { app._wiz = null; app._view = { name: "settings" }; app._stTab = "tech"; }  // leaving the wizard: its draft is already saved on the server
      return app.render();
    case "s-tab": {
      app._tdTab = "dash";
      const tab = el.dataset.tab || "";
      if (tab !== "tech" || app._isAdmin) { app._stTab = tab; return app.render(); }
      if (app._tech?.admin) return techLoginModal(app, () => { app._stTab = "tech"; app.render(); });  // the technician password is asked here
      return app.toast(t("admin_only"), true);
    }
    case "s-kn-toggle": case "s-kn-approve": case "s-kn-refuse": case "s-kn-ask": case "s-kn-forget": case "s-kn-unlock": return knobsAct(app, act, el);
    case "s-wp-toggle": case "s-wp-cover": return wallPanelAct(app, act, el);
    case "s-dp-toggle": {
      try {
        app._dp = await app.callWS({ type: "infinitix/default_panel/set", enabled: !app._dp?.enabled });
        app.toast(t("dp_saved"));
      } catch (err) { app.toast(err?.message || String(err), true); }
      return app.render();
    }
    case "s-ha-dash": {  // a regular Home Assistant dashboard that shows INFINITIX, so it appears in the "default dashboard" list (0.29.2); uses HA's own admin commands
      try {
        const list = await app.callWS({ type: "lovelace/dashboards/list" });
        if (!list.some((d) => d.url_path === "infinitix-pro")) await app.callWS({ type: "lovelace/dashboards/create", url_path: "infinitix-pro", mode: "storage", title: "INFINITIX PRO", icon: "mdi:home-automation", show_in_sidebar: false, require_admin: false });
        await app.callWS({ type: "lovelace/config/save", url_path: "infinitix-pro", config: { title: "INFINITIX PRO", views: [{ title: "INFINITIX", path: "home", panel: true, cards: [{ type: "iframe", url: "/infinitix", aspect_ratio: "100%" }] }] } });
        app.toast(t("hd_done"));
      } catch (err) { app.toast(err?.message || String(err), true); }
      return;
    }
    case "s-alarmv": c.home.alarm_verify = el.checked; app.persistSoon(); return;
    case "s-alarmvf": c.home.alarm_verify_fallback = el.value; app.persistSoon(); return;
    case "s-lang": c.home.language = el.value; app._pickLang(null); app.setLang(el.value); app.persistSoon(); return app.render();
    case "s-screen": c.home.screen = el.value; return app.persistSoon();
    case "s-theme": c.theme.mode = el.value; app.applyTheme(); return app.persistSoon();
    case "s-layout": c.theme.layout = el.value; app.persistSoon(); return app.render();
    case "s-hidenav": c.tablet.hide_nav = el.checked; return app.persistSoon();
    case "s-wizard": return startWizard(app);
    case "s-manage": return openManage(app);
    case "s-pairing": return app._go({ name: "pairing" });
    case "s-media": return app._go({ name: "media" });
    case "s-mynotify": return app._go({ name: "mynotify" });
    case "s-lists": return app._go({ name: "settings" });
    case "s-alarm": return app._go({ name: "alarm" });
    case "s-scenarios": resetScenarios(app); return app._go({ name: "scenarios" });
    case "s-handover": return downloadHandover(app);
    case "s-cameras": resetCameras(app); return app._go({ name: "cameras" });
    case "s-add-new": {
      mergeProposal(c, app._suggest.proposal, new Set(app._suggest.newIds));
      await app.callWS({ type: "infinitix/dismiss_new", entity_ids: app._suggest.newIds }).catch(() => {});
      app._suggest.newIds = [];
      app.persistSoon(true);
      return app.render();
    }
    case "s-dismiss-new":
      await app.callWS({ type: "infinitix/dismiss_new", entity_ids: app._suggest.newIds });
      app._suggest.newIds = [];
      return app.render();
    case "s-remove-missing":
      for (const eid of app._suggest.missing) delete c.entities[eid];
      app._suggest.missing = [];
      app.persistSoon(true);
      return app.render();
    case "s-export": {
      try {
        const doc = await app.callWS({ type: "infinitix/export", include_structure: el.dataset.structure === "1" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }));
        a.download = `infinitix-${el.dataset.structure === "1" ? "config" : "design"}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } catch (err) { app.toast(`${t("failed")}: ${err?.message || err}`, true); }
      return;
    }
    case "s-import-pick": return el.parentElement.querySelector("input[type=file]").click();
    case "s-import-file": if (el.files?.[0]) await startImport(app, el.files[0]); el.value = ""; return;
    case "i-room": {
      const rid = el.closest("[data-iroom]").dataset.iroom, v = el.value;
      app._import.roomMap[rid] = v.startsWith("area:") ? { action: "map", area_id: v.slice(5) } : { action: v, area_id: null };
      return;
    }
    case "i-more": app._import.limit += 80; return app.render();
    case "i-cancel": app._import = null; return app.render();
    case "i-change": return changeImportTarget(app, el.closest("[data-ient]").dataset.ient);
    case "i-apply": {
      const im = app._import;
      try {
        const r = await app.callWS({ type: "infinitix/import_apply", document: im.doc, room_map: im.roomMap, entity_map: im.entityMap, import_structure: !!im.doc.structure });
        app._cfg = r.config;
        app._import = null;
        app.setLang(app._ownLang() || app._cfg.home.language);
        app.toast(t("import_done"));
        app.render();
      } catch (err) { app.toast(`${t("failed")}: ${err?.message || err}`, true); }
      return;
    }
    case "m-cancel":
    case "m-save": {
      // "Done": save anything still pending, then go back.  A failed save keeps the page open so nothing is lost.
      if (await autosave(app, true)) { clearInterval(app._amT); app._manage = null; return openSettings(app); }
      app.toast(t("am_error"), true);
      return;
    }
    default:
  }
}

function changeImportTarget(app, exportedId) {
  const { t } = app, im = app._import;
  const p = im.plan.entities.find((x) => x.entity.entity_id === exportedId);
  const cands = im.entities.filter((e) => e.domain === p.entity.domain);
  const cur = im.entityMap[exportedId] || "";
  app.openModal({
    title: p.entity.name || p.entity.name_hint || exportedId,
    body: `<div class="field"><label class="label">${esc(t("import_entities"))}</label>
      <select data-mf="target"><option value="">${esc(t("import_skip"))}</option>${cands.map((e) => `<option value="${esc(e.entity_id)}" ${e.entity_id === cur ? "selected" : ""}>${esc(e.name)} (${esc(e.entity_id)})</option>`).join("")}</select></div>`,
    actions: [{ id: "cancel", label: t("cancel") }, { id: "ok", label: t("confirm"), cls: "primary" }],
    onAction: (id, form) => {
      if (id === "ok") { im.entityMap[exportedId] = form.target || null; app.render(); }
      return true;
    },
  });
}
