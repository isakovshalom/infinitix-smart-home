// Settings > Design (administrators only): the switch and the Help address of the branded sign-in page.
import { esc } from "./util.js";

const isAdmin = (app) => !!app._hass?.user?.is_admin;

/** Loads the status once; returns "" until it is there (the page re-renders when it arrives). */
export function loginBrandHTML(app) {
  if (!isAdmin(app)) return "";
  if (app._lb === undefined) {
    app._lb = null;
    app.callWS({ type: "infinitix/login_brand/get" }).then((r) => { app._lb = r; app.render(); }).catch(() => { app._lb = false; });
    return "";
  }
  const s = app._lb; if (!s) return "";
  const t = (k) => esc(app.t(k));
  const state = !s.enabled ? "lb_st_off" : !s.hook ? "lb_st_restart" : s.layout_ok === false ? "lb_st_layout" : "lb_st_on";
  const launch = !s.launch_screen || !s.enabled ? "lb_ls_off" : !s.launch_hook ? "lb_st_restart" : s.index_layout_ok === false ? "lb_st_layout" : "lb_ls_on";
  return `<h2>${t("lb_title")}</h2><p class="muted small">${t("lb_note")}</p>
    <label class="row lk-sw" style="min-height:48px"><input type="checkbox" class="chk" data-act="lb-toggle" ${s.enabled ? "checked" : ""}> <span>${t("lb_on")}</span></label>
    <p class="muted small" data-lb-state="${state}">${t(state)}</p>
    <label class="row lk-sw" style="min-height:48px"><input type="checkbox" class="chk" data-act="lb-launch" ${s.launch_screen ? "checked" : ""}> <span>${t("lb_launch")}</span></label>
    <p class="muted small" data-lb-launch-state="${launch}">${t(launch)}</p>
    <div class="field"><label class="label" for="lb-url">${t("lb_url")}</label><input id="lb-url" class="input" type="url" dir="ltr" maxlength="300" value="${esc(s.support_url || "")}" placeholder="https://"></div>
    <p class="muted small">${t("lb_url_note")}</p>
    <div class="row"><button class="btn" data-act="lb-save">${t("lb_save")}</button></div>`;
}

export async function loginBrandAct(app, act, el) {
  const msg = { type: "infinitix/login_brand/set" };
  if (act === "lb-toggle") msg.enabled = !!el.checked;
  else if (act === "lb-launch") msg.launch_screen = !!el.checked;
  else if (act === "lb-save") msg.support_url = (app._app.querySelector("#lb-url")?.value || "").trim();
  else return;
  try { app._lb = await app.callWS(msg); app.toast(app.t("lb_saved")); }
  catch (err) { app.toast(`${app.t("save_failed")}: ${err?.message || err}`, true); }
  app.render();
}
