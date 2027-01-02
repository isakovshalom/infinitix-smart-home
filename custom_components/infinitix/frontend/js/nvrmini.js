// INFINITIX CAMERA outside its own page: small pictures in Systems > Security and on the home screen.  They are pictures that are renewed
// every few seconds, not video, so the home screen stays light; a tap opens the live video.
import { esc } from "./util.js";
import { S, D, row, pictures } from "./nvr.js";
import { lightText, title } from "./nvrlogic.js";

const EVERY = 5000, NEWS = 60000;
const M = (app) => (app._nvm ||= { pics: new Map(), busy: new Set(), timer: 0, recent: null, at: 0 });
export const camsHere = (app) => (app._nvrOn && app._nvr?.enabled ? app._nvr.cameras : []);

const tile = (app, c) => `<button class="nv-cam nv-mini" data-act="nv-see" data-id="${esc(c.id)}" data-kind="${esc(c.light?.kind || "")}"><img alt="" data-nvpic="${esc(c.id)}" ${M(app).pics.has(c.id) ? `src="${M(app).pics.get(c.id)}"` : "hidden"}><span class="nv-tag">${esc(lightText(app.t, c.light))}</span><span class="nv-off" ${c.away ? "" : "hidden"}>${esc(app.t("nv_away"))}</span><span class="nv-cap"><b>${esc(c.name)}</b></span></button>`;
export const miniHTML = (app, cams, cls = "") => `<div class="nv nv-minis ${cls}">${cams.map((c) => tile(app, c)).join("")}</div>`;

/** The top of Systems > Security. */
export function securityCamsHTML(app) {
  const cams = camsHere(app), { t } = app, p = { news: true, ids: [], ...(app._prefs?.sys?.security?.cams || {}) }; if (!cams.length || p.on === false) return "";
  const own = cams.filter((c) => p.ids.includes(c.id)), mine = own.length ? own : cams, d = D(app), away = cams.filter((c) => c.away).length, go = (tab, first) => `<button class="btn ${first ? "primary" : ""}" data-act="nv-go" data-tab="${tab}">${esc(t(`nv_t_${tab}`))}</button>`, news = M(app).recent;
  return `<section class="panel nv nv-sec"><div class="row spread"><div><h2>${esc(t("nv_title_short"))}</h2><p class="muted small">${esc(!d.online ? t("nv_down") : away ? t("nm_some", { n: cams.length - away, off: away }) : t("nm_all", { n: cams.length }))}</p></div><div class="row">${go("live", true)}${d.rewind ? go("rec") + go("events") : ""}</div></div>
    ${miniHTML(app, mine.slice(0, 8), "four")}${d.rewind && p.news && news?.length ? `<h3>${esc(t("nm_recent"))}</h3><div class="nv-list" data-nvnews>${news.map((e) => row(app, e)).join("")}</div>` : ""}</section>`;
}
/** The camera card of the home screen, in the place this person chose; in edit mode with its settings. */
export function homeCamsHTML(app, place) {
  const cams = camsHere(app), p = app._prefs?.cams || { on: false, ids: [], shape: "grid", size: "m", pos: 0 }, { t } = app; if (!cams.length) return "";
  const edit = app._pedit && app.can?.("layout");
  if (p.pos !== place || (!p.on && !edit)) return "";
  const mine = p.ids.map((id) => cams.find((c) => c.id === id)).filter(Boolean), shown = (mine.length ? mine : cams.slice(0, 4)).slice(0, p.shape === "one" ? 1 : 4);
  const chip = (k, v, on, text, extra = "") => `<button class="chip" data-act="ed-cams" data-k="${k}" data-v="${esc(v)}" aria-pressed="${on}" ${extra}>${esc(text)}</button>`;
  const tools = edit ? `<div class="nm-edit"><label class="nv-set"><span><b>${esc(t("nm_on"))}</b><small class="muted">${esc(t("nm_mine"))}</small></span><input type="checkbox" class="chk" data-act="ed-cams" data-k="on" ${p.on ? "checked" : ""}></label>${p.on ? `
    <div class="row" role="group" aria-label="${esc(t("nm_shape"))}"><b>${esc(t("nm_shape"))}</b>${["one", "grid"].map((v) => chip("shape", v, p.shape === v, t(`nm_${v}`))).join("")}</div>
    <div class="row" role="group" aria-label="${esc(t("nm_size"))}"><b>${esc(t("nm_size"))}</b>${["s", "m", "l"].map((v) => chip("size", v, p.size === v, t(`nm_size_${v}`))).join("")}</div>
    <div class="row" role="group" aria-label="${esc(t("nm_place"))}"><b>${esc(t("nm_place"))}</b>${[0, 1, 2].map((v) => chip("pos", v, p.pos === v, t(`nm_pos_${v}`))).join("")}</div>
    <div class="row" role="group" aria-label="${esc(t("nm_which"))}"><b>${esc(t("nm_which"))}</b>${cams.map((c) => chip("id", c.id, shown.some((x) => x.id === c.id), c.name)).join("")}</div>` : ""}</div>` : "";
  return `<section class="panel nv nv-home size-${p.size} ${edit ? "edit" : ""}"><div class="row spread"><h2>${esc(t("nv_title_short"))}</h2>${D(app).online ? "" : `<span class="note">${esc(t("nv_down"))}</span>`}</div>${tools}${p.on ? miniHTML(app, shown, p.shape === "one" || shown.length === 1 ? "one" : p.size === "l" ? "four" : "") : ""}</section>`;
}
/** What a press in edit mode makes of the choice. */
export function changeCams(cams, now, k, v, checked) {
  const p = { ...now, ids: [...now.ids] }, known = cams.map((c) => c.id);
  if (k === "on") p.on = checked; else if (k === "pos") p.pos = Number(v); else if (k === "shape" || k === "size") p[k] = v;
  else if (k === "id") {
    let ids = p.ids.filter((id) => known.includes(id)); if (!ids.length) ids = known.slice(0, p.shape === "one" ? 1 : 4);
    if (p.shape === "one") ids = [v, ...ids.filter((x) => x !== v)].slice(0, 4);
    else if (ids.includes(v)) { if (ids.length === 1) return null; ids = ids.filter((x) => x !== v); } else if (ids.length >= 4) return null; else ids.push(v);
    p.ids = ids;
  }
  return p;
}

/** After every redraw: pictures, and the light around them, without drawing the page again. */
export function miniMount(app) {
  const m = M(app); clearInterval(m.timer); if (app._app.querySelector("[data-nvnews]")) pictures(app);
  if (document.hidden || !app._app.querySelector("[data-nvpic]")) return;
  const go = () => { if (document.hidden) return; app._app.querySelectorAll("[data-nvpic]").forEach((img) => renew(app, img.dataset.nvpic)); };
  go(); m.timer = setInterval(go, EVERY);
  if (app._app.querySelector(".nv-sec") && D(app).rewind && Date.now() - m.at > NEWS) { m.at = Date.now(); app.callWS({ type: "infinitix/nvr/events", limit: 4 }).then((r) => { m.recent = r.events; S(app).recent = r.events; app.render(); }).catch(() => {}); }
}
export const miniStop = (app) => clearInterval(M(app).timer);
async function renew(app, id) {
  const m = M(app); if (m.busy.has(id) || !D(app).online) return; m.busy.add(id);
  try {
    const r = await app._hass.fetchWithAuth(`/api/infinitix/nvr/now/${id}`);
    if (r.ok) { const old = m.pics.get(id), u = URL.createObjectURL(await r.blob()); m.pics.set(id, u); app._app.querySelectorAll(`[data-nvpic="${id}"]`).forEach((x) => { x.src = u; x.hidden = false; }); if (old) setTimeout(() => URL.revokeObjectURL(old), 1000); }
  } catch { /* the next round tries again */ }
  m.busy.delete(id);
}
export function miniPaint(app) {
  for (const c of camsHere(app)) app._app.querySelectorAll(`.nv-mini[data-id="${c.id}"]`).forEach((el) => { el.dataset.kind = c.light?.kind || ""; if (c.light) el.querySelector(".nv-tag").textContent = lightText(app.t, c.light); el.querySelector(".nv-off").hidden = !c.away; });
}
/** What an alert says in the bell. */
export const alertText = (t, a, name) => `${["off", "norec", "disk"].includes(a.kind) ? ({ off: t("nm_gone"), server: t("nv_down"), norec: t("nm_norec"), full: t("nm_full", { n: a.name }), lost: t("nm_lost") }[a.label] || t("nm_gone")) : a.kind === "unknown" ? t("nm_unknown") : title(t, a)}${name ? `, ${name}` : ""}`;
