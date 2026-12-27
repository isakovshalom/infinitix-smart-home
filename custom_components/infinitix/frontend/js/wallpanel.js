// Technician settings: the bridge to the INFINITIX wall panels (wall_panel.py).  The switch, and the covers without a type, which may
// be a gate and therefore appear on the panels only when the technician marks them.
import { esc } from "./util.js";

const load = (app) => app.callWS({ type: "infinitix/wall_panel/get" }).then((r) => { app._wp = r; app.render(); }).catch(() => { app._wp = app._wp || false; });
const again = (app) => { if (app._wp?.enabled && app._wp.mqtt && !app._wp.running) setTimeout(() => load(app), 3000); };  // the broker needs a moment

export function wallPanelHTML(app) {
  if (app._wp === undefined) { app._wp = null; load(app); }
  const s = app._wp; if (!s) return "";
  const t = (k, v) => esc(app.t(k, v));
  const state = !s.enabled ? "wp_off" : !s.mqtt ? "wp_no_mqtt" : !s.running ? "wp_wait" : "wp_on";
  const rows = (s.choices || []).map((c) => `<label class="row" style="min-height:48px"><input type="checkbox" class="chk" data-act="s-wp-cover" data-e="${esc(c.entity_id)}" ${c.chosen ? "checked" : ""}> <span>${esc(c.name)} <small class="muted" dir="ltr">${esc(c.entity_id)}</small></span></label>`).join("");
  return `<div class="panel"><h2 style="margin-block-start:0">${t("wp_title")}</h2><p class="muted small">${t("wp_note")}</p>
    <label class="row" style="min-height:48px"><input type="checkbox" class="chk" data-act="s-wp-toggle" ${s.enabled ? "checked" : ""}> <span>${t("wp_switch")}</span></label>
    <p class="${state === "wp_no_mqtt" ? "note" : "muted small"}" data-wp-state="${state}">${t(state, { n: s.listed })}</p>
    ${s.enabled ? `${rows ? `<h3>${t("wp_choose")}</h3><p class="muted small">${t("wp_choose_d")}</p>${rows}` : ""}
    ${s.blocked?.length ? `<p class="muted small" data-wp-blocked>${t("wp_blocked", { names: s.blocked.join(", ") })}</p>` : ""}` : ""}</div>`;
}

export async function wallPanelAct(app, act, el) {
  const msg = { type: "infinitix/wall_panel/set" };
  if (act === "s-wp-toggle") msg.enabled = !!el.checked;
  else if (act === "s-wp-cover") {
    const chosen = new Set((app._wp?.choices || []).filter((c) => c.chosen).map((c) => c.entity_id));
    if (el.checked) chosen.add(el.dataset.e); else chosen.delete(el.dataset.e);
    msg.covers = [...chosen];
  } else return;
  try { app._wp = await app.callWS(msg); app.toast(app.t("wp_saved")); again(app); }
  catch (err) { app.toast(`${app.t("save_failed")}: ${err?.message || err}`, true); }
  app.render();
}
