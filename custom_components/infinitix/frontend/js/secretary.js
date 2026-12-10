// Smart secretary (0.24.0): my day, calendar, tasks, home planning and the family - one place for the household's plans.
// Data lives on the server (infinitix/secretary/*); what a person sees follows each item's visibility. Pure date logic: secretary_logic.js.

import { esc } from "./util.js";
import { icon } from "./cards.js";
import {
  GROUPS, PICKUP_KINDS, conflicts, dayBuckets, dueReminders, groupOf, hebrewLabel, holidayKey, isClosed, isDone, isEvent, isShabbat,
  monthCells, nowIn, occurrences, shift,
} from "./secretary_logic.js";
import { buildICS, parseICS } from "./ics.js";
import { parseRequest } from "./secretary_parse.js";
import { homeSignals, recommendations, weatherNow, shabbatTimes } from "./secretary_signals.js";
import { shoppingEid } from "./mynotify.js";

const TABS = ["mine", "today", "calendar", "pickups", "tasks", "home", "members", "chat"];
const CHECKABLE = (item) => groupOf(item.kind) === "tasks" || PICKUP_KINDS.includes(item.kind) || item.kind === "routine";
const KIND_ICON = { event: "mdi:calendar-star", birthday: "mdi:cake-variant-outline", doctor: "mdi:stethoscope", school: "mdi:school-outline", sport: "mdi:run", hosting: "mdi:silverware-fork-knife", vacation: "mdi:beach", petvisit: "mdi:paw", meal: "mdi:food-outline", trip: "mdi:car-outline", holiday: "mdi:star-david", pickup: "mdi:car-hatchback", note: "mdi:note-text-outline", task: "mdi:checkbox-marked-circle-outline", health: "mdi:heart-pulse", document: "mdi:file-document-outline", pet: "mdi:paw", checklist: "mdi:format-list-checks", delivery: "mdi:package-variant", bill: "mdi:receipt-text-outline", care: "mdi:hand-heart-outline", maintenance: "mdi:wrench-outline", contact: "mdi:account-box-outline", routine: "mdi:refresh", notice: "mdi:bullhorn-outline" };

const fresh = () => ({ data: null, loading: false, error: null, tab: "mine", member: "", wall: false, q: "", draft: null, dv: 0, month: null, day: null, kind: "", filter: "open", tried: false, chat: { data: null, key: "core", tried: false, loading: false, timer: 0 } });
export const secState = (app) => (app._sec ||= fresh());
const tzOf = (app) => app._hass?.config?.time_zone || "Asia/Jerusalem";
const nowOf = (app) => nowIn(tzOf(app));
const locale = (app) => (app._lang === "he" ? "he-IL" : app._lang === "ru" ? "ru-RU" : "en-GB");
const items = (app) => secState(app).data?.items || [];
const members = (app) => secState(app).data?.members || [];
const memberName = (app, id) => members(app).find((m) => m.id === id)?.name || "";
const canEdit = (app, item) => { const d = secState(app).data; return !!d && (item.owner === d.me || (d.admin && item.scope !== "private")); };
const kindLabel = (t, k) => t(`seck_${k}`);
const canHandOver = (app, item) => { const d = secState(app).data; if (!d) return false; const cur = d.members.find((m) => m.id === item.assignee); return canEdit(app, item) || (!!cur && cur.user_id === d.me); };

export async function loadSecretary(app, force = false) {
  const s = secState(app);
  if (s.loading || (s.data && !force)) return;
  s.loading = true; s.tried = true;
  try { s.data = await app.callWS({ type: "infinitix/secretary/list" }); s.error = null; s.at = Date.now(); }
  catch (err) { s.error = err?.message || String(err); }
  s.loading = false;
  if (["secretary", "home"].includes(app._view.name)) app.render();
}

/** Other people add items too: re-read in the background when what we hold is older than a minute (checked whenever the screen draws). */
const stale = (s) => !s.loading && s.data && Date.now() - (s.at || 0) > 60000;

// ------------------------------------------------------------------ small pieces
function dayLabel(app, day) {
  const today = nowOf(app).date;
  const f = new Intl.DateTimeFormat(locale(app), { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${day}T12:00:00Z`));
  return day === today ? `${app.t("sec_today")} · ${f}` : f;
}

function meta(app, item, day, hit) {
  const { t } = app, bits = [];
  if (item.time) bits.push(item.end ? `\u202A${item.time}\u2013${item.end}\u202C` : `\u202A${item.time}\u202C`);  // keep the clock times left-to-right inside right-to-left text
  else if (item.date && isEvent(item)) bits.push(t("sec_all_day"));
  if (!PICKUP_KINDS.includes(item.kind) || !item.assignee) bits.push(kindLabel(t, item.kind));
  if (item.place) bits.push(item.place);
  if (item.assignee) bits.push(`${t("sec_who")}: ${memberName(app, item.assignee)}`);
  if (item.scope === "private") bits.push("🔒");
  if (item.repeat === "hebrew" && day) bits.push(hebrewLabel(day, app._lang));
  if (hit) bits.push(`⚠ ${t("sec_conflict")}`);
  return bits.filter(Boolean).join(" · ");
}

function row(app, item, day, { hit = false, showDay = false, lead = "" } = {}) {
  const { t } = app, done = isDone(item, day), edit = canEdit(app, item);
  const chk = CHECKABLE(item)
    ? `<button class="sec-chk" data-act="sec-done" data-id="${esc(item.id)}" data-day="${esc(day)}" data-v="${done ? "0" : "1"}" role="checkbox" aria-checked="${done}" aria-label="${esc(item.title)}"><span aria-hidden="true">${done ? "✓" : ""}</span></button>`
    : `<span class="sec-ic" aria-hidden="true">${icon(KIND_ICON[item.kind] || "mdi:calendar", "generic")}</span>`;
  return `<li class="sec-row ${done ? "done" : ""} ${hit ? "hit" : ""}">${chk}
    <div class="sec-main"><div class="sec-t">${esc(item.title)}</div><div class="sec-m">${lead ? `${esc(lead)} · ` : ""}${showDay && day ? `${esc(dayLabel(app, day))} · ` : ""}${esc(meta(app, item, day, hit))}</div>${item.note && (item.kind === "notice" || item.kind === "contact") ? `<div class="sec-n">${esc(item.note)}</div>` : ""}</div>
    ${item.assignee && canHandOver(app, item) ? `<button class="btn sec-hand" data-act="sec-hand" data-id="${esc(item.id)}">${esc(t("sec_hand"))}</button>` : ""}
    ${edit ? `<button class="iconbtn sec-ed" data-act="sec-edit" data-id="${esc(item.id)}" aria-label="${esc(t("sec_edit"))}: ${esc(item.title)}">${icon("mdi:pencil-outline", "generic")}</button>` : ""}</li>`;
}

const list = (rows) => `<ul class="sec-list">${rows.join("")}</ul>`;
const section = (title, body, cls = "") => body ? `<section class="sec-sec ${cls}"><h2>${esc(title)}</h2>${body}</section>` : "";

// ------------------------------------------------------------------ tabs
const sig = (n) => (n > 1 ? "s" : "");
const WX_ICON = { sunny: "☀️", "clear-night": "🌙", cloudy: "☁️", partlycloudy: "⛅", rainy: "🌧️", pouring: "🌧️", snowy: "❄️", windy: "💨", fog: "🌫️", lightning: "⛈️", "lightning-rainy": "⛈️", hail: "🌨️" };
const myMemberId = (app) => { const d = secState(app).data; return d?.members.find((m) => m.user_id && m.user_id === d.me)?.id || ""; };

/** What this screen shows: the whole household's items, narrowed to one family member, and in wall mode only what the family shares. */
function viewItems(app) {
  const s = secState(app);
  let r = items(app);
  if (s.wall) r = r.filter((i) => i.scope === "family");
  if (s.member) r = r.filter((i) => i.assignee === s.member || (i.audience || []).includes(s.member) || (i.scope === "family" && !i.assignee));
  return r;
}

function summaryCard(app, all, now) {
  const { t } = app, b = dayBuckets(all, now.date, now.time), events = b.today.filter((r) => isEvent(r.item)).length, open = all.filter((i) => groupOf(i.kind) === "tasks" && !isClosed(i)).length;
  const wx = weatherNow(app), lines = [`${esc(new Intl.DateTimeFormat(locale(app), { timeZone: tzOf(app), weekday: "long", day: "numeric", month: "long" }).format(new Date()))} · ${esc(t("sec_sum_counts", { e: events, t: open }))}`];
  if (wx && wx.temp !== null) lines.push(`${wx.state ? `${WX_ICON[wx.state] || ""} ${esc(t(`sw_${wx.state}`))} · ` : ""}<span dir="ltr">${Math.round(wx.temp)}${esc(wx.unit)}</span> <span class="muted small">${esc(t("sec_wx_src"))}</span>`);
  let sat = now.date; while (!isShabbat(sat)) sat = shift(sat, 1);
  const holiday = holidayKey(sat), shab = shabbatTimes(app), fmt = (d) => d ? new Intl.DateTimeFormat(locale(app), { timeZone: tzOf(app), hour: "2-digit", minute: "2-digit" }).format(d) : "";
  lines.push(`${esc(t("sec_shab_next", { date: dayLabel(app, sat) }))}${holiday ? ` · ${esc(t(`sech_${holiday}`))}` : ""}`);
  lines.push(shab ? `<span class="muted small">${esc([shab.candle ? t("sec_shab_in", { at: fmt(shab.candle) }) : "", shab.havdalah ? t("sec_shab_out", { at: fmt(shab.havdalah) }) : ""].filter(Boolean).join(" · "))}</span>` : `<span class="muted small">${esc(t("sec_shab_note"))}</span>`);
  return `<section class="panel sec-sum"><h2>${esc(t("sec_sum_h"))}</h2>${lines.map((l) => `<div>${l}</div>`).join("")}</section>`;
}

function smartBox(app) {
  const { t } = app, s = secState(app), SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const preview = s.draft ? `<div class="sec-draft"><h3>${esc(t("sec_draft_h"))}</h3>${s.draft.length ? `<ul class="sec-list">${s.draft.map((d) => d.type === "shop"
    ? `<li class="sec-row"><span class="sec-ic" aria-hidden="true">${icon("mdi:cart-outline", "generic")}</span><div class="sec-main"><div class="sec-t">${esc(d.names.join(", "))}</div><div class="sec-m">${esc(t("sec_draft_shop"))}</div></div></li>`
    : `<li class="sec-row"><span class="sec-ic" aria-hidden="true">${icon(KIND_ICON[d.kind] || "mdi:calendar", "generic")}</span><div class="sec-main"><div class="sec-t">${esc(d.title)}</div><div class="sec-m">${esc([kindLabel(t, d.kind), d.date ? dayLabel(app, d.date) : "", d.time].filter(Boolean).join(" · "))}</div></div></li>`).join("")}</ul>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="sec-draft-ok">${esc(t("sec_draft_ok"))}</button><button class="btn" data-act="sec-draft-x">${esc(t("sec_draft_x"))}</button></div>
    <p class="muted small">${esc(t("sec_draft_note"))}</p>` : `<p class="note" role="status">${esc(t("sec_draft_none"))}</p>`}</div>` : "";
  return `<details class="panel sec-smart" ${s.draft || s.smartOpen ? "open" : ""}><summary>${esc(t("sec_smart"))}</summary>
    <label class="label" for="sec-req">${esc(t("sec_smart_lbl"))}</label><textarea id="sec-req" class="input" rows="2" placeholder="${esc(t("sec_smart_ph"))}">${esc(s.reqText || "")}</textarea>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="sec-draft">${esc(t("sec_draft_make"))}</button>${SR ? `<button class="btn" data-act="sec-dict">🎙 ${esc(t("sec_dictate"))}</button>` : ""}</div>${preview}</details>`;
}

function quickActions(app) {
  const { t } = app, q = [["event", "mdi:calendar-plus", "sec_qa_event"], ["task", "mdi:checkbox-marked-circle-outline", "sec_qa_task"], ["shop", "mdi:cart-outline", "sec_qa_shop"], ["remind", "mdi:bell-outline", "sec_qa_remind"]];
  return `<div class="sec-qa">${q.map(([k, ic, key]) => `<button class="btn" data-act="sec-quick" data-k="${k}"><span aria-hidden="true">${icon(ic, "generic")}</span>${esc(t(key))}</button>`).join("")}</div>`;
}

function mineTab(app) {
  const { t } = app, s = secState(app), now = nowOf(app), all = viewItems(app), wall = s.wall;
  const b = dayBuckets(all, now.date, now.time), due = dueReminders(all, now.date, now.time), hits = conflicts(b.today);
  const day = s.dv ? shift(now.date, 1) : now.date;
  const agenda = occurrences(all.filter((i) => i.kind !== "note"), day, 1);
  const openTasks = all.filter((i) => groupOf(i.kind) === "tasks" && !isClosed(i)).sort((a, c) => (a.date || "9999").localeCompare(c.date || "9999"));
  const recs = wall ? [] : recommendations(app, homeSignals(app), t).filter((r) => !items(app).some((i) => groupOf(i.kind) === "tasks" && !isClosed(i) && i.note === r.key));
  s.recs = recs;
  const mineId = s.member || myMemberId(app), mine = mineId ? items(app).filter((i) => i.assignee === mineId && !isClosed(i)) : [];
  return `${wall ? `<p class="note" role="status">${esc(t("sec_wall_note"))}</p>` : smartBox(app)}${summaryCard(app, all, now)}${wall ? "" : quickActions(app)}
    ${due.length ? `<div class="panel sec-due" role="status"><h2>${esc(t("sec_reminders"))}</h2>${list(due.map(({ item, day: d, minsUntil }) => row(app, item, d, { lead: t("sec_lead_in", { n: minsUntil }) })))}</div>` : ""}
    ${b.overdue.length ? section(t("sec_overdue"), list(b.overdue.map((r) => row(app, r.item, r.day, { showDay: true }))), "sec-late") : ""}
    <section class="panel sec-agenda"><div class="row spread"><h2>${esc(t("sec_agenda"))}</h2><div class="row" role="group" style="gap:6px">${[0, 1].map((n) => `<button class="chip" data-act="sec-dv" data-v="${n}" aria-pressed="${s.dv === n}">${esc(t(n ? "sec_day_tomorrow" : "sec_day_today"))}</button>`).join("")}</div></div>
      ${agenda.length ? list(agenda.map((r) => row(app, r.item, r.day, { hit: !s.dv && hits.has(r.item.id) }))) : `<p class="muted">${esc(t("sec_nothing"))}</p>`}
      <button class="btn" data-act="sec-tab" data-v="calendar">${esc(t("sec_all_cal"))}</button></section>
    <section class="panel sec-open"><div class="row spread"><h2>${esc(t("sec_open_tasks"))}</h2><span class="badge">${openTasks.length}</span></div>
      ${openTasks.length ? list(openTasks.slice(0, 5).map((i) => row(app, i, i.date || now.date, { showDay: !!i.date }))) : `<p class="muted">${esc(t("sec_nothing"))}</p>`}
      <button class="btn" data-act="sec-tab" data-v="tasks">${esc(t("sec_all_tasks"))}</button></section>
    ${recs.length ? `<section class="panel sec-recs"><div class="row spread"><h2>${esc(t("sec_recs"))}</h2><span class="muted small">${esc(t("sec_recs_d"))}</span></div>${list(recs.map((r, i) => `<li class="sec-row"><span class="sec-ic" aria-hidden="true">${icon("mdi:lightbulb-on-outline", "generic")}</span><div class="sec-main"><div class="sec-t">${esc(r.title)}</div><div class="sec-m">${esc(r.detail)}</div></div><button class="btn" data-act="sec-rec" data-i="${i}">${esc(t("sec_rec_make"))}</button></li>`))}</section>` : ""}
    ${wall ? "" : `<details class="panel sec-assign"><summary>${esc(t("sec_assign"))}${mine.length ? ` <span class="badge">${mine.length}</span>` : ""}</summary>${mine.length ? list(mine.map((i) => row(app, i, i.date || now.date, { showDay: !!i.date }))) : `<p class="muted">${esc(t("sec_assign_none"))}</p>`}</details>`}`;
}

function todayTab(app) {
  const { t } = app, g = homeSignals(app, { max: 6 }), lines = [];
  if (g.lightsOn) lines.push(t("sth_lights", { n: g.lightsOn }));
  if (g.coversOpen) lines.push(t("sth_covers", { n: g.coversOpen }));
  if (g.openDoorsTotal) lines.push(t("sth_doors", { n: g.openDoorsTotal }) + `: ${g.openDoors.map((x) => x.name).join(", ")}`);
  if (g.lowBatteryTotal) lines.push(t("sth_batt", { n: g.lowBatteryTotal }) + `: ${g.lowBattery.map((x) => `${x.name} (${x.pct}%)`).join(", ")}`);
  if (g.unavailableTotal) lines.push(t("sth_off", { n: g.unavailableTotal }) + `: ${g.unavailable.map((x) => x.name).join(", ")}`);
  return `<section class="panel"><h2>${esc(t("sec_today_tab"))}</h2>${lines.length ? `<ul class="sec-list">${lines.map((l) => `<li class="sec-row"><div class="sec-main"><div class="sec-t">${esc(l)}</div></div></li>`).join("")}</ul>` : `<p class="muted">${esc(t("sth_ok"))}</p>`}<p class="muted small">${esc(t("sth_src"))}</p></section>`;
}

function pickupsTab(app) {
  const { t } = app, now = nowOf(app), rows = occurrences(viewItems(app).filter((i) => PICKUP_KINDS.includes(i.kind)), now.date, 14);
  return rows.length ? list(rows.map((r) => row(app, r.item, r.day, { showDay: true }))) : `<p class="muted sec-empty">${esc(t("sec_pick_none"))}</p>`;
}

function searchTab(app) {
  const { t } = app, s = secState(app), now = nowOf(app), q = s.q.trim().toLowerCase();
  const hits = viewItems(app).filter((i) => `${i.title} ${i.note || ""} ${i.place || ""}`.toLowerCase().includes(q));
  return `<section class="panel"><div class="row spread"><h2>${esc(t("sec_search_res", { n: hits.length }))}</h2><button class="btn" data-act="sec-q-clear">${esc(t("sec_clear"))}</button></div>${hits.length ? list(hits.slice(0, 60).map((i) => row(app, i, i.date || now.date, { showDay: !!i.date }))) : `<p class="muted">${esc(t("sec_nothing"))}</p>`}</section>`;
}

function calendarTab(app) {
  const { t } = app, s = secState(app), now = nowOf(app);
  const [ty, tm] = now.date.split("-").map(Number);
  s.month ||= { y: ty, m: tm - 1 };
  s.day ||= now.date;
  const cells = monthCells(s.month.y, s.month.m);
  const pool = s.kind === "pickups" ? items(app).filter((i) => PICKUP_KINDS.includes(i.kind)) : items(app).filter((i) => groupOf(i.kind) === "calendar" || (groupOf(i.kind) === "tasks" && i.date) || i.kind === "maintenance");
  const first = cells.find(Boolean), span = cells.filter(Boolean).length;
  const rows = occurrences(pool, first, span);
  const byDay = new Map();
  for (const r of rows) (byDay.get(r.day) || byDay.set(r.day, []).get(r.day)).push(r);
  const hol = new Map();   // Jewish holidays are drawn from the Hebrew calendar, not stored
  if (s.kind !== "pickups") for (let i = 0; i < span; i++) { const d = shift(first, i), k = holidayKey(d); if (k) hol.set(d, k); }
  const title = new Intl.DateTimeFormat(locale(app), { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(Date.UTC(s.month.y, s.month.m, 1, 12)));
  const wd = new Intl.DateTimeFormat(locale(app), { timeZone: "UTC", weekday: "narrow" });
  const heads = [0, 1, 2, 3, 4, 5, 6].map((d) => `<span class="cal-h" aria-hidden="true">${esc(wd.format(new Date(Date.UTC(2026, 11, 6 + d, 12))))}</span>`).join("");
  const grid = cells.map((d) => {
    if (!d) return `<span class="cal-c empty"></span>`;
    const n = (byDay.get(d)?.length || 0) + (hol.has(d) ? 1 : 0), num = Number(d.slice(8));
    return `<button class="cal-c ${d === s.day ? "sel" : ""} ${d === now.date ? "today" : ""}" data-act="sec-day" data-day="${d}" aria-pressed="${d === s.day}" aria-label="${esc(dayLabel(app, d))}${n ? `, ${n}` : ""}"><b>${num}</b>${n ? `<i class="cal-dot" aria-hidden="true">${n > 3 ? "•••" : "•".repeat(n)}</i>` : ""}</button>`;
  }).join("");
  const dayRows = byDay.get(s.day) || [];
  const hits = conflicts(dayRows);
  const holRow = hol.has(s.day) ? `<li class="sec-row sec-hol"><span class="sec-ic" aria-hidden="true">${icon("mdi:star-david", "generic")}</span><div class="sec-main"><div class="sec-t">${esc(t(`sech_${hol.get(s.day)}`))}</div></div></li>` : "";
  const shabbat = isShabbat(s.day) ? ` · ${t("sech_shabbat")}` : "";
  return `<div class="sec-filter row" role="group" aria-label="${esc(t("sec_calendar"))}">
      <button class="chip" data-act="sec-kind" data-v="" aria-pressed="${s.kind !== "pickups"}">${esc(t("sec_all_kinds"))}</button>
      <button class="chip" data-act="sec-kind" data-v="pickups" aria-pressed="${s.kind === "pickups"}">${esc(t("sec_pickups"))}</button></div>
    <div class="cal-head"><button class="iconbtn" data-act="sec-month" data-by="-1" aria-label="${esc(t("sec_prev"))}">${icon("mdi:chevron-right", "generic")}</button>
      <div class="cal-title">${esc(title)}</div><button class="iconbtn" data-act="sec-month" data-by="1" aria-label="${esc(t("sec_next"))}">${icon("mdi:chevron-left", "generic")}</button>
      <button class="btn" data-act="sec-today">${esc(t("sec_today_btn"))}</button></div>
    <div class="cal-grid" role="group" aria-label="${esc(title)}">${heads}${grid}</div>
    ${section(`${dayLabel(app, s.day)}${app._lang === "he" ? ` · ${hebrewLabel(s.day, "he")}` : ""}${shabbat}`, dayRows.length || holRow ? `<ul class="sec-list">${holRow}${dayRows.map((r) => row(app, r.item, r.day, { hit: hits.has(r.item.id) })).join("")}</ul>` : `<p class="muted">${esc(t("sec_empty_day"))}</p>`)}
    <div class="row sec-io"><button class="btn" data-act="sec-import">${esc(t("sec_import"))}</button><button class="btn" data-act="sec-export">${esc(t("sec_export"))}</button>
      <input type="file" accept=".ics,text/calendar" data-act="sec-file" hidden aria-hidden="true" tabindex="-1"></div>`;
}

function tasksTab(app) {
  const { t } = app, s = secState(app), now = nowOf(app);
  const all = items(app).filter((i) => groupOf(i.kind) === "tasks");
  const shown = all.filter((i) => (s.filter === "done" ? isClosed(i) : s.filter === "all" ? true : !isClosed(i)));
  const rank = (i) => (i.date && i.date < now.date && !isClosed(i) ? 0 : i.date ? 1 : 2);
  shown.sort((a, b) => rank(a) - rank(b) || (a.date || "9999").localeCompare(b.date || "9999") || a.title.localeCompare(b.title));
  const chips = ["open", "done", "all"].map((f) => `<button class="chip" data-act="sec-filter" data-v="${f}" aria-pressed="${s.filter === f}">${esc(t(`sec_${f}`))}</button>`).join("");
  return `<div class="sec-filter row" role="group">${chips}</div>${shown.length ? list(shown.map((i) => row(app, i, i.date || now.date, { showDay: !!i.date }))) : `<p class="muted sec-empty">${esc(t("sec_nothing"))}</p>`}`;
}

function homeTab(app) {
  const { t } = app, now = nowOf(app);
  const mine = items(app).filter((i) => groupOf(i.kind) === "home");
  const contacts = mine.filter((i) => i.kind === "contact"), rest = mine.filter((i) => i.kind !== "contact");
  rest.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  const out = section(t("seck_maintenance"), rest.length ? list(rest.map((i) => row(app, i, i.date || now.date, { showDay: !!i.date }))) : "") + section(t("seck_contact"), contacts.length ? list(contacts.map((i) => row(app, i, ""))) : "");
  return out || `<p class="muted sec-empty">${esc(t("sec_nothing"))}</p>`;
}

function membersTab(app) {
  const { t } = app, d = secState(app).data, admin = d?.admin;
  const people = members(app).map((m) => `<li class="sec-row"><span class="sec-ic" aria-hidden="true">${icon(m.role === "child" ? "mdi:account-child-outline" : "mdi:account-outline", "generic")}</span>
    <div class="sec-main"><div class="sec-t">${esc(m.name)}</div><div class="sec-m">${esc(t(`secrole_${m.role}`))}${m.user_id && m.user_id === d.me ? " · ✓" : ""}</div></div>
    ${admin ? `<button class="iconbtn sec-ed" data-act="sec-person" data-id="${esc(m.id)}" aria-label="${esc(t("sec_person_edit"))}: ${esc(m.name)}">${icon("mdi:pencil-outline", "generic")}</button>` : ""}</li>`);
  const notices = items(app).filter((i) => i.kind === "notice");
  return section(t("sec_members"), people.length ? list(people) : `<p class="muted">${esc(t("sec_nothing"))}</p>`)
    + (admin ? `<div class="row"><button class="btn" data-act="sec-person" data-id="">+ ${esc(t("sec_person_add"))}</button></div>` : `<p class="muted small">${esc(t("sec_admin_only"))}</p>`)
    + section(t("sec_notices"), notices.length ? list(notices.map((i) => row(app, i, ""))) : "");
}

// ------------------------------------------------------------------ family chat
const fmtAt = (app, at) => { const d = new Date(at); return Number.isNaN(+d) ? "" : new Intl.DateTimeFormat(locale(app), { timeZone: tzOf(app), dateStyle: "short", timeStyle: "short" }).format(d); };

async function loadChat(app, force = false) {
  const c = secState(app).chat;
  if (c.loading || (c.data && !force)) return;
  c.loading = true; c.tried = true;
  try { c.data = (await app.callWS({ type: "infinitix/chat/list" })).chats; c.error = null; }
  catch (err) { c.error = err?.message || String(err); }
  c.loading = false;
  const inChat = app._view.name === "secretary" && secState(app).tab === "chat";
  if (inChat) { const box = app._app.querySelector("[data-chat-posts]"); if (box && !c.dirty) box.innerHTML = postsHTML(app); else if (!box) app.render(); }
}

function postsHTML(app) {
  const c = secState(app).chat, chat = c.data?.[c.key], me = secState(app).data?.me, { t } = app;
  if (!chat?.posts.length) return `<p class="muted">${esc(t("sec_chat_empty"))}</p>`;
  return `<ul class="sec-list chat-posts">${chat.posts.map((p) => `<li class="chat-post ${p.author === me ? "mine" : ""}"><div class="chat-meta"><b>${esc(p.name)}</b> <time>${esc(fmtAt(app, p.at))}</time>${p.author === me ? `<button class="iconbtn chat-del" data-act="sec-chat-del" data-id="${esc(p.id)}" aria-label="${esc(t("sec_delete"))}">${icon("mdi:delete-outline", "generic")}</button>` : ""}</div><p>${esc(p.text)}</p></li>`).join("")}</ul>`;
}

function chatTab(app) {
  const { t } = app, s = secState(app), c = s.chat, d = s.data;
  if (!c.tried && !c.loading) loadChat(app, true);
  if (!c.timer) c.timer = setInterval(() => { if (app._view.name === "secretary" && secState(app).tab === "chat") loadChat(app, true); else { clearInterval(c.timer); c.timer = 0; } }, 15000);
  const chat = c.data?.[c.key];
  const tabs = ["core", "extended"].map((k) => `<button class="chip" data-act="sec-chat" data-v="${k}" aria-pressed="${c.key === k}">${esc(t(`sec_chat_${k}`))}</button>`).join("");
  if (!chat) return `<div class="sec-filter row" role="group">${tabs}</div><p class="muted" role="status">…</p>`;
  const names = chat.members.map((id) => memberName(app, id)).filter(Boolean);
  const admin = d?.admin;
  return `<div class="sec-filter row" role="group" aria-label="${esc(t("sec_chat"))}">${tabs}</div>
    <div class="row" style="flex-wrap:wrap;gap:6px">${names.map((n) => `<span class="tag">${esc(n)}</span>`).join("") || `<span class="muted">${esc(t("sec_chat_nobody"))}</span>`}${admin ? `<button class="btn" data-act="sec-chat-cfg">${esc(t("sec_chat_cfg"))}</button>` : ""}</div>
    ${chat.joined ? `${chat.link ? `<p><a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(chat.link)}">${esc(t("sec_chat_wa"))}</a></p>` : ""}
      <div data-chat-posts aria-live="polite">${postsHTML(app)}</div>
      <div class="chat-compose"><textarea class="input" id="sec-msg" maxlength="1000" rows="2" aria-label="${esc(t("sec_chat_msg"))}" placeholder="${esc(t("sec_chat_msg"))}"></textarea><button class="btn primary" data-act="sec-chat-send">${esc(t("sec_chat_send"))}</button></div>`
      : `<p class="muted">${esc(t(chat.members.length ? "sec_chat_notin" : "sec_chat_setup"))}</p>`}
    <p class="muted small">${esc(t("sec_chat_note"))}</p>`;
}

function openChatCfg(app) {
  const { t } = app, c = secState(app).chat, chat = c.data[c.key];
  app.openModal({
    title: t("sec_chat_cfg"),
    body: `<div class="field"><div class="label">${esc(t("sec_chat_people"))}</div>${members(app).map((m) => `<label class="row" style="min-height:44px;justify-content:flex-start"><input type="checkbox" class="chk" data-mf="m_${esc(m.id)}" ${chat.members.includes(m.id) ? "checked" : ""}> ${esc(m.name)}${m.user_id ? "" : ` <small class="muted">(${esc(t("sec_chat_nolink"))})</small>`}</label>`).join("") || `<p class="muted">${esc(t("sec_nothing"))}</p>`}</div>
      ${field(t("sec_chat_link"), inp("link", chat.link, "url", 'placeholder="https://chat.whatsapp.com/…"'))}<p class="muted small">${esc(t("sec_chat_link_note"))}</p>`,
    actions: [{ id: "cancel", label: t("sec_cancel") }, { id: "save", label: t("sec_save"), cls: "primary" }],
    onAction: async (id, f) => {
      if (id === "cancel") return true;
      try {
        await app.callWS({ type: "infinitix/chat/config", chat: c.key, members: members(app).filter((m) => f[`m_${m.id}`]).map((m) => m.id), link: String(f.link || "").trim() });
        await loadChat(app, true); app.render(); return true;
      } catch (err) { app.toast(err?.message || String(err), true); return false; }
    },
  });
}

// ------------------------------------------------------------------ calendar files, hand-over
function exportICS(app) {
  const rows = items(app).filter((i) => i.date && (groupOf(i.kind) === "calendar" || groupOf(i.kind) === "tasks" || i.kind === "maintenance"));
  const blob = new Blob([buildICS(rows, { calName: app._cfg?.home?.name || "INFINITIX" })], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "infinitix-calendar.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function readICS(app, el) {
  const { t } = app, file = el.files?.[0];
  el.value = "";
  if (!file) return;
  if (file.size > 1_000_000) return app.toast(t("sec_imp_big"), true);
  const { items: found, skipped } = parseICS(await file.text(), tzOf(app));
  if (!found.length) return app.toast(t("sec_imp_none"), true);
  app.openModal({
    title: t("sec_import"),
    body: `<p>${esc(t("sec_imp_found", { n: found.length }))}${skipped ? ` ${esc(t("sec_imp_skipped", { n: skipped }))}` : ""}</p>
      ${field(t("sec_f_scope"), sel("scope", ["family", "private"].map((x) => [x, t(`secs_${x}`)]), "family"))}<p class="muted small">${esc(t("sec_imp_note"))}</p>`,
    actions: [{ id: "cancel", label: t("sec_cancel") }, { id: "go", label: t("sec_import"), cls: "primary" }],
    onAction: async (id, f) => {
      if (id === "cancel") return true;
      try {
        const r = await app.callWS({ type: "infinitix/secretary/import", items: found, scope: f.scope || "family" });
        app.toast(t("sec_imp_done", { n: r.added }));
        await loadSecretary(app, true); app.render(); return true;
      } catch (err) { app.toast(err?.message || String(err), true); return false; }
    },
  });
}

function openHandOver(app, item) {
  const { t } = app;
  app.openModal({
    title: t("sec_hand"), body: `<p><b>${esc(item.title)}</b></p>${field(t("sec_f_assignee"), sel("who", [["", t("sec_none")], ...members(app).map((m) => [m.id, m.name])], item.assignee))}`,
    actions: [{ id: "cancel", label: t("sec_cancel") }, { id: "go", label: t("sec_hand"), cls: "primary" }],
    onAction: async (id, f) => {
      if (id === "cancel") return true;
      try { await app.callWS({ type: "infinitix/secretary/assign", item_id: item.id, assignee: f.who || "" }); await loadSecretary(app, true); app.render(); return true; }
      catch (err) { app.toast(err?.message || String(err), true); return false; }
    },
  });
}

const TAB_BODY = { mine: mineTab, today: todayTab, pickups: pickupsTab, calendar: calendarTab, tasks: tasksTab, home: homeTab, members: membersTab, chat: chatTab };

export function renderSecretary(app) {
  const { t } = app, s = secState(app);
  if ((!s.data && !s.loading && !s.tried) || stale(s)) loadSecretary(app, true);
  const tabs = TABS.map((k) => `<button class="chip" data-act="sec-tab" data-v="${k}" aria-pressed="${s.tab === k}">${esc(t(k === "today" ? "sec_today_tab" : k === "pickups" ? "sec_pickups" : `sec_${k}`))}</button>`).join("")
    + `<button class="chip" data-act="mn-shop">${esc(t("sec_shop"))}</button>`;
  const body = s.error ? `<p class="muted" role="alert">${esc(s.error)}</p>` : !s.data ? `<p class="muted" role="status">…</p>` : s.q.trim() ? searchTab(app) : TAB_BODY[s.tab](app);
  const mem = s.data?.members || [];
  const hero = s.data ? `<section class="panel sec-hero"><div class="row" style="gap:12px"><span class="sec-hero-ic" aria-hidden="true">${icon("mdi:calendar-check-outline", "generic")}</span><div><h1 style="margin:0">${esc(t(s.tab === "today" ? "sec_today_tab" : s.tab === "pickups" ? "sec_pickups" : `sec_${s.tab}`))}</h1><div class="muted small">${esc(t("sec_title"))}</div></div></div>
    <div class="row" style="gap:8px;flex-wrap:wrap">${mem.length ? `<label class="sr-only" for="sec-who">${esc(t("sec_who"))}</label><select id="sec-who" class="input" data-act="sec-member" style="flex:1;min-width:140px"><option value="">${esc(t("sec_all_family"))}</option>${mem.map((m) => `<option value="${esc(m.id)}" ${s.member === m.id ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select>` : ""}
      <button class="btn" data-act="sec-wall" aria-pressed="${s.wall}">${esc(t("sec_wall"))}</button>${s.wall ? "" : `<button class="btn primary" data-act="sec-add">+ ${esc(t("sec_add"))}</button>`}</div>
    <div class="row" style="gap:8px"><label class="sr-only" for="sec-q">${esc(t("sec_search"))}</label><input id="sec-q" class="input" type="search" data-act="sec-q" placeholder="${esc(t("sec_search"))}" value="${esc(s.q)}" style="flex:1;min-width:0"></div></section>` : `<h1>${esc(t("sec_title"))}</h1>`;
  return `<div class="page sec-page">${hero}<div class="sec-tabs row" role="group" aria-label="${esc(t("sec_title"))}">${tabs}</div>${body}<p class="muted small">${esc(t("sec_footnote"))}</p></div>`;
}

/** A short "my day" card for the home screen: reminders and today only. */
export function secretaryCardHTML(app) {
  const { t } = app, s = secState(app);
  if ((!s.tried && !s.loading) || stale(s)) loadSecretary(app, true);
  if (!s.data) return "";
  const now = nowOf(app), all = items(app), due = dueReminders(all, now.date, now.time), b = dayBuckets(all, now.date, now.time);
  const rows = [...due.map((d) => ({ item: d.item, day: d.day })), ...b.overdue, ...b.today].filter((r, i, a) => a.findIndex((x) => x.item.id === r.item.id) === i).slice(0, 4);
  return `<section class="panel sec-card" data-sec-card><div class="row spread"><h2 class="sec-card-h">${esc(t("sec_mine"))}</h2><button class="btn" data-act="sec-open">${esc(t("sec_title"))}</button></div>
    ${rows.length ? list(rows.map((r) => row(app, r.item, r.day))) : `<p class="muted">${esc(t("sec_nothing"))}</p>`}</section>`;
}

// ------------------------------------------------------------------ editor
const sel = (name, opts, value) => `<select class="input" data-mf="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
const field = (label, body) => `<div class="field"><label class="label">${esc(label)}</label>${body}</div>`;
const inp = (name, v, type = "text", extra = "") => `<input class="input" data-mf="${name}" type="${type}" value="${esc(v ?? "")}" ${extra}>`;

function editorBody(app, it) {
  const { t } = app, mem = members(app);
  const kinds = Object.entries(GROUPS).flatMap(([g, ks]) => ks.map((k) => [k, `${kindLabel(t, k)}`]));
  const taskish = groupOf(it.kind) === "tasks";
  return `${field(t("sec_f_kind"), sel("kind", kinds, it.kind))}${field(t("sec_f_title"), inp("title", it.title, "text", 'maxlength="140" required'))}
    <div class="row" style="gap:8px;flex-wrap:wrap">${field(t("sec_f_date"), inp("date", it.date, "date"))}${field(t("sec_f_time"), inp("time", it.time, "time"))}${field(t("sec_f_end"), inp("end", it.end, "time"))}</div>
    <div class="row" style="gap:8px;flex-wrap:wrap">${field(t("sec_f_repeat"), sel("repeat", ["none", "daily", "weekly", "monthly", "yearly", "hebrew"].map((r) => [r, t(`secr_${r}`)]), it.repeat))}
    ${field(t("sec_f_remind"), sel("lead", [0, 15, 30, 60, 1440, 10080].map((n) => [n, t(`secl_${n}`)]), it.lead))}</div>
    ${field(t("sec_f_scope"), sel("scope", ["family", "selected", "private"].map((x) => [x, t(`secs_${x}`)]), it.scope))}
    ${mem.length ? `<div class="field"><div class="label">${esc(t("sec_f_audience"))}</div>${mem.map((m) => `<label class="row" style="min-height:44px;justify-content:flex-start"><input type="checkbox" class="chk" data-mf="aud_${esc(m.id)}" ${it.audience?.includes(m.id) ? "checked" : ""}> ${esc(m.name)}</label>`).join("")}</div>
      ${field(t("sec_f_assignee"), sel("assignee", [["", t("sec_none")], ...mem.map((m) => [m.id, m.name])], it.assignee))}` : ""}
    ${field(t("sec_f_place"), inp("place", it.place, "text", 'maxlength="140"'))}${taskish ? field(t("sec_f_status"), sel("status", ["open", "progress", "waiting", "done", "canceled"].map((x) => [x, t(`secst_${x}`)]), it.status)) : ""}
    ${field(t("sec_f_note"), `<textarea class="input" data-mf="note" maxlength="800" rows="3">${esc(it.note || "")}</textarea>`)}<p class="muted small">${esc(t("sec_private_note"))}</p>`;
}

function openEditor(app, item) {
  const { t } = app, s = secState(app), editing = !!item?.id;
  const it = { kind: "task", title: "", date: s.tab === "calendar" ? s.day || "" : "", time: "", end: "", repeat: "none", lead: 0, scope: "family", audience: [], assignee: "", place: "", note: "", status: "open", ...item };
  app.openModal({
    title: editing ? t("sec_edit") : t("sec_new"), wide: true, body: editorBody(app, it),
    actions: [...(editing && canEdit(app, it) ? [{ id: "del", label: t("sec_delete"), cls: "danger" }] : []), { id: "cancel", label: t("sec_cancel") }, { id: "save", label: t("sec_save"), cls: "primary" }],
    onAction: async (id, f) => {
      if (id === "cancel") return true;
      try {
        if (id === "del") {
          if (!(await app._confirm(t("sec_confirm_del")))?.ok) return false;
          await app.callWS({ type: "infinitix/secretary/delete", item_id: it.id });
        } else {
          if (!String(f.title || "").trim()) { app.toast(t("sec_need_title"), true); return false; }
          const audience = members(app).filter((m) => f[`aud_${m.id}`]).map((m) => m.id);
          const item = { ...(editing ? { id: it.id, completions: it.completions } : {}), kind: f.kind, title: f.title, date: f.date, time: f.time, end: f.end, repeat: f.repeat, lead: Number(f.lead), scope: f.scope, audience, assignee: f.assignee || "", place: f.place, note: f.note, status: f.status || it.status };
          await app.callWS({ type: "infinitix/secretary/save", item });
          app.toast(t("sec_saved"));
        }
        await loadSecretary(app, true);
        app.render();
        return true;
      } catch (err) { app.toast(err?.message || String(err), true); return false; }
    },
  });
}

async function openPerson(app, id) {
  const { t } = app, m = members(app).find((x) => x.id === id) || { name: "", role: "adult", user_id: "" };
  let users = [];
  try { users = (await app.callWS({ type: "config/auth/list" })).filter((u) => u.is_active && !u.system_generated); } catch { /* the list is only a convenience */ }
  app.openModal({
    title: id ? t("sec_person_edit") : t("sec_person_add"),
    body: `${field(t("sec_person_name"), inp("name", m.name, "text", 'maxlength="30"'))}${field(t("sec_person_role"), sel("role", ["adult", "child", "guest", "other"].map((r) => [r, t(`secrole_${r}`)]), m.role))}
      ${field(t("sec_person_user"), sel("user_id", [["", t("sec_person_none")], ...users.map((u) => [u.id, u.name])], m.user_id))}`,
    actions: [...(id ? [{ id: "del", label: t("sec_delete"), cls: "danger" }] : []), { id: "cancel", label: t("sec_cancel") }, { id: "save", label: t("sec_save"), cls: "primary" }],
    onAction: async (act, f) => {
      if (act === "cancel") return true;
      try {
        if (act === "del") {
          if (!(await app._confirm(t("sec_confirm_del")))?.ok) return false;
          await app.callWS({ type: "infinitix/secretary/member_delete", item_id: id });
        } else {
          if (!String(f.name || "").trim()) { app.toast(t("sec_need_title"), true); return false; }
          await app.callWS({ type: "infinitix/secretary/member_save", member: { ...(id ? { id } : {}), name: f.name, role: f.role, user_id: f.user_id } });
        }
        await loadSecretary(app, true);
        app.render();
        return true;
      } catch (err) { app.toast(err?.message || String(err), true); return false; }
    },
  });
}

// ------------------------------------------------------------------ actions
const BLANK = { date: "", time: "", end: "", repeat: "none", lead: 0, scope: "family", audience: [], assignee: "", place: "", note: "", status: "open" };

function quickAdd(app, k) {
  const { t } = app, today = nowOf(app).date;
  if (k === "event") return openEditor(app, { kind: "event", date: today });
  if (k === "task") return openEditor(app, { kind: "task" });
  if (k === "remind") return openEditor(app, { kind: "task", date: today, lead: 15 });
  return app.openModal({ title: t("sec_qa_shop"), body: `<div class="field"><label class="label">${esc(t("sec_shop_lbl"))}</label><input class="input" data-mf="names" maxlength="300" placeholder="${esc(t("sec_shop_ph"))}"></div>`,
    actions: [{ id: "cancel", label: t("sec_cancel") }, { id: "go", label: t("sec_save"), cls: "primary" }],
    onAction: async (id, f) => {
      if (id !== "go") return true;
      const names = String(f.names || "").split(/[,،]/).map((x) => x.trim()).filter(Boolean);
      if (!names.length) { app.toast(t("sec_need_title"), true); return false; }
      return (await addShopping(app, names)) >= 0;
    } });
}

/** Into the household's shopping list when there is one, otherwise as tasks.  Returns how many were added, or -1 when a call failed. */
async function addShopping(app, names) {
  const { t } = app, eid = shoppingEid(app);
  try {
    for (const n of names) {
      if (eid) await app._hass.callService("todo", "add_item", { item: n }, { entity_id: eid });
      else await app.callWS({ type: "infinitix/secretary/save", item: { ...BLANK, kind: "task", title: `${t("sec_qa_shop")}: ${n}` } });
    }
    app.toast(t("sec_draft_saved", { n: names.length })); if (!eid) await loadSecretary(app, true); app.render(); return names.length;
  } catch (err) { app.toast(err?.message || String(err), true); return -1; }
}

async function saveDraft(app) {
  const { t } = app, s = secState(app);
  let n = 0;
  try {
    for (const d of s.draft || []) {
      if (d.type === "shop") { const k = await addShopping(app, d.names); if (k < 0) throw new Error(t("failed")); n += k; continue; }
      await app.callWS({ type: "infinitix/secretary/save", item: { ...BLANK, kind: d.kind, title: d.title, date: d.date, time: d.time, lead: d.lead } });
      n++;
    }
  } catch (err) { app.toast(err?.message || String(err), true); }
  s.draft = null; s.reqText = "";
  await loadSecretary(app, true);
  if (n) app.toast(t("sec_draft_saved", { n }));
  app.render();
}

function dictate(app) {
  const { t } = app, SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return app.toast(t("vc_no_speech"), true);
  const r = new SR(); r.lang = app._lang === "he" ? "he-IL" : app._lang === "ru" ? "ru-RU" : "en-US"; r.interimResults = false;
  r.onresult = (e) => { const box = app._app.querySelector("#sec-req"); if (box) box.value = `${box.value ? `${box.value}; ` : ""}${e.results[0][0].transcript}`; };
  r.onerror = () => app.toast(t("vc_err"), true);
  try { r.start(); app.toast(t("vc_listening")); } catch { /* already listening */ }
  return undefined;
}

export async function secretaryAct(app, act, el) {
  const s = secState(app), { t } = app;
  switch (act) {
    case "sec-open": s.tab = "mine"; app._go({ name: "secretary" }); return loadSecretary(app, true);
    case "sec-tab": s.tab = el.dataset.v; return app.render();
    case "sec-add": return openEditor(app, null);
    case "sec-member": s.member = el.value || ""; return app.render();
    case "sec-wall": s.wall = !s.wall; return app.render();
    case "sec-q": s.q = el.value || ""; return app.render();
    case "sec-q-clear": s.q = ""; return app.render();
    case "sec-dv": s.dv = Number(el.dataset.v) ? 1 : 0; return app.render();
    case "sec-quick": return quickAdd(app, el.dataset.k);
    case "sec-draft": {
      const box = app._app.querySelector("#sec-req"); s.reqText = box?.value || "";
      s.draft = parseRequest(s.reqText, nowOf(app).date); s.smartOpen = true; return app.render();
    }
    case "sec-draft-x": s.draft = null; s.reqText = ""; return app.render();
    case "sec-draft-ok": return saveDraft(app);
    case "sec-dict": return dictate(app);
    case "sec-rec": {
      const r = s.recs?.[Number(el.dataset.i)]; if (!r) return undefined;
      try { await app.callWS({ type: "infinitix/secretary/save", item: { ...BLANK, kind: "task", title: r.title, note: r.key } }); app.toast(t("sec_saved")); await loadSecretary(app, true); }
      catch (err) { app.toast(err?.message || String(err), true); }
      return app.render();
    }
    case "sec-import": return app._app.querySelector('[data-act="sec-file"]')?.click();
    case "sec-file": return readICS(app, el);
    case "sec-export": return exportICS(app);
    case "sec-hand": return openHandOver(app, items(app).find((i) => i.id === el.dataset.id));
    case "sec-chat": s.chat.key = el.dataset.v; return app.render();
    case "sec-chat-cfg": return openChatCfg(app);
    case "sec-chat-send": {
      const box = app._app.querySelector("#sec-msg"), text = box?.value.trim();
      if (!text) return undefined;
      try { await app.callWS({ type: "infinitix/chat/post", chat: s.chat.key, text }); box.value = ""; await loadChat(app, true); app.render(); }
      catch (err) { app.toast(err?.message || String(err), true); }
      return undefined;
    }
    case "sec-chat-del":
      try { await app.callWS({ type: "infinitix/chat/delete_post", chat: s.chat.key, post_id: el.dataset.id }); await loadChat(app, true); app.render(); }
      catch (err) { app.toast(err?.message || String(err), true); }
      return undefined;
    case "sec-edit": return openEditor(app, items(app).find((i) => i.id === el.dataset.id));
    case "sec-person": return openPerson(app, el.dataset.id);
    case "sec-day": s.day = el.dataset.day; return app.render();
    case "sec-kind": s.kind = el.dataset.v; return app.render();
    case "sec-filter": s.filter = el.dataset.v; return app.render();
    case "sec-today": { const n = nowOf(app).date; s.day = n; s.month = { y: Number(n.slice(0, 4)), m: Number(n.slice(5, 7)) - 1 }; return app.render(); }
    case "sec-month": { const d = new Date(Date.UTC(s.month.y, s.month.m + Number(el.dataset.by), 1, 12)); s.month = { y: d.getUTCFullYear(), m: d.getUTCMonth() }; return app.render(); }
    case "sec-done":
      try {
        const r = await app.callWS({ type: "infinitix/secretary/done", item_id: el.dataset.id, day: el.dataset.day, value: el.dataset.v === "1" });
        const i = items(app).findIndex((x) => x.id === r.item.id);
        if (i >= 0) s.data.items[i] = r.item;
      } catch (err) { app.toast(err?.message || String(err), true); }
      return app.render();
    default: return undefined;
  }
}
