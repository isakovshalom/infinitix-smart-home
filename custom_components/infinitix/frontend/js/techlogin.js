// Technician login: the dashboard's management screens are for the system administrator, behind a password
// that the administrator creates in the setup wizard or in Settings → System.  This is a gate inside the
// INFINITIX dashboard; Home Assistant's own administrator rights are unchanged.

import { esc } from "./util.js";

const errText = (app, err) => {
  const t = app.t;
  if (err?.code === "wrong_password") return t("tl_wrong");
  if (err?.code === "locked_out") return t("tl_locked", { m: Math.max(1, Math.ceil(Number(err.message) / 60)) });
  if (err?.code === "too_short") return t("tl_short", { n: err.message || 6 });
  if (err?.code === "super_required") return t("sp_need");
  return err?.message || String(err);
};

/** Show / hide a password: one delegated listener (works inside the shadow DOM) flips the neighbouring input. */
export const eyeBtn = (label) => `<button type="button" class="pw-eye" data-pw-eye aria-pressed="false" aria-label="${esc(label)}" title="${esc(label)}">👁</button>`;
if (typeof document !== "undefined" && !globalThis.__ixPwEye) {
  globalThis.__ixPwEye = true;
  document.addEventListener("click", (e) => {
    const b = e.composedPath().find((n) => n?.dataset && "pwEye" in n.dataset);
    if (!b) return;
    const inp = b.parentElement?.querySelector("input");
    if (!inp) return;
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    b.setAttribute("aria-pressed", String(show));
  }, true);
}

const field = (id, label, extra = "", t = (k) => k) => `<div class="field"><label class="label" for="${id}">${esc(label)}</label><div class="pw-wrap"><input id="${id}" class="input" data-mf="${id}" type="password" autocomplete="off" ${extra}>${eyeBtn(t("tl_show"))}</div></div>`;

/** Ask for the password; resolves true when the technician is unlocked. */
export function techLoginModal(app, after) {
  const t = app.t;
  app.render(); // the ☰ drawer was just closed by the click; redraw so it does not stay over the dialog
  app.openModal({
    title: t("tl_title"),
    body: `<p class="muted small">${esc(t("tl_note"))}</p>${field("pw", t("tl_password"), "", t)}<p class="note" data-tl-err role="alert"></p>`,
    actions: [{ id: "no", label: t("cancel") }, { id: "go", label: t("tl_enter"), cls: "primary" }],
    onAction: async (id, form) => {
      if (id !== "go") return true;
      try {
        await app.callWS({ type: "infinitix/technician/login", password: form.pw || "" });
        await app._reloadConfig();
        app.toast(t("tl_in"));
        if (typeof after === "function") after();
        return true;
      } catch (err) {
        const n = app._overlay.querySelector("[data-tl-err]"); if (n) n.textContent = errText(app, err);
        return false;
      }
    },
  });
}

export async function techLock(app) {
  await app.callWS({ type: "infinitix/technician/lock" }).catch(() => {});
  app._view = { name: "home" }; app._edit = false;
  await app._reloadConfig();
  app.toast(t_(app, "tl_out"));
}
const t_ = (app, k) => app.t(k);

/** Set / change / remove — used by Settings → System. */
export function techPasswordPanel(app) {
  const t = app.t, has = app._tech?.has_password;
  if (app._access?.has_super && !app._access?.super) {  // a super code exists: only a senior technician may change or remove the password
    return `<div class="panel"><h2 style="margin-block-start:0">${esc(t("tl_panel"))}</h2>
    <p class="muted small">${esc(has ? t("tl_is_set") : t("tl_not_set"))}</p><p class="muted small">${esc(t("sp_pw_managed"))}</p>
    ${has ? `<div class="row"><button class="btn" data-act="tl-lock">${esc(t("tl_leave"))}</button></div>` : ""}</div>`;
  }
  return `<div class="panel"><h2 style="margin-block-start:0">${esc(t("tl_panel"))}</h2>
    <p class="muted small">${esc(has ? t("tl_is_set") : t("tl_not_set"))}</p>
    <div class="row"><button class="btn primary" data-act="tl-set">${esc(has ? t("tl_change") : t("tl_create"))}</button>
      ${has ? `<button class="btn" data-act="tl-remove">${esc(t("tl_remove"))}</button><button class="btn" data-act="tl-lock">${esc(t("tl_leave"))}</button>` : ""}</div>
    <p class="muted small">${esc(t("tl_honest"))}</p></div>`;
}

export function techSetModal(app) {
  const t = app.t, has = app._tech?.has_password;
  app.openModal({
    title: has ? t("tl_change") : t("tl_create"),
    body: `${has ? field("cur", t("tl_current"), "", t) : ""}${field("pw", t("tl_new"), 'minlength="6"', t)}${field("pw2", t("tl_repeat"), "", t)}<p class="muted small">${esc(t("tl_rules"))}</p><p class="note" data-tl-err role="alert"></p>`,
    actions: [{ id: "no", label: t("cancel") }, { id: "go", label: t("save"), cls: "primary" }],
    onAction: async (id, f) => {
      if (id !== "go") return true;
      const bad = (m) => { const n = app._overlay.querySelector("[data-tl-err]"); if (n) n.textContent = m; return false; };
      if ((f.pw || "").length < 6) return bad(t("tl_short", { n: 6 }));
      if (f.pw !== f.pw2) return bad(t("tl_mismatch"));
      try {
        await app.callWS({ type: "infinitix/technician/set", password: f.pw, ...(has ? { current_password: f.cur || "" } : {}) });
        await app._reloadConfig();
        app.toast(t("tl_saved"));
        return true;
      } catch (err) { return bad(errText(app, err)); }
    },
  });
}

export function techRemoveModal(app) {
  const t = app.t;
  app.openModal({
    title: t("tl_remove"),
    body: `<p class="muted small">${esc(t("tl_remove_note"))}</p>${field("cur", t("tl_current"), "", t)}<p class="note" data-tl-err role="alert"></p>`,
    actions: [{ id: "no", label: t("cancel") }, { id: "go", label: t("tl_remove"), cls: "danger" }],
    onAction: async (id, f) => {
      if (id !== "go") return true;
      try {
        await app.callWS({ type: "infinitix/technician/set", current_password: f.cur || "" });
        await app._reloadConfig();
        app.toast(t("tl_removed"));
        return true;
      } catch (err) { const n = app._overlay.querySelector("[data-tl-err]"); if (n) n.textContent = errText(app, err); return false; }
    },
  });
}

// ---- senior technician (super code) and the access levels ------------------------------------------------------

/** Ask for the super code; runs `after` once the administrator is in senior technician mode. */
export function superLoginModal(app, after) {
  const t = app.t;
  app.render();
  app.openModal({
    title: t("sp_title"),
    body: `<p class="muted small">${esc(t("sp_note"))}</p>${field("sc", t("sp_code"), "", t)}<p class="note" data-tl-err role="alert"></p>`,
    actions: [{ id: "no", label: t("cancel") }, { id: "go", label: t("sp_enter"), cls: "primary" }],
    onAction: async (id, f) => {
      if (id !== "go") return true;
      try {
        await app.callWS({ type: "infinitix/access/super_login", code: f.sc || "" });
        await app._reloadConfig();
        app.toast(t("sp_in"));
        if (typeof after === "function") after();
        return true;
      } catch (err) {
        const n = app._overlay.querySelector("[data-tl-err]"); if (n) n.textContent = errText(app, err);
        return false;
      }
    },
  });
}

export async function superLock(app) {
  await app.callWS({ type: "infinitix/access/super_lock" }).catch(() => {});
  await app._reloadConfig();
  app.render();
  app.toast(t_(app, "sp_out"));
}

/** Settings → System: the super code and the manager levels. */
export function accessPanel(app) {
  const t = app.t, a = app._access || {};
  const state = !a.has_super ? t("sp_not_set") : a.super ? t("sp_active") : t("sp_is_set");
  const buttons = !a.has_super
    ? `<button class="btn primary" data-act="acc-set">${esc(t("sp_set"))}</button>`
    : a.super
      ? `<button class="btn primary" data-act="acc-roles">${esc(t("sp_roles"))}</button><button class="btn" data-act="acc-set">${esc(t("sp_change"))}</button><button class="btn" data-act="acc-remove">${esc(t("sp_remove"))}</button><button class="btn" data-act="acc-lock">${esc(t("sp_lock_btn"))}</button>`
      : `<button class="btn primary" data-act="acc-login">${esc(t("sp_login_btn"))}</button>`;
  return `<div class="panel"><h2 style="margin-block-start:0">${esc(t("sp_panel"))}</h2>
    <p class="muted small">${esc(state)}</p><div class="row">${buttons}</div><p class="muted small">${esc(t("sp_honest"))}</p></div>`;
}

export function superSetModal(app) {
  const t = app.t;
  app.openModal({
    title: app._access?.has_super ? t("sp_change") : t("sp_set"),
    body: `${field("sc", t("sp_new"), 'minlength="6"', t)}${field("sc2", t("sp_repeat"), "", t)}<p class="muted small">${esc(t("sp_rules"))}</p><p class="note" data-tl-err role="alert"></p>`,
    actions: [{ id: "no", label: t("cancel") }, { id: "go", label: t("save"), cls: "primary" }],
    onAction: async (id, f) => {
      if (id !== "go") return true;
      const bad = (m) => { const n = app._overlay.querySelector("[data-tl-err]"); if (n) n.textContent = m; return false; };
      if ((f.sc || "").length < 6) return bad(t("tl_short", { n: 6 }));
      if (f.sc !== f.sc2) return bad(t("sp_mismatch"));
      try {
        await app.callWS({ type: "infinitix/access/set_super", code: f.sc });
        await app._reloadConfig();
        app.render();
        app.toast(t("sp_saved"));
        return true;
      } catch (err) { return bad(errText(app, err)); }
    },
  });
}

export function superRemoveModal(app) {
  const t = app.t;
  app.openModal({
    title: t("sp_remove"),
    body: `<p class="muted small">${esc(t("sp_remove_note"))}</p>`,
    actions: [{ id: "no", label: t("cancel") }, { id: "go", label: t("sp_remove"), cls: "danger" }],
    onAction: async (id) => {
      if (id !== "go") return true;
      try {
        await app.callWS({ type: "infinitix/access/set_super" });
        await app._reloadConfig();
        app.render();
        app.toast(t("sp_removed"));
        return true;
      } catch (err) { app.toast(errText(app, err), true); return true; }
    },
  });
}

/** One selector per administrator: manager or regular user (senior technician mode only). */
export async function rolesModal(app) {
  const t = app.t;
  let users = [];
  try { users = (await app.callWS({ type: "infinitix/access/roles" })).users || []; } catch (err) { app.toast(errText(app, err), true); return; }
  const rows = users.map((u) => `<div class="field"><label class="label" for="role-${esc(u.id)}">${esc(u.name || u.id)} ${u.self ? esc(t("sp_you")) : ""}</label>
    <select id="role-${esc(u.id)}" data-role-user="${esc(u.id)}"><option value="manager"${u.role === "manager" ? " selected" : ""}>${esc(t("sp_role_manager"))}</option><option value="user"${u.role === "user" ? " selected" : ""}>${esc(t("sp_role_user"))}</option></select></div>`).join("");
  app.openModal({
    title: t("sp_roles"),
    body: `<p class="muted small">${esc(t("sp_roles_note"))}</p>${rows || `<p class="muted">${esc(t("sp_no_admins"))}</p>`}<p class="note" data-tl-err role="alert"></p>`,
    actions: [{ id: "no", label: t("close"), cls: "primary" }],
    onAction: () => true,
  });
  app._overlay.querySelectorAll("[data-role-user]").forEach((sel) => sel.addEventListener("change", async () => {
    try {
      await app.callWS({ type: "infinitix/access/set_role", user_id: sel.dataset.roleUser, role: sel.value });
      app.toast(t("sp_role_saved"));
    } catch (err) { const n = app._overlay.querySelector("[data-tl-err]"); if (n) n.textContent = errText(app, err); }
  }));
}

export function techAct(app, act) {
  switch (act) {
    case "acc-login": return superLoginModal(app);
    case "acc-lock": return superLock(app);
    case "acc-set": return superSetModal(app);
    case "acc-remove": return superRemoveModal(app);
    case "acc-roles": return rolesModal(app);
    case "tl-login": return techLoginModal(app);
    case "tl-lock": return techLock(app);
    case "tl-set": return techSetModal(app);
    case "tl-remove": return techRemoveModal(app);
    case "tl-ha": return app.openHA("/config");
    default:
  }
}
