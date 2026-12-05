// One review step for everything that is "recognised" rather than typed: voice, smart text and photos.
// Every automatic input becomes a list of ProposedShoppingItem, goes through validation and is shown here;
// nothing reaches the shopping list until the user confirms.  Uncertain items start unselected and say why.

import { esc } from "./util.js";
import { sectionOf, baseName, money } from "./shopping.js";
import { connected, defaultEid, listIssue, nameOfList } from "./lists.js";
import { UNITS, buildDictionary, parseShoppingText, shoppingVoiceIntent, summaryOf, unitLabel, validateProposed } from "./shoptext.js";

const HIGH = 0.8, MEDIUM = 0.6;
const UNIT_KEYS = Object.keys(UNITS);
let seq = 0;
const tid = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Destination of a new import: the default list (empty when it is missing, so the user must choose). */
const initialTarget = (app) => (listIssue(app) ? "" : defaultEid(app) || app._shop?.eid || "");

const S = (app) => (app._imp ||= { open: false, items: [], kind: null, image: null, meta: null, busy: false, error: null, listening: false, status: null, menu: false, text: "" });

// ------------------------------------------------------------------ dictionary of this household
function dictionary(app) {
  const s = app._shop, names = new Set();
  for (const i of s?.items || []) names.add(baseName(i.summary));
  for (const p of Object.values(s?.prices || {})) names.add(p.name);
  for (const p of app._sm?.purchases || []) for (const it of p.items || []) names.add(it.name);
  return buildDictionary({ aliases: app._cfg.shopping_aliases || [], products: [...names] });
}

// ------------------------------------------------------------------ entry points
export function startFromText(app, text, source) {
  const m = S(app), { items } = parseShoppingText(text, dictionary(app), { source });
  Object.assign(m, { open: true, kind: source, image: null, meta: null, error: items.length ? null : app.t("im_nothing"), text, items: items.map(prepare), target: initialTarget(app), report: null });
  app.render();
}

function prepare(it) {
  const p = { ...it, temporaryId: it.temporaryId || tid(), _orig: it.name, on: !it.requiresReview && it.confidence >= HIGH };
  return p;
}

// ------------------------------------------------------------------ speech (the browser's own recogniser)
export function listen(app) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, { t } = app, m = S(app);
  if (!SR) return app.toast(t("im_no_voice"), true);
  const r = new SR();
  r.lang = { he: "he-IL", en: "en-US", ru: "ru-RU" }[app.lang] || "he-IL"; r.interimResults = false; r.continuous = false; r.maxAlternatives = 1;
  m.listening = true; app.render();
  let heard = "";
  r.onresult = (e) => { heard = [...e.results].map((x) => x[0].transcript).join(" "); };
  r.onerror = (e) => { m.listening = false; app.toast(`${t("im_voice_err")} (${e.error || "?"})`, true); };
  r.onend = () => { m.listening = false; if (heard.trim()) startFromText(app, heard, "voice"); else app.render(); };
  try { r.start(); } catch { m.listening = false; app.render(); }
}

// ------------------------------------------------------------------ photos
async function loadStatus(app) {
  const m = S(app);
  if (m.status || m.statusLoading) return;
  m.statusLoading = true;
  try { m.status = await app.callWS({ type: "infinitix/receipt/status" }); } catch (e) { m.status = { available: false, has_ai: false, error: e?.message || String(e) }; }
  m.statusLoading = false; app.render();
}

async function scanImage(app, file, hint) {
  const m = S(app), { t } = app;
  m.busy = true; m.error = null; m.menu = false; if (m.image?.url) URL.revokeObjectURL(m.image.url);
  m.image = { url: URL.createObjectURL(file) }; m.open = true; m.items = []; m.kind = "image"; m.target = initialTarget(app); m.report = null; app.render();
  try {
    // The photo goes to INFINITIX (not to HA's admin-only media upload); the server lets the AI Task read it and deletes it again.
    const form = new FormData();
    form.append("smart", "1");
    form.append("file", new File([file], `import.${file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"}`, { type: file.type || "image/jpeg" }));
    const up = await app._hass.fetchWithAuth("/api/infinitix/receipt/scan", { method: "POST", body: form });
    const res = await up.json().catch(() => ({}));
    if (!up.ok) throw new Error(res.error || res.message || `${t("rc_upload_failed")} (${up.status})`);
    const receipt = res.image_type === "receipt" || (hint === "receipt" && res.image_type === "unknown");
    const dict = dictionary(app);
    m.meta = { type: res.image_type, hint, store: res.store, date: res.date, total: res.total, receipt };
    m.items = res.items.map((l) => {
      // run the line through the same Hebrew parser so "2 חלב" or "חלב 1 ליטר" become name + quantity + unit when the model left them in the text
      const p = parseShoppingText(l.name, dict, { source: receipt ? "receipt" : "image" }).items;
      const base = p.length === 1 ? p[0] : { name: l.name, quantity: 1, unit: "unit", categoryId: sectionOf(l.name) };
      const unit = unitFromWritten(l.unit) || base.unit || "unit";
      const conf = Math.min(l.confidence, p.length > 1 ? 0.5 : 1);   // a line that the parser would split in several is suspicious
      return prepare({ ...base, name: p.length === 1 ? base.name : l.name, quantity: l.quantity || base.quantity || 1, unit, price: l.price ?? undefined, confidence: conf, requiresReview: conf < HIGH || p.length > 1, source: receipt ? "receipt" : "image", originalText: l.name, temporaryId: tid() });
    });
    if (!m.items.length) m.error = t("im_nothing");
  } catch (err) { m.error = err?.message || String(err); }
  finally { m.busy = false; app.render(); }
}
function unitFromWritten(u) {
  const w = String(u || "").toLowerCase().replace(/["'״׳.]/g, "").trim();
  if (!w) return null;
  const map = { kg: "kg", קג: "kg", קילו: "kg", g: "g", גרם: "g", l: "l", ליטר: "l", ml: "ml", מל: "ml", bottle: "bottle", בקבוק: "bottle", pack: "pack", חבילה: "pack", bag: "bag", שקית: "bag", tray: "tray", תבנית: "tray", box: "can", can: "can", קופסה: "can", unit: "unit", pcs: "unit", יחידה: "unit" };
  return map[w] || null;
}

// ------------------------------------------------------------------ rendering
const level = (c) => (c >= HIGH ? "high" : c >= MEDIUM ? "mid" : "low");
const ICON = { high: "●●●", mid: "●●○", low: "●○○" };

export function importMenuHTML(app) {
  const m = S(app), { t } = app;
  if (!app.can("scan")) return "";   // the administrator can switch scanning on per user in System Settings
  loadStatus(app);
  const st = m.status;
  const note = !st ? "…" : st.available ? "" : !st.has_ai ? t(app._isAdmin ? "rc_need_ai" : "rc_need_ai_user") : !st.has_media_dir ? t("rc_need_media") : st.error || "";
  return `<div class="panel im-menu"><button class="btn primary" data-act="im-menu" aria-expanded="${m.menu}">📷 ${esc(t("im_scan"))}</button>
    ${m.menu ? (st?.available ? `<div class="row" style="margin-block-start:8px;flex-wrap:wrap">
      <label class="btn">${esc(t("im_receipt"))}<input type="file" accept="image/*" capture="environment" data-act="im-file" data-hint="receipt" class="im-file"></label>
      <label class="btn">${esc(t("im_list"))}<input type="file" accept="image/*" capture="environment" data-act="im-file" data-hint="list" class="im-file"></label>
      <label class="btn">${esc(t("im_gallery"))}<input type="file" accept="image/*" data-act="im-file" data-hint="gallery" class="im-file"></label></div>
      <p class="muted small">${esc(t("im_privacy_img"))}</p>` : `<p class="muted">${esc(note)}</p>`) : ""}</div>`;
}

export function importReviewHTML(app) {
  const m = S(app), { t } = app;
  if (!m.open) return "";
  const sel = m.items.filter((i) => i.on).length, meta = m.meta;
  const title = m.kind === "voice" ? t("im_t_voice") : m.kind === "image" ? t("im_t_image") : t("im_t_text");
  const typeLine = meta ? `<p class="note" role="status">${esc(t("im_type", { type: t(`im_ty_${meta.type}`) }))}${meta.store ? ` · ${esc(meta.store)}` : ""}${meta.date ? ` · ${esc(meta.date)}` : ""}${meta.total ? ` · ${esc(t("im_total", { x: money(app, meta.total) }))}` : ""}${meta.type === "unknown" ? ` — ${esc(t("im_unknown"))}` : ""}</p>` : "";
  const rows = m.items.map((it, i) => rowHTML(app, it, i)).join("");
  const img = m.image?.url ? `<figure class="im-img"><img src="${esc(m.image.url)}" alt="${esc(t("im_original"))}"><figcaption class="muted small">${esc(t("im_original"))}</figcaption></figure>` : "";
  return `<div class="panel im-review" id="im-review" role="region" aria-label="${esc(title)}">
    <div class="row spread"><h3 style="margin:0">${esc(title)}</h3><button class="iconbtn" data-act="im-cancel" aria-label="${esc(t("cancel"))}">✕</button></div>
    ${m.kind === "voice" ? `<p class="muted small">${esc(t("im_heard"))}: <q>${esc(m.text)}</q></p>` : ""}
    ${typeLine}
    ${m.busy ? `<p class="muted" role="status">${esc(t("rc_busy"))}</p>` : ""}${m.error ? `<p class="note" role="alert">${esc(m.error)}</p>` : ""}
    <div class="im-grid ${img ? "with-img" : ""}">${img}<div class="im-list">${rows}
      <button class="btn" data-act="im-addrow">+ ${esc(t("im_add_missing"))}</button></div></div>
    ${targetHTML(app, m)}
    ${m.report ? reportHTML(app, m.report) : ""}
    <p class="muted small">${esc(t("im_confirm_note"))}</p>
    <div class="row" style="flex-wrap:wrap;margin-block-start:10px">
      <button class="btn" data-act="im-all">${esc(t("im_select_all"))}</button><button class="btn" data-act="im-none">${esc(t("im_clear"))}</button>
      <button class="btn primary" data-act="im-add" ${sel && !m.busy && m.target ? "" : "disabled"}>${esc(t("im_add_selected", { n: sel }))}</button>
      ${m.meta?.receipt ? `<button class="btn" data-act="im-history" ${m.items.some((i) => i.on && i.price > 0) && !m.busy ? "" : "disabled"}>${esc(t("im_save_history"))}</button>` : ""}</div></div>`;
}

function targetHTML(app, m) {
  const { t } = app, lists = connected(app), issue = listIssue(app);
  if (!lists.length) return `<p class="muted small">${esc(t("im_target"))}: <b>${esc(nameOfList(app, m.target))}</b></p>`;
  return `<div class="field"><label class="label" for="im-target">${esc(t("im_target"))}</label>
    ${issue ? `<p class="note" role="alert">⚠ ${esc(t("im_target_issue"))}</p>` : ""}
    <select id="im-target" data-act="im-target">${m.target ? "" : `<option value="" selected>${esc(t("im_pick_list"))}</option>`}${lists.map((l) => `<option value="${esc(l.entity_id)}" ${l.entity_id === m.target ? "selected" : ""} ${l.available ? "" : "disabled"}>${esc(l.name)}${l.available ? "" : " ⚠"}</option>`).join("")}</select></div>`;
}
function reportHTML(app, r) {
  const { t } = app;
  return `<div class="note" role="status"><b>${esc(t("im_report", { n: r.ok.length, k: r.failed.length }))}</b>
    ${r.ok.length ? `<div>✓ ${esc(r.ok.join(", "))}</div>` : ""}${r.failed.length ? `<div>✗ ${esc(r.failed.map((f) => f.name).join(", "))} — ${esc(t("im_retry_hint"))}</div>` : ""}</div>`;
}

function rowHTML(app, it, i) {
  const { t } = app, lv = level(it.confidence);
  const unitSel = UNIT_KEYS.map((k) => `<option value="${k}" ${k === it.unit ? "selected" : ""}>${esc(unitLabel(k, it.quantity))}</option>`).join("");
  const q = it.question ? `<div class="im-q" role="group" aria-label="${esc(t("im_question"))}"><p>${esc(t("im_q_compound", { w: it.question.text }))}</p>
      ${it.question.options.map((o, k) => `<button class="btn" data-act="im-answer" data-k="${k}">${esc(o.label)}</button>`).join("")}</div>` : "";
  return `<div class="im-row im-${lv} ${it.on ? "sel" : ""}" data-i="${i}">
    <input type="checkbox" class="chk" data-act="im-sel" ${it.on ? "checked" : ""} ${it._added ? "disabled" : ""} aria-label="${esc(it.name || t("im_new_item"))}">
    <input class="input im-n" type="text" maxlength="100" value="${esc(it.name)}" aria-label="${esc(t("rc_name"))}">
    <input class="input im-q-in" type="number" min="0.25" max="1000" step="any" inputmode="decimal" dir="ltr" value="${it.quantity}" aria-label="${esc(t("im_qty"))}">
    <select class="im-u" aria-label="${esc(t("im_unit"))}">${unitSel}</select>
    ${it.price ? `<span class="muted small" dir="ltr">${esc(money(app, it.price))}</span>` : ""}
    ${it._added ? `<span class="badge ok">✓ ${esc(t("im_added_tag"))}</span>` : it._err ? `<span class="badge warn" title="${esc(it._err)}">✗ ${esc(t("im_failed_tag"))}</span>` : ""}
    <span class="im-conf ${lv}" title="${esc(t("im_conf_hint"))}">${ICON[lv]} ${esc(t(`im_conf_${lv}`))}</span>
    <span class="im-acts"><button class="iconbtn" data-act="im-split" title="${esc(t("im_split"))}" aria-label="${esc(t("im_split"))}">⑂</button>
      ${i < app._imp.items.length - 1 ? `<button class="iconbtn" data-act="im-merge" title="${esc(t("im_merge"))}" aria-label="${esc(t("im_merge"))}">⊕</button>` : ""}
      <button class="iconbtn" data-act="im-del" aria-label="${esc(t("remove"))}">✕</button></span>${q}</div>`;
}

// ------------------------------------------------------------------ actions
function readDom(app) {
  const m = S(app), root = app._app.querySelector("#im-review");
  if (!root) return;
  root.querySelectorAll(".im-row").forEach((row) => {
    const it = m.items[Number(row.dataset.i)]; if (!it) return;
    it.name = row.querySelector(".im-n").value; it.quantity = Number(row.querySelector(".im-q-in").value) || 1; it.unit = row.querySelector(".im-u").value;
    it.on = row.querySelector('[data-act="im-sel"]').checked;
  });
}

export async function importAct(app, act, el) {
  const m = S(app), { t } = app;
  if (act === "im-menu") { m.menu = !m.menu; if (m.menu) m.status = null; return app.render(); }
  if (act === "im-mic") return listen(app);
  if (act === "im-text") { const v = app._app.querySelector("#sh-in")?.value || ""; if (!v.trim()) return app.toast(t("im_empty_text"), true); app._app.querySelector("#sh-in").value = ""; return startFromText(app, v, "manual"); }
  if (act === "im-file") { const f = el.files?.[0]; return f ? scanImage(app, f, el.dataset.hint) : undefined; }
  if (act === "im-target") { readDom(app); m.target = el.value; return app.render(); }
  if (act === "im-cancel") { if (m.image?.url) URL.revokeObjectURL(m.image.url); Object.assign(m, { open: false, items: [], image: null, meta: null, error: null }); return app.render(); }
  readDom(app);
  const idx = Number(el.closest?.(".im-row")?.dataset.i);
  const it = m.items[idx];
  switch (act) {
    case "im-sel": if (it) it.on = el.checked; return app.render();
    case "im-all": m.items.forEach((x) => { x.on = true; }); return app.render();
    case "im-none": m.items.forEach((x) => { x.on = false; }); return app.render();
    case "im-del": m.items.splice(idx, 1); return app.render();
    case "im-addrow": m.items.push(prepare({ temporaryId: tid(), name: "", quantity: 1, unit: "unit", categoryId: "other", source: "manual", confidence: 1, originalText: "", requiresReview: false })); m.items[m.items.length - 1].on = true; return app.render();
    case "im-split": { // one line -> one product per word
      const words = it.name.trim().split(/\s+/).filter(Boolean);
      if (words.length < 2) return app.toast(t("im_cant_split"), true);
      m.items.splice(idx, 1, ...words.map((w, k) => prepare({ ...it, temporaryId: tid(), name: w, quantity: k ? 1 : it.quantity, unit: k ? "unit" : it.unit, confidence: Math.min(it.confidence, 0.6), requiresReview: true, question: undefined, _orig: w })));
      return app.render();
    }
    case "im-merge": { // this + next -> one product; the household learns that these words belong together
      const nx = m.items[idx + 1]; if (!nx) return;
      const name = `${it.name} ${nx.name}`.trim();
      m.items.splice(idx, 2, prepare({ ...it, name, confidence: 0.95, requiresReview: false, question: undefined, _learn: { alias: name, name } }));
      m.items[idx].on = true; return app.render();
    }
    case "im-answer": {
      const o = it?.question?.options[Number(el.dataset.k)]; if (!o) return;
      const q = it.question;
      const mk = (n, first) => prepare({ ...it, temporaryId: tid(), name: n, quantity: first ? it.quantity : 1, unit: first ? it.unit : "unit", confidence: 0.95, requiresReview: false, question: undefined });
      const made = o.names.map((n, k) => mk(n, k === 0)); made.forEach((x) => { x.on = true; });
      if (o.names.length === 1) made[0]._learn = { alias: q.text, name: q.text }; // "חלב שקדים" is one product -> remember
      m.items.splice(idx, 1, ...made); return app.render();
    }
    case "im-add": return commit(app, false);
    case "im-history": return commit(app, true);
    default:
  }
}

async function commit(app, historyOnly) {
  const m = S(app), s = app._shop, { t } = app;
  const picked = m.items.filter((i) => i.on).map((i) => ({ i, v: validateProposed(i) }));
  const bad = picked.filter((p) => !p.v);
  if (bad.length) return app.toast(t("im_invalid"), true);
  m.busy = true; app.render();
  try {
    if (historyOnly) {
      const lines = picked.filter((p) => p.v.price > 0).map((p) => ({ name: p.v.name, price: p.v.price }));
      const r = await app.callWS({ type: "infinitix/prices/set_many", items: lines, store: m.meta?.store || "" });
      s.prices = r.prices; app._pr = null; app.toast(t("rc_saved", { n: lines.length }));
    } else {
      const eid = m.target;
      if (!eid) { m.busy = false; return app.toast(t("im_pick_list"), true); }
      // what is already open in THE TARGET list (not necessarily the page's list)
      const cur = (await app.callWS({ type: "todo/item/list", entity_id: eid })).items || [];
      const have = new Set(cur.filter((x) => x.status === "needs_action").map((x) => baseName(x.summary).toLowerCase()));
      const ok = [], failed = []; let skipped = 0;
      for (const p of picked) {
        const { i, v } = p;
        if (i._added) continue;                                    // confirmed earlier: never added twice on retry
        if (have.has(v.name.toLowerCase())) { skipped++; i._added = true; i.on = false; continue; }
        try { await app._hass.callService("todo", "add_item", { item: summaryOf(v) }, { entity_id: eid }); i._added = true; i.on = false; i._err = null; have.add(v.name.toLowerCase()); ok.push(v.name); }
        catch (e) { i._err = e?.message || String(e); failed.push({ name: v.name, error: i._err }); }
      }
      m.report = { ok: [...(m.report?.ok || []), ...ok], failed, skipped };
      app.toast(failed.length ? t("im_partial", { n: ok.length, k: failed.length }) : skipped ? t("im_added_skip", { n: ok.length, k: skipped }) : t("im_added", { n: ok.length }));
    }
    // learn what the user corrected, so the next dictation / photo is parsed better
    const aliases = picked.flatMap(({ i, v }) => {
      const out = [];
      if (i._learn) out.push(i._learn);
      else if (i._orig && i._orig !== v.name && i.source !== "image" && i.source !== "receipt") out.push({ alias: i._orig, name: v.name });
      return out;
    });
    if (aliases.length) { try { const r = await app.callWS({ type: "infinitix/shopping/learn", aliases }); app._cfg.shopping_aliases = r.aliases; } catch { /* learning is optional */ } }
    if (!historyOnly && !m.report.failed.length) { if (m.image?.url) URL.revokeObjectURL(m.image.url); Object.assign(m, { open: false, items: [], image: null, meta: null, error: null, report: null }); m.busy = false; const { reloadShopping } = await import("./shopping.js"); return app._shop?.eid === m.target ? reloadShopping(app) : app.render(); }
  } catch (err) { m.error = err?.message || String(err); }
  m.busy = false; app.render();
}

export const micButton = (app) => `<button class="btn" data-act="im-mic" aria-label="${esc(app.t("sm_voice"))}" title="${esc(app.t("sm_voice"))}">${S(app).listening ? "● " + esc(app.t("im_listening")) : "🎤"}</button>`;
export const smartTextButton = (app) => `<button class="btn" data-act="im-text">${esc(app.t("im_smart_text"))}</button>`;

// ------------------------------------------------------------------ spoken "add … to the shopping list" (INFINITIX Voice)
const HE_NUM = ["", "אחד", "שני", "שלושה", "ארבעה", "חמישה", "שישה", "שבעה", "שמונה", "תשעה", "עשרה"];
const countWords = (app, n) => (app.lang === "he" ? (n === 1 ? "מוצר אחד" : n <= 10 ? `${HE_NUM[n]} מוצרים` : `${n} מוצרים`) : app.lang === "ru" ? `${n} ${n === 1 ? "товар" : "товаров"}` : `${n} ${n === 1 ? "item" : "items"}`);
const joinNames = (app, names) => (names.length < 2 ? names.join("") : app.lang === "he" ? `${names.slice(0, -1).join(", ")} ו${names.at(-1)}` : app.lang === "ru" ? `${names.slice(0, -1).join(", ")} и ${names.at(-1)}` : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/**
 * Handles a spoken shopping request.  Returns null when the sentence is not one (the caller sends it to the conversation agent),
 * else {ok, reply}.  Confident items go to the configured default to-do list; anything uncertain opens the review screen and the
 * assistant asks instead of guessing.  A request id makes a retried (timed-out) request safe: it can never add the items twice.
 */
export async function voiceShopping(app, text, reqId, names = []) {
  const { t } = app, stripped = shoppingVoiceIntent(text, names);
  if (!stripped) return null;
  const { items } = parseShoppingText(stripped, dictionary(app), { source: "voice" });
  if (!items.length) return { ok: false, reply: t("vv_shop_none") };
  const eid = listIssue(app) ? "" : defaultEid(app);
  if (!eid) return { ok: false, reply: t("vv_shop_nolist") };
  const unsure = items.filter((i) => i.requiresReview || i.confidence < HIGH || !validateProposed(i));
  if (unsure.length) { startFromText(app, stripped, "voice"); return { ok: true, reply: t("vv_shop_unsure", { x: joinNames(app, unsure.map((i) => i.name)) }) }; }
  const claim = await app.callWS({ type: "infinitix/voice/claim", key: reqId });
  if (!claim.first) return { ok: true, reply: t("vv_shop_dup") };
  const cur = (await app.callWS({ type: "todo/item/list", entity_id: eid })).items || [];
  const have = new Set(cur.filter((x) => x.status === "needs_action").map((x) => baseName(x.summary).toLowerCase()));
  const ok = [], failed = [], skipped = [];
  for (const it of items) {
    const v = validateProposed(it);
    if (have.has(v.name.toLowerCase())) { skipped.push(v.name); continue; }
    try { await app._hass.callService("todo", "add_item", { item: summaryOf(v) }, { entity_id: eid }); ok.push(v.name); have.add(v.name.toLowerCase()); }
    catch { failed.push(v.name); }
  }
  const list = nameOfList(app, eid);
  let reply;
  if (!failed.length && ok.length) reply = t("vv_shop_done", { c: countWords(app, ok.length), x: joinNames(app, ok), l: list }) + (skipped.length ? " " + t("vv_shop_skipped", { x: joinNames(app, skipped) }) : "");
  else if (!failed.length) reply = t("vv_shop_allhave", { x: joinNames(app, skipped) });
  else reply = t("vv_shop_partial", { k: ok.length, n: items.length, x: joinNames(app, ok) || "-", f: joinNames(app, failed) });
  app.render();
  return { ok: !failed.length, reply, added: ok, failed };
}
