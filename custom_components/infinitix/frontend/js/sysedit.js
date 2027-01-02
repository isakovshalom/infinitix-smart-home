// Every person's own arrangement of the system pages (lighting, shading, climate, energy, security, ...): order, size, name and hidden cards,
// with or without headings of the spaces, and the cameras on the security page.  It changes nothing for others and nothing on other pages.
import { esc } from "./util.js";
import { savePrefs } from "./prefs.js";
import { camsHere } from "./nvrmini.js";
import { arrange, merged, moved } from "./systems_logic.js";

const SIZES = ["m", "l", "s"];
export const sysPref = (app, id) => ({ order: [], hidden: [], size: {}, names: {}, flat: false, ...(app._prefs?.sys?.[id] || {}) });
export const secCams = (app) => ({ on: true, news: true, end: false, ids: [], ...(app._prefs?.sys?.security?.cams || {}) });
export const mayEdit = (app) => !!app.can?.("layout") && !app._wiz;
/** The page that is being edited: "all" or a system; only while it is on the screen. */
export const editing = (app, id) => mayEdit(app) && app._sysEdit === id;

export const editButton = (app, id) => (mayEdit(app) && !editing(app, id) ? `<button class="btn" data-act="ed-sys" data-do="open" data-sys="${esc(id)}">${esc(app.t("es_edit"))}</button>` : "");
export function editPanel(app, id) {
  if (!editing(app, id)) return ""; const { t } = app, p = sysPref(app, id), c = secCams(app), cams = id === "security" ? camsHere(app) : [];
  const box = (what, on, text) => `<label class="chip"><input type="checkbox" data-act="ed-sys" data-do="${what}" data-sys="${esc(id)}" ${on ? "checked" : ""}> ${esc(text)}</label>`;
  return `<div class="ed-banner" role="status"><span>${esc(t(id === "all" ? "es_on_all" : "es_on"))}</span>${id === "all" ? "" : box("flat", !p.flat, t("es_rooms"))}<button class="btn primary" data-act="ed-sys" data-do="close">${esc(t("ed_done"))}</button><button class="btn" data-act="ed-sys" data-do="reset" data-sys="${esc(id)}">${esc(t("ed_reset"))}</button></div>${cams.length ? `<div class="panel nv"><div class="row"><b>${esc(t("nv_title_short"))}</b>${box("cams", c.on, t("es_cams"))}${c.on ? box("end", c.end, t("es_end")) + box("news", c.news, t("nm_recent")) : ""}</div>${c.on ? `<div class="row" role="group" aria-label="${esc(t("nm_which"))}">${cams.map((x) => `<button class="chip" data-act="ed-sys" data-do="cam" data-sys="security" data-id="${esc(x.id)}" aria-pressed="${!c.ids.length || c.ids.includes(x.id)}">${esc(x.name)}</button>`).join("")}</div>` : ""}</div>` : ""}`;
}
/** The tools of one card or tile, and the frame that can be dragged. */
export function editWrap(app, sys, id, name, { hid, size, tile }) {
  const { t } = app, rtl = app.dir === "rtl", b = (what, label, tip) => `<button class="ed-b" data-act="ed-sys" data-do="${what}" data-sys="${esc(sys)}" data-id="${esc(id)}" aria-label="${esc(`${tip}: ${name}`)}" title="${esc(tip)}">${label}</button>`;
  return (html) => `<div class="ed-card ${size === "l" ? "size-l" : ""} ${hid ? "dimmed" : ""}" draggable="true" data-sdrag="${esc(id)}" data-sys="${esc(sys)}"><div class="ed-tools" role="group" aria-label="${esc(name)}">${b("prev", rtl ? "→" : "←", t("ed_earlier"))}${b("next", rtl ? "←" : "→", t("ed_later"))}${b("hide", hid ? "👁" : "🚫", t(hid ? "ed_show" : "ed_hide"))}${tile ? "" : b("size", "⤢", t("ed_size")) + b("name", "Aa", t("ed_rename"))}</div><div class="ed-in" inert>${html}</div></div>`;
}

export const nameOfCard = (app, e) => e.pref.name || app._hass.states[e.eid]?.attributes?.friendly_name || e.eid;
/** The cards of one system in this person's order; while editing also the hidden ones, each with its tools. */
export function arranged(app, id, items) {
  const edit = editing(app, id), list = arrange(items, sysPref(app, id), edit);
  return edit ? list.map((e) => ({ ...e, wrap: editWrap(app, id, e.eid, nameOfCard(app, e), { hid: e.hid, size: e.pref.size }) })) : list;
}
const change = (app, id, f) => savePrefs(app, (n) => { n.sys ||= {}; f(n.sys[id] = { ...sysPref(app, id), ...(n.sys[id] || {}) }); });
/** What stands in the same group on the screen, in order: a card moves among its neighbours. */
const group = (app, el) => [...(el.closest("[data-sdrag]")?.parentElement.querySelectorAll(":scope > [data-sdrag]") || [])].map((x) => x.dataset.sdrag);
const everything = (app) => [...app._app.querySelectorAll("[data-sdrag]")].map((x) => x.dataset.sdrag);

export async function sysEditAct(app, el) {
  const { do: what, sys, id } = el.dataset, { t } = app;
  if (what === "open") { app._sysEdit = sys; return app.render(); }
  if (what === "close") { app._sysEdit = ""; return app.render(); }
  if (what === "reset") return (await app._confirm(t("es_reset_q"))).ok ? savePrefs(app, (n) => { if (n.sys) delete n.sys[sys]; }) : undefined;
  if (what === "flat") return change(app, sys, (p) => { p.flat = !el.checked; });
  if (["cams", "news", "end"].includes(what)) return change(app, "security", (p) => { p.cams = { ...secCams(app), [what === "cams" ? "on" : what]: el.checked }; });
  if (what === "cam") {
    const all = camsHere(app).map((c) => c.id), now = secCams(app).ids.filter((x) => all.includes(x)), set = now.length ? now : all, next = set.includes(id) ? set.filter((x) => x !== id) : all.filter((x) => x === id || set.includes(x));
    return next.length ? change(app, "security", (p) => { p.cams = { ...secCams(app), ids: next.length === all.length ? [] : next }; }) : app.toast(t("es_onecam"));
  }
  if (what === "prev" || what === "next") { const g = group(app, el), other = g[g.indexOf(id) + (what === "prev" ? -1 : 1)]; if (!other) return undefined; const all = everything(app); return change(app, sys, (p) => { p.order = merged(p.order, moved(all, id, other)); }); }
  if (what === "hide") return change(app, sys, (p) => { p.hidden = p.hidden.includes(id) ? p.hidden.filter((x) => x !== id) : [...p.hidden, id]; });
  if (what === "size") return change(app, sys, (p) => { const now = el.closest("[data-sdrag]").querySelector(".ix-card")?.className.match(/size-([sml])/)?.[1] || "m"; p.size = { ...p.size, [id]: SIZES[(SIZES.indexOf(now) + 1) % 3] }; });
  if (what === "name") return app.openModal({ title: t("ed_rename"), body: `<div class="field"><input class="input" data-mf="name" maxlength="40" value="${esc(sysPref(app, sys).names[id] || el.closest("[data-sdrag]").querySelector(".ed-tools").getAttribute("aria-label"))}"></div><p class="muted small">${esc(t("es_name_d"))}</p>`,
    actions: [{ id: "cancel", label: t("cancel") }, { id: "reset", label: t("ed_orig") }, { id: "save", label: t("save"), cls: "primary" }],
    onAction: async (a, f) => { if (a === "cancel") return true; const nm = (f.name || "").trim(); await change(app, sys, (p) => { p.names = { ...p.names }; if (a === "reset" || !nm) delete p.names[id]; else p.names[id] = nm; }); return true; } });
  return undefined;
}
/** Dragging one card onto another (mouse); the arrows are there for touch and keyboard. */
export function bindSysDrag(app) {
  let from = null; const at = (e) => e.target.closest?.("[data-sdrag]"), clear = () => app._app.querySelectorAll(".ed-card.drop-on").forEach((x) => x.classList.remove("drop-on"));
  app._app.addEventListener("dragstart", (e) => { const x = at(e); if (!x) return; from = x; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", x.dataset.sdrag); x.classList.add("dragging"); });
  app._app.addEventListener("dragend", (e) => { from = null; at(e)?.classList.remove("dragging"); clear(); });
  app._app.addEventListener("dragover", (e) => { const x = at(e); if (from && x && x !== from && x.parentElement === from.parentElement) { e.preventDefault(); clear(); x.classList.add("drop-on"); } });
  app._app.addEventListener("drop", (e) => { const x = at(e); if (!from || !x || x === from || x.parentElement !== from.parentElement) return; e.preventDefault(); const all = everything(app), id = from.dataset.sdrag, to = x.dataset.sdrag; from = null; change(app, x.dataset.sys, (p) => { p.order = merged(p.order, moved(all, id, to)); }); });
}
