// Audit log screen (administrators with the technician login): who signed in, who created users, what a technician changed.
// Read-only on purpose: there is no button to edit or clear it.  Never shows passwords or codes (the server never stores them).

import { esc } from "./util.js";

const CATS = ["", "systems", "users", "cameras", "notifications", "access", "technician", "security", "config", "denied"];
const HOUSE = new Set(["systems", "cameras", "notifications"]); // events of the house itself: no person unless one caused them
const A = (app) => (app._au ||= { cat: "", rows: [], more: false, total: 0, max: 0, loading: false, loaded: false, error: null });

async function load(app, more = false) {
  const s = A(app);
  if (s.loading) return;
  s.loading = true;
  try {
    const msg = { type: "infinitix/audit/list", limit: 100 };
    if (s.cat) msg.cat = s.cat;
    if (more && s.rows.length) msg.before = s.rows[s.rows.length - 1].id;
    const r = await app.callWS(msg);
    s.rows = more ? s.rows.concat(r.entries) : r.entries;
    s.more = r.more; s.total = r.total; s.max = r.max; s.error = null; s.loaded = true;
  } catch (e) { s.error = e?.message || String(e); s.loaded = true; }
  s.loading = false;
  if (app._view.name === "settings") app.render();
}

export function actionLabel(app, row) {
  const key = `au_a_${String(row.action).replace(/[^a-z0-9]+/gi, "_")}`;
  const label = app.t(key);
  return label === key ? String(row.action) : label;
}

function when(app, iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || "";
  try { return new Intl.DateTimeFormat(app.lang || "he", { dateStyle: "short", timeStyle: "medium" }).format(d); } catch { return d.toLocaleString(); }
}

export function renderAuditPanel(app) {
  if (!app._isAdmin) return "";
  const { t } = app, s = A(app);
  if (!s.loaded && !s.loading) load(app);
  const chips = CATS.map((c) => `<button class="chip" data-act="au-cat" data-cat="${c}" aria-pressed="${s.cat === c}">${esc(t(c ? `au_c_${c}` : "au_c_all"))}</button>`).join("");
  const rows = s.rows.map((r) => `<div class="au-row${r.ok ? "" : " bad"}">
      <div class="au-when">${esc(when(app, r.ts))}</div>
      <div class="au-main"><span class="badge ${r.cat === "denied" || r.cat === "security" || (r.cat === "notifications" && !r.ok) ? "warn" : ""}">${esc(t(`au_c_${r.cat}`))}</span>
        <b>${esc(r.user || t(HOUSE.has(r.cat) ? "au_house" : "au_unknown"))}</b> · ${esc(actionLabel(app, r))}${r.n > 1 ? ` <span class="muted">×${r.n}</span>` : ""}${r.ok ? "" : ` <span class="badge warn">${esc(t("au_failed"))}</span>`}
        ${r.detail ? `<div class="muted small au-detail">${esc(r.detail)}</div>` : ""}${(r.targets || []).map((x) => `<div class="small au-detail">${x.result === "ok" ? "✓" : "✗"} ${esc(x.user || x.service)}${x.user ? ` <span class="muted">(${esc(x.service)})</span>` : ""}${x.result === "ok" ? "" : ` <span class="muted">${esc(x.result)}</span>`}</div>`).join("")}</div></div>`).join("");
  return `<div class="panel" id="au-panel"><h2 style="margin-block-start:0">${esc(t("au_title"))}</h2><p class="muted">${esc(t("au_note"))}</p>
    <div class="row" role="group" aria-label="${esc(t("au_title"))}">${chips}</div>
    ${s.error ? `<p class="note" role="alert">${esc(s.error)}</p>` : ""}
    <div class="au-list" aria-live="polite">${rows || `<p class="muted">${esc(s.loading ? "…" : t("au_empty"))}</p>`}</div>
    <div class="row" style="margin-block-start:10px">
      ${s.more ? `<button class="btn" data-act="au-more">${esc(t("au_more"))}</button>` : ""}
      <button class="btn" data-act="au-refresh">${esc(t("au_refresh"))}</button>
      <button class="btn" data-act="au-csv" ${s.rows.length ? "" : "disabled"}>${esc(t("au_csv"))}</button></div>
    <p class="muted small">${esc(t("au_limits", { n: s.max || 2000 }))}</p></div>`;
}

// a leading = + - @ would be run as a formula by a spreadsheet: neutralise it
const csvCell = (v) => { let x = String(v ?? ""); if (/^[=+\-@\t\r]/.test(x)) x = `'${x}`; return `"${x.replace(/"/g, '""')}"`; };

export async function auditAct(app, act, el) {
  const s = A(app);
  if (!app._isAdmin) return app.toast(app.t("admin_only"), true);
  switch (act) {
    case "au-cat": s.cat = el.dataset.cat || ""; s.rows = []; s.loaded = false; return load(app);
    case "au-more": return load(app, true);
    case "au-refresh": s.rows = []; s.loaded = false; return load(app);
    case "au-csv": {
      const head = ["time", "category", "user", "action", "detail", "ok", "count", "sent_to"];
      const lines = [head.join(",")].concat(s.rows.map((r) => [r.ts, r.cat, r.user, r.action, r.detail, r.ok ? "yes" : "no", r.n || 1, (r.targets || []).map((x) => `${x.user || x.service}:${x.result}`).join("; ")].map(csvCell).join(",")));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
      a.download = `infinitix-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return;
    }
  }
}
