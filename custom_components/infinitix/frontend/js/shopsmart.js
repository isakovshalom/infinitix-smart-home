// Smart additions around the shopping list (all computed in the browser from data that is already there):
//  - estimate of the basket from last known prices, optional budget with a warning
//  - suggestions from scanned receipts, each with the reason it is suggested
//  - this month's spending by supermarket section
//  - full-screen Shopping Mode (big targets, progress, undo, screen kept awake)
//  - voice input (the browser's speech recognition; in Chrome the audio is processed by Google, not locally)
//  - a compact widget for the home page
// Nothing is learned in the background and nothing leaves the home except what the browser's speech service does.

import { esc, locale } from "./util.js";
import { ORDER, sectionOf, money, splitItems } from "./shopping.js";
import { shoppingEid } from "./mynotify.js";

const keyOf = (n) => String(n).trim().toLowerCase().replace(/\s+/g, " ").slice(0, 100);
const DAY = 864e5;

export const openItems = (items) => items.filter((i) => i.status === "needs_action");

/** {total, priced, unpriced} from last known prices of the items still to buy (quantity 1 each). */
export function estimate(items, prices) {
  let total = 0, priced = 0, unpriced = 0;
  for (const i of openItems(items)) { const p = prices[keyOf(i.summary)]; if (p?.price > 0) { total += p.price; priced++; } else unpriced++; }
  return { total, priced, unpriced };
}

export function progress(items) {
  const done = items.filter((i) => i.status === "completed").length, all = items.length;
  return { done, all, pct: all ? Math.round((done / all) * 100) : 0 };
}

/** Products bought on >= 3 different days whose usual interval has (almost) passed and that are not on the list. */
export function suggestions(purchases, items, now = Date.now()) {
  const onList = new Set(openItems(items).map((i) => keyOf(i.summary)));
  const seen = new Map();
  for (const p of purchases) {
    const t = Date.parse(p.at); if (!t) continue;
    const day = Math.floor(t / DAY);
    for (const it of p.items || []) {
      const k = keyOf(it.name); if (!k || k === "?") continue;
      const e = seen.get(k) || seen.set(k, { name: it.name, days: new Set(), stores: {} }).get(k);
      e.days.add(day);
      if (p.store) e.stores[p.store] = (e.stores[p.store] || 0) + 1;
    }
  }
  const out = [];
  for (const [k, e] of seen) {
    if (onList.has(k) || e.days.size < 3) continue;
    const ds = [...e.days].sort((a, b) => a - b), gaps = ds.slice(1).map((d, i) => d - ds[i]);
    const every = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
    if (every < 1) continue;
    const since = Math.floor(now / DAY) - ds[ds.length - 1];
    if (since < every * 0.8) continue;
    out.push({ name: e.name, every, since, count: ds.length, overdue: since / every });
  }
  return out.sort((a, b) => b.overdue - a.overdue).slice(0, 5);
}

/** This month's spending per section, from receipt lines: [{sec, sum}] largest first, plus the month total. */
export function monthlySpend(purchases, now = new Date()) {
  const by = {}; let total = 0;
  for (const p of purchases) {
    const d = new Date(p.at); if (Number.isNaN(+d) || d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear()) continue;
    for (const it of p.items || []) { const s = sectionOf(it.name); by[s] = (by[s] || 0) + it.price; total += it.price; }
  }
  return { rows: Object.entries(by).map(([sec, sum]) => ({ sec, sum })).sort((a, b) => b.sum - a.sum), total };
}

const ensure = (app) => (app._sm ||= { purchases: null, loading: false, undo: [], listening: false, budgetEdit: false });
async function loadPurchases(app) {
  const m = ensure(app);
  if (m.purchases || m.loading) return;
  m.loading = true;
  try { m.purchases = (await app.callWS({ type: "infinitix/purchases/list" })).purchases || []; } catch { m.purchases = []; }
  m.loading = false;
  if (app._view.name === "shopping") app.render();
}

const bar = (pct, label, over) => `<div class="sm-bar${over ? " over" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, pct)}" aria-label="${esc(label)}"><i style="width:${Math.min(100, pct)}%"></i></div>`;

/** Summary + budget + suggestions + monthly spending; shown above the list. */
export function smartPanelsHTML(app, s) {
  const { t } = app, m = ensure(app);
  loadPurchases(app);
  const est = estimate(s.items, s.prices), pr = progress(s.items), budget = app._cfg.shopping?.budget || null;
  const over = budget && est.total > budget, near = budget && !over && est.total > budget * 0.9;
  let html = `<div class="panel sm-sum"><div class="row spread"><b>${esc(t("sm_progress", { d: pr.done, n: pr.all }))}</b><span class="muted">${pr.pct}%</span></div>${bar(pr.pct, t("sm_progress", { d: pr.done, n: pr.all }))}
    <div class="row spread" style="margin-block-start:10px"><span>${esc(t("sm_estimate"))}: <b>${esc(money(app, est.total))}</b></span>
      ${budget ? `<span>${esc(t("sm_budget"))}: <b>${esc(money(app, budget))}</b></span>` : ""}</div>
    ${budget ? bar((est.total / budget) * 100, t("sm_budget"), over) : ""}
    ${over ? `<p class="note" role="alert">⚠ ${esc(t("sm_over", { x: money(app, est.total - budget) }))}</p>` : near ? `<p class="note" role="status">⚠ ${esc(t("sm_near"))}</p>` : ""}
    ${est.unpriced ? `<p class="muted small">${esc(t("sm_unpriced", { n: est.unpriced }))}</p>` : ""}
    <div class="row" style="margin-block-start:8px"><button class="btn primary" data-act="sm-mode">🛍 ${esc(t("sm_mode"))}</button>
      ${app._isAdmin ? (m.budgetEdit ? `<input id="sm-bud" class="input" type="number" min="1" step="any" inputmode="decimal" dir="ltr" value="${budget || ""}" placeholder="${esc(t("sm_budget"))}" style="width:120px" aria-label="${esc(t("sm_budget"))}"><button class="btn primary" data-act="sm-budget-save">${esc(t("save"))}</button><button class="btn" data-act="sm-budget-cancel">${esc(t("cancel"))}</button>` : `<button class="btn" data-act="sm-budget-edit">${esc(t(budget ? "sm_budget_change" : "sm_budget_set"))}</button>`) : ""}</div></div>`;
  const sug = m.purchases ? suggestions(m.purchases, s.items) : [];
  if (sug.length) html += `<div class="panel"><h3 style="margin-block-start:0">${esc(t("sm_sug_title"))}</h3>
    ${sug.map((x, i) => `<div class="row spread sm-sug"><span><b>${esc(x.name)}</b><br><span class="muted small">${esc(t("sm_sug_why", { n: x.count, d: x.every, s: x.since }))}</span></span><button class="btn" data-act="sm-sug-add" data-i="${i}">+ ${esc(t("add"))}</button></div>`).join("")}
    <p class="muted small">${esc(t("sm_sug_note"))}</p></div>`;
  const ms = m.purchases ? monthlySpend(m.purchases) : { rows: [], total: 0 };
  if (ms.rows.length) html += `<details class="panel"><summary><b>${esc(t("sm_month"))}</b> · ${esc(money(app, ms.total))}</summary>
    ${ms.rows.map((r) => `<div class="sm-cat"><span>${esc(t(`shop_sec_${r.sec}`))}</span>${bar((r.sum / ms.total) * 100, t(`shop_sec_${r.sec}`))}<span dir="ltr">${esc(money(app, r.sum))}</span></div>`).join("")}
    <p class="muted small">${esc(t("sm_month_note"))}</p></details>`;
  return html;
}

// ------------------------------------------------------------------ Shopping Mode
let wake = null;
async function keepAwake(on) {
  try { if (on) wake = await navigator.wakeLock?.request("screen"); else { await wake?.release(); wake = null; } } catch { wake = null; /* not supported or refused: the screen may dim */ }
}

export function shoppingModeHTML(app, s) {
  const { t } = app, m = ensure(app), pr = progress(s.items), open = openItems(s.items);
  const by = {}; for (const i of open) (by[sectionOf(i.summary)] ||= []).push(i);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return `<div class="sm-mode" role="dialog" aria-modal="true" aria-label="${esc(t("sm_mode"))}">
    <div class="sm-head"><button class="iconbtn" data-act="sm-exit" aria-label="${esc(t("close"))}">✕</button>
      <div style="flex:1"><b>${esc(t("sm_progress", { d: pr.done, n: pr.all }))}</b>${bar(pr.pct, t("sm_progress", { d: pr.done, n: pr.all }))}</div>
      <button class="btn" data-act="sm-undo" ${m.undo.length ? "" : "disabled"}>↩ ${esc(t("sm_undo"))}</button></div>
    ${offline ? `<p class="note" role="alert">${esc(t("sm_offline"))}</p>` : ""}
    <div class="sm-body">${open.length ? ORDER.filter((k) => by[k]).map((k) => `<h3 class="shop-sec">${esc(t(`shop_sec_${k}`))}</h3>${by[k].map((i) => `<button class="sm-big" data-act="sm-tog" data-uid="${esc(i.uid)}" role="checkbox" aria-checked="false"><span class="sm-box" aria-hidden="true"></span><span>${esc(i.summary)}</span></button>`).join("")}`).join("")
      : `<p class="wo-calm" style="font-size:1.3rem"><span aria-hidden="true">✓</span> ${esc(t("sm_all_done"))}</p>`}</div></div>`;
}

// ------------------------------------------------------------------ voice
function listen(app) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, { t } = app;
  if (!SR) return app.toast(t("sm_no_voice"), true);
  const m = ensure(app), r = new SR();
  r.lang = { he: "he-IL", en: "en-US", ru: "ru-RU" }[app.lang] || "he-IL"; r.interimResults = false; r.maxAlternatives = 1;
  m.listening = true; app.render();
  r.onresult = (e) => { const input = app._app.querySelector("#sh-in"); if (input) input.value = [input.value, e.results[0][0].transcript].filter(Boolean).join(", "); };
  r.onerror = () => app.toast(t("sm_voice_err"), true);
  r.onend = () => { const v = app._app.querySelector("#sh-in")?.value; m.listening = false; app.render(); if (v) app._app.querySelector("#sh-in").value = v; };
  try { r.start(); } catch { m.listening = false; app.render(); }
}
export const micButton = (app) => `<button class="btn" data-act="sm-mic" aria-label="${esc(app.t("sm_voice"))}" title="${esc(app.t("sm_voice"))}">${ensure(app).listening ? "●" : "🎤"}</button>`;

// ------------------------------------------------------------------ home widget
const W = (app) => (app._sw ||= { items: null, prices: {}, key: "", busy: false });
async function loadW(app) {
  const w = W(app), eid = shoppingEid(app);
  if (!eid || w.busy) return;
  w.busy = true;
  try {
    w.items = (await app.callWS({ type: "todo/item/list", entity_id: eid })).items || [];
    w.prices = (await app.callWS({ type: "infinitix/prices/list" })).prices || {};
    w.key = app._hass.states[eid]?.state;
  } catch { w.items ||= []; }
  w.busy = false;
  refreshShopWidget(app, true);
}

export function shopWidgetHTML(app) {
  const eid = shoppingEid(app);
  if (!eid || app._wiz) return "";
  const w = W(app), { t } = app;
  if (w.items === null) { loadW(app); return `<section class="panel sm-w" data-shopw><h2 style="margin:0">🛒 ${esc(t("mn_shop"))}</h2><p class="muted">…</p></section>`; }
  const open = openItems(w.items), pr = progress(w.items), est = estimate(w.items, w.prices);
  const latest = open.slice(-3).reverse();
  return `<section class="panel sm-w" data-shopw><div class="row spread"><h2 style="margin:0">🛒 ${esc(t("mn_shop"))}</h2><span class="badge">${esc(t("sm_remaining", { n: open.length }))}</span></div>
    ${open.length ? `<ul class="sm-latest">${latest.map((i) => `<li>${esc(i.summary)}</li>`).join("")}</ul>` : `<p class="wo-calm"><span aria-hidden="true">✓</span> ${esc(t("sm_none_left"))}</p>`}
    ${pr.all ? bar(pr.pct, t("sm_progress", { d: pr.done, n: pr.all })) : ""}
    <div class="row spread muted small" style="margin-block-start:4px"><span>${pr.pct}%</span>${est.total ? `<span>${esc(t("sm_estimate"))}: ${esc(money(app, est.total))}</span>` : ""}</div>
    <div class="row" style="margin-block-start:10px"><input id="sw-in" class="input" style="flex:1" placeholder="${esc(t("sm_quick"))}" aria-label="${esc(t("sm_quick"))}" maxlength="100"><button class="btn primary" data-act="sm-wadd">${esc(t("add"))}</button></div>
    <button class="linkbtn" data-act="mn-shop" style="margin-block-start:8px">${esc(t("shop_open"))}</button></section>`;
}

/** Called on every Home Assistant update: reload and redraw when the list's count changed. */
export function refreshShopWidget(app, force = false) {
  const eid = shoppingEid(app), w = W(app);
  if (!eid || !app._app.querySelector("[data-shopw]")) return;
  if (!force && app._hass.states[eid]?.state !== w.key && !w.busy) { loadW(app); return; }
  if (!force) return;
  const keep = app._app.querySelector("#sw-in")?.value || "", focus = app.shadowRoot.activeElement?.id === "sw-in";
  const tpl = document.createElement("template"); tpl.innerHTML = shopWidgetHTML(app);
  const cur = app._app.querySelector("[data-shopw]"), next = tpl.content.firstElementChild;
  if (cur && next) { cur.replaceWith(next); const i = app._app.querySelector("#sw-in"); if (i && keep) i.value = keep; if (i && focus) i.focus(); }
}

// ------------------------------------------------------------------ actions
export async function smartAct(app, act, el) {
  const { t } = app, m = ensure(app);
  const s = app._shop, eid = s?.eid || shoppingEid(app);
  const call = (svc, data) => app._hass.callService("todo", svc, data, { entity_id: eid });
  const reload = async () => { if (s) { const { reloadShopping } = await import("./shopping.js"); await reloadShopping(app); } };
  try {
    switch (act) {
      case "sm-mode": s.mode = true; keepAwake(true); return app.render();
      case "sm-exit": s.mode = false; m.undo = []; keepAwake(false); return app.render();
      case "sm-tog": {
        const uid = el.dataset.uid; m.undo.push(uid); if (m.undo.length > 20) m.undo.shift();
        await call("update_item", { item: uid, status: "completed" }); return reload();
      }
      case "sm-undo": { const uid = m.undo.pop(); if (!uid) return; await call("update_item", { item: uid, status: "needs_action" }); return reload(); }
      case "sm-mic": return listen(app);
      case "sm-budget-edit": m.budgetEdit = true; return app.render();
      case "sm-budget-cancel": m.budgetEdit = false; return app.render();
      case "sm-budget-save": {
        const raw = app._app.querySelector("#sm-bud").value, v = raw === "" ? null : Number(raw);
        if (v !== null && !(v > 0)) return app.toast(t("sm_budget_bad"), true);
        app._cfg.shopping = { ...(app._cfg.shopping || {}), budget: v }; m.budgetEdit = false; app.persistSoon(true); return app.render();
      }
      case "sm-sug-add": {
        const x = suggestions(m.purchases || [], s.items)[Number(el.dataset.i)]; if (!x) return;
        await call("add_item", { item: x.name }); return reload();
      }
      case "sm-wadd": {
        const inp = app._app.querySelector("#sw-in"), names = splitItems(inp.value); if (!names.length) return;
        const have = new Set(openItems(W(app).items || []).map((i) => keyOf(i.summary)));
        for (const n of names) if (!have.has(keyOf(n))) await call("add_item", { item: n });
        inp.value = ""; return loadW(app);
      }
      default:
    }
  } catch (err) { app.toast(`${t("failed")}: ${err?.message || err}`, true); }
}
