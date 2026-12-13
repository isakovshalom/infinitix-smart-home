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
const st = (app) => (app._dmg ||= { list: null, err: "", cur: null, work: null, rev: 0, saved: 0, saving: "idle", timer: null, busy: false, iconFor: null, reqId: null });
const backupKey = (id) => `ix_dmg_draft_${id}`;

/** Is there anything typed here that is not on the server yet? (pending autosave, running save or a failed save) */
export function dashMgrDirty(app) {
  const s = app._dmg;
  return !!(s && s.cur && (s.timer || s.saving === "saving" || s.saving === "failed" || s.rev !== s.saved));
}

export function dashMgrOpen(app) {
  const s = st(app);
  Object.assign(s, { list: null, err: "", cur: null, work: null, rev: 0, saved: 0, saving: "idle", busy: false, iconFor: null });
  loadList(app);
}

const errText = (app, e) => (e?.code === "technician_locked" || e?.code === "unauthorized" ? app.t("dmg_locked") : e?.code === "dashboards_unavailable" ? app.t("dmg_unavailable") : (e?.message || app.t("dmg_error")));

async function loadList(app) {
  const s = st(app);
  try { s.list = await app.callWS({ type: "infinitix/dashboards/list" }); s.err = ""; } catch (e) { s.err = errText(app, e); }
  app.render();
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
  return s.cur ? editorHTML(app, s) : listHTML(app, s, head);
}

function listHTML(app, s, head) {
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
  return `<div class="page dmg-page">${head}
    <div class="note">${esc(t("dmg_note"))}</div>
    <div class="row"><button class="btn primary" data-act="dmg-new">+ ${esc(t("dmg_new"))}</button></div>
    ${rows ? `<ul class="dmg-list">${rows}</ul>` : `<div class="empty"><p>${esc(t("dmg_empty"))}</p></div>`}</div>`;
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
    <p class="muted small">${esc(t("dmg_visible_count", { n: vis.length, total: w.views.length }))}</p></div>`;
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
    s.cur = r; s.work = clone(r.draft?.content || r.content); s.rev = s.saved = 0; s.saving = "idle"; s.busy = false;
    try {  // changes that could not be saved earlier are not lost
      const b = JSON.parse(localStorage.getItem(backupKey(id)) || "null");
      if (b?.content?.views && JSON.stringify(b.content) !== JSON.stringify(s.work)) { s.work = clone(b.content); mark(app); app.toast(app.t("dmg_restored_local")); }
    } catch { /* ignore */ }
  } catch (e) { app.toast(errText(app, e), true); }
  app.render();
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
            s.cur = g; s.work = clone(g.draft?.content || g.content); s.rev = s.saved = 0; s.saving = "idle"; window.onbeforeunload = null;
          } finally { s.busy = false; app.render(); }
        } });
    }
    default: return undefined;
  }
}
