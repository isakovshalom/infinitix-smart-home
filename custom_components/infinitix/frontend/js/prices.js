// "Prices and history": everything a receipt scan (or a typed price) saved, in one place.
//  - Products: last paid price per product, grouped by supermarket section, with the earlier prices.
//  - Receipts: every scanned receipt with its store, date, lines and total.
// Readable by every signed-in user; only administrators can delete.

import { esc, locale } from "./util.js";
import { ORDER, sectionOf, money, openShopping } from "./shopping.js";
import { shoppingEid } from "./mynotify.js";

const st = (app) => (app._pr ||= { tab: "products", prices: null, purchases: null, error: null, q: "" });

async function load(app) {
  const s = st(app);
  s.loading = true;
  try {
    const [p, r] = await Promise.all([app.callWS({ type: "infinitix/prices/list" }), app.callWS({ type: "infinitix/purchases/list" })]);
    s.prices = p.prices || {}; s.purchases = r.purchases || []; s.error = null;
  } catch (err) { s.error = err?.message || String(err); s.prices = s.prices || {}; s.purchases = s.purchases || []; }
  s.loading = false;
  if (app._view.name === "prices") app.render();
}

const dateOf = (app, iso, withTime) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat(locale(app.lang), withTime ? { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "numeric", year: "2-digit" }).format(d);
};

function products(app, s) {
  const { t } = app, q = s.q.trim().toLowerCase();
  const list = Object.values(s.prices).filter((p) => !q || p.name.toLowerCase().includes(q));
  if (!list.length) return `<p class="muted">${esc(t(q ? "ph_no_match" : "ph_empty_products"))}</p>`;
  const by = {};
  for (const p of list) (by[sectionOf(p.name)] ||= []).push(p);
  return ORDER.filter((k) => by[k]).map((k) => `<h3 class="shop-sec">${esc(t(`shop_sec_${k}`))} <span class="muted small">(${by[k].length})</span></h3>${by[k].sort((a, b) => a.name.localeCompare(b.name, app.lang)).map((p) => {
    const h = (p.history || []).slice(0, -1).reverse(); // earlier prices, newest first
    const trend = h.length ? (p.price > h[0].price ? "▲" : p.price < h[0].price ? "▼" : "•") : "";
    return `<div class="panel" style="margin-block:6px;padding:10px 14px"><div class="row spread"><b>${esc(p.name)}</b><span><b>${esc(money(app, p.price))}</b> <span aria-hidden="true">${trend}</span></span></div>
      <div class="muted small">${esc(dateOf(app, p.at))}${p.store ? ` · ${esc(p.store)}` : ""}${h.length ? ` · ${esc(t("ph_before"))} ${h.slice(0, 4).map((x) => esc(money(app, x.price))).join(", ")}` : ""}</div></div>`;
  }).join("")}`).join("");
}

function receipts(app, s) {
  const { t } = app;
  if (!s.purchases.length) return `<p class="muted">${esc(t("ph_empty_receipts"))}</p>`;
  return s.purchases.map((p) => `<details class="panel" style="margin-block:6px;padding:10px 14px"><summary style="cursor:pointer;min-height:40px"><b>${esc(dateOf(app, p.at, true))}</b>${p.store ? ` · ${esc(p.store)}` : ""} · <b>${esc(money(app, p.total))}</b> <span class="muted small">(${esc(t("ph_n_items", { n: p.items.length }))})</span></summary>
    ${p.items.map((i) => `<div class="row spread small"><span>${esc(i.name)}</span><span>${esc(money(app, i.price))}</span></div>`).join("")}
    ${p.who ? `<p class="muted small">${esc(t("ph_by", { who: p.who }))}</p>` : ""}
    ${app._isAdmin ? `<button class="btn" data-act="ph-del" data-pid="${esc(p.id)}">${esc(t("ph_delete"))}</button>` : ""}</details>`).join("");
}

export function renderPricesPage(app) {
  const s = st(app), { t } = app;
  if (!s.prices && !s.loading) load(app);
  const total = s.purchases ? s.purchases.reduce((a, p) => a + p.total, 0) : 0;
  return `<div class="page"><div class="row spread"><h1>${esc(t("ph_title"))}</h1><button class="btn" data-act="ph-back">${esc(t("back"))}</button></div>
    <p class="muted">${esc(t("ph_where"))}</p>
    ${s.error ? `<p class="note" role="alert">${esc(s.error)}</p>` : ""}
    ${s.prices ? `<p class="muted small">${esc(t("ph_summary", { p: Object.keys(s.prices).length, r: s.purchases.length, total: money(app, total) }))}</p>` : `<p class="muted">…</p>`}
    <div class="row" role="tablist">
      <button class="chip" role="tab" data-act="ph-tab" data-tab="products" aria-pressed="${s.tab === "products"}">${esc(t("ph_tab_products"))}</button>
      <button class="chip" role="tab" data-act="ph-tab" data-tab="receipts" aria-pressed="${s.tab === "receipts"}">${esc(t("ph_tab_receipts"))}</button></div>
    ${s.prices && s.tab === "products" ? `<div class="field"><label class="label" for="pr-q">${esc(t("ph_search"))}</label><input id="ph-q" class="input" type="search" data-act="ph-search" value="${esc(s.q)}"></div>${products(app, s)}` : ""}
    ${s.prices && s.tab === "receipts" ? receipts(app, s) : ""}</div>`;
}

export async function pricesAct(app, act, el) {
  const s = st(app);
  if (act === "ph-open") { s.prices = null; return app._go({ name: "prices" }); }
  if (act === "ph-back") { const eid = shoppingEid(app); return eid ? openShopping(app, eid) : app._go({ name: "home" }); }
  if (act === "ph-tab") { s.tab = el.dataset.tab; return app.render(); }
  if (act === "ph-search") { s.q = el.value; app.render(); const i = app._app.querySelector("#ph-q"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } return; }
  if (act === "ph-del") {
    try { await app.callWS({ type: "infinitix/purchases/delete", purchase_id: el.dataset.pid }); s.purchases = s.purchases.filter((p) => p.id !== el.dataset.pid); }
    catch (err) { app.toast(err?.message || String(err), true); }
    return app.render();
  }
}
