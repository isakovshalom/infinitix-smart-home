// Smart shopping list on top of Home Assistant's own `todo` entities (todo.shopping_list or any
// to-do list).  Items are stored by Home Assistant, so voice assistants, the HA app and other
// integrations see the same list.  "Smart" here means: quick multi-item entry, grouping by
// supermarket section (a built-in keyword table, display only, nothing is stored about you),
// large tap targets for use in the shop, and one-tap clearing of completed items.
// Purchase-history suggestions are NOT implemented.

import { esc, locale } from "./util.js";
import { smartPanelsHTML, shoppingModeHTML, micButton } from "./shopsmart.js";

// Keywords per section (Hebrew / English / Russian).  Matching is "contains", case-insensitive.
const SECTIONS = [
  ["produce", ["עגבני", "מלפפון", "בצל", "תפוח", "בננ", "לימון", "גזר", "חסה", "פטרוז", "שום", "תפוז", "ירק", "פרי", "אבוקדו", "תפוח אדמה", "tomato", "cucumber", "onion", "apple", "banana", "lemon", "carrot", "lettuce", "potato", "fruit", "vegetable", "помидор", "огурц", "лук", "яблок", "банан", "лимон", "морков", "картоф", "овощ", "фрукт"]],
  ["dairy", ["חלב", "גבינ", "יוגורט", "שמנת", "קוטג", "חמאה", "ביצים", "ביצה", "milk", "cheese", "yogurt", "yoghurt", "cream", "butter", "egg", "молок", "сыр", "йогурт", "сметан", "масло", "яйц"]],
  ["meat", ["עוף", "בשר", "שניצל", "דג", "סלמון", "נקניק", "chicken", "beef", "meat", "fish", "salmon", "sausage", "курин", "мясо", "рыб", "колбас"]],
  ["bakery", ["לחם", "פיתה", "לחמני", "חלה", "עוגה", "bread", "pita", "bun", "challah", "cake", "хлеб", "булк", "пирог"]],
  ["pantry", ["אורז", "פסטה", "קמח", "סוכר", "שמן", "מלח", "שימורים", "קפה", "תה", "רוטב", "קורנפלקס", "דגנים", "rice", "pasta", "flour", "sugar", "oil", "salt", "coffee", "tea", "cereal", "рис", "макарон", "мука", "сахар", "масло", "соль", "кофе", "чай"]],
  ["drinks", ["מים", "מיץ", "קולה", "בירה", "יין", "סודה", "water", "juice", "cola", "beer", "wine", "soda", "вода", "сок", "пиво", "вино"]],
  ["frozen", ["קפוא", "גלידה", "frozen", "ice cream", "заморож", "мороженое"]],
  ["cleaning", ["סבון", "נייר טואלט", "מגבות", "אבקת כביסה", "מרכך", "שקיות", "ניקוי", "אקונומיקה", "soap", "toilet paper", "detergent", "bleach", "trash bag", "мыло", "туалетн", "порошок", "чистящ", "пакет"]],
  ["care", ["שמפו", "משחת שיניים", "דאודורנט", "טמפון", "חיתול", "shampoo", "toothpaste", "deodorant", "diaper", "шампунь", "зубная", "дезодорант", "подгузник"]],
];
export const sectionOf = (name) => {
  const n = String(name).toLowerCase();
  for (const [sec, words] of SECTIONS) if (words.some((w) => n.includes(w))) return sec;
  return "other";
};
export const ORDER = [...SECTIONS.map(([s]) => s), "other"];

/** "milk, bread\neggs" -> ["milk","bread","eggs"]  (unique, trimmed, bounded) */
export const splitItems = (text) => [...new Set(String(text).split(/[\n,;،]+/).map((x) => x.trim().slice(0, 100)).filter(Boolean))].slice(0, 50);

const fresh = (eid) => ({ eid, items: [], loaded: false, error: null, group: true, prices: {}, priceEdit: null, scan: null });
const keyOf = (name) => String(name).trim().toLowerCase().replace(/\s+/g, " ").slice(0, 100);
const state = (app) => app._shop;
export const openShopping = (app, eid) => { app._shop = fresh(eid); app._go({ name: "shopping" }); };

export const reloadShopping = (app) => load(app);

async function load(app) {
  const s = state(app);
  try {
    s.items = (await app.callWS({ type: "todo/item/list", entity_id: s.eid })).items || []; s.error = null;
    s.prices = (await app.callWS({ type: "infinitix/prices/list" })).prices || {};
  }
  catch (err) { s.error = err?.message || String(err); }
  s.loaded = true;
  if (app._view.name === "shopping") { const keep = app._app.querySelector("#sh-in")?.value; app.render(); if (keep) app._app.querySelector("#sh-in").value = keep; }
}

export function money(app, n) {
  const cur = app._hass.config?.currency;
  try { return new Intl.NumberFormat(locale(app.lang), cur ? { style: "currency", currency: cur } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n); }
  catch { return n.toFixed(2); }
}

function priceCell(app, s, i) {
  const { t } = app, p = s.prices[keyOf(i.summary)];
  if (s.priceEdit === i.uid) return `<span class="shop-pedit"><input id="sh-pin" class="input" type="number" min="0.01" step="any" inputmode="decimal" dir="ltr" value="${p ? p.price : ""}" placeholder="${esc(t("sh_price_ph"))}" aria-label="${esc(t("sh_price_ph"))}" style="width:96px">
    <button class="btn primary" data-act="sh-price-save">${esc(t("save"))}</button><button class="btn" data-act="sh-price-cancel">${esc(t("cancel"))}</button></span>`;
  const when = p?.at ? new Intl.DateTimeFormat(locale(app.lang), { day: "numeric", month: "numeric", year: "2-digit" }).format(new Date(p.at)) : "";
  return `<button class="shop-price ${p ? "" : "none"}" data-act="sh-price" aria-label="${esc(t("sh_price_set"))}">${p ? `${esc(money(app, p.price))}<span class="muted small"> ${esc(when)}${p.store ? ` · ${esc(p.store)}` : ""}</span>` : `+ ${esc(t("sh_price_ph"))}`}</button>`;
}

export function renderShoppingPage(app) {
  const s = state(app), { t } = app;
  if (!s) return "";
  if (!s.loaded) load(app);
  const open = s.items.filter((i) => i.status === "needs_action"), done = s.items.filter((i) => i.status === "completed");
  const name = app._hass.states[s.eid]?.attributes?.friendly_name || s.eid;
  const row = (i) => `<div class="shop-item ${i.status === "completed" ? "done" : ""}" data-uid="${esc(i.uid)}">
      <button class="shop-check" data-act="sh-toggle" role="checkbox" aria-checked="${i.status === "completed"}" aria-label="${esc(i.summary)}"><span aria-hidden="true">${i.status === "completed" ? "✓" : ""}</span></button>
      <span class="shop-name">${esc(i.summary)}</span>${priceCell(app, s, i)}<button class="iconbtn" data-act="sh-del" aria-label="${esc(t("remove"))}">✕</button></div>`;
  let groups = "";
  if (s.group) {
    const by = {};
    for (const i of open) (by[sectionOf(i.summary)] ||= []).push(i);
    groups = ORDER.filter((k) => by[k]).map((k) => `<h3 class="shop-sec">${esc(t(`shop_sec_${k}`))}</h3>${by[k].map(row).join("")}`).join("");
  } else groups = open.map(row).join("");
  return `<div class="page"><div class="row spread"><h1>${esc(name)}</h1><span class="row"><button class="btn" data-act="ph-open">${esc(t("ph_title"))}</button><button class="btn" data-act="sh-back">${esc(t("back"))}</button></span></div>
    ${smartPanelsHTML(app, s)}
    <div class="panel"><div class="row"><textarea id="sh-in" class="input" rows="2" style="flex:1 1 220px;padding-block:8px" placeholder="${esc(t("shop_add_ph"))}" aria-label="${esc(t("shop_add_ph"))}" maxlength="500"></textarea>
      ${micButton(app)}<button class="btn primary" data-act="sh-add">${esc(t("add"))}</button></div><p class="muted small">${esc(t("shop_add_hint"))}</p>
      <label class="row"><input type="checkbox" class="chk" data-act="sh-group" ${s.group ? "checked" : ""}> ${esc(t("shop_group"))}</label></div>
    ${s.error ? `<p class="note" role="alert">${esc(s.error)}</p>` : ""}
    ${app._isAdmin ? receiptPanel(app, s, open) : ""}
    <div class="panel">${open.length ? groups : `<p class="muted">${esc(t(s.loaded ? "shop_empty" : "busy"))}</p>`}</div>
    ${done.length ? `<details class="panel" open><summary><b>${esc(t("shop_done", { n: done.length }))}</b></summary><div class="row" style="margin-block:8px"><button class="btn" data-act="sh-clear">${esc(t("shop_clear"))}</button></div>${done.map(row).join("")}</details>` : ""}${s.mode ? shoppingModeHTML(app, s) : ""}</div>`;
}

// ------------------------------------------------------------------ receipt scan (admin)
function receiptPanel(app, s, open) {
  const { t } = app, sc = (s.scan ||= { status: null, busy: false, error: null, review: null });
  if (!sc.status && !sc.statusLoading) {
    sc.statusLoading = true;
    app.callWS({ type: "infinitix/receipt/status" }).then((r) => { sc.status = r; }).catch((e) => { sc.status = { ai_entities: [], error: e?.message || String(e) }; })
      .finally(() => { sc.statusLoading = false; if (app._view.name === "shopping") app.render(); });
  }
  if (!sc.status) return "";
  const head = `<h3 style="margin:0 0 8px">${esc(t("rc_title"))}</h3>`;
  if (sc.review) {
    const r = sc.review;
    return `<div class="panel" id="rc-review">${head}<p class="note">${esc(t("rc_warn"))}</p>
      ${r.items.length ? "" : `<p class="muted">${esc(t("rc_none"))}</p>`}
      <div class="field"><label class="label" for="rc-store">${esc(t("rc_store"))}</label><input id="rc-store" class="input" type="text" maxlength="60" value="${esc(r.store)}"></div>
      <datalist id="rc-names">${open.map((i) => `<option value="${esc(i.summary)}">`).join("")}</datalist>
      ${r.items.map((x, i) => `<div class="row rc-row" data-ri="${i}" style="min-height:48px"><input type="checkbox" class="chk" data-act="sh-rc-on" ${x.on ? "checked" : ""} aria-label="${esc(x.name)}">
        <input class="input rc-n" type="text" list="rc-names" maxlength="100" value="${esc(x.name)}" style="flex:1 1 160px" aria-label="${esc(t("rc_name"))}">
        <input class="input rc-p" type="number" min="0.01" step="any" inputmode="decimal" dir="ltr" value="${x.price}" style="width:96px" aria-label="${esc(t("rc_price"))}"></div>`).join("")}
      <div class="row" style="margin-block-start:12px"><button class="btn primary" data-act="sh-rc-save" ${sc.busy ? "disabled" : ""}>${esc(t("rc_save"))}</button><button class="btn" data-act="sh-rc-cancel">${esc(t("cancel"))}</button></div>
      ${sc.error ? `<p class="note" role="alert">${esc(sc.error)}</p>` : ""}</div>`;
  }
  const saved = sc.saved ? `<p class="note" role="status">${esc(t("ph_saved", { n: sc.saved.items.length, store: sc.saved.store || "-", total: money(app, sc.saved.total) }))} <button class="btn" data-act="ph-open">${esc(t("ph_show"))}</button></p>` : "";
  if (!sc.status.ai_entities.length) return `<div class="panel">${head}<p class="muted">${esc(t("rc_need_ai"))}</p></div>`;
  return `<div class="panel">${head}${saved}<p class="muted small">${esc(t("rc_privacy"))}</p>
    ${sc.status.ai_entities.length > 1 ? `<div class="field"><label class="label" for="rc-ai">${esc(t("rc_ai"))}</label><select id="rc-ai">${sc.status.ai_entities.map((e) => `<option value="${esc(e.entity_id)}">${esc(e.name)}</option>`).join("")}</select></div>` : ""}
    <label class="btn primary" style="display:inline-flex;align-items:center">${esc(sc.busy ? t("rc_busy") : t("rc_pick"))}<input type="file" accept="image/*" data-act="sh-rc-file" ${sc.busy ? "disabled" : ""} style="position:absolute;opacity:0;width:1px;height:1px"></label>
    ${sc.error ? `<p class="note" role="alert">${esc(sc.error)}</p>` : ""}</div>`;
}

async function scanFile(app, file) {
  const s = state(app), sc = s.scan, { t } = app;
  sc.busy = true; sc.error = null; app.render();
  let mediaId = null;
  try {
    const ext = ({ "image/png": "png", "image/webp": "webp", "image/heic": "heic" })[file.type] || "jpg";
    const form = new FormData();
    form.append("media_content_id", `media-source://media_source/${sc.status.media_dir}`);
    form.append("file", new File([file], `infinitix-receipt-${Date.now()}.${ext}`, { type: file.type || "image/jpeg" }));
    const up = await app._hass.fetchWithAuth("/api/media_source/local_source/upload", { method: "POST", body: form });
    if (!up.ok) throw new Error(`${t("rc_upload_failed")} (${up.status})`);
    mediaId = (await up.json()).media_content_id;
    const res = await app.callWS({ type: "infinitix/receipt/scan", media_content_id: mediaId, entity_id: app._app.querySelector("#rc-ai")?.value || sc.status.ai_entities[0]?.entity_id });
    sc.review = { store: res.store, items: res.items.map((x) => ({ ...x, on: true })) };
  } catch (err) { sc.error = err?.message || String(err); }
  finally {
    if (mediaId) app.callWS({ type: "media_source/local_source/remove", media_content_id: mediaId }).catch(() => {}); // the photo is not kept
    sc.busy = false; app.render();
  }
}

function readReview(app) {
  const r = state(app).scan.review, root = app._app.querySelector("#rc-review");
  if (!r || !root) return;
  r.store = root.querySelector("#rc-store").value;
  root.querySelectorAll(".rc-row").forEach((row, i) => {
    r.items[i].name = row.querySelector(".rc-n").value;
    r.items[i].price = Number(row.querySelector(".rc-p").value);
    r.items[i].on = row.querySelector('[data-act="sh-rc-on"]').checked;
  });
}

/** Live notice when someone else changes a shopping list (any signed-in user, panel open). */
export function subscribeShopping(app) {
  if (app._unsubShop) return;
  app._hass.connection.subscribeMessage((ev) => {
    if (!ev || (ev.user_id && ev.user_id === app._hass.user?.id)) return; // not your own change
    const { t } = app, list = (a) => a.slice(0, 4).join(", ") + (a.length > 4 ? "…" : "");
    const parts = [];
    if (ev.added?.length) parts.push(t("shn_added", { items: list(ev.added) }));
    if (ev.removed?.length) parts.push(t("shn_removed", { items: list(ev.removed) }));
    app.toast(`🛒 ${ev.user_name || t("shn_someone")} ${t("shn_updated")}${parts.length ? ` – ${parts.join(" · ")}` : ""}`, false, 8000);
    if (app._view.name === "shopping" && app._shop?.eid === ev.entity_id) load(app);
  }, { type: "infinitix/shopping/subscribe" }).then((u) => { app._unsubShop = u; }).catch(() => {});
}

/** Admin settings block: which notify.* services get a phone push on every change. */
export function renderShopNotify(app) {
  const { t } = app, sv = (app._shopSvc ||= { list: null, error: null });
  if (sv.list === null && !sv.error) {
    app.callWS({ type: "infinitix/shopping/notify_services" }).then((r) => { sv.list = r.services; }).catch((e) => { sv.error = e?.message || String(e); sv.list = []; }).finally(() => { if (app._view.name === "settings") app.render(); });
  }
  const chosen = new Set(app._cfg.shopping?.push_services || []);
  const all = [...new Set([...(sv.list || []), ...chosen])].sort();
  return `<div class="panel"><h2 style="margin-block-start:0">${esc(t("shn_title"))}</h2><p class="muted">${esc(t("shn_note"))}</p>
    ${sv.list === null ? `<p class="muted">…</p>` : all.length ? all.map((n) => `<label class="row" style="min-height:44px"><input type="checkbox" class="chk" data-act="sh-push" data-svc="${esc(n)}" ${chosen.has(n) ? "checked" : ""}> <span dir="ltr">${esc(n)}</span>${sv.list.includes(n) ? "" : ` <span class="note">${esc(t("shn_gone"))}</span>`}</label>`).join("") : `<p class="muted">${esc(t("shn_none"))}</p>`}
    ${sv.error ? `<p class="note" role="alert">${esc(sv.error)}</p>` : ""}<p class="muted small">${esc(t("shn_limit"))}</p></div>`;
}

export async function shoppingAct(app, act, el) {
  if (act === "sh-push") {
    const cur = new Set(app._cfg.shopping?.push_services || []);
    el.checked ? cur.add(el.dataset.svc) : cur.delete(el.dataset.svc);
    app._cfg.shopping = { ...(app._cfg.shopping || {}), push_services: [...cur].sort() };
    return app.persistSoon();
  }
  const s = state(app), { t } = app;
  if (act === "sh-rc-file") { const f = el.files?.[0]; return f ? scanFile(app, f) : undefined; }
  if (act === "sh-rc-cancel") { s.scan.review = null; s.scan.error = null; return app.render(); }
  if (act === "sh-rc-on") return;
  if (act === "sh-rc-save") {
    readReview(app);
    const items = s.scan.review.items.filter((x) => x.on && x.name.trim() && x.price > 0).map(({ name, price }) => ({ name: name.trim(), price }));
    if (!items.length) { s.scan.error = t("rc_none"); return app.render(); }
    s.scan.busy = true;
    try {
      const r = await app.callWS({ type: "infinitix/prices/set_many", items, store: s.scan.review.store.trim() });
      s.prices = r.prices; s.scan.saved = r.purchase; app._pr = null; // the history page reloads
      s.scan.review = null; s.scan.error = null;
      app.toast(t("rc_saved", { n: items.length }));
    } catch (err) { s.scan.error = err?.message || String(err); }
    s.scan.busy = false; return app.render();
  }
  if (act === "sh-price") { s.priceEdit = el.closest("[data-uid]").dataset.uid; app.render(); app._app.querySelector("#sh-pin")?.focus(); return; }
  if (act === "sh-price-cancel") { s.priceEdit = null; return app.render(); }
  if (act === "sh-price-save") {
    const item = s.items.find((i) => i.uid === s.priceEdit), raw = app._app.querySelector("#sh-pin").value;
    try {
      s.prices = (await app.callWS({ type: "infinitix/prices/set", name: item.summary, price: raw === "" ? null : Number(raw) })).prices;
      s.priceEdit = null;
    } catch (err) { app.toast(`${t("failed")}: ${err?.message || err}`, true); }
    return app.render();
  }
  if (act === "sh-back") return app._go({ name: "home" });
  if (act === "sh-group") { s.group = el.checked; return app.render(); }
  const uid = el.closest("[data-uid]")?.dataset.uid;
  const call = (svc, data) => app._hass.callService("todo", svc, data, { entity_id: s.eid });
  try {
    if (act === "sh-add") {
      const input = app._app.querySelector("#sh-in");
      const names = splitItems(input.value);
      if (!names.length) return;
      const have = new Set(s.items.filter((i) => i.status === "needs_action").map((i) => i.summary.toLowerCase()));
      for (const n of names) if (!have.has(n.toLowerCase())) await call("add_item", { item: n });
      input.value = "";
    } else if (act === "sh-toggle") {
      const it = s.items.find((i) => i.uid === uid);
      await call("update_item", { item: uid, status: it.status === "completed" ? "needs_action" : "completed" });
    } else if (act === "sh-del") await call("remove_item", { item: [uid] });
    else if (act === "sh-clear") await call("remove_completed_items", {});
  } catch (err) { app.toast(`${t("failed")}: ${err?.message || err}`, true); }
  return load(app);
}
