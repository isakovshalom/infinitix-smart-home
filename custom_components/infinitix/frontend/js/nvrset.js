// INFINITIX CAMERA settings (technician): the connection to the camera server, who sees which camera, and what is recognised.
import { esc } from "./util.js";
import { labelName } from "./nvrlogic.js";
import { errorText } from "./nvr.js";
import { eyeBtn } from "./techlogin.js";
import { disksAct, disksHTML, loadDisks } from "./nvrdisks.js";
import { zonesAct, zonesHTML } from "./nvrzones.js";
import { calcText, diskHTML, planHTML } from "./nvrdisk.js";

const S = (app) => (app._ns ||= { data: null, det: null, scope: "", rec: null, rscope: "", form: null, busy: false });
const redraw = (app) => { if (app._view.name === "nvrsetup") app.render(); };

async function detection(app) {
  const s = S(app), scope = s.scope; s.det = null; s.detErr = "";
  if (!s.data?.online) return;
  try { const r = await app.callWS({ type: "infinitix/nvr/detection", ...(scope ? { camera: scope } : {}) }); if (s.scope === scope) s.det = JSON.parse(JSON.stringify(r)); } catch (e) { s.detErr = errorText(app, e); }
  redraw(app);
}
async function recording(app) {
  const s = S(app), scope = s.rscope; s.rec = null; s.recErr = "";
  if (!s.data?.online) return;
  try { const r = await app.callWS({ type: "infinitix/nvr/recording", ...(scope ? { camera: scope } : {}) }); if (s.rscope === scope) s.rec = { ...r }; } catch (e) { s.recErr = errorText(app, e); }
  redraw(app);
}
async function measure(app, what = {}) {
  const s = S(app); s.disk = null; s.diskErr = ""; redraw(app); if (!s.data?.online) return;
  try { s.disk = await app.callWS({ type: "infinitix/nvr/storage", ...what }); } catch (e) { s.diskErr = errorText(app, e); }
  redraw(app);
}
async function load(app) {
  const s = S(app);
  try { s.data = await app.callWS({ type: "infinitix/nvr/admin" }); s.err = ""; } catch (e) { s.err = errorText(app, e); }
  redraw(app); recording(app); measure(app); if (s.data?.server) { app._nvrDisksDone = () => { measure(app); app.callWS({ type: "infinitix/nvr/admin" }).then((r) => { s.data = r; redraw(app); }).catch(() => {}); }; loadDisks(app, s); } return detection(app);
}
export function openNvrSettings(app) { app._ns = null; app._go({ name: "nvrsetup" }); load(app); }

const slider = (key, v, lo, hi, label, hint) => `<label class="nv-set"><span><b>${esc(label)}</b>${hint ? `<small class="muted">${esc(hint)}</small>` : ""}</span><span class="nv-range"><input type="range" data-act="ns-v" data-k="${esc(key)}" min="${lo}" max="${hi}" value="${v}"><output>${v}%</output></span></label>`;
const box = (key, on, label, hint = "") => `<label class="nv-set"><span><b>${esc(label)}</b>${hint ? `<small class="muted">${esc(hint)}</small>` : ""}</span><input type="checkbox" class="chk" data-act="ns-v" data-k="${esc(key)}" ${on ? "checked" : ""}></label>`;
const number = (key, v, lo, hi, label, hint) => `<label class="nv-set"><span><b>${esc(label)}</b><small class="muted">${esc(hint)}</small></span><input class="input" type="number" inputmode="numeric" data-act="ns-v" data-k="${key}" min="${lo}" max="${hi}" value="${v}"></label>`;

const DAYS_MAX = 60;
function recordHTML(app, s) {
  const { t } = app, r = s.rec, head = `<h2>${esc(t("nq_title"))}</h2><p class="muted">${esc(t("nq_d"))}</p>`;
  if (!r) return `<div class="panel">${head}<p class="muted">${esc(s.recErr || t(s.data.online ? "nv_loading" : "nv_down"))}</p></div>`;
  const line = (k, max, title, hint, text) => `<label class="nv-set"><span><b>${esc(title)}</b>${hint ? `<small class="muted">${esc(hint)}</small>` : ""}</span><span class="nv-range"><input type="range" data-act="ns-r" data-k="${k}" min="0" max="${Math.max(max, r[k])}" value="${r[k]}"><output>${esc(text)}</output></span></label>`;
  return `<div class="panel">${head}<label class="field"><span class="label">${esc(t("nq_scope"))}</span><select class="input" data-act="ns-rscope"><option value="">${esc(t("ns_scope_all"))}</option>${s.data.cameras.map((c) => `<option value="${esc(c.id)}" ${s.rscope === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
    ${r.mixed ? `<p class="note">${esc(t("nq_mixed"))}</p>` : ""}${["always", "motion", "object"].map((k) => line(k, DAYS_MAX, t(`nq_${k}`), t(`nq_${k}_d`), daysText(t, r[k]))).join("")}
    ${line("before", 60, t("nq_before"), t("nq_around"), r.before)}${line("after", 60, t("nq_after"), "", r.after)}<div data-ndplan>${planHTML(app, s)}</div><p class="muted small">${esc(t("nq_disk"))}</p><button class="btn primary" data-act="ns-rsave" ${s.busy ? "disabled" : ""}>${esc(t("save"))}</button></div>`;
}
const GB = (mb) => Math.round(mb / 102.4) / 10;
function recycleHTML(app, s) {
  const { t } = app, r = s.data.recycle, f = s.cyc ||= { on: r.on, gb: r.gb }, d = r.disk;
  return `<div class="panel"><h2>${esc(t("nc_title"))}</h2><p class="muted">${esc(t("nc_d"))}</p>
    <p><b>${esc(d ? t("nc_disk", { free: GB(d.free), total: GB(d.total) }) : t("nc_nodisk"))}</b></p>
    ${r.state === "stuck" ? `<p class="nv-red">${esc(t("nc_stuck"))}</p>` : ""}${r.until ? `<p class="muted small">${esc(t("nc_until", { when: new Date(r.until * 1000).toLocaleString(app.lang) }))}</p>` : ""}
    <label class="nv-set"><span><b>${esc(t("nc_on"))}</b><small class="muted">${esc(t("nc_on_d"))}</small></span><input type="checkbox" class="chk" data-act="ns-cyc" ${f.on ? "checked" : ""}></label>
    <label class="nv-set"><span><b>${esc(t("nc_gb"))}</b><small class="muted">${esc(t("nc_gb_d"))}</small></span><input class="input" type="number" inputmode="numeric" data-act="ns-cycgb" min="2" max="2000" value="${f.gb}"></label>
    <button class="btn primary" data-act="ns-cycsave" ${s.busy ? "disabled" : ""}>${esc(t("save"))}</button></div>`;
}
const daysText = (t, n) => (n ? t("nq_days", { n }) : t("nq_off"));
function connectHTML(app, s) {
  const { t } = app, d = s.data, f = s.form ||= { url: d.server?.url || "", user: d.server?.user || "", trust: false };
  return `<div class="panel"><h2>${esc(t("ns_server"))}</h2><p class="muted">${esc(t("ns_server_d", { v: d.oldest }))}</p>
    <label class="field"><span class="label">${esc(t("ns_url"))}</span><input class="input" id="ns-url" dir="ltr" autocomplete="off" placeholder="https://192.168.1.50:8971" value="${esc(f.url)}"></label>
    <label class="field"><span class="label">${esc(t("ns_user"))}</span><input class="input" id="ns-user" dir="ltr" autocomplete="off" value="${esc(f.user)}"></label>
    <label class="field"><span class="label">${esc(t("ns_pass"))}</span><span class="pw-wrap"><input class="input" id="ns-pass" dir="ltr" type="password" autocomplete="new-password" placeholder="${esc(d.server ? t("ns_pass_keep") : "")}">${eyeBtn(t("ns_pass_show"))}</span></label>
    <p class="muted small">${esc(t("ns_secret"))}</p>
    ${f.changed ? `<p class="note" role="alert">${esc(t("nv_e_certificate"))}</p><label class="row"><input type="checkbox" class="chk" id="ns-trust"> ${esc(t("ns_trust"))}</label>` : ""}
    ${s.formErr ? `<p class="note" role="alert">${esc(s.formErr)}</p>` : ""}
    <button class="btn primary" data-act="ns-connect" ${s.busy ? "disabled" : ""}>${esc(t(s.busy ? "ns_checking" : "ns_connect"))}</button></div>`;
}
function camerasHTML(app, s) {
  const { t } = app, d = s.data;
  return `<div class="panel"><h2>${esc(t("ns_who"))}</h2><p class="muted">${esc(t("ns_who_d"))}</p>${d.cameras.map((c) => `<div class="nv-who"><b>${esc(c.name)}</b>${c.live ? "" : `<small class="note">${esc(t("ns_nolive"))}</small>`}${c.record ? "" : `<small class="note">${esc(t("ns_norec"))}</small>`}
    <label class="row"><input type="checkbox" class="chk" data-act="ns-all" data-cam="${esc(c.id)}" ${c.viewers ? "" : "checked"}> ${esc(t("ns_everyone"))}</label>
    ${c.viewers ? `<div class="row">${d.users.map((u) => `<label class="row"><input type="checkbox" class="chk" data-act="ns-who" data-cam="${esc(c.id)}" data-user="${esc(u.id)}" ${c.viewers.includes(u.id) ? "checked" : ""}> ${esc(u.name)}</label>`).join("") || esc(t("ns_nousers"))}</div>` : ""}</div>`).join("")}<button class="btn" data-act="cs-perms">${esc(t("ns_perms"))}</button></div>`;
}
function detectHTML(app, s) {
  const { t } = app, x = s.det;
  const scope = `<label class="field"><span class="label">${esc(t("ns_scope"))}</span><select class="input" data-act="ns-scope"><option value="">${esc(t("ns_scope_all"))}</option>${s.data.cameras.map((c) => `<option value="${esc(c.id)}" ${s.scope === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>`;
  if (!x) return `<div class="panel"><h2>${esc(t("ns_detect"))}</h2><p class="muted">${esc(s.detErr || t(s.data.online ? "nv_loading" : "nv_down"))}</p></div>`;
  const f = x.face;
  return `<div class="panel"><h2>${esc(t("ns_face"))}</h2>${box("face.enabled", f.enabled, t("ns_face_on"), t("ns_face_on_d"))}
    ${slider("face.match", f.match, 75, 99, t("ns_match"), t("ns_match_d"))}${slider("face.unknown", f.unknown, 50, 98, t("ns_unknown"), t("ns_unknown_d"))}
    ${number("face.hits", f.hits, 1, 6, t("ns_hits"), t("ns_hits_d"))}${number("face.area", f.area, 200, 20000, t("ns_area"), t("ns_area_d"))}
    <label class="nv-set"><span><b>${esc(t("ns_model"))}</b><small class="muted">${esc(t("ns_model_d"))}</small></span><select class="input" data-act="ns-v" data-k="face.model"><option value="small" ${f.model === "small" ? "selected" : ""}>${esc(t("ns_small"))}</option><option value="large" ${f.model === "large" ? "selected" : ""}>${esc(t("ns_large"))}</option></select></label>
    <p class="nv-red">${esc(t("ns_photo"))}</p><button class="btn primary" data-act="ns-save" data-part="face" ${s.busy ? "disabled" : ""}>${esc(t("save"))}</button></div>
    <div class="panel"><h2>${esc(t("ns_objects"))}</h2>${scope}${s.scope ? "" : `<p class="muted small">${esc(t("ns_scope_d"))}</p>`}
    ${Object.entries(x.objects).map(([l, o]) => `<div class="nv-obj">${box(`objects.${l}.on`, o.on, labelName(t, l))}${o.on ? slider(`objects.${l}.score`, o.score, 40, 95, t("ns_score"), "") : ""}</div>`).join("")}
    <p class="muted small">${esc(t("ns_restart_d"))}</p><button class="btn primary" data-act="ns-save" data-part="objects" ${s.busy ? "disabled" : ""}>${esc(t("save"))}</button></div>`;
}
export function nvrSettingsHTML(app) {
  const { t } = app, s = S(app), d = s.data, back = `<button class="btn" data-act="cs-back">${esc(t("cs_back"))}</button>`;
  if (!d) return `<div class="page nv"><div class="row">${back}</div><div class="panel"><p class="muted">${esc(s.err || "…")}</p></div></div>`;
  if (s.zones) return zonesHTML(app);
  const state = d.server ? `<div class="panel"><div class="row spread"><div><h1>${esc(t("nv_title"))}</h1><p>${esc(t(!d.enabled ? "ns_off" : d.online ? "ns_ok" : d.error ? `nv_e_${d.error}` : "ns_checking"))}${d.version ? ` <bdi class="muted">Frigate ${esc(d.version)}</bdi>` : ""}</p></div><div class="row">${d.enabled ? `<button class="btn" data-act="nv-open">${esc(t("ns_view"))}</button>` : ""}<button class="btn" data-act="ns-recheck">${esc(t("ns_recheck"))}</button></div></div>
    ${d.old ? `<p class="nv-red">${esc(t("ns_old", { v: d.oldest }))}</p>` : ""}${d.server.url.startsWith("http:") ? `<p class="nv-red">${esc(t("ns_plain"))}</p>` : ""}
    ${d.restart ? `<p class="note">${esc(t("ns_restart"))}</p><button class="btn primary" data-act="ns-restart">${esc(t("ns_restart_btn"))}</button>` : ""}
    <label class="nv-set"><span><b>${esc(t("ns_enable"))}</b><small class="muted">${esc(t("ns_enable_d"))}</small></span><input type="checkbox" class="chk" data-act="ns-on" ${d.enabled ? "checked" : ""}></label></div>` : `<div class="panel"><h1>${esc(t("nv_title"))}</h1><p class="muted">${esc(t("ns_intro"))}</p></div>`;
  return `<div class="page nv"><div class="row" style="margin-block-end:12px">${back}</div>${state}${d.server && d.enabled ? `${recordHTML(app, s)}${diskHTML(app, s)}${disksHTML(app, s)}${recycleHTML(app, s)}${detectHTML(app, s)}${d.online && d.cameras.length ? `<div class="panel"><h2>${esc(t("nz_title"))}</h2><p class="muted">${esc(t("nz_d"))}</p><button class="btn primary" data-act="ns-zopen">${esc(t("nz_open"))}</button></div>` : ""}${camerasHTML(app, s)}` : ""}${connectHTML(app, s)}
    ${d.backups.length ? `<div class="panel"><h2>${esc(t("ns_backups"))}</h2><p class="muted">${esc(t("ns_backups_d"))}</p><div class="row">${d.backups.map((b) => `<button class="btn" data-act="ns-restore" data-at="${esc(b)}">${esc(new Date(b).toLocaleString(app.lang))}</button>`).join("")}</div></div>` : ""}
    ${d.server ? `<div class="panel"><p class="muted">${esc(t("ns_forget_d"))}</p><button class="btn danger" data-act="ns-forget">${esc(t("ns_forget"))}</button></div>` : ""}
    <p class="muted small">${esc(t("ns_credit"))}</p></div>`;
}

async function run(app, msg, after) {
  const s = S(app); s.busy = true; redraw(app);
  try { const r = await app.callWS(msg); s.busy = false; await after?.(r); } catch (e) { s.busy = false; app.toast(errorText(app, e), true); }
  redraw(app);
}
const set = (app, what, done) => run(app, { type: "infinitix/nvr/set", ...what }, (r) => { S(app).data = r; return done?.(); });
export async function nvrSettingsAct(app, act, el) {
  const s = S(app), { t } = app;
  if (act.startsWith("ns-k")) return disksAct(app, s, act, el);
  if (act.startsWith("ns-z")) return zonesAct(app, act, el);
  switch (act) {
    case "ns-open": return openNvrSettings(app);
    case "ns-recheck": return load(app);
    case "ns-connect": {
      const q = (id) => app._app.querySelector(id), f = s.form; f.url = q("#ns-url").value.trim(); f.user = q("#ns-user").value.trim();
      const password = q("#ns-pass").value, trust = !!q("#ns-trust")?.checked;
      if (!f.url || !f.user || (!password && !s.data.server)) { s.formErr = t("ns_fill"); return redraw(app); }
      s.formErr = ""; s.busy = true; redraw(app);
      try { s.data = await app.callWS({ type: "infinitix/nvr/connect", url: f.url, user: f.user, trust, ...(password ? { password } : {}) }); s.form = null; app.toast(t("ns_connected", { n: s.data.cameras.length })); setTimeout(() => app._view.name === "nvrsetup" && load(app), 1500); app._reloadConfig(); } catch (e) { f.changed = e?.code === "nvr_certificate"; s.formErr = errorText(app, e); }
      s.busy = false; return redraw(app);
    }
    case "ns-on": return set(app, { enabled: el.checked }, () => { setTimeout(() => load(app), 1500); return app._reloadConfig(); });
    case "ns-forget": return (await app._confirm(t("ns_forget_q"))).ok ? set(app, { forget: true }, () => { s.form = null; return app._reloadConfig(); }) : undefined;
    case "ns-restart": return (await app._confirm(t("ns_restart_q"), { danger: false })).ok ? set(app, { restart: true }, () => app.toast(t("ns_restarting"))) : undefined;
    case "ns-restore": return (await app._confirm(t("ns_restore_q"))).ok ? set(app, { restore: el.dataset.at }, () => app.toast(t("ns_restored"))) : undefined;
    case "ns-all": return set(app, { viewers: { camera: el.dataset.cam, users: el.checked ? null : [] } });
    case "ns-who": { const now = new Set(s.data.cameras.find((c) => c.id === el.dataset.cam).viewers); el.checked ? now.add(el.dataset.user) : now.delete(el.dataset.user); return set(app, { viewers: { camera: el.dataset.cam, users: [...now] } }); }
    case "ns-rscope": s.rscope = el.value; return recording(app);
    case "ns-r": s.rec[el.dataset.k] = Number(el.value); return nvrPlan(app);
    case "ns-disk": return measure(app);
    case "ns-local": return measure(app, { local: true });
    case "ns-nas": return app.openHA("/config/storage");
    case "ns-calc": s.calc[el.dataset.k] = Number(el.value); { const o = app._app.querySelector("[data-ndcalc]"); if (o) o.textContent = calcText(app, s); } return undefined;
    case "ns-rsave": {
      const { always, motion, object, before, after } = s.rec;
      if (!always && !motion && !object && !(await app._confirm(t("nq_none_q"))).ok) return undefined;
      return run(app, { type: "infinitix/nvr/recording", set: { always: Math.round(always), motion: Math.round(motion), object: Math.round(object), before, after }, ...(s.rscope ? { camera: s.rscope } : {}) }, async (r) => { s.rec = { ...r }; s.data = await app.callWS({ type: "infinitix/nvr/admin" }); app.toast(t("ns_saved")); measure(app); });
    }
    case "ns-cyc": s.cyc.on = el.checked; return undefined;
    case "ns-cycgb": s.cyc.gb = Number(el.value); return undefined;
    case "ns-cycsave": {
      const on = s.cyc.on, gb = Math.max(2, Math.min(2000, Math.round(s.cyc.gb) || 10)), d = s.data.recycle.disk;
      if (on && d && gb * 1024 > d.total / 2) return app.toast(t("nc_big"), true);
      const changed = !s.data.recycle.on || gb > s.data.recycle.gb;
      if (on && changed && !(await app._confirm(`${t("nc_q", { gb })}${d && d.free < gb * 1024 ? ` ${t("nc_now")}` : ""}`)).ok) return undefined;
      return set(app, { recycle: { on, gb } }, () => { s.cyc = null; app.toast(t("ns_saved")); });
    }
    case "ns-scope": s.scope = el.value; return detection(app);
    case "ns-v": {
      const path = el.dataset.k.split("."), last = path.pop(), at = path.reduce((o, k) => o[k], s.det);
      at[last] = el.type === "checkbox" ? el.checked : el.tagName === "SELECT" ? el.value : Number(el.value);
      if (last === "on") redraw(app); return undefined;
    }
    case "ns-save": { const part = el.dataset.part; return run(app, { type: "infinitix/nvr/detection", [part]: s.det[part], ...(part === "objects" && s.scope ? { camera: s.scope } : {}) }, async (r) => { s.det = JSON.parse(JSON.stringify(r)); s.data = await app.callWS({ type: "infinitix/nvr/admin" }); app.toast(t("ns_saved")); }); }
  }
  return undefined;
}
const nvrPlan = (app) => { const o = app._app.querySelector("[data-ndplan]"); if (o) o.innerHTML = planHTML(app, S(app)); };
/** The number beside a slider follows the finger. */
export const nvrInput = (el, t) => { if (el.dataset.act === "ns-r") { el.nextElementSibling.textContent = ["before", "after"].includes(el.dataset.k) ? el.value : daysText(t, Number(el.value)); return; } const o = el.parentElement.querySelector("output"); if (o) o.textContent = `${el.value}%`; };
