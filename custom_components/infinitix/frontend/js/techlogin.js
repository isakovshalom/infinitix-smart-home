// Technician login: the dashboard's management screens are for the system administrator, behind a password
// that the administrator creates in the setup wizard or in Settings → System.  This is a gate inside the
// INFINITIX dashboard; Home Assistant's own administrator rights are unchanged.

import { esc } from "./util.js";

const errText = (app, err) => {
  const t = app.t;
  if (err?.code === "wrong_password") return t("tl_wrong");
  if (err?.code === "locked_out") return t("tl_locked", { m: Math.max(1, Math.ceil(Number(err.message) / 60)) });
  if (err?.code === "too_short") return t("tl_short", { n: err.message || 6 });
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

export function techAct(app, act) {
  switch (act) {
    case "tl-login": return techLoginModal(app);
    case "tl-lock": return techLock(app);
    case "tl-set": return techSetModal(app);
    case "tl-remove": return techRemoveModal(app);
    case "tl-ha": return app._exitToAdmin();
    default:
  }
}
