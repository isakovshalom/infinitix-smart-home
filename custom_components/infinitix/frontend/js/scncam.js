// Scenarios that start from what a camera recognised: the part of the scenario builder that chooses it.
// The engine is the same one (scenarios.py); camera/scenes.py only decides when it runs.  Only the technician connects scenarios to cameras.
import { esc, locale } from "./util.js";

export const CAM_WHAT = ["known", "unknown", "person", "car", "pet"];
const PAUSES = [0, 1, 5, 15, 30, 60, 180], BACK = [0, 1, 2, 5, 10, 15, 30, 60];
export const freshCam = (over = {}) => ({ what: "unknown", people: null, cameras: null, match: 90, when: "any", from: "22:00", to: "06:00", pause: 5, back: 0, ...over });
const ENTRY = /כניסה|מבואה|entry|hall|foyer|прихож/i, OUT = /חוץ|חצר|גינה|כניסה|מרפסת|שביל|outdoor|outside|garden|yard|entrance|porch|улиц|двор|сад|вход/i;
export const CAM_TEMPLATES = {
  cam_night: { icon: "🌙", cam: { what: "unknown", when: "dark", back: 5 }, rules: [{ d: "light", op: "on", room: [OUT] }] },
  cam_home: { icon: "🏠", cam: { what: "known", when: "dark", back: 10, pause: 15 }, rules: [{ d: "light", op: "on", room: [ENTRY] }] },
  cam_car: { icon: "🚗", cam: { what: "car", when: "dark", back: 5 }, rules: [{ d: "light", op: "on", room: [OUT] }] },
};
/** May this person connect a scenario to a camera here? */
export const camOn = (app, s) => !!(app._nvrOn && s.full);

export async function camInfo(app, s) {
  if (s.cam || s.camBusy) return; s.camBusy = true;
  try { s.cam = await app.callWS({ type: "infinitix/nvr/scene_test" }); } catch (e) { s.cam = { cameras: [], people: [], faces: false, need: 90, err: e?.message || String(e) }; }
  s.camBusy = false; if (s.draft?.camera) app.render();
}
const nameOfCam = (app, s, id) => s.cam?.cameras.find((c) => c.id === id)?.name || app._nvr?.cameras?.find((c) => c.id === id)?.name || id;
const zoneName = (app, s, cam, id) => s.cam?.cameras.find((c) => c.id === cam)?.zones?.[id] || app._nvr?.cameras?.find((c) => c.id === cam)?.zones?.[id] || app.t("scm_zone_gone");
/** One sentence: what starts it. */
export function camText(app, s, c) {
  const { t } = app, who = c.what === "known" ? (c.people === null ? t("scm_known_any") : c.people.length ? t("scm_known", { n: c.people.join(", ") }) : t("scm_known_none")) : t(`scm_t_${c.what}`);
  const where = c.cameras === null ? "" : ` ${t("scm_at", { n: c.cameras.length ? c.cameras.map((x) => nameOfCam(app, s, x)).join(", ") : "—" })}`, areas = Object.entries(c.zones || {}).filter(([k]) => c.cameras === null || c.cameras.includes(k)).flatMap(([k, ids]) => ids.map((id) => zoneName(app, s, k, id)));
  return `${who}${where}${areas.length ? `, ${t("nm_only", { n: areas.join(", ") })}` : ""}${c.when === "dark" ? `, ${t("scm_when_dark")}` : c.when === "hours" ? `, ${t("scm_hours_t", { a: c.from, b: c.to })}` : ""}`;
}
export const camBack = (t, c) => (c.back ? `. ${t("scm_back_t", { n: t(c.back === 1 ? "scm_min1" : "scm_min", { n: c.back }) })}` : "");
/** What is missing before this can be saved. */
export const camWrong = (t, c, actions = []) => (actions.some((a) => /^(scene|script)\./.test(a.entity_id || "")) ? t("scm_noscript") : c.what === "known" && c.people?.length === 0 ? t("scm_need_who") : c.cameras?.length === 0 ? t("scm_need_cam") : c.when === "hours" && c.from === c.to ? t("scm_need_hours") : "");

export function camEditor(app, s, c) {
  const { t } = app, x = s.cam;
  if (!x) return `<p class="muted">${esc(t("nv_loading"))}</p>`;
  const chip = (act, v, on, label) => `<button type="button" class="chip" data-act="${act}" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(label)}</button>`;
  const field = (label, body, note = "") => `<div class="field"><span class="label">${esc(label)}</span><div class="row">${body}</div>${note ? `<p class="muted small">${esc(note)}</p>` : ""}</div>`;
  const people = [...new Set([...x.people, ...(c.people || [])])], low = Math.max(50, x.need), sure = Math.max(c.match, low);
  const min = (n) => t(n === 1 ? "scm_min1" : "scm_min", { n });
  const faces = c.what === "known" || c.what === "unknown";
  return `${x.err ? `<p class="note" role="alert">${esc(x.err)}</p>` : ""}${field(t("scm_what"), CAM_WHAT.map((w) => chip("sc-cam-what", w, c.what === w, t(`scm_w_${w}`))).join(""), c.what === "unknown" && x.faces ? t("scm_unknown_d") : "")}
    ${faces && !x.faces ? `<p class="note" role="alert">${esc(t("scm_nofaces"))}</p>` : ""}
    ${c.what === "known" ? field(t("scm_who"), chip("sc-cam-who", "", c.people === null, t("nm_people_all")) + people.map((p) => chip("sc-cam-who", p, c.people?.includes(p), p)).join(""), people.length ? "" : t("scm_nobody")) + field(t("scm_match", { n: sure }), `<input type="range" id="sc-cam-match" data-act="sc-cam-match" min="${low}" max="99" step="1" value="${sure}" aria-label="${esc(t("scm_match", { n: sure }))}" style="flex:1;max-width:420px">`, t("scm_match_d")) : ""}
    ${field(t("scm_where"), chip("sc-cam-cam", "", c.cameras === null, t("nv_allcams")) + x.cameras.map((k) => chip("sc-cam-cam", k.id, c.cameras?.includes(k.id), k.name)).join(""))}
    ${x.cameras.filter((k) => (c.cameras === null || c.cameras.includes(k.id)) && (Object.keys(k.zones || {}).length || c.zones?.[k.id]?.length)).map((k) => { const on = c.zones?.[k.id] || [], z = (id, label) => `<button type="button" class="chip" data-act="sc-cam-zone" data-cam="${esc(k.id)}" data-v="${esc(id)}" aria-pressed="${id ? on.includes(id) : !on.length}">${esc(label)}</button>`; return field(t("scm_zone", { n: k.name }), z("", t("nm_whole")) + [...new Set([...Object.keys(k.zones || {}), ...on])].map((id) => z(id, k.zones?.[id] || t("scm_zone_gone"))).join(""), on.some((id) => !k.zones?.[id]) ? t("scm_zone_gone_d") : ""); }).join("")}
    ${field(t("scm_when"), ["any", "dark", "hours"].map((w) => chip("sc-cam-when", w, c.when === w, t(`scm_when_${w}`))).join("") + (c.when === "hours" ? `<input id="sc-cam-from" class="input" type="time" dir="ltr" style="max-width:130px" value="${esc(c.from)}" aria-label="${esc(t("mn_from"))}"><span>${esc(t("scm_to"))}</span><input id="sc-cam-to" class="input" type="time" dir="ltr" style="max-width:130px" value="${esc(c.to)}" aria-label="${esc(t("mn_to"))}">` : ""))}
    <div class="row" style="align-items:flex-start;gap:16px"><label class="field"><span class="label">${esc(t("scm_back"))}</span><select id="sc-cam-back" class="input">${BACK.map((n) => `<option value="${n}" ${c.back === n ? "selected" : ""}>${esc(n ? min(n) : t("scm_back_0"))}</option>`).join("")}</select></label>
    <label class="field"><span class="label">${esc(t("scm_pause"))}</span><select id="sc-cam-pause" class="input">${PAUSES.map((n) => `<option value="${n}" ${c.pause === n ? "selected" : ""}>${esc(n ? min(n) : t("mn_cool_0"))}</option>`).join("")}</select></label></div>
    <p class="muted small">${esc(t("scm_back_d"))}</p>
    <div class="sc-summary"><b>${esc(t("scm_try"))}</b><p class="muted small">${esc(t("scm_try_d"))}</p><button type="button" class="btn" data-act="sc-cam-try" ${s.trying ? "disabled" : ""}>${esc(t("scm_try_b"))}</button><div role="status">${triedHTML(app, s)}</div></div>
    <p class="muted small">${esc(t("scm_safe"))}</p>`;
}
function triedHTML(app, s) {
  const r = s.tried, { t } = app; if (!r) return "";
  if (r.err) return `<p class="note">${esc(r.err)}</p>`;
  const at = (x) => new Intl.DateTimeFormat(locale(app.lang), { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(x * 1000));
  return `<p><b>${esc(t(r.count === 1 ? "scm_hit1" : r.count ? "scm_hits" : "scm_hit0", { n: r.count }))}</b></p>${r.hits.length ? `<ul class="small">${r.hits.slice(0, 12).map((h) => `<li>${esc(at(h.start))}, ${esc(nameOfCam(app, s, h.camera))}${h.name ? `, ${esc(h.name)}${h.match ? ` <span dir="ltr">${h.match}%</span>` : ""}` : ""}</li>`).join("")}</ul>` : ""}${r.more ? `<p class="muted small">${esc(t("scm_more"))}</p>` : ""}`;
}
/** Times and lists that are typed or chosen without a click of their own. */
export function camSync(root, c) {
  const v = (id) => root.querySelector(`#sc-cam-${id}`)?.value;
  c.from = v("from") || c.from; c.to = v("to") || c.to;
  if (v("match") !== undefined) c.match = Number(v("match")); if (v("back") !== undefined) c.back = Number(v("back")); if (v("pause") !== undefined) c.pause = Number(v("pause"));
}
export async function camAct(app, s, act, el) {
  const c = s.draft.camera, v = el.dataset.v, flip = (list) => { const a = list || []; return a.includes(v) ? a.filter((x) => x !== v) : [...a, v]; };
  if (act !== "sc-cam-try") s.tried = null;
  if (act === "sc-cam-what") c.what = v;
  else if (act === "sc-cam-who") c.people = v ? flip(c.people) : c.people === null ? [] : null;
  else if (act === "sc-cam-cam") c.cameras = v ? flip(c.cameras) : c.cameras === null ? [] : null;
  else if (act === "sc-cam-zone") { const k = el.dataset.cam, all = { ...(c.zones || {}) }; all[k] = v ? flip(all[k]) : []; if (!all[k].length) delete all[k]; c.zones = Object.keys(all).length ? all : null; }
  else if (act === "sc-cam-when") c.when = v;
  else if (act === "sc-cam-try") {
    s.trying = true; app.render();
    try { s.tried = await app.callWS({ type: "infinitix/nvr/scene_test", camera: c }); } catch (e) { s.tried = { err: e?.message || String(e) }; }
    s.trying = false;
  }
  return app.render();
}
