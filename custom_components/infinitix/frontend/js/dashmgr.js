// Dashboard management (0.40.0, stage B): list, create / duplicate / rename / delete, default dashboard, built-in views editor,
// draft autosave and an explicit "publish".  Technician tool: the server checks administrator + technician login + design permission
// on every command; hiding the tile is not what protects it.
// Nothing here changes what the household sees yet: the app still shows the existing home (choosing a dashboard per user / device
// is the next stage).  A draft never reaches anybody; only "publish" updates the published version.

import { esc } from "./util.js";
import { icon } from "./cards.js";
import { ICONS } from "./icongrid.js";

const SAVE_DELAY = 800;
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`);
const clone = (x) => JSON.parse(JSON.stringify(x));
const st = (app) => (app._dmg ||= { tab: "dash", devices: null, users: {}, runtime: null, list: null, err: "", cur: null, work: null, rev: 0, saved: 0, saving: "idle", timer: null, busy: false, iconFor: null, reqId: null, vers: null });
const backupKey = (id) => `ix_dmg_draft_${id}`;

/** Is there anything typed here that is not on the server yet? (pending autosave, running save or a failed save) */
export function dashMgrDirty(app) {
  const s = app._dmg;
  return !!(s && s.cur && (s.timer || s.saving === "saving" || s.saving === "failed" || s.rev !== s.saved));
}

export function dashMgrOpen(app, tab = "dash") {
  const s = st(app);
  Object.assign(s, { tab, list: null, devices: null, err: "", cur: null, work: null, rev: 0, saved: 0, saving: "idle", busy: false, iconFor: null });
  loadList(app);
}

async function loadDevices(app) {
  const s = st(app);
  try {
    const r = await app.callWS({ type: "infinitix/dashboards/devices" });
    s.devices = r.devices; s.runtime = r.runtime_enabled;
    const a = await app.callWS({ type: "infinitix/dashboards/assignments" });
    s.assigns = a.assignments;
    try { s.users = Object.fromEntries((await app.callWS({ type: "config/auth/list" })).filter((u) => !u.system_generated).map((u) => [u.id, u.name])); } catch { s.users = {}; }
  } catch (e) { app.toast(errText(app, e), true); s.devices = s.devices || []; }
  app.render();
}

const errText = (app, e) => (e?.code === "technician_locked" || e?.code === "unauthorized" ? app.t("dmg_locked") : e?.code === "dashboards_unavailable" ? app.t("dmg_unavailable") : (e?.message || app.t("dmg_error")));

async function loadList(app) {
  const s = st(app);
  try { s.list = await app.callWS({ type: "infinitix/dashboards/list" }); s.err = ""; } catch (e) { s.err = errText(app, e); }
  app.render();
  if (!s.err && (s.tab === "devices" || s.tab === "runtime") && s.devices == null) loadDevices(app);
}

/** published | draft_pending (published + unpublished draft) | never */
export function stateOf(d, hasDraft) {
  if (!d.current_version_id) return "never";
  return hasDraft ? "pending" : "published";
}

const fmt = (iso, lang) => { try { return new Date(iso).toLocaleString(lang === "he" ? "he-IL" : lang, { dateStyle: "medium", timeStyle: "short" }); } catch { return iso || ""; } };
const badge = (app, d, hasDraft) => `<span class="dmg-badge dmg-${stateOf(d, hasDraft)}">${esc(app.t("dmg_st_" + stateOf(d, hasDraft)))}</span>`;
const VIEW_LABEL = (app, v) => v.title || app.t("dmg_v_" + v.type);

export function dashMgrHTML(app) {
  const { t } = app, s = st(app);
  const head = `<div class="row spread"><h1>${esc(t("dmg_title"))}</h1><button class="btn" data-act="s-td">${esc(t("td_title"))}</button></div>`;
  if (s.err) return `<div class="page dmg-page">${head}<div class="empty">${esc(s.err)}</div></div>`;
  if (!s.list) return `<div class="page dmg-page">${head}<div class="em-cards em-skel" aria-busy="true">${Array.from({ length: 3 }, () => `<div class="em-card"><small>&nbsp;</small><b>&nbsp;</b></div>`).join("")}</div></div>`;
  if (s.cur) return editorHTML(app, s);
  const tabs = `<div class="pm-seg dmg-tabs" role="tablist">${["dash", "devices", "runtime"].map((k) => `<button role="tab" data-act="dmg-tab" data-tab="${k}" aria-selected="${k === s.tab}" aria-pressed="${k === s.tab}">${esc(t("dmg_tab_" + k))}</button>`).join("")}</div>`;
  if (s.tab === "devices") return `<div class="page dmg-page">${head}${tabs}${devicesHTML(app, s)}</div>`;
  if (s.tab === "runtime") return `<div class="page dmg-page">${head}${tabs}${runtimeHTML(app, s)}</div>`;
  return listHTML(app, s, head, tabs);
}

const PROF = ["mobile", "tablet", "desktop", "wall_tablet_kiosk", "technician"];
const profLabel = (app, p) => (p ? app.t("dmg_prof_" + p) : "—");

function devicesHTML(app, s) {
  const { t } = app;
  if (s.devices == null) return `<div class="em-cards em-skel" aria-busy="true"><div class="em-card"><small>&nbsp;</small><b>&nbsp;</b></div></div>`;
  const stText = (a) => (a.status === "ok" ? "" : `<span class="dmg-badge dmg-never" title="${esc(t("dmg_as_" + a.status))}">${esc(t("dmg_warn"))}: ${esc(t("dmg_as_" + a.status))}</span>`);
  const dev = s.devices.map((d) => {
    const a = d.assignment;
    return `<li class="dmg-row${d.active ? "" : " off"}" data-bid="${esc(d.browser_id)}"><div class="dmg-main"><div class="dmg-tl"><b>${esc(d.name || t("dmg_unnamed"))}</b> <small class="muted" dir="ltr">${esc(d.short_id)}</small>
        ${d.active ? "" : `<span class="dmg-badge dmg-never">${esc(t("dmg_inactive"))}</span>`}${a?.kiosk_mode ? `<span class="dmg-badge dmg-pending">${esc(t("dmg_kiosk"))}</span>` : ""}${a?.locked ? `<span class="dmg-badge dmg-never">${esc(t("dmg_locked_b"))}</span>` : ""}</div>
        <small class="muted">${esc(t("dmg_registered"))}: ${esc(fmt(d.registered_at, app.lang))} · ${esc(t("dmg_last_seen"))}: ${esc(fmt(d.last_seen, app.lang))} · ${esc(t("dmg_suggested"))}: ${esc(profLabel(app, d.suggested_profile))}</small>
        <small>${esc(t("dmg_assigned"))}: ${a ? `<b>${esc(a.dashboard_name || "?")}</b> ${stText(a)}` : `<span class="muted">${esc(t("dmg_not_assigned"))}</span>`}</small></div>
      <div class="dmg-btns"><button class="btn primary" data-act="dmg-dev-assign" data-bid="${esc(d.browser_id)}">${esc(t("dmg_assign"))}</button>
        <button class="btn" data-act="dmg-dev-rename" data-bid="${esc(d.browser_id)}">${esc(t("dmg_rename"))}</button>
        ${a ? `<button class="btn" data-act="dmg-dev-unassign" data-aid="${esc(a.assignment_id)}">${esc(t("dmg_unassign"))}</button>` : `<button class="btn" data-act="dmg-dev-transfer" data-bid="${esc(d.browser_id)}">${esc(t("dmg_transfer_here"))}</button>`}
        <button class="btn" data-act="dmg-dev-active" data-bid="${esc(d.browser_id)}" data-on="${d.active ? "" : "1"}">${esc(t(d.active ? "dmg_mark_inactive" : "dmg_mark_active"))}</button>
        <button class="btn danger" data-act="dmg-dev-delete" data-bid="${esc(d.browser_id)}">${esc(t("dmg_dev_delete"))}</button></div></li>`;
  }).join("");
  const names = Object.fromEntries((s.list?.dashboards || []).map((d) => [d.id, d.name]));
  const others = (s.assigns || []).filter((a) => !a.browser_id).map((a) => {
    const who = a.user_id ? `${t("dmg_user")}: ${s.users[a.user_id] || a.user_id.slice(0, 8)}` : `${t("dmg_role")}: ${t("dmg_role_" + a.role)}`;
    return `<li class="dmg-row"><div class="dmg-main"><b>${esc(who)}</b><small>${esc(t("dmg_assigned"))}: <b>${esc(a.dashboard_name || names[a.dashboard_id] || "?")}</b> ${a.status === "ok" ? "" : `<span class="dmg-badge dmg-never">${esc(t("dmg_as_" + a.status))}</span>`}</small></div>
      <div class="dmg-btns"><button class="btn" data-act="dmg-dev-unassign" data-aid="${esc(a.assignment_id)}">${esc(t("dmg_unassign"))}</button></div></li>`;
  }).join("");
  const kiosks = s.devices.filter((d) => d.assignment?.kiosk_mode || d.assignment?.locked);
  const recovery = kiosks.length ? kiosks.map((d) => `<li class="dmg-row"><div class="dmg-main"><b>${esc(d.name || t("dmg_unnamed"))}</b> <small class="muted" dir="ltr">${esc(d.short_id)}</small></div>
      <div class="dmg-btns"><button class="btn" data-act="dmg-kx-reset" data-bid="${esc(d.browser_id)}" data-mode="disable_kiosk">${esc(t("dmg_kx_off"))}</button>
      <button class="btn" data-act="dmg-kx-reset" data-bid="${esc(d.browser_id)}" data-mode="remove_assignment">${esc(t("dmg_kx_remove"))}</button>
      <button class="btn" data-act="dmg-kx-reset" data-bid="${esc(d.browser_id)}" data-mode="default_dashboard">${esc(t("dmg_kx_default"))}</button></div></li>`).join("") : `<li class="muted">${esc(t("dmg_kx_none"))}</li>`;
  return `<div class="note">${esc(t("dmg_dev_note"))}</div>
    <h2>${esc(t("dmg_devices"))}</h2>${dev ? `<ul class="dmg-list">${dev}</ul>` : `<div class="empty"><p>${esc(t("dmg_dev_empty"))}</p></div>`}
    <h2>${esc(t("dmg_users_roles"))}</h2>
    <div class="row"><button class="btn" data-act="dmg-role-assign" data-role="admin">${esc(t("dmg_role_admin"))}…</button><button class="btn" data-act="dmg-role-assign" data-role="user">${esc(t("dmg_role_user"))}…</button><button class="btn" data-act="dmg-user-assign">${esc(t("dmg_user"))}…</button></div>
    ${others ? `<ul class="dmg-list">${others}</ul>` : ""}
    <h2>${esc(t("dmg_kx_title"))}</h2><p class="muted small">${esc(t("dmg_kx_d"))}</p><ul class="dmg-list">${recovery}</ul>`;
}

function runtimeHTML(app, s) {
  const { t } = app, on = !!s.runtime, rt = app._rt;
  const published = (s.list?.dashboards || []).filter((d) => d.current_version_id);
  return `<div class="note">${esc(t("dmg_rt_note"))}</div>
    <div class="dmg-rt"><b>${esc(t("dmg_rt_state"))}:</b> <span class="dmg-badge ${on ? "dmg-published" : "dmg-never"}">${esc(t(on ? "dmg_rt_on" : "dmg_rt_off"))}</span>
      <button class="btn ${on ? "danger" : "primary"}" data-act="dmg-runtime" data-on="${on ? "" : "1"}">${esc(t(on ? "dmg_rt_turn_off" : "dmg_rt_turn_on"))}</button></div>
    <p class="muted small">${esc(t(on ? "dmg_rt_on_d" : "dmg_rt_off_d"))}</p>
    <h2>${esc(t("dmg_here"))}</h2><p>${esc(t("dmg_here_d", { src: t("dmg_src_" + (rt?.source || "disabled")), name: rt?.name || "—" }))}${rt?.reason && rt.reason !== "runtime_disabled" ? ` <small class="muted">(${esc(rt.reason)})</small>` : ""}</p>
    <h2>${esc(t("dmg_preview"))}</h2><p class="muted small">${esc(t("dmg_preview_d"))}</p>
    <div class="row"><select class="input" id="dmg-pv">${published.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join("")}</select><button class="btn primary" data-act="dmg-preview" ${published.length ? "" : "disabled"}>${esc(t("dmg_preview"))}</button></div>`;
}

function listHTML(app, s, head, tabs = "") {
  const { t } = app;
  const rows = s.list.dashboards.map((d) => {
    const hasDraft = d.has_draft;
    return `<li class="dmg-row" data-id="${esc(d.id)}">
      <div class="dmg-main"><div class="dmg-tl"><b>${esc(d.name)}</b> ${d.is_default ? `<span class="dmg-badge dmg-def">${esc(t("dmg_default"))}</span>` : ""} ${badge(app, d, hasDraft)}</div>
        ${d.description ? `<small class="muted">${esc(d.description)}</small>` : ""}
        <small class="muted">${esc(t("dmg_updated"))}: ${esc(fmt(d.updated_at, app.lang))} · ${esc(t("dmg_versions", { n: d.versions }))}</small></div>
      <div class="dmg-btns">
        <button class="btn primary" data-act="dmg-edit" data-id="${esc(d.id)}">${esc(t("dmg_edit"))}</button>
        <button class="btn" data-act="dmg-dup" data-id="${esc(d.id)}">${esc(t("dmg_dup"))}</button>
        <button class="btn" data-act="dmg-rename" data-id="${esc(d.id)}">${esc(t("dmg_rename"))}</button>
        ${!d.is_default && d.current_version_id ? `<button class="btn" data-act="dmg-default" data-id="${esc(d.id)}">${esc(t("dmg_make_default"))}</button>` : ""}
        ${d.is_default ? "" : `<button class="btn danger" data-act="dmg-delete" data-id="${esc(d.id)}">${esc(t("dmg_delete"))}</button>`}
      </div></li>`;
  }).join("");
  return `<div class="page dmg-page">${head}${tabs}
    <div class="note">${esc(t("dmg_note"))}</div>
    <div class="row"><button class="btn primary" data-act="dmg-new">+ ${esc(t("dmg_new"))}</button></div>
    ${rows ? `<ul class="dmg-list">${rows}</ul>` : `<div class="empty"><p>${esc(t("dmg_empty"))}</p></div>`}</div>`;
}

async function loadVersions(app) {
  const s = st(app), id = s.cur?.id;
  if (!id) return;
  try { const r = await app.callWS({ type: "infinitix/dashboards/versions", dashboard_id: id }); if (s.cur?.id === id) { s.vers = r; app.render(); } } catch (e) { app.toast(errText(app, e), true); }
}

function versionsHTML(app, s) {
  const { t } = app, d = s.cur, set = s.vers?.settings || {}, list = s.vers?.versions;
  const rows = (list || []).map((v) => {
    const live = v.version_id === d.current_version_id;
    return `<li class="dmg-row dmg-ver" data-vid="${esc(v.version_id)}"><div class="dmg-main"><b>${esc(t("dmg_ver_n", { n: v.version_number }))}${v.name ? " · " + esc(v.name) : ""}</b>
        <span class="dmg-tl"><span class="dmg-badge">${esc(t("dmg_vt_" + v.version_type))}</span>${live ? `<span class="dmg-badge dmg-published">${esc(t("dmg_ver_live"))}</span>` : ""}${v.protected ? `<span class="dmg-badge dmg-def">🔒 ${esc(t("dmg_ver_prot"))}</span>` : ""}</span>
        <small class="muted">${esc(fmt(v.created_at, app.lang))}${v.change_count ? " · " + esc(t("dmg_ver_changes", { n: v.change_count })) : ""}</small>${v.comment ? `<small>${esc(v.comment)}</small>` : ""}</div>
      <div class="dmg-btns"><button class="btn" data-act="dmg-v-preview" data-vid="${esc(v.version_id)}">${esc(t("dmg_ver_preview"))}</button>
        <button class="btn" data-act="dmg-v-restore" data-vid="${esc(v.version_id)}" ${live && !s.cur.has_draft ? "disabled" : ""}>${esc(t("dmg_ver_restore"))}</button>
        <button class="btn" data-act="dmg-v-prot" data-vid="${esc(v.version_id)}" data-on="${v.protected ? 0 : 1}">${esc(t(v.protected ? "dmg_ver_release" : "dmg_ver_protect"))}</button>
        <button class="btn" data-act="dmg-v-rename" data-vid="${esc(v.version_id)}">${esc(t("dmg_ver_rename"))}</button>
        <button class="btn" data-act="dmg-v-del" data-vid="${esc(v.version_id)}" ${v.protected || live ? "disabled" : ""}>${esc(t("dmg_ver_delete"))}</button></div></li>`;
  }).join("");
  return `<h2>${esc(t("dmg_vers"))}</h2><p class="muted small">${esc(t("dmg_vers_d", { keep: set.versions_keep ?? 10, prot: set.protected_max ?? 3 }))}</p>
    <div class="row"><button class="btn" data-act="dmg-saveas" ${s.busy ? "disabled" : ""}>${esc(t("dmg_save_as"))}</button></div>
    ${list ? (rows ? `<ul class="dmg-list dmg-vers">${rows}</ul>` : `<p class="muted">${esc(t("dmg_ver_none"))}</p>`) : `<p class="muted">…</p>`}`;
}

function editorHTML(app, s) {
  const { t } = app, d = s.cur, w = s.work, hasDraft = JSON.stringify(w) !== JSON.stringify(d.content);
  const vis = w.views.filter((v) => v.visible);
  const rows = w.views.map((v, i) => `<li class="dmg-view${v.visible ? "" : " off"}" data-vid="${esc(v.id)}">
      <span class="dmg-ic" aria-hidden="true">${icon(v.icon, "generic")}</span>
      <input class="input dmg-name" data-act="dmg-vtitle" data-vid="${esc(v.id)}" value="${esc(v.title)}" maxlength="40" placeholder="${esc(t("dmg_v_" + v.type))}" aria-label="${esc(t("dmg_v_name"))}">
      <label class="dmg-chk"><input type="checkbox" data-act="dmg-vvis" data-vid="${esc(v.id)}" ${v.visible ? "checked" : ""}> ${esc(t("dmg_visible"))}</label>
      <label class="dmg-chk"><input type="radio" name="dmg-def" data-act="dmg-vdef" data-vid="${esc(v.id)}" ${w.default_view === v.id ? "checked" : ""} ${v.visible ? "" : "disabled"}> ${esc(t("dmg_is_default"))}</label>
      <span class="dmg-mv"><button class="btn" data-act="dmg-up" data-vid="${esc(v.id)}" ${i === 0 ? "disabled" : ""} aria-label="${esc(t("dmg_up"))}">↑</button><button class="btn" data-act="dmg-down" data-vid="${esc(v.id)}" ${i === w.views.length - 1 ? "disabled" : ""} aria-label="${esc(t("dmg_down"))}">↓</button></span>
      <details class="dmg-icon"><summary class="btn">${esc(t("dmg_icon"))}</summary><div class="ic-grid" role="group">${[...new Set([v.icon, ...ICONS])].map((i) => `<button type="button" class="ic-b" data-act="dmg-vicon" data-vid="${esc(v.id)}" data-val="${esc(i)}" aria-pressed="${i === v.icon}" aria-label="${esc(i.replace("mdi:", ""))}" title="${esc(i.replace("mdi:", ""))}">${icon(i, "generic")}</button>`).join("")}</div></details>
    </li>`).join("");
  return `<div class="page dmg-page"><div class="row spread"><div><button class="btn" data-act="dmg-back">← ${esc(t("dmg_all"))}</button></div>
      <div class="dmg-status" role="status" aria-live="polite">${statusText(app, s)}</div></div>
    <h1>${esc(d.name)} ${d.is_default ? `<span class="dmg-badge dmg-def">${esc(t("dmg_default"))}</span>` : ""} ${badge(app, d, hasDraft)}</h1>
    ${d.description ? `<p class="muted">${esc(d.description)}</p>` : ""}
    <div class="note">${esc(t(hasDraft ? "dmg_hint_draft" : "dmg_hint_clean"))}</div>
    <h2>${esc(t("dmg_views"))}</h2><p class="muted small">${esc(t("dmg_views_d"))}</p>
    <ul class="dmg-views">${rows}</ul>
    <div class="row"><button class="btn primary" data-act="dmg-publish" ${s.busy || (!hasDraft && d.current_version_id) ? "disabled" : ""}>${esc(t("dmg_publish"))}</button>
      <button class="btn" data-act="dmg-discard" ${hasDraft ? "" : "disabled"}>${esc(t("dmg_discard"))}</button></div>
    <p class="muted small">${esc(t("dmg_visible_count", { n: vis.length, total: w.views.length }))}</p>
    ${versionsHTML(app, s)}</div>`;
}

function statusText(app, s) {
  const k = s.saving === "saving" || s.timer ? "saving" : s.saving === "failed" ? "failed" : s.rev !== s.saved ? "saving" : s.saving === "saved" ? "saved" : "";
  return k ? `<span class="dmg-save dmg-save-${k}">${esc(app.t("dmg_save_" + k))}</span>` : "";
}
function setStatus(app) { const el = app.shadowRoot?.querySelector(".dmg-status"); if (el) el.innerHTML = statusText(app, st(app)); }

// ---------------------------------------------------------------- autosave

function mark(app) {
  const s = st(app);
  s.rev++;
  clearTimeout(s.timer);
  s.timer = setTimeout(() => { s.timer = null; flush(app); }, SAVE_DELAY);
  window.onbeforeunload = () => (dashMgrDirty(app) ? "" : undefined);
  setStatus(app);
}

async function flush(app) {
  const s = st(app);
  if (!s.cur) return;
  clearTimeout(s.timer); s.timer = null;
  if (s.saving === "saving") return;
  const rev = s.rev, id = s.cur.id;
  s.saving = "saving"; setStatus(app);
  try {
    await app.callWS({ type: "infinitix/dashboards/draft_save", dashboard_id: id, content: s.work });
    s.saving = "saved"; s.saved = Math.max(s.saved, rev);
    try { localStorage.removeItem(backupKey(id)); } catch { /* private mode */ }
  } catch (e) {
    s.saving = "failed";
    try { localStorage.setItem(backupKey(id), JSON.stringify({ at: Date.now(), content: s.work })); } catch { /* private mode */ }  // the work is kept locally
    app.toast(errText(app, e), true);
  }
  if (s.rev !== rev && s.saving === "saved") { mark(app); }  // typed more while saving
  if (!dashMgrDirty(app)) window.onbeforeunload = null;
  if (st(app).cur?.id === id) { setStatus(app); }
}

// ---------------------------------------------------------------- actions

const find = (s, id) => s.list.dashboards.find((d) => d.id === id);

async function openEditor(app, id) {
  const s = st(app);
  try {
    const r = await app.callWS({ type: "infinitix/dashboards/get", dashboard_id: id, with_draft: true });
    s.cur = r; s.work = clone(r.draft?.content || r.content); s.rev = s.saved = 0; s.saving = "idle"; s.busy = false; s.vers = null;
    try {  // changes that could not be saved earlier are not lost
      const b = JSON.parse(localStorage.getItem(backupKey(id)) || "null");
      if (b?.content?.views && JSON.stringify(b.content) !== JSON.stringify(s.work)) { s.work = clone(b.content); mark(app); app.toast(app.t("dmg_restored_local")); }
    } catch { /* ignore */ }
  } catch (e) { app.toast(errText(app, e), true); }
  app.render();
  loadVersions(app);
}

function modal(app, { title, body, ok, run, danger = false }) {
  app.openModal({
    title, body,
    actions: [{ id: "no", label: app.t("cancel") }, { id: "ok", label: ok, cls: danger ? "danger" : "primary" }],
    onAction: async (id, form) => {
      if (id !== "ok") return true;
      const btn = app._overlay.querySelector('[data-ma="ok"]');
      if (btn) btn.disabled = true;  // no second click while the request runs
      try { await run(form); app.closeModal(); } catch (e) { app.toast(errText(app, e), true); if (btn) btn.disabled = false; }
      return false;
    },
  });
}
const field = (app, key, label, val = "", max = 60) => `<div class="field"><label class="label">${esc(label)}</label><input class="input" data-mf="${key}" value="${esc(val)}" maxlength="${max}" autocomplete="off"></div>`;

function swap(w, id, dir) {
  const i = w.views.findIndex((v) => v.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= w.views.length) return false;
  [w.views[i], w.views[j]] = [w.views[j], w.views[i]];
  w.views.forEach((v, k) => { v.order = k; });
  return true;
}

export function dashMgrInput(app, el) {  // typing in a view's name: autosave, no re-render (the field keeps its focus)
  const s = st(app), v = s.work?.views.find((x) => x.id === el.dataset.vid);
  if (!v) return;
  v.title = el.value.replace(/\s+/g, " ").slice(0, 40);
  mark(app);
}

export async function dashMgrAct(app, act, el) {
  const s = st(app), t = app.t, id = el?.dataset?.id, vid = el?.dataset?.vid;
  switch (act) {
    case "dmg-new":
      return modal(app, { title: t("dmg_new"), body: field(app, "name", t("dmg_name")) + field(app, "description", t("dmg_desc"), "", 300), ok: t("dmg_create"),
        run: async (f) => { const r = await app.callWS({ type: "infinitix/dashboards/create", name: f.name, description: f.description || "" }); await loadList(app); await openEditor(app, r.dashboard.id); } });
    case "dmg-dup": {
      const d = find(s, id);
      return modal(app, { title: t("dmg_dup"), body: `<p class="muted">${esc(t("dmg_dup_d"))}</p>` + field(app, "name", t("dmg_name"), `${d.name} (${t("dmg_copy")})`), ok: t("dmg_dup"),
        run: async (f) => { const r = await app.callWS({ type: "infinitix/dashboards/create", name: f.name, description: d.description || "", base_dashboard_id: id }); await loadList(app); await openEditor(app, r.dashboard.id); } });
    }
    case "dmg-rename": {
      const d = find(s, id);
      return modal(app, { title: t("dmg_rename"), body: field(app, "name", t("dmg_name"), d.name) + field(app, "description", t("dmg_desc"), d.description || "", 300), ok: t("save"),
        run: async (f) => { await app.callWS({ type: "infinitix/dashboards/update", dashboard_id: id, name: f.name, description: f.description || "" }); app.toast(t("dmg_saved")); await loadList(app); } });
    }
    case "dmg-default": {
      const d = find(s, id);
      const r = await app._confirm(t("dmg_default_q", { name: d.name }), { danger: false });
      if (!r.ok) return;
      try { await app.callWS({ type: "infinitix/dashboards/set_default", dashboard_id: id, confirm: true }); app.toast(t("dmg_saved")); } catch (e) { app.toast(errText(app, e), true); }
      return loadList(app);
    }
    case "dmg-delete": {
      const d = find(s, id);
      return modal(app, { title: t("dmg_delete"), danger: true, body: `<p>${esc(t("dmg_delete_d", { name: d.name }))}</p>` + field(app, "name", t("dmg_type_name")), ok: t("dmg_delete"),
        run: async (f) => { await app.callWS({ type: "infinitix/dashboards/delete", dashboard_id: id, confirm: true, confirm_name: f.name }); app.toast(t("dmg_deleted")); await loadList(app); } });
    }
    case "dmg-edit": return openEditor(app, id);
    case "dmg-back": {
      if (dashMgrDirty(app)) { const r = await app._confirm(t("dmg_unsaved"), {}); if (!r.ok) return; }
      clearTimeout(s.timer); s.timer = null; s.cur = null; s.work = null; window.onbeforeunload = null;
      return loadList(app);
    }
    case "dmg-vtitle": return dashMgrInput(app, el);
    case "dmg-vicon": { const v = s.work.views.find((x) => x.id === vid); if (v) { v.icon = el.dataset.val || v.icon; mark(app); app.render(); } return; }
    case "dmg-up": case "dmg-down": if (swap(s.work, vid, act === "dmg-up" ? -1 : 1)) { mark(app); app.render(); } return;
    case "dmg-vvis": {
      const v = s.work.views.find((x) => x.id === vid);
      if (!v) return;
      const want = el.checked;
      if (!want && s.work.views.filter((x) => x.visible).length <= 1) { app.toast(t("dmg_need_one"), true); return app.render(); }
      if (!want && s.work.default_view === vid) { app.toast(t("dmg_default_hidden"), true); return app.render(); }
      v.visible = want; mark(app); return app.render();
    }
    case "dmg-vdef": { const v = s.work.views.find((x) => x.id === vid); if (v?.visible) { s.work.default_view = vid; mark(app); app.render(); } return; }
    case "dmg-discard": {
      const r = await app._confirm(t("dmg_discard_q"), {});
      if (!r.ok) return;
      try {
        clearTimeout(s.timer); s.timer = null;
        await app.callWS({ type: "infinitix/dashboards/draft_discard", dashboard_id: s.cur.id, confirm: true });
        s.work = clone(s.cur.content); s.rev = s.saved = 0; s.saving = "idle"; window.onbeforeunload = null;
        try { localStorage.removeItem(backupKey(s.cur.id)); } catch { /* ignore */ }
      } catch (e) { app.toast(errText(app, e), true); }
      return app.render();
    }
    case "dmg-publish": {
      if (s.busy) return;
      return modal(app, { title: t("dmg_publish"), body: `<p>${esc(t("dmg_publish_d"))}</p>` + field(app, "name", t("dmg_ver_name"), "", 80) + field(app, "comment", t("dmg_ver_comment"), "", 300), ok: t("dmg_publish"),
        run: async (f) => {
          s.busy = true; app.render();
          try {
            if (s.timer || s.rev !== s.saved) { await flush(app); if (s.saving === "failed") throw new Error(t("dmg_save_failed_first")); }
            s.reqId ||= uuid();  // a retry of the same publish reuses the id, so it can never create a second version
            const r = await app.callWS({ type: "infinitix/dashboards/publish", dashboard_id: s.cur.id, confirm: true, request_id: s.reqId, name: f.name || "", comment: f.comment || "" });
            s.reqId = null;
            app.toast(t("dmg_published", { n: r.version.version_number }));
            const g = await app.callWS({ type: "infinitix/dashboards/get", dashboard_id: s.cur.id, with_draft: true });
            s.cur = g; s.work = clone(g.draft?.content || g.content); s.rev = s.saved = 0; s.saving = "idle"; window.onbeforeunload = null; loadVersions(app);
          } finally { s.busy = false; app.render(); }
        } });
    }
    case "dmg-tab": { s.tab = el.dataset.tab; app.render(); return s.tab === "dash" ? undefined : loadDevices(app); }  // always fresh: devices register themselves at any time
    case "dmg-dev-rename": {
      const d = s.devices.find((x) => x.browser_id === el.dataset.bid);
      return modal(app, { title: t("dmg_rename"), body: field(app, "name", t("dmg_dev_name"), d?.name || "", 40), ok: t("save"),
        run: async (f) => { await app.callWS({ type: "infinitix/dashboards/device_update", browser_id: el.dataset.bid, name: f.name || "" }); app.toast(t("dmg_saved")); await loadDevices(app); } });
    }
    case "dmg-dev-active": {
      try { await app.callWS({ type: "infinitix/dashboards/device_update", browser_id: el.dataset.bid, active: !!el.dataset.on }); } catch (e) { app.toast(errText(app, e), true); }
      return loadDevices(app);
    }
    case "dmg-dev-delete": {
      const d = s.devices.find((x) => x.browser_id === el.dataset.bid);
      const r = await app._confirm(t("dmg_dev_delete_q", { name: d?.name || d?.short_id || "" }), { danger: true });
      if (!r.ok) return;
      try { await app.callWS({ type: "infinitix/dashboards/device_delete", browser_id: el.dataset.bid, confirm: true }); app.toast(t("dmg_saved")); } catch (e) { app.toast(errText(app, e), true); }
      return loadDevices(app);
    }
    case "dmg-dev-unassign": {
      const r = await app._confirm(t("dmg_unassign_q"), { danger: true });
      if (!r.ok) return;
      try { await app.callWS({ type: "infinitix/dashboards/unassign", assignment_id: el.dataset.aid, confirm: true }); app.toast(t("dmg_saved")); } catch (e) { app.toast(errText(app, e), true); }
      return loadDevices(app);
    }
    case "dmg-dev-transfer": {  // explicit, by the technician: take the assignment of another (old) device; never matched by name
      const from = s.devices.filter((x) => x.assignment && x.browser_id !== el.dataset.bid);
      if (!from.length) return app.toast(t("dmg_transfer_none"), true);
      return modal(app, { title: t("dmg_transfer_here"), body: `<p class="muted">${esc(t("dmg_transfer_d"))}</p><div class="field"><label class="label">${esc(t("dmg_transfer_from"))}</label><select data-mf="from">${from.map((x) => `<option value="${esc(x.browser_id)}">${esc((x.name || t("dmg_unnamed")) + " · " + x.short_id + " · " + (x.assignment.dashboard_name || ""))}</option>`).join("")}</select></div>`, ok: t("dmg_transfer_here"),
        run: async (f) => { await app.callWS({ type: "infinitix/dashboards/device_transfer", from_browser_id: f.from, to_browser_id: el.dataset.bid, confirm: true }); app.toast(t("dmg_saved")); await loadDevices(app); } });
    }
    case "dmg-dev-assign": case "dmg-role-assign": case "dmg-user-assign": {
      const device = act === "dmg-dev-assign", role = act === "dmg-role-assign";
      const dashes = s.list.dashboards;
      const cur = device ? s.devices.find((x) => x.browser_id === el.dataset.bid)?.assignment : null;
      const sel = `<div class="field"><label class="label">${esc(t("dmg_pick_dash"))}</label><select data-mf="dash">${dashes.map((d) => `<option value="${esc(d.id)}" ${cur?.dashboard_id === d.id ? "selected" : ""}>${esc(d.name)}${d.current_version_id ? "" : " — " + t("dmg_not_published_opt")}</option>`).join("")}</select></div>`;
      const users = Object.entries(s.users || {});
      const who = act === "dmg-user-assign" ? `<div class="field"><label class="label">${esc(t("dmg_user"))}</label><select data-mf="who">${users.map(([i, n]) => `<option value="${esc(i)}">${esc(n)}</option>`).join("")}</select></div>` : "";
      const kiosk = device ? `<label class="check"><input type="checkbox" data-mf="kiosk" ${cur?.kiosk_mode ? "checked" : ""}> ${esc(t("dmg_kiosk_opt"))}</label><small class="muted">${esc(t("dmg_kiosk_hint"))}</small>
        <label class="check"><input type="checkbox" data-mf="locked" ${cur?.locked ? "checked" : ""}> ${esc(t("dmg_locked_opt"))}</label>
        <div class="field"><label class="label">${esc(t("dmg_orient"))}</label><select data-mf="orient">${["auto", "landscape", "portrait"].map((o) => `<option value="${o}" ${(cur?.orientation_preference || "auto") === o ? "selected" : ""}>${esc(t("dmg_orient_" + (o === "auto" ? "any" : o)))}</option>`).join("")}</select></div>` : "";
      return modal(app, { title: t("dmg_assign"), body: who + sel + kiosk + `<p class="muted small">${esc(t("dmg_assign_note"))}</p>`, ok: t("dmg_assign"),
        run: async (f) => {
          const target = device ? { type: "device", id: el.dataset.bid } : role ? { type: "role", id: el.dataset.role } : { type: "user", id: f.who };
          const r = await app.callWS({ type: "infinitix/dashboards/assign", target, dashboard_id: f.dash, ...(device ? { kiosk_mode: !!f.kiosk, locked: !!f.locked, orientation: f.orient || "auto" } : {}) });
          app.toast(r.warning === "no_published_version" ? t("dmg_assigned_warn") : t("dmg_saved"), r.warning === "no_published_version");
          await loadDevices(app);
        } });
    }
    case "dmg-kx-reset": {
      const r = await app._confirm(t("dmg_kx_q_" + el.dataset.mode), { danger: true });
      if (!r.ok) return;
      try { await app.callWS({ type: "infinitix/dashboards/kiosk_reset", browser_id: el.dataset.bid, mode: el.dataset.mode, confirm: true }); app.toast(t("dmg_kx_done")); } catch (e) { app.toast(errText(app, e), true); }
      return loadDevices(app);
    }
    case "dmg-runtime": {
      const on = !!el.dataset.on;
      const r = await app._confirm(t(on ? "dmg_rt_q_on" : "dmg_rt_q_off"), { danger: !on });
      if (!r.ok) return;
      try {
        const x = await app.callWS({ type: "infinitix/dashboards/runtime_set", enabled: on, confirm: true });
        s.runtime = x.runtime_enabled; await app._resolveDashboard(); app.applyTheme(); app.toast(t("dmg_saved"));
      } catch (e) { app.toast(errText(app, e), true); }
      return app.render();
    }
    case "dmg-saveas": {
      await flush(app);
      return modal(app, { title: t("dmg_save_as"), body: `<p class="muted">${esc(t("dmg_save_as_d"))}</p>` + field(app, "name", t("dmg_ver_name_r"), "", 80) + field(app, "comment", t("dmg_ver_comment"), "", 300), ok: t("dmg_save_as"),
        run: async (f) => {
          if (!(f.name || "").trim()) throw new Error(t("dmg_ver_name_req"));
          await app.callWS({ type: "infinitix/dashboards/save_as", dashboard_id: s.cur.id, name: f.name, comment: f.comment || "" });
          app.toast(t("dmg_ver_saved")); loadVersions(app);
        } });
    }
    case "dmg-v-preview": {
      await flush(app);
      try { sessionStorage.setItem("ix_dm_preview_v", vid); sessionStorage.removeItem("ix_dm_preview"); } catch { /* ignore */ }
      await app._resolveDashboard();
      if (!app._rt?.preview) { app.toast(t("dmg_preview_fail"), true); return app.render(); }
      app.applyTheme(); app._go({ name: "home" }); return undefined;
    }
    case "dmg-v-restore": {
      await flush(app);
      const v = (s.vers?.versions || []).find((x) => x.version_id === vid);
      if (!v) return;
      let info = null;
      try { info = await app.callWS({ type: "infinitix/dashboards/version_get", dashboard_id: s.cur.id, version_id: vid }); } catch (e) { app.toast(errText(app, e), true); return; }
      const imgs = info.images_not_restored || [];
      const body = `<p>${esc(t("dmg_restore_d"))}</p><p>${esc(t("dmg_restore_changes", { n: info.changes_vs_live }))}</p>` + (imgs.length ? `<p class="note">${esc(t("dmg_restore_images", { keys: imgs.join(", ") }))}</p>` : "");
      return modal(app, { title: t("dmg_restore_q", { n: v.version_number }), body, ok: t("dmg_ver_restore"),
        run: async () => {
          const r = await app.callWS({ type: "infinitix/dashboards/version_restore", dashboard_id: s.cur.id, version_id: vid, confirm: true });
          app.toast(r.same_as_live ? t("dmg_restore_same") : t("dmg_restore_done", { n: v.version_number }) + (r.backups?.length ? " " + t("dmg_restore_backups", { n: r.backups.length }) : ""));
          await openEditor(app, s.cur.id);
        } });
    }
    case "dmg-v-prot": {
      const v = (s.vers?.versions || []).find((x) => x.version_id === vid), on = el.dataset.on === "1";
      if (!v) return;
      const r = await app._confirm(on ? t("dmg_prot_q", { n: v.version_number }) : t("dmg_rel_q", { n: v.version_number }), { danger: !on });
      if (!r.ok) return;
      try { await app.callWS({ type: "infinitix/dashboards/version_protect", dashboard_id: s.cur.id, version_id: vid, protected: on, confirm: true }); app.toast(t("dmg_saved")); } catch (e) { app.toast(errText(app, e), true); }
      return loadVersions(app);
    }
    case "dmg-v-rename": {
      const v = (s.vers?.versions || []).find((x) => x.version_id === vid);
      if (!v) return;
      return modal(app, { title: t("dmg_ver_rename"), body: field(app, "name", t("dmg_ver_name_r"), v.name || "", 80) + field(app, "comment", t("dmg_ver_comment"), v.comment || "", 300), ok: t("save"),
        run: async (f) => {
          if (!(f.name || "").trim()) throw new Error(t("dmg_ver_name_req"));
          await app.callWS({ type: "infinitix/dashboards/version_update", dashboard_id: s.cur.id, version_id: vid, name: f.name, comment: f.comment || "" });
          app.toast(t("dmg_saved")); loadVersions(app);
        } });
    }
    case "dmg-v-del": {
      const v = (s.vers?.versions || []).find((x) => x.version_id === vid);
      if (!v) return;
      const r = await app._confirm(t("dmg_ver_del_q", { n: v.version_number }), { danger: true });
      if (!r.ok) return;
      try { await app.callWS({ type: "infinitix/dashboards/version_delete", dashboard_id: s.cur.id, version_id: vid, confirm: true }); app.toast(t("dmg_ver_deleted")); } catch (e) { app.toast(errText(app, e), true); }
      return loadVersions(app);
    }
    case "dmg-preview": {
      const id2 = app._app.querySelector("#dmg-pv")?.value;
      if (!id2) return;
      try { sessionStorage.setItem("ix_dm_preview", id2); sessionStorage.removeItem("ix_dm_preview_v"); } catch { /* ignore */ }
      await app._resolveDashboard();
      if (!app._rt?.preview) { app.toast(t("dmg_preview_fail"), true); return app.render(); }
      app.applyTheme(); app._go({ name: "home" }); return undefined;
    }
    case "dmg-preview-exit": {
      try { sessionStorage.removeItem("ix_dm_preview"); sessionStorage.removeItem("ix_dm_preview_v"); } catch { /* ignore */ }
      await app._resolveDashboard(); app.applyTheme(); app._go({ name: "dashmgr" }); return undefined;
    }
    case "kx-open":
      return modal(app, { title: t("kx_exit"), body: `<p class="muted">${esc(t("kx_exit_d"))}</p><div class="field"><label class="label">${esc(t("kx_password"))}</label><input class="input" data-mf="password" type="password" autocomplete="off"></div>`, ok: t("kx_exit_btn"),
        run: async (f) => {
          await app.callWS({ type: "infinitix/dashboards/kiosk_exit", password: f.password || "" });
          try { sessionStorage.setItem("ix_kiosk_exit", "1"); } catch { /* ignore */ }  // this tab only: closing it (or the next re-resolve after a reload) brings the kiosk back
          app.applyTheme(); app.render();
        } });
    default: return undefined;
  }
}
