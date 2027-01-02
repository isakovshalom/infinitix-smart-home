// "My notifications": every signed-in person manages the phones THEY registered with the Home
// Assistant app and picks which alerts reach them (alarm, camera, smoke, leak, door, shopping).
// An administrator also sees everyone else and can set their choices (e.g. a child's phone).
// Also the shortcut to the shopping list, which no longer depends on a dashboard card.

import { L, defaultEid } from "./lists.js";
import { esc } from "./util.js";
import { camChoice, camMode } from "./nvrlogic.js";

const CATS = ["alarm", "camera", "smoke", "leak", "door", "shopping", "energy", "car"];
const fresh = () => ({ data: null, loading: false, error: null, result: {}, busy: null });
const st = (app) => (app._mn ||= fresh());

/** The shopping list: a todo entity chosen as "shopping" card, else todo.shopping_list. */
export function shoppingEid(app) {
  const managed = L(app).data?.managed;
  if (managed) return defaultEid(app) && app._hass.states[defaultEid(app)] ? defaultEid(app) : null; // chosen in Settings → Shopping lists
  const ents = app._cfg?.entities || {};
  for (const [eid, p] of Object.entries(ents)) if (eid.startsWith("todo.") && p.card === "shopping" && !p.hidden && app._hass.states[eid]) return eid;
  return app._hass.states["todo.shopping_list"] ? "todo.shopping_list" : null;
}

/** Top-bar buttons shown to every user on the dashboard. */
export function personalButtons(app) {
  const { t } = app, eid = shoppingEid(app);
  return `${eid ? `<button class="iconbtn" data-act="mn-shop" aria-label="${esc(t("mn_shop"))}" title="${esc(t("mn_shop"))}">🛒</button>` : ""}<button class="iconbtn" data-act="mn-open" aria-label="${esc(t("mn_title"))}" title="${esc(t("mn_title"))}">🔔</button>`;
}

async function load(app) {
  const s = st(app);
  s.loading = true;
  try { s.data = await app.callWS({ type: "infinitix/user_notify/get" }); s.error = null; }
  catch (err) { s.error = err?.message || String(err); }
  s.loading = false;
  if (app._view.name === "mynotify") app.render();
}

const KINDS = ["unknown", "known", "car", "pet", "off", "norec", "disk"];
/** Under "Cameras": what to tell about, from which cameras, with or without a picture. */
function camerasBlock(app, row) {
  const { t } = app, uid = esc(row.user_id), n = row.nvr, a = (f, v = "") => `data-act="mn-nvr" data-uid="${uid}" data-field="${f}" data-v="${esc(v)}"`;
  if (!row.nvr_cameras.length) return `<p class="note" style="margin-inline-start:34px">${esc(t("nm_nocams"))}</p>`;
  return `<div class="mn-rule" style="margin-inline-start:34px;margin-block-end:10px;display:grid;gap:6px"><b>${esc(t("nm_kinds"))}</b>
    ${KINDS.filter((k) => k !== "disk" || row.admin).map((k) => `<label class="row" style="min-height:44px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" class="chk" ${a("kind", k)} ${n.kinds.includes(k) ? "checked" : ""}><span>${esc(t(`nm_k_${k}`))}<br><span class="muted small">${esc(t(k === "unknown" && !row.nvr_faces ? "nm_k_noface" : `nm_k_${k}_d`))}</span></span></label>${k === "known" && n.kinds.includes(k) && row.nvr_people?.length ? `<div class="row" role="group" aria-label="${esc(t("nm_people"))}" style="flex-wrap:wrap;gap:6px;margin-inline-start:34px"><label class="chip"><input type="checkbox" ${a("everybody")} ${n.people ? "" : "checked"}> ${esc(t("nm_people_all"))}</label>${n.people ? row.nvr_people.map((p) => `<label class="chip"><input type="checkbox" ${a("person", p)} ${n.people.includes(p) ? "checked" : ""}> ${esc(p)}</label>`).join("") : ""}</div>` : ""}`).join("")}
    <p class="muted small">${esc(t("nm_nomotion"))}</p><b>${esc(t("nm_each"))}</b><p class="muted small">${esc(t("nm_each_d"))}</p>
    <div class="nm-cams">${row.nvr_cameras.map((c) => oneCamera(app, row, c, a)).join("")}</div>
    <label class="row" style="min-height:44px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" class="chk" ${a("picture")} ${n.picture ? "checked" : ""}><span>${esc(t("nm_pic"))}<br><span class="muted small">${esc(t("nm_pic_d"))}</span></span></label></div>`;
}

const ONE = KINDS.filter((k) => k !== "disk");
/** One camera: like the general choice, a choice of its own, or nothing; and from which part of the picture. */
function oneCamera(app, row, c, a) {
  const { t } = app, n = row.nvr, mode = camMode(n, c.id), own = n.each?.[c.id], open = st(app).cam === `${row.user_id}:${c.id}`, zones = Object.entries(c.zones || {}), mine = (own?.zones || []).filter((z) => c.zones?.[z]);
  const b = (f, v, on, label) => `<button type="button" class="chip" ${a(f, v)} data-cam="${esc(c.id)}" aria-pressed="${!!on}">${esc(label)}</button>`, kinds = (mode === "own" ? own.kinds : n.kinds.filter((k) => k !== "disk")).map((k) => t(`nm_k_${k}`)).join(", ") || t("nm_nothing");
  const sum = mode === "no" ? t("nm_m_no") : `${mode === "all" ? `${t("nm_m_all")}: ` : ""}${kinds}${mine.length ? `. ${t("nm_only", { n: mine.map((z) => c.zones[z]).join(", ") })}` : ""}`;
  return `<div class="nm-cam"><button type="button" class="nm-head" ${a("open")} data-cam="${esc(c.id)}" aria-expanded="${open}"><span><b>${esc(c.name)}</b><small>${esc(sum)}</small></span><span>${esc(t(open ? "close" : "nm_change"))}</span></button>${open ? `<div class="nm-body"><div class="row" role="group" aria-label="${esc(c.name)}">${["all", "own", "no"].map((m) => b("mode", m, mode === m, t(`nm_m_${m}`))).join("")}</div>
    ${mode === "own" ? `<b>${esc(t("nm_kinds"))}</b><div class="row">${ONE.map((k) => b("ckind", k, own.kinds.includes(k), t(`nm_k_${k}`))).join("")}</div>` : ""}
    ${mode !== "no" ? `<b>${esc(t("nm_where"))}</b><div class="row">${b("zone", "", !mine.length, t("nm_whole"))}${zones.map(([z, name]) => b("zone", z, mine.includes(z), name)).join("")}</div><p class="muted small">${esc(t(zones.length ? "nm_zone_d" : "nm_nozones"))}</p>` : ""}</div>` : ""}</div>`;
}

const COOL = [0, 1, 5, 15, 30, 60, 180];
const MODES = ["always", "schedule", "armed", "away"];

/** Under a ticked alert type: when to send it (always / hours / only while armed / only when nobody is home) and a pause between alerts. */
function rulesBlock(app, row, c) {
  const { t } = app, uid = row.user_id, r = row.rules?.[c] || { mode: "always", from: "22:00", to: "07:00", days: [0, 1, 2, 3, 4, 5, 6], cooldown: 0 };
  const attrs = (field) => `data-act="mn-rule" data-uid="${esc(uid)}" data-cat="${c}" data-field="${field}"`;
  const schedule = r.mode === "schedule" ? `<div class="row" style="flex-wrap:wrap;gap:8px"><label>${esc(t("mn_from"))} <input type="time" ${attrs("from")} value="${esc(r.from)}"></label><label>${esc(t("mn_to"))} <input type="time" ${attrs("to")} value="${esc(r.to)}"></label></div>
      <div class="row" style="flex-wrap:wrap;gap:4px" role="group" aria-label="${esc(t("mn_days"))}">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<label class="chip"><input type="checkbox" ${attrs("day")} data-day="${d}" ${r.days.includes(d) ? "checked" : ""}> ${esc(t(`mn_day${d}`))}</label>`).join("")}</div>` : "";
  return `<div class="mn-rule" style="margin-inline-start:34px;margin-block-end:10px;display:grid;gap:6px">
    <label>${esc(t("mn_when"))} <select ${attrs("mode")}>${MODES.map((m) => `<option value="${m}" ${r.mode === m ? "selected" : ""}>${esc(t(`mn_mode_${m}`))}</option>`).join("")}</select></label>${schedule}
    <label>${esc(t(c === "nvr" ? "nm_cool" : "mn_cool"))} <select ${attrs("cooldown")}>${COOL.map((m) => `<option value="${m}" ${r.cooldown === m ? "selected" : ""}>${esc(m === 0 ? t("mn_cool_0") : t("mn_cool_n", { n: m }))}</option>`).join("")}</select></label></div>`;
}

function person(app, row, mine) {
  const { t } = app, s = st(app), uid = row.user_id, res = s.result[uid];
  const msg = res ? `<p class="${Object.values(res).every((v) => v === "ok") ? "muted" : "note"}" role="status">${esc(Object.values(res).every((v) => v === "ok") ? t("mn_test_ok", { n: Object.keys(res).length }) : t("mn_test_fail"))}${Object.entries(res).filter(([, v]) => v !== "ok").map(([k, v]) => `<br><span dir="ltr">${esc(k)}: ${esc(v)}</span>`).join("")}</p>` : "";
  return `<div class="panel" data-uid="${esc(uid)}"><h2 style="margin-block-start:0">${esc(mine ? t("mn_mine") : row.name)}</h2>
    <h3>${esc(t("mn_phones"))}</h3>
    ${row.phones.length ? `<ul class="plain">${row.phones.map((p) => `<li>📱 ${esc(p.name)} <span class="muted small" dir="ltr">${esc(p.service)}</span></li>`).join("")}</ul>` : `<p class="note">${esc(mine ? t("mn_no_phone") : t("mn_no_phone_other"))}</p>`}
    <h3>${esc(t("mn_cats"))}</h3>
    ${CATS.flatMap((c) => (c === "camera" && row.nvr ? ["nvr", c] : [c])).map((c) => `<label class="row" style="min-height:44px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" class="chk" data-act="mn-cat" data-uid="${esc(uid)}" data-cat="${c}" ${row.categories[c] ? "checked" : ""} ${s.busy === uid ? "disabled" : ""}>
      <span><b>${esc(t(`pu_cat_${c === "shopping" ? "shopping" : c}`))}</b><br><span class="muted small">${esc(t(`pu_cat_${c}_d`))}</span></span></label>${row.categories[c] && c !== "smoke" && c !== "leak" ? `${c === "nvr" ? camerasBlock(app, row) : ""}${rulesBlock(app, row, c)}` : ""}`).join("")}
    <p class="muted small">${esc(t("mn_urgent"))}</p>
    <div class="row"><button class="btn" data-act="mn-test" data-uid="${esc(uid)}" ${row.phones.length && s.busy !== uid ? "" : "disabled"}>${esc(t("mn_test"))}</button></div>${msg}</div>`;
}

/** Administrator view: for each alert type, who receives it (everyone with a registered phone). */
function byCategory(app, d) {
  const { t } = app, s = st(app), people = [d.me, ...d.users];
  return `<h2>${esc(t("mn_by_cat"))}</h2><p class="muted small">${esc(t("mn_by_cat_d"))}</p>
    ${CATS.map((c) => `<div class="panel"><h3 style="margin-block-start:0">${esc(t(`pu_cat_${c}`))}</h3><p class="muted small">${esc(t(`pu_cat_${c}_d`))}</p>
      ${people.map((u) => `<label class="row" style="min-height:44px"><input type="checkbox" class="chk" data-act="mn-cat" data-uid="${esc(u.user_id)}" data-cat="${c}" ${u.categories[c] ? "checked" : ""} ${s.busy === u.user_id ? "disabled" : ""}>
        <span>${esc(u.user_id === d.me.user_id ? t("mn_me_name", { n: u.name }) : u.name)}</span>
        <span class="${u.phones.length ? "muted" : "note"} small">${esc(u.phones.length ? t("mn_n_phones", { n: u.phones.length }) : t("mn_no_phone_short"))}</span></label>`).join("")}</div>`).join("")}`;
}

export function renderMyNotify(app) {
  const { t } = app, s = st(app);
  if (!s.data && !s.loading && !s.error) load(app);
  const d = s.data;
  return `<div class="page"><div class="row spread"><h1>${esc(t("mn_title"))}</h1><button class="btn" data-act="mn-back">${esc(t("back"))}</button></div>
    <p class="muted">${esc(t("mn_note"))}</p>
    ${s.error ? `<p class="note" role="alert">${esc(s.error)}</p>` : ""}
    ${d ? person(app, d.me, true) : `<p class="muted">…</p>`}
    ${d && app._isAdmin && d.users.length ? byCategory(app, d) : ""}
    ${d && d.users.length ? `<h2>${esc(t("mn_others"))}</h2><p class="muted small">${esc(t("mn_others_d"))}</p>${d.users.map((u) => person(app, u, false)).join("")}` : ""}
    <p class="muted small">${esc(t("mn_limit"))}</p></div>`;
}

export async function myNotifyAct(app, act, el) {
  const s = st(app);
  if (act === "mn-open") { s.data = null; s.error = null; s.result = {}; return app._go({ name: "mynotify" }); }
  if (act === "mn-back") return app._go({ name: "home" });
  if (act === "mn-shop") { const eid = shoppingEid(app); if (!eid) return; const { openShopping } = await import("./shopping.js"); return openShopping(app, eid); }
  const uid = el.dataset.uid, d = s.data;
  const row = d && (d.me.user_id === uid ? d.me : d.users.find((u) => u.user_id === uid));
  if (!row) return;
  if (act === "mn-cat") {
    const prev = row.categories[el.dataset.cat];
    row.categories[el.dataset.cat] = el.checked; s.busy = uid; app.render();
    try {
      const r = await app.callWS({ type: "infinitix/user_notify/set", ...(uid === d.me.user_id ? {} : { user_id: uid }), categories: { [el.dataset.cat]: el.checked } });
      row.categories = r.categories; s.error = null;
    } catch (err) { row.categories[el.dataset.cat] = prev; s.error = err?.message || String(err); }
    s.busy = null; return app.render();
  }
  if (act === "mn-nvr") {
    const f = el.dataset.field, v = el.dataset.v, cam = el.dataset.cam; let n = { ...row.nvr };
    if (f === "open") { const key = `${uid}:${cam}`; s.cam = s.cam === key ? "" : key; return app.render(); }
    const flip = (list) => (el.checked ? [...new Set([...list, v])] : list.filter((x) => x !== v));
    if (f === "kind") n.kinds = flip(n.kinds); else if (f === "picture") n.picture = el.checked; else if (f === "everybody") n.people = el.checked ? null : [...row.nvr_people]; else if (f === "person") n.people = flip(n.people); else {
      const own = n.each?.[cam] || {}, turn = (list) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]), basic = n.kinds.filter((k) => k !== "disk");
      n = camChoice(n, row.nvr_cameras.map((c) => c.id), cam, f === "zone" ? { zones: v ? turn((own.zones || []).filter((z) => row.nvr_cameras.find((c) => c.id === cam)?.zones[z])) : [] } : f === "ckind" ? { kinds: turn(own.kinds || []) } : { kinds: v === "all" ? null : v === "no" ? [] : own.kinds?.length ? own.kinds : basic.length ? basic : ["unknown"] });
    }
    const prev = row.nvr; row.nvr = n; app.render();
    try { row.nvr = (await app.callWS({ type: "infinitix/user_notify/set", ...(uid === d.me.user_id ? {} : { user_id: uid }), nvr: n })).nvr; s.error = null; } catch (err) { row.nvr = prev; s.error = err?.message || String(err); }
    return app.render();
  }
  if (act === "mn-rule") {
    const cat = el.dataset.cat, cur = { ...(row.rules?.[cat] || { mode: "always", from: "22:00", to: "07:00", days: [0, 1, 2, 3, 4, 5, 6], cooldown: 0 }) }, f = el.dataset.field;
    if (f === "day") { const d = Number(el.dataset.day), set = new Set(cur.days); el.checked ? set.add(d) : set.delete(d); if (!set.size) { app.toast(app.t("mn_days_min"), true); return app.render(); } cur.days = [...set].sort(); }
    else cur[f] = f === "cooldown" ? Number(el.value) : el.value;
    if (f === "from" || f === "to") { if (!el.value) return app.render(); }
    const prev = row.rules?.[cat]; row.rules = { ...(row.rules || {}), [cat]: cur }; s.busy = uid; app.render();
    try {
      const r = await app.callWS({ type: "infinitix/user_notify/set", ...(uid === d.me.user_id ? {} : { user_id: uid }), rules: { [cat]: cur } });
      row.rules = r.rules; s.error = null;
    } catch (err) { row.rules = { ...(row.rules || {}), [cat]: prev }; s.error = err?.message || String(err); }
    s.busy = null; return app.render();
  }
  if (act === "mn-test") {
    s.busy = uid; s.result[uid] = null; app.render();
    try { s.result[uid] = (await app.callWS({ type: "infinitix/user_notify/test", ...(uid === d.me.user_id ? {} : { user_id: uid }) })).results; }
    catch (err) { s.result[uid] = { error: err?.message || String(err) }; }
    s.busy = null; return app.render();
  }
}

/** Two big shortcuts in the body of the home page, so they are found whatever the layout or top bar does. */
export function personalCardsHTML(app, shop = true) {
  const { t } = app, eid = shop ? shoppingEid(app) : null;
  return `<div class="grid" style="margin-block:8px">
    ${eid ? `<button class="btn" data-act="mn-shop" style="min-height:64px;justify-content:flex-start;gap:12px"><span aria-hidden="true">🛒</span><span><b>${esc(t("mn_shop"))}</b><br><span class="muted small">${esc(t("mn_shop_short"))}</span></span></button>` : ""}
    <button class="btn" data-act="mn-open" style="min-height:64px;justify-content:flex-start;gap:12px"><span aria-hidden="true">🔔</span><span><b>${esc(t("mn_title"))}</b><br><span class="muted small">${esc(t("mn_title_short"))}</span></span></button></div>`;
}
