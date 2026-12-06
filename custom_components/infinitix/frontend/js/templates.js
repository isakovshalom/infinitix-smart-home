// Design templates (0.13.0): the look of the whole household. The INFINITIX logo, the cyan brand accent, the navy base and the
// Rubik typeface are NOT part of a template - a template only changes surfaces, radius, density and depth.
import { canEdit } from "./images.js";
import { canArrange, canEditHome } from "./prefs.js";
import { esc } from "./util.js";

export const TEMPLATES = ["classic", "night", "hotel", "signature"];
export const templateOf = (cfg) => (TEMPLATES.includes(cfg?.template) ? cfg.template : "classic");

// colours used only to draw the small preview of each template
const PREVIEW = {
  classic: { bg: "#f4f7f8", surface: "#ffffff", text: "#020618", line: "#dce6eb", radius: 10 },
  night: { bg: "#020618", surface: "#0f172b", text: "#f4f9ff", line: "#1d293d", radius: 14 },
  hotel: { bg: "#ffffff", surface: "#ffffff", text: "#020618", line: "#cfdbe1", radius: 4 },
  signature: { bg: "linear-gradient(160deg,#f4f6f8,#e4eef2)", surface: "linear-gradient(160deg,#ffffff,#eef6f8)", text: "#101c2c", line: "#d9e6eb", radius: 16 },
};

function preview(k) {
  const p = PREVIEW[k];
  const card = (w) => `<span style="display:block;height:26px;width:${w};background:${p.surface};border:1px solid ${p.line};border-radius:${p.radius}px;${k === "signature" ? "box-shadow:0 6px 14px rgba(16,28,44,.14);" : ""}${k === "night" ? "box-shadow:0 0 12px rgba(0,202,236,.22);" : ""}"></span>`;
  return `<div class="tpl-prev" aria-hidden="true" style="background:${p.bg};border:1px solid ${p.line}">
    <span class="tpl-prev-bar" style="background:${p.surface};border-block-end:1px solid ${p.line}"><i style="background:#00caec"></i><b style="background:${p.text};opacity:.55"></b></span>
    <span class="tpl-prev-body">${k === "hotel" ? card("100%") + card("100%") : k === "signature" ? card("100%") + card("48%") + card("48%") : card("48%") + card("48%")}<span style="display:block;height:8px;width:38%;background:#00caec;border-radius:${p.radius}px"></span></span></div>`;
}

export function renderDesignPage(app) {
  const { t } = app, cur = templateOf(app._cfg);
  return `<div class="page"><h1>${esc(t("dz_title"))}</h1>
    <p class="muted">${esc(t("dz_note"))}</p>
    <div class="tpl-grid" role="radiogroup" aria-label="${esc(t("dz_title"))}">${TEMPLATES.map((k) => `
      <button class="tpl-card ${k === cur ? "on" : ""}" role="radio" aria-checked="${k === cur}" data-act="tpl-set" data-v="${k}">
        ${preview(k)}
        <span class="tpl-name">${esc(t(`dz_${k}`))}${k === cur ? ` <span class="tpl-cur">${esc(t("dz_current"))}</span>` : ""}</span>
        <span class="muted small">${esc(t(`dz_${k}_d`))}</span>
      </button>`).join("")}</div>
    ${canArrange(app) ? `<h2>${esc(t("dz_mine"))}</h2><p class="muted small">${esc(t("dz_mine_note"))}</p>
      <div class="field"><label class="label">${esc(t("dz_mine_tpl"))}</label><select class="input" data-act="ed-pref" data-k="template"><option value="">${esc(t("dz_mine_same"))}</option>${TEMPLATES.map((k) => `<option value="${k}" ${app._prefs?.template === k ? "selected" : ""}>${esc(t(`dz_${k}`))}</option>`).join("")}</select></div>
      <label class="row" style="min-height:44px"><input type="checkbox" class="chk" data-act="ed-pref" data-k="anim" ${app._prefs?.anim === "off" ? "" : "checked"}> ${esc(t("dz_anim"))}</label>
      ${canEditHome(app) ? `<button class="btn" data-act="ed-toggle">${esc(t("ed_mode"))}</button>` : ""}` : ""}
    ${canEdit(app) ? `<h2>${esc(t("dz_pics"))}</h2><div class="row">
      <button class="btn" data-act="ig-edit" data-ik="home:main" data-in="${esc(t("dz_banner"))}" data-kind="facade">${esc(t("dz_banner"))}</button>
      <button class="btn" data-act="ig-edit" data-ik="home:splash" data-in="${esc(t("dz_splash"))}" data-kind="facade">${esc(t("dz_splash"))}</button></div>` : ""}
    <p class="muted small">${esc(t("dz_core_note"))}</p>
    <p class="muted small">${esc(t("dz_fixed"))}</p>
    ${cur === "night" ? `<p class="muted small">${esc(t("dz_night_dark"))}</p>` : ""}
  </div>`;
}

export async function templateAct(app, act, el) {
  if (act === "tpl-open") { app._view = { name: "design" }; return app.render(); }
  if (act !== "tpl-set") return;
  const v = el.dataset.v;
  if (!TEMPLATES.includes(v) || v === templateOf(app._cfg)) return;
  const before = app._cfg.template;
  app._cfg.template = v; app.applyTheme(); app.render();      // immediately, then confirmed by the server
  try { await app.callWS({ type: "infinitix/template/set", template: v }); app.toast(app.t("dz_saved")); }
  catch (e) { app._cfg.template = before; app.applyTheme(); app.render(); app.toast(e?.message || app.t("dz_err"), true); }
}
