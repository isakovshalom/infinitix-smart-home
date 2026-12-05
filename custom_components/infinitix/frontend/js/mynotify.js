// "My notifications": every signed-in person manages the phones THEY registered with the Home
// Assistant app and picks which alerts reach them (alarm, camera, smoke, leak, door, shopping).
// An administrator also sees everyone else and can set their choices (e.g. a child's phone).
// Also the shortcut to the shopping list, which no longer depends on a dashboard card.

import { esc } from "./util.js";

const CATS = ["alarm", "camera", "smoke", "leak", "door", "shopping"];
const fresh = () => ({ data: null, loading: false, error: null, result: {}, busy: null });
const st = (app) => (app._mn ||= fresh());

/** The shopping list: a todo entity chosen as "shopping" card, else todo.shopping_list. */
export function shoppingEid(app) {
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

function person(app, row, mine) {
  const { t } = app, s = st(app), uid = row.user_id, res = s.result[uid];
  const msg = res ? `<p class="${Object.values(res).every((v) => v === "ok") ? "muted" : "note"}" role="status">${esc(Object.values(res).every((v) => v === "ok") ? t("mn_test_ok", { n: Object.keys(res).length }) : t("mn_test_fail"))}${Object.entries(res).filter(([, v]) => v !== "ok").map(([k, v]) => `<br><span dir="ltr">${esc(k)}: ${esc(v)}</span>`).join("")}</p>` : "";
  return `<div class="panel" data-uid="${esc(uid)}"><h2 style="margin-block-start:0">${esc(mine ? t("mn_mine") : row.name)}</h2>
    <h3>${esc(t("mn_phones"))}</h3>
    ${row.phones.length ? `<ul class="plain">${row.phones.map((p) => `<li>📱 ${esc(p.name)} <span class="muted small" dir="ltr">${esc(p.service)}</span></li>`).join("")}</ul>` : `<p class="note">${esc(mine ? t("mn_no_phone") : t("mn_no_phone_other"))}</p>`}
    <h3>${esc(t("mn_cats"))}</h3>
    ${CATS.map((c) => `<label class="row" style="min-height:44px;align-items:flex-start"><input type="checkbox" class="chk" data-act="mn-cat" data-uid="${esc(uid)}" data-cat="${c}" ${row.categories[c] ? "checked" : ""} ${s.busy === uid ? "disabled" : ""}>
      <span><b>${esc(t(`pu_cat_${c === "shopping" ? "shopping" : c}`))}</b><br><span class="muted small">${esc(t(`pu_cat_${c}_d`))}</span></span></label>`).join("")}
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
  const d = s.data, eid = shoppingEid(app);
  return `<div class="page"><div class="row spread"><h1>${esc(t("mn_title"))}</h1><button class="btn" data-act="mn-back">${esc(t("back"))}</button></div>
    <p class="muted">${esc(t("mn_note"))}</p>
    ${eid ? `<div class="panel"><div class="row spread"><span><b>${esc(t("mn_shop"))}</b><br><span class="muted small">${esc(t("mn_shop_d"))}</span></span><button class="btn primary" data-act="mn-shop">${esc(t("mn_shop_open"))}</button></div></div>` : `<div class="panel"><p class="muted">${esc(t("mn_no_list"))}</p></div>`}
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
  if (act === "mn-test") {
    s.busy = uid; s.result[uid] = null; app.render();
    try { s.result[uid] = (await app.callWS({ type: "infinitix/user_notify/test", ...(uid === d.me.user_id ? {} : { user_id: uid }) })).results; }
    catch (err) { s.result[uid] = { error: err?.message || String(err) }; }
    s.busy = null; return app.render();
  }
}

/** Two big shortcuts in the body of the home page, so they are found whatever the layout or top bar does. */
export function personalCardsHTML(app) {
  const { t } = app, eid = shoppingEid(app);
  return `<div class="grid" style="margin-block:8px">
    ${eid ? `<button class="btn" data-act="mn-shop" style="min-height:64px;justify-content:flex-start;gap:12px"><span aria-hidden="true">🛒</span><span><b>${esc(t("mn_shop"))}</b><br><span class="muted small">${esc(t("mn_shop_short"))}</span></span></button>` : ""}
    <button class="btn" data-act="mn-open" style="min-height:64px;justify-content:flex-start;gap:12px"><span aria-hidden="true">🔔</span><span><b>${esc(t("mn_title"))}</b><br><span class="muted small">${esc(t("mn_title_short"))}</span></span></button></div>`;
}
