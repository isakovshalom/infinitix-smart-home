// Shopping lists = Home Assistant to-do lists.  This file holds (1) what INFINITIX knows about them (connected lists,
// the default one), (2) the settings panel (connect / create / rename / default / remove) and (3) a live watcher
// that follows any change of a list in Home Assistant, including edits that keep the number of items.
// Home Assistant stays the source of truth: removing a list here never touches the list or its items there.

import { esc } from "./util.js";

// ------------------------------------------------------------------ state
export const L = (app) => (app._lists ||= { data: null, loading: false, error: null, busy: false, created: null, native: false });

export async function loadLists(app, force = false) {
  const s = L(app);
  if (s.loading || (s.data && !force)) return;
  s.loading = true;
  try { s.data = await app.callWS({ type: "infinitix/lists/get" }); s.error = null; } catch (e) { s.error = e?.message || String(e); s.data ||= { managed: false, lists: [], default: null, default_entity: null, issue: null }; }
  s.loading = false;
  if (["settings", "shopping", "home"].includes(app._view.name)) app.render();
}

/** Entity id of the default list: the connected one, or (nothing configured yet) the legacy guess. */
export function defaultEid(app) {
  const d = L(app).data;
  if (d?.managed) return d.issue === "missing" ? null : d.default_entity;
  return null;
}
export const connected = (app) => (L(app).data?.managed ? L(app).data.lists : []);
export const listIssue = (app) => (L(app).data?.managed ? L(app).data.issue : null);
export const nameOfList = (app, eid) => L(app).data?.lists.find((l) => l.entity_id === eid)?.name || app._hass.states[eid]?.attributes?.friendly_name || eid;

// ------------------------------------------------------------------ live watcher (todo/item/subscribe)
/** Calls cb(items) now and on every change of that list in Home Assistant.  One watcher per key; the old one is closed. */
export function watchList(app, key, eid, cb) {
  const w = (app._watch ||= {});
  if (w[key]?.eid === eid) { w[key].cb = cb; return; }
  unwatch(app, key);
  const rec = (w[key] = { eid, cb, unsub: null, dead: false });
  app._hass.connection.subscribeMessage((ev) => { if (!rec.dead && ev?.items) rec.cb(ev.items); }, { type: "todo/item/subscribe", entity_id: eid })
    .then((u) => { if (rec.dead) u(); else rec.unsub = u; }).catch(() => {});
}
export function unwatch(app, key) {
  const rec = app._watch?.[key];
  if (!rec) return;
  rec.dead = true; try { rec.unsub?.(); } catch { /* ignore */ }
  delete app._watch[key];
}

// ------------------------------------------------------------------ settings panel
const err = (app, e) => ({ not_found: app.t("ls_e_not_found"), exists: app.t("ls_e_exists"), bad_name: app.t("ls_e_bad_name"), flow_failed: app.t("ls_e_flow"), no_registry: app.t("ls_e_no_registry"), technician_locked: app.t("admin_only") })[e?.code] || e?.message || String(e);

export function renderListsPanel(app) {
  const { t } = app, s = L(app);
  loadLists(app);
  const d = s.data;
  if (!d) return `<div class="panel"><h2 style="margin-block-start:0">${esc(t("ls_title"))}</h2><p class="muted">…</p></div>`;
  const avail = (d.available || []).filter((a) => !a.connected);
  const row = (l) => {
    const isDef = d.default === (l.registry_id || l.entity_id);
    return `<div class="ls-row" data-key="${esc(l.registry_id || l.entity_id)}" data-eid="${esc(l.entity_id)}">
      <div class="ls-name"><b>${esc(l.name)}</b> ${isDef ? `<span class="badge ok">${esc(t("ls_default"))}</span>` : ""}${!l.resolved ? `<span class="badge warn">${esc(t("ls_gone"))}</span>` : !l.available ? `<span class="badge warn">${esc(t("ls_unavail"))}</span>` : ""}
        <div class="muted small" dir="ltr" style="text-align:start">${esc(l.entity_id)}</div></div>
      <div class="row" style="flex-wrap:wrap">
        ${l.resolved ? `<button class="btn" data-act="ls-rename">${esc(t("ls_rename"))}</button>` : `<select data-act="ls-reconnect" aria-label="${esc(t("ls_reconnect"))}"><option value="">${esc(t("ls_reconnect"))}…</option>${(d.available || []).filter((a) => !a.connected).map((a) => `<option value="${esc(a.entity_id)}">${esc(a.name)} (${esc(a.entity_id)})</option>`).join("")}</select>`}
        ${isDef ? "" : `<button class="btn" data-act="ls-default">${esc(t("ls_make_default"))}</button>`}
        <button class="btn" data-act="ls-remove">${esc(t("ls_remove"))}</button></div></div>`;
  };
  const issue = d.managed && d.issue ? `<p class="note" role="alert">⚠ ${esc(t(d.issue === "missing" ? "ls_issue_missing" : "ls_issue_unavail"))}</p>` : "";
  return `<div class="panel" id="ls-panel"><h2 style="margin-block-start:0">${esc(t("ls_title"))}</h2><p class="muted">${esc(t("ls_note"))}</p>${issue}
    ${s.error ? `<p class="note" role="alert">${esc(s.error)}</p>` : ""}
    ${d.managed ? d.lists.map(row).join("") : `<p class="muted">${esc(t("ls_unmanaged"))}</p>`}
    <div class="row" style="margin-block-start:12px;flex-wrap:wrap"><button class="btn primary" data-act="ls-create" ${s.busy ? "disabled" : ""}>+ ${esc(t("ls_create"))}</button></div>
    ${s.native ? `<p class="note">${esc(t("ls_native"))} <button class="btn" data-act="ls-native">${esc(t("ls_open_ha"))}</button> <button class="btn" data-act="ls-refresh">${esc(t("ls_refresh"))}</button></p>` : ""}
    ${avail.length ? `<h3>${esc(t("ls_connect_title"))}</h3><p class="muted small">${esc(t("ls_connect_note"))}</p>
      ${avail.map((a) => `<div class="ls-row"><div class="ls-name"><b>${esc(a.name)}</b><div class="muted small" dir="ltr" style="text-align:start">${esc(a.entity_id)}</div></div>
        <button class="btn" data-act="ls-connect" data-eid="${esc(a.entity_id)}">${esc(t("ls_connect"))}</button></div>`).join("")}` : ""}
    <p class="muted small">${esc(t("ls_limit"))}</p></div>`;
}

async function change(app, msg, okText) {
  const s = L(app), { t } = app;
  s.busy = true; s.error = null; app.render();
  try {
    const r = await app.callWS(msg);
    s.data = r; if (okText) app.toast(okText);
    return r;
  } catch (e) {
    s.error = err(app, e);
    if (e?.code === "flow_failed") s.native = true;
    return null;
  } finally { s.busy = false; app.render(); }
}

export async function listsAct(app, act, el) {
  const { t } = app, s = L(app), row = el.closest?.(".ls-row"), key = row?.dataset.key, eid = row?.dataset.eid || el.dataset.eid;
  if (!app._isAdmin) return app.toast(t("admin_only"), true);
  switch (act) {
    case "ls-refresh": s.native = false; return loadLists(app, true);
    case "ls-native": history.pushState(null, "", "/config/integrations/dashboard/add?domain=local_todo"); return window.dispatchEvent(new CustomEvent("location-changed"));
    case "ls-connect": return change(app, { type: "infinitix/lists/connect", entity_id: eid }, t("ls_connected"));
    case "ls-default": return change(app, { type: "infinitix/lists/set_default", key }, t("ls_default_set"));
    case "ls-reconnect": return el.value ? change(app, { type: "infinitix/lists/reconnect", key, entity_id: el.value }, t("ls_connected")) : undefined;
    case "ls-remove": {
      const r = await app._confirm(t("ls_remove_confirm"), { danger: true });
      return r.ok ? change(app, { type: "infinitix/lists/disconnect", key }, t("ls_removed")) : undefined;
    }
    case "ls-rename": {
      const cur = s.data.lists.find((l) => l.entity_id === eid)?.name || "";
      app.openModal({
        title: t("ls_rename"),
        body: `<div class="field"><label class="label" for="ls-nm">${esc(t("ls_name"))}</label><input id="ls-nm" class="input" data-mf="name" maxlength="60" value="${esc(cur)}"></div><p class="muted small">${esc(t("ls_rename_note"))}</p>`,
        actions: [{ id: "no", label: t("cancel") }, { id: "go", label: t("save"), cls: "primary" }],
        onAction: async (id, f) => {
          if (id !== "go") return true;
          if (!f.name.trim()) return false;
          const r = await change(app, { type: "infinitix/lists/rename", entity_id: eid, name: f.name }, t("ls_renamed"));
          return !!r;
        },
      });
      return;
    }
    case "ls-create": {
      app.openModal({
        title: `+ ${t("ls_create")}`,
        body: `<div class="field"><label class="label" for="ls-nm">${esc(t("ls_name"))}</label><input id="ls-nm" class="input" data-mf="name" maxlength="60" placeholder="${esc(t("ls_name_ph"))}"></div><p class="muted small">${esc(t("ls_create_note"))}</p>`,
        actions: [{ id: "no", label: t("cancel") }, { id: "go", label: t("ls_create"), cls: "primary" }],
        onAction: async (id, f) => {
          if (id !== "go") return true;
          if (!f.name.trim()) return false;
          const r = await change(app, { type: "infinitix/lists/create", name: f.name, connect: false }, null);
          if (!r) return true;
          offerConnect(app, r.result);
          return true;
        },
      });
      return;
    }
    default:
  }
}

/** After creating: HA generated the entity id; offer to connect it and make it the default. */
function offerConnect(app, made) {
  const { t } = app;
  if (!made) return;
  setTimeout(() => app.openModal({
    title: t("ls_created", { n: made.name }),
    body: `<p>${esc(t("ls_created_body"))}</p><p class="muted small" dir="ltr" style="text-align:start">${esc(made.entity_id)}</p>`,
    actions: [{ id: "later", label: t("ls_later") }, { id: "connect", label: t("ls_connect") }, { id: "default", label: t("ls_connect_default"), cls: "primary" }],
    onAction: async (id) => {
      if (id === "connect" || id === "default") await change(app, { type: "infinitix/lists/connect", entity_id: made.entity_id, make_default: id === "default" }, t("ls_connected"));
      return true;
    },
  }), 0);
}
