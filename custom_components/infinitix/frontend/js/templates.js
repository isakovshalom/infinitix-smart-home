// Design templates (0.13.0): the look of the whole household. The INFINITIX logo, the cyan brand accent, the navy base and the
// Rubik typeface are NOT part of a template - a template only changes surfaces, radius, density and depth.
import { canEdit, bgHTML, editBtn, entryOf } from "./images.js";
import { defaultKind } from "./scenes.js";
import { canArrange, canEditHome, canScenes, displayName } from "./prefs.js";
import { esc } from "./util.js";
import { mapFloors } from "./propmap.js";
import { isProApp } from "./appshell.js";
import { loginBrandHTML } from "./loginbrand.js";

export const TEMPLATES = ["classic", "night", "hotel", "signature", "edge", "soft", "glass", "obsidian", "pro"];
export const templateOf = (cfg) => (TEMPLATES.includes(cfg?.template) ? cfg.template : "classic");

// colours used only to draw the small preview of each template
const PREVIEW = {
  classic: { bg: "#f4f7f8", surface: "#ffffff", text: "#020618", line: "#dce6eb", radius: 10 },
  night: { bg: "#020618", surface: "#0f172b", text: "#f4f9ff", line: "#1d293d", radius: 14 },
  hotel: { bg: "#ffffff", surface: "#ffffff", text: "#020618", line: "#cfdbe1", radius: 4 },
  edge: { bg: "radial-gradient(120% 90% at 80% 0%,#0d3a47,#04121c 70%)", surface: "linear-gradient(160deg,rgba(24,86,102,.55),rgba(8,32,44,.7))", text: "#e6faff", line: "rgba(0,202,236,.35)", radius: 18 },
  soft: { bg: "#ece6e3", surface: "linear-gradient(#f5f1ee,#efeae7)", text: "#3a3532", line: "#d9d1cc", radius: 14 },
  glass: { bg: "linear-gradient(145deg,#f4f1f7,#cfcbd8)", surface: "rgba(255,255,255,.7)", text: "#26232e", line: "rgba(255,255,255,.95)", radius: 16 },
  obsidian: { bg: "radial-gradient(120% 80% at 50% 0%,#3a3436,#1d1b1d 70%)", surface: "linear-gradient(135deg,#34302f,#121112)", text: "#f5efe6", line: "rgba(255,190,110,.5)", radius: 18 },
  pro: { bg: "radial-gradient(120% 90% at 50% 0%,#0b2a3c,#020a14 75%)", surface: "linear-gradient(160deg,rgba(7,24,39,.9),rgba(4,14,26,.9))", text: "#e6faff", line: "rgba(56,140,255,.5)", radius: 18 },
  signature: { bg: "linear-gradient(160deg,#f4f6f8,#e4eef2)", surface: "linear-gradient(160deg,#ffffff,#eef6f8)", text: "#101c2c", line: "#d9e6eb", radius: 16 },
};

function preview(k) {
  const p = PREVIEW[k];
  const card = (w) => `<span style="display:block;height:26px;width:${w};background:${p.surface};border:1px solid ${p.line};border-radius:${p.radius}px;${k === "signature" ? "box-shadow:0 6px 14px rgba(16,28,44,.14);" : ""}${k === "night" ? "box-shadow:0 0 12px rgba(0,202,236,.22);" : ""}${k === "obsidian" ? "box-shadow:0 0 14px rgba(255,170,70,.45);" : ""}${k === "glass" ? "box-shadow:0 0 14px rgba(255,170,70,.3);" : ""}${k === "edge" ? "box-shadow:0 0 14px rgba(0,202,236,.35),inset 0 1px 0 rgba(255,255,255,.12);" : ""}"></span>`;
  return `<div class="tpl-prev" aria-hidden="true" style="background:${p.bg};border:1px solid ${p.line}">
    <span class="tpl-prev-bar" style="background:${p.surface};border-block-end:1px solid ${p.line}"><i style="background:#00caec"></i><b style="background:${p.text};opacity:.55"></b></span>
    <span class="tpl-prev-body">${k === "hotel" ? card("100%") + card("100%") : k === "signature" || k === "edge" || k === "soft" || k === "glass" || k === "obsidian" || k === "pro" ? card("100%") + card("48%") + card("48%") : card("48%") + card("48%")}<span style="display:block;height:8px;width:38%;background:#00caec;border-radius:${p.radius}px"></span></span></div>`;
}

/** 0.53.0: the picture list for lights and switches can be narrowed by room, name and picture status (display only, nothing is saved). */
const norm = (x) => String(x || "").toLowerCase();
function applyPicFilter(box, f) {
  let n = 0, total = 0;
  box.querySelectorAll(".pic-row[data-room]").forEach((r) => {
    total++;
    const ok = (!f.room || r.dataset.room === f.room) && (!f.st || r.dataset.set === f.st) && (!f.q || norm(r.dataset.name).includes(norm(f.q)));
    r.hidden = !ok; if (ok) n++;
  });
  box.querySelectorAll("[data-pic-room]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.picRoom || "") === (f.room || ""))));
  const c = box.querySelector("[data-pic-count]"); if (c) c.textContent = (box.dataset.countTpl || "{n}/{t}").replace("{n}", n).replace("{t}", total);
  const e = box.querySelector("[data-pic-empty]"); if (e) e.hidden = n > 0 || total === 0;
}
export function picFilterAct(app, act, el) {
  const f = (app._picF = app._picF || { room: "", st: "", q: "" });
  if (act === "pic-room") f.room = el.dataset.picRoom || ""; else if (act === "pic-st") f.st = el.value || ""; else if (act === "pic-q") f.q = el.value || "";
  const box = el.closest("[data-pic-box]"); if (box) applyPicFilter(box, f);
}
export function lightRows(app) {
  const cfg = app._cfg, f = app._picF || { room: "", st: "", q: "" };
  const list = Object.entries(cfg.entities || {}).filter(([eid, p]) => (["light", "switch", "outlet"].includes(p.card) || (!p.card && /^(light|switch)\./.test(eid))) && !p.hidden);
  if (!list.length) return `<p class="muted small">${esc(app.t("dz_lights_none"))}</p>`;
  const rname = (id) => { const r = (cfg.rooms || []).find((x) => x.id === id); return r ? (r.name || r.id) : app.t("dz_room_none"); };
  let shown = 0;
  const rows = list.map(([eid, p]) => {
    const name = p.name || app._hass?.states?.[eid]?.attributes?.friendly_name || eid, key = `light:${eid}`, set = !!entryOf(app, key), room = p.room || "__unassigned__";
    const ok = (!f.room || room === f.room) && (!f.st || f.st === (set ? "set" : "def")) && (!f.q || norm(name).includes(norm(f.q)));
    shown += ok ? 1 : 0;
    return `<div class="pic-row" ${ok ? "" : "hidden"} data-room="${esc(room)}" data-name="${esc(name)}" data-set="${set ? "set" : "def"}"><span class="pic-th">${bgHTML(app, key, { plain: true }) || ""}</span><span class="pic-nm">${esc(name)}<small class="muted">${esc(rname(room))} · ${esc(t_(app, set))}</small></span>${editBtn(app, key, name, "living", true).replace("ig-edit", "ig-edit pic-pen")}</div>`;
  });
  const ids = [...new Set(list.map(([, p]) => p.room || "__unassigned__"))];
  const order = (cfg.rooms || []).map((r) => r.id);
  ids.sort((a, b) => (order.indexOf(a) < 0 ? 999 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 999 : order.indexOf(b)));
  const cnt = (id) => list.filter(([, p]) => (p.room || "__unassigned__") === id).length;
  const chip = (id, label, n) => `<button class="seg" data-act="pic-room" data-pic-room="${esc(id)}" aria-pressed="${(f.room || "") === id}">${esc(label)} <small>${n}</small></button>`;
  const html = `<div data-pic-box data-count-tpl="${esc(app.t("dz_pic_count"))}">
    <div class="row" style="gap:8px;margin-block:8px"><input class="input" type="search" style="flex:1" data-act="pic-q" value="${esc(f.q)}" placeholder="${esc(app.t("dz_pic_search"))}" aria-label="${esc(app.t("dz_pic_search"))}">
      <select class="input" style="width:auto" data-act="pic-st" aria-label="${esc(app.t("dz_pic_status"))}"><option value="">${esc(app.t("dz_pic_all"))}</option><option value="def" ${f.st === "def" ? "selected" : ""}>${esc(app.t("dz_pic_none"))}</option><option value="set" ${f.st === "set" ? "selected" : ""}>${esc(app.t("dz_pic_set"))}</option></select></div>
    <div class="seg-row" role="group" aria-label="${esc(app.t("dz_pic_rooms"))}" style="flex-wrap:wrap">${chip("", app.t("dz_pic_all_rooms"), list.length)}${ids.map((id) => chip(id, rname(id), cnt(id))).join("")}</div>
    <p class="muted small" data-pic-count aria-live="polite">${esc(app.t("dz_pic_count").replace("{n}", shown).replace("{t}", list.length))}</p>
    <div class="pic-list">${rows.join("")}</div><p class="muted small" data-pic-empty ${shown ? "hidden" : ""}>${esc(app.t("dz_pic_nomatch"))}</p></div>`;
  return html;
}
function picRows(app) {
  const rows = [...(app._cfg.rooms || []).filter((r) => r.id !== "__unassigned__").map((r) => ({ key: `room:${r.id}`, name: r.name || r.id, kind: defaultKind(r.name || "") })),
    ...((app._quick?.list || []).map((x) => ({ key: `scenario:${x.id}`, name: x.name, kind: null })))];
  return rows.map((x) => {
    const set = !!entryOf(app, x.key);
    return `<div class="pic-row"><span class="pic-th">${bgHTML(app, x.key, { kind: x.kind || "living" }) || ""}</span><span class="pic-nm">${esc(x.name)}<small class="muted">${esc(t_(app, set))}</small></span>${editBtn(app, x.key, x.name, x.kind, true).replace("ig-edit", "ig-edit pic-pen")}</div>`;
  }).join("");
}
const t_ = (app, set) => app.t(set ? "dz_pic_set" : "dz_pic_default");

const P = (app) => app._prefs || {};
const segRow = (app, label, k, opts, cur) => `<div class="field"><span class="label">${esc(label)}</span><div class="seg-row" role="group" aria-label="${esc(label)}">${opts.map(([v, tx]) =>
  `<button class="seg" data-act="ed-pref" data-k="${k}" data-v="${esc(v)}" aria-pressed="${String(cur) === String(v)}">${esc(tx)}</button>`).join("")}</div></div>`;
const rangeRow = (app, label, k, min, max, step, cur, unit) => `<div class="field"><label class="label" for="lk-${k}">${esc(label)}: <b>${cur == null ? esc(app.t("dz_default")) : cur + unit}</b></label>
  <input id="lk-${k}" type="range" class="lk-range" data-act="ed-pref" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${cur ?? Math.round((min + max) / 2)}"></div>`;
const swRow = (app, label, note, k, on) => `<label class="row lk-sw" style="min-height:48px"><input type="checkbox" class="chk" data-act="ed-pref" data-k="${k}" ${on ? "checked" : ""}> <span>${esc(label)}<small class="muted" style="display:block">${esc(note)}</small></span></label>`;

/** 0.30.0: one block with everything personal about how things look; the sample card below it follows every change at once. */
function lookSection(app) {
  const { t } = app, p = P(app);
  const sample = (on, ic, nm, st, body) => `<div class="ix-card size-m ${on ? "is-on" : ""} inert" data-card="${ic}" style="--lvl:70"><div class="card-head"><span class="ico">${ic === "light" ? "💡" : "▤"}</span><div class="card-text"><div class="card-title">${esc(nm)}</div><div class="card-state"><span class="st-dot"></span><span class="st-txt">${esc(st)}</span></div></div></div>${body}</div>`;
  return `<h3>${esc(t("dz_look"))}</h3>
    ${segRow(app, t("dz_cardsize"), "csize", [["xs", t("dz_xs")], ["s", t("dz_s")], ["m", t("dz_m")], ["l", t("dz_l")]], p.csize || "m")}
    ${segRow(app, t("dz_dens"), "dens", [["dense", t("dz_dense")], ["auto", t("dz_auto")], ["roomy", t("dz_roomy")]], p.dens || "auto")}
    ${rangeRow(app, t("dz_radius"), "radius", 4, 28, 2, p.radius ?? null, "px")}
    ${segRow(app, t("dz_shadow"), "shadow", [[0, t("dz_sh0")], [1, t("dz_sh1")], [2, t("dz_sh2")], [3, t("dz_sh3")]], p.shadow ?? 2)}
    ${rangeRow(app, t("dz_fs"), "fs", 85, 140, 5, p.fs ?? 100, "%")}
    ${segRow(app, t("dz_anim"), "anim", [["full", t("dz_anim_full")], ["reduced", t("dz_anim_red")], ["off", t("dz_anim_off")]], p.anim || "full")}
    <p class="muted small">${esc(t("dz_anim_note"))}</p>
    ${swRow(app, t("dz_home2"), t("dz_home2_d"), "home2", p.home2 !== false)}${swRow(app, t("dz_hc"), t("dz_hc_d"), "hc", p.hc)}${swRow(app, t("dz_big"), t("dz_big_d"), "big", p.big)}
    <h3>${esc(t("dz_sample"))}</h3>
    <div class="grid lk-sample">${sample(true, "light", t("dz_sample_light"), t("st_on_f") + " · 70%", `<button class="pwr" tabindex="-1"><span>${esc(t("ed_a_off"))}</span></button>`)}${sample(false, "cover", t("dz_sample_blind"), t("close"), "")}</div>`;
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
      <div class="field"><label class="label" for="dz-name">${esc(t("dz_name"))}</label><input id="dz-name" class="input" maxlength="30" value="${esc(app._prefs?.name || "")}" placeholder="${esc(displayName(app))}" data-act="ed-pref" data-k="name"></div>
      <div class="field"><label class="label">${esc(t("dz_mine_tpl"))}</label><select class="input" data-act="ed-pref" data-k="template"><option value="">${esc(t("dz_mine_same"))}</option>${TEMPLATES.map((k) => `<option value="${k}" ${app._prefs?.template === k ? "selected" : ""}>${esc(t(`dz_${k}`))}</option>`).join("")}</select></div>
      ${lookSection(app)}
      ${canScenes(app) && (app._prefs?.scenes || []).length ? `<h3>${esc(t("dz_my_sc"))}</h3><div class="pic-list">${app._prefs.scenes.map((s) => `<div class="pic-row"><span class="pic-th" aria-hidden="true">${esc(s.icon || "✨")}</span><span class="pic-nm">${esc(s.name)}</span><button class="btn" data-act="ed-sc-edit" data-sid="${esc(s.id)}">${esc(t("ed_edit_sc"))}</button></div>`).join("")}</div>` : ""}
      <div class="row" style="justify-content:flex-start">${canEditHome(app) ? `<button class="btn" data-act="ed-toggle">${esc(t("ed_mode"))}</button>` : ""}<button class="btn" data-act="ed-reset-all">${esc(t("dz_reset"))}</button></div>` : ""}
    ${canEdit(app) ? `<h2>${esc(t("pmp_manage"))}</h2><p class="muted small">${esc(t("pmp_manage_note"))}</p>
      <div class="pic-list">${mapFloors(app).map((f) => `<div class="pic-row"><span class="pic-th">${bgHTML(app, "map:" + f.id, {}) || ""}</span><span class="pic-nm">${esc(f.name || t("pmp_title"))}<small class="muted">${esc(t(entryOf(app, "map:" + f.id) ? "dz_pic_set" : "pmp_auto"))}</small></span>${editBtn(app, "map:" + f.id, f.name || t("pmp_title"), "facade")}</div>`).join("")}</div>
      <div class="row"><button class="btn primary" data-act="pmv-edit">${esc(t("pmp_open_edit"))}</button></div>` : ""}
    ${canEdit(app) ? `<h2>${esc(t("dz_pics"))}</h2><div class="row">
      <button class="btn" data-act="ig-edit" data-ik="home:main" data-in="${esc(t("dz_banner"))}" data-kind="facade">${esc(t("dz_banner"))}</button>
      <button class="btn" data-act="ig-edit" data-ik="home:splash" data-in="${esc(t("dz_splash"))}" data-kind="facade">${esc(t("dz_splash"))}</button></div>
      <h3>${esc(t("dz_rooms_pics"))}</h3><div class="pic-list">${picRows(app)}</div>
      <h3>${esc(t("dz_lights_pics"))}</h3>${lightRows(app)}` : ""}
    ${isProApp() ? `<h2>${esc(t("pro_app"))}</h2><p class="muted small">${esc(t("pro_addr_note"))}</p><div class="row"><button class="btn" data-act="pro-change">${esc(t("pro_addr"))}</button></div>` : ""}
    ${loginBrandHTML(app)}
    <p class="muted small">${esc(t("dz_core_note"))}</p>
    <p class="muted small">${esc(t("dz_fixed"))}</p>
    ${cur === "night" || cur === "edge" || cur === "obsidian" || cur === "pro" ? `<p class="muted small">${esc(t("dz_night_dark"))}</p>` : ""}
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
