// Users and permissions (System Settings, administrator with the technician lock open).
// Home Assistant decides what a user may *control*; this decides which INFINITIX features they see, in ready-made levels
// (guest / member / trusted / administrator) plus a per-feature override.  Adding, renaming, deactivating, promoting and deleting
// users goes through Home Assistant's OWN administrator commands (config/auth/*): INFINITIX never stores or logs a password, which
// goes straight from the form to Home Assistant.  The server enforces the permissions; Home Assistant refuses these commands to non-administrators.

import { esc } from "./util.js";
import { eyeBtn } from "./techlogin.js";

const KEYS = ["scan", "finance", "voice", "design", "layout", "rooms", "scenes", "car", "car_location", "cameras", "recordings", "camera_download", "camera_keep"];
const CAMS = ["cameras", "recordings", "camera_download", "camera_keep"];
const LEVELS = ["guest", "member", "trusted"];
const G_ADMIN = "system-admin", G_USER = "system-users";
const P = (app) => (app._pm ||= { data: null, ha: {}, loading: false, error: null });

async function load(app, force = false) {
  const s = P(app);
  if (s.loading || (s.data && !force)) return;
  s.loading = true;
  try { s.data = await app.callWS({ type: "infinitix/permissions/get" }); s.error = null; } catch (e) { s.error = e?.message || String(e); s.data ||= { users: [], defaults: {} }; }
  try { s.ha = Object.fromEntries((await app.callWS({ type: "config/auth/list" })).map((u) => [u.id, u])); } catch { s.ha = s.ha || {}; }
  s.loading = false;
  if (app._view.name === "settings") app.render();
}

const lvLabel = (t, l) => t(`um_lv_${l}`);

export function renderPermsPanel(app) {
  const { t } = app, s = P(app);
  if (!app._isAdmin) return "";
  load(app);
  const d = s.data;
  const head = `<div class="row" style="justify-content:space-between;gap:10px;flex-wrap:wrap"><h2 style="margin:0">${esc(t("pm_title"))}</h2><button class="btn primary" data-act="pm-add">＋ ${esc(t("um_add"))}</button></div><p class="muted">${esc(t("pm_note"))}</p>`;
  if (!d) return `<div class="panel" id="pm-panel">${head}<p class="muted">…</p></div>`;
  const label = (k) => esc(t(`pm_${k}`));
  const checks = (act, vals, extra = "") => { const one = (k) => `<label class="pm-chk row"><input type="checkbox" class="chk" data-act="${act}" data-k="${k}" ${extra} ${vals?.[k] ? "checked" : ""}> ${label(k)}</label>`; return `${KEYS.filter((k) => !CAMS.includes(k)).map(one).join("")}<fieldset class="pm-cams"><legend>${esc(t("pm_group_cams"))}</legend><div class="pm-checks">${CAMS.map(one).join("")}</div><small class="muted">${esc(t("pm_group_cams_d"))}</small></fieldset>`; };
  const legend = [...LEVELS, "admin"].map((l) => `<li><b>${esc(lvLabel(t, l))}</b> – <span class="muted">${esc(t(`um_lv_${l}_d`))}</span></li>`).join("");
  const rows = (d.users || []).map((u) => {
    const ha = s.ha[u.id] || {}, locked = u.me || u.owner;
    const badges = [u.is_admin ? `<span class="badge ok">${esc(t("um_admin"))}</span>` : `<span class="badge">${esc(u.level ? lvLabel(t, u.level) : t("um_lv_custom"))}</span>`,
      u.owner ? `<span class="badge">${esc(t("um_owner"))}</span>` : "", u.me ? `<span class="badge">${esc(t("um_you"))}</span>` : "", u.active === false ? `<span class="badge warn">${esc(t("um_off"))}</span>` : ""].join(" ");
    const level = u.is_admin ? "" : `<select class="input" data-act="pm-level" aria-label="${esc(t("um_level"))}" style="width:auto;min-height:40px">${u.level ? "" : `<option value="" selected disabled>${esc(t("um_lv_custom"))}</option>`}${LEVELS.map((l) => `<option value="${l}" ${u.level === l ? "selected" : ""}>${esc(lvLabel(t, l))}</option>`).join("")}</select>`;
    return `<div class="pm-user" data-uid="${esc(u.id)}">
      <div class="pm-row"><div class="pm-name"><b>${esc(u.name || "?")}</b>${ha.username ? ` <span class="muted small" dir="ltr">@${esc(ha.username)}</span>` : ""}<div class="pm-badges">${badges}</div></div>
        <div class="pm-checks">${level}
          <label class="pm-chk row"><input type="checkbox" class="chk" data-act="pm-active" ${u.active === false ? "" : "checked"} ${locked ? "disabled" : ""}> ${esc(t("um_active"))}</label>
          <label class="pm-chk row"><input type="checkbox" class="chk" data-act="pm-admin" ${u.is_admin ? "checked" : ""} ${locked ? "disabled" : ""}> ${esc(t("um_admin"))}</label>
          <button class="btn" data-act="pm-rename" aria-label="${esc(t("um_rename"))}">✎</button>
          <button class="btn danger" data-act="pm-del" ${locked ? "disabled" : ""} aria-label="${esc(t("um_del"))}">🗑</button></div></div>
      ${u.is_admin ? "" : `<details class="pm-more"><summary>${esc(t("um_detail"))}</summary><div class="pm-checks">${checks("pm-user", u.effective)}${Object.keys(u.overrides || {}).length ? `<button class="btn" data-act="pm-reset">${esc(t("pm_reset"))}</button>` : ""}</div></details>`}</div>`;
  }).join("");
  return `<div class="panel" id="pm-panel">${head}${s.error ? `<p class="note" role="alert">${esc(s.error)}</p>` : ""}
    <ul class="pm-legend small">${legend}</ul>
    <details class="pm-more"><summary>${esc(t("pm_default"))}</summary><div class="pm-checks">${checks("pm-def", d.defaults)}</div></details>
    <h3>${esc(t("pm_users"))}</h3>${rows || `<p class="muted">—</p>`}</div>`;
}

const ws = (app, msg) => app.callWS(msg);

async function addUser(app, f) {
  const { t } = app, name = (f.name || "").trim(), username = (f.username || "").trim().toLowerCase(), pw = f.password || "", level = f.level || "member";
  if (!name || !username) { app.toast(t("um_need"), true); return false; }
  if (pw.length < 8) { app.toast(t("um_pw_short"), true); return false; }
  if (level === "admin" && !(await app._confirm(t("um_admin_q", { name }))).ok) return false;
  let uid = null;
  try {
    uid = (await ws(app, { type: "config/auth/create", name, group_ids: [level === "admin" ? G_ADMIN : G_USER] })).user.id;
    await ws(app, { type: "config/auth_provider/homeassistant/create", user_id: uid, username, password: pw });
    if (level !== "admin") await ws(app, { type: "infinitix/permissions/set", user_id: uid, level });
  } catch (e) {
    if (uid) { try { await ws(app, { type: "config/auth/delete", user_id: uid }); } catch { /* nothing more to undo */ } }  // no half-made account
    app.toast(e?.message || String(e), true);
    return false;
  }
  app.toast(t("um_created", { name }));
  return true;
}

export async function permsAct(app, act, el) {
  const { t } = app, s = P(app);
  if (!app._isAdmin) return app.toast(t("admin_only"), true);
  if (act === "pm-add") {
    return app.openModal({
      title: t("um_add_t"),
      body: `<div class="field"><label class="label">${esc(t("um_name"))}</label><input class="input" data-mf="name" maxlength="40" autocomplete="off"></div>
        <div class="field"><label class="label">${esc(t("um_username"))}</label><input class="input" data-mf="username" maxlength="40" dir="ltr" autocomplete="off" autocapitalize="none"></div>
        <div class="field"><label class="label">${esc(t("um_password"))}</label><div class="pw-wrap"><input class="input" type="password" data-mf="password" dir="ltr" autocomplete="new-password">${eyeBtn(t("tl_show"))}</div><p class="muted small">${esc(t("um_pw_note"))}</p></div>
        <div class="field"><label class="label">${esc(t("um_level"))}</label><select class="input" data-mf="level">${[...LEVELS, "admin"].map((l) => `<option value="${l}" ${l === "member" ? "selected" : ""}>${esc(lvLabel(t, l))} – ${esc(t(`um_lv_${l}_d`))}</option>`).join("")}</select></div>`,
      actions: [{ id: "cancel", label: t("cancel") }, { id: "add", label: t("um_add"), cls: "primary" }],
      onAction: async (a, f) => { if (a === "cancel") return true; const ok = await addUser(app, f); if (ok) { await load(app, true); app.render(); } return ok; },
    });
  }
  const k = el.dataset.k, uid = el.closest?.(".pm-user")?.dataset.uid, u = s.data?.users?.find((x) => x.id === uid);
  let msg;
  if (act === "pm-def") msg = { type: "infinitix/permissions/set", defaults: { [k]: el.checked } };
  else if (!u) return;
  else if (act === "pm-user") msg = { type: "infinitix/permissions/set", user_id: uid, perms: { ...(u.overrides || {}), [k]: el.checked } };
  else if (act === "pm-reset") msg = { type: "infinitix/permissions/set", user_id: uid, perms: null };
  else if (act === "pm-level") { if (!el.value) return; msg = { type: "infinitix/permissions/set", user_id: uid, level: el.value }; }
  else if (act === "pm-active") msg = { type: "config/auth/update", user_id: uid, is_active: el.checked };
  else if (act === "pm-admin") {
    if (!(await app._confirm(t(el.checked ? "um_admin_q" : "um_admin_off_q", { name: u.name }))).ok) { app.render(); return; }
    msg = { type: "config/auth/update", user_id: uid, group_ids: [el.checked ? G_ADMIN : G_USER] };
  } else if (act === "pm-del") {
    if (!(await app._confirm(t("um_del_q", { name: u.name }))).ok) return;
    msg = { type: "config/auth/delete", user_id: uid };
  } else if (act === "pm-rename") {
    return app.openModal({ title: t("um_rename"), body: `<div class="field"><input class="input" data-mf="name" maxlength="40" value="${esc(u.name || "")}"></div>`,
      actions: [{ id: "cancel", label: t("cancel") }, { id: "save", label: t("save"), cls: "primary" }],
      onAction: async (a, f) => {
        if (a === "cancel") return true;
        const nm = (f.name || "").trim(); if (!nm) { app.toast(t("um_need"), true); return false; }
        try { await ws(app, { type: "config/auth/update", user_id: uid, name: nm }); app.toast(t("um_updated")); } catch (e) { app.toast(e?.message || String(e), true); return false; }
        await load(app, true); app.render(); return true;
      } });
  } else return;
  try { await app.callWS(msg); app.toast(act === "pm-del" ? t("um_deleted", { name: u.name }) : act === "pm-active" || act === "pm-admin" ? t("um_updated") : t("pm_saved")); } catch (e) { app.toast(e?.message || String(e), true); }
  await load(app, true);
  if (uid || act === "pm-def") { try { const r = await app.callWS({ type: "infinitix/get_config" }); app._perms = r.perms || app._perms; } catch { /* keep */ } }
  app.render();
}
