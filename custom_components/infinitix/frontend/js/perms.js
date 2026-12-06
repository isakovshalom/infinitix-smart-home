// App permissions for Home Assistant users (System Settings).  Home Assistant decides what a user may *control*;
// this decides which INFINITIX features they see: scanning, money information, voice command.  The server enforces it.

import { esc } from "./util.js";

const KEYS = ["scan", "finance", "voice", "design", "layout", "rooms", "scenes"];
const P = (app) => (app._pm ||= { data: null, loading: false, error: null });

async function load(app, force = false) {
  const s = P(app);
  if (s.loading || (s.data && !force)) return;
  s.loading = true;
  try { s.data = await app.callWS({ type: "infinitix/permissions/get" }); s.error = null; } catch (e) { s.error = e?.message || String(e); s.data ||= { users: [], defaults: {} }; }
  s.loading = false;
  if (app._view.name === "settings") app.render();
}

const box = (act, key, on, attrs = "") => `<label class="pm-chk"><input type="checkbox" class="chk" data-act="${act}" data-k="${key}" ${attrs} ${on ? "checked" : ""}> <span>${key}</span></label>`;

export function renderPermsPanel(app) {
  const { t } = app, s = P(app);
  if (!app._isAdmin) return "";
  load(app);
  const d = s.data;
  const head = `<h2 style="margin-block-start:0">${esc(t("pm_title"))}</h2><p class="muted">${esc(t("pm_note"))}</p>`;
  if (!d) return `<div class="panel" id="pm-panel">${head}<p class="muted">…</p></div>`;
  const label = (k) => esc(t(`pm_${k}`));
  const checks = (act, vals, extra = "") => KEYS.map((k) => `<label class="pm-chk row"><input type="checkbox" class="chk" data-act="${act}" data-k="${k}" ${extra} ${vals?.[k] ? "checked" : ""}> ${label(k)}</label>`).join("");
  const users = (d.users || []).map((u) => `<div class="pm-row" data-uid="${esc(u.id)}"><div class="pm-name"><b>${esc(u.name || "?")}</b>
      ${u.is_admin ? `<span class="badge ok">${esc(t("pm_admin_all"))}</span>` : Object.keys(u.overrides || {}).length ? `<span class="badge">${esc(t("pm_custom"))}</span>` : ""}${u.active === false ? ` <span class="badge warn">off</span>` : ""}</div>
      ${u.is_admin ? "" : `<div class="pm-checks">${checks("pm-user", u.effective)}${Object.keys(u.overrides || {}).length ? `<button class="btn" data-act="pm-reset">${esc(t("pm_reset"))}</button>` : ""}</div>`}</div>`).join("");
  return `<div class="panel" id="pm-panel">${head}${s.error ? `<p class="note" role="alert">${esc(s.error)}</p>` : ""}
    <h3>${esc(t("pm_default"))}</h3><div class="pm-checks">${checks("pm-def", d.defaults)}</div>
    <h3>${esc(t("pm_users"))}</h3>${users || `<p class="muted">—</p>`}</div>`;
}

export async function permsAct(app, act, el) {
  const { t } = app, s = P(app);
  if (!app._isAdmin) return app.toast(t("admin_only"), true);
  const k = el.dataset.k, uid = el.closest?.(".pm-row")?.dataset.uid;
  let msg;
  if (act === "pm-def") msg = { type: "infinitix/permissions/set", defaults: { [k]: el.checked } };
  else if (act === "pm-user") {
    const u = s.data.users.find((x) => x.id === uid); if (!u) return;
    msg = { type: "infinitix/permissions/set", user_id: uid, perms: { ...(u.overrides || {}), [k]: el.checked } };
  } else if (act === "pm-reset") msg = { type: "infinitix/permissions/set", user_id: uid, perms: null };
  else return;
  try { await app.callWS(msg); app.toast(t("pm_saved")); } catch (e) { app.toast(e?.message || String(e), true); }
  await load(app, true);
  if (uid || act === "pm-def") { try { const r = await app.callWS({ type: "infinitix/get_config" }); app._perms = r.perms || app._perms; } catch { /* keep */ } }
  app.render();
}
