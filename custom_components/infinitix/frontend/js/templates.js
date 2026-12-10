// Design templates (0.13.0): the look of the whole household. The INFINITIX logo, the cyan brand accent, the navy base and the
// Rubik typeface are NOT part of a template - a template only changes surfaces, radius, density and depth.
import { canEdit, bgHTML, editBtn, entryOf } from "./images.js";
import { defaultKind } from "./scenes.js";
import { canArrange, canEditHome, displayName } from "./prefs.js";
import { esc } from "./util.js";

export const TEMPLATES = ["classic", "night", "hotel", "signature", "edge"];
export const templateOf = (cfg) => (TEMPLATES.includes(cfg?.template) ? cfg.template : "classic");

// colours used only to draw the small preview of each template
const PREVIEW = {
  classic: { bg: "#f4f7f8", surface: "#ffffff", text: "#020618", line: "#dce6eb", radius: 10 },
  night: { bg: "#020618", surface: "#0f172b", text: "#f4f9ff", line: "#1d293d", radius: 14 },
  hotel: { bg: "#ffffff", surface: "#ffffff", text: "#020618", line: "#cfdbe1", radius: 4 },
  edge: { bg: "radial-gradient(120% 90% at 80% 0%,#0d3a47,#04121c 70%)", surface: "linear-gradient(160deg,rgba(24,86,102,.55),rgba(8,32,44,.7))", text: "#e6faff", line: "rgba(0,202,236,.35)", radius: 18 },
  signature: { bg: "linear-gradient(160deg,#f4f6f8,#e4eef2)", surface: "linear-gradient(160deg,#ffffff,#eef6f8)", text: "#101c2c", line: "#d9e6eb", radius: 16 },
};

function preview(k) {
  const p = PREVIEW[k];
  const card = (w) => `<span style="display:block;height:26px;width:${w};background:${p.surface};border:1px solid ${p.line};border-radius:${p.radius}px;${k === "signature" ? "box-shadow:0 6px 14px rgba(16,28,44,.14);" : ""}${k === "night" ? "box-shadow:0 0 12px rgba(0,202,236,.22);" : ""}${k === "edge" ? "box-shadow:0 0 14px rgba(0,202,236,.35),inset 0 1px 0 rgba(255,255,255,.12);" : ""}"></span>`;
  return `<div class="tpl-prev" aria-hidden="true" style="background:${p.bg};border:1px solid ${p.line}">
    <span class="tpl-prev-bar" style="background:${p.surface};border-block-end:1px solid ${p.line}"><i style="background:#00caec"></i><b style="background:${p.text};opacity:.55"></b></span>
    <span class="tpl-prev-body">${k === "hotel" ? card("100%") + card("100%") : k === "signature" || k === "edge" ? card("100%") + card("48%") + card("48%") : card("48%") + card("48%")}<span style="display:block;height:8px;width:38%;background:#00caec;border-radius:${p.radius}px"></span></span></div>`;
}

function picRows(app) {
  const rows = [...(app._cfg.rooms || []).filter((r) => r.id !== "__unassigned__").map((r) => ({ key: `room:${r.id}`, name: r.name || r.id, kind: defaultKind(r.name || "") })),
    ...((app._quick?.list || []).map((x) => ({ key: `scenario:${x.id}`, name: x.name, kind: null })))];
  return rows.map((x) => {
    const set = !!entryOf(app, x.key);
    return `<div class="pic-row"><span class="pic-th">${bgHTML(app, x.key, { kind: x.kind || "living" }) || ""}</span><span class="pic-nm">${esc(x.name)}<small class="muted">${esc(t_(app, set))}</small></span>${editBtn(app, x.key, x.name, x.kind).replace("ig-edit", "ig-edit pic-pen")}</div>`;
  }).join("");
}
const t_ = (app, set) => app.t(set ? "dz_pic_set" : "dz_pic_default");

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
      <div class="field"><label class="label" for="dz-name">${esc(t("dz_name"))}</label><input id="dz-name" class="input" maxlength="30" value="${esc(app._prefs?.name || "")}" placeholder="${esc(displayName(app))}" data-act="ed-pref" data-k="name"></div>
      <div class="field"><label class="label">${esc(t("dz_mine_tpl"))}</label><select class="input" data-act="ed-pref" data-k="template"><option value="">${esc(t("dz_mine_same"))}</option>${TEMPLATES.map((k) => `<option value="${k}" ${app._prefs?.template === k ? "selected" : ""}>${esc(t(`dz_${k}`))}</option>`).join("")}</select></div>
      <label class="row" style="min-height:44px"><input type="checkbox" class="chk" data-act="ed-pref" data-k="anim" ${app._prefs?.anim === "off" ? "" : "checked"}> ${esc(t("dz_anim"))}</label>
      <label class="row" style="min-height:44px"><input type="checkbox" class="chk" data-act="ed-pref" data-k="compact" ${app._prefs?.compact ? "checked" : ""}> ${esc(t("dz_compact"))}</label>
      <div class="row" style="justify-content:flex-start">${canEditHome(app) ? `<button class="btn" data-act="ed-toggle">${esc(t("ed_mode"))}</button>` : ""}<button class="btn" data-act="ed-reset-all">${esc(t("dz_reset"))}</button></div>` : ""}
    ${canEdit(app) ? `<h2>${esc(t("dz_pics"))}</h2><div class="row">
      <button class="btn" data-act="ig-edit" data-ik="home:main" data-in="${esc(t("dz_banner"))}" data-kind="facade">${esc(t("dz_banner"))}</button>
      <button class="btn" data-act="ig-edit" data-ik="home:splash" data-in="${esc(t("dz_splash"))}" data-kind="facade">${esc(t("dz_splash"))}</button></div>
      <h3>${esc(t("dz_rooms_pics"))}</h3><div class="pic-list">${picRows(app)}</div>` : ""}
    <p class="muted small">${esc(t("dz_core_note"))}</p>
    <p class="muted small">${esc(t("dz_fixed"))}</p>
    ${cur === "night" || cur === "edge" ? `<p class="muted small">${esc(t("dz_night_dark"))}</p>` : ""}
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
