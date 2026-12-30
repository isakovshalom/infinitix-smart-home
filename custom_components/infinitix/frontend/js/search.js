// Smart search (0.24.0): one box that finds a device, a room, a scene, a secretary item or a screen.
// It only reads what the dashboard already shows (the user's own view) and navigates; it never sends a command.

import { esc } from "./util.js";
import { icon } from "./cards.js";
import { GROUP_OF_CARD, UNASSIGNED, roomName, scenes, visibleEntities, visibleRooms } from "./logic.js";
import { secState } from "./secretary.js";

/** Lower-case, no diacritics/niqqud, one space: "  Kitchen   LIGHT " -> "kitchen light". */
export const norm = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-֑ͯ-ׇ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Every word of the query must be found somewhere in the haystack (order does not matter). */
export const matches = (hay, q) => { const h = norm(hay); return norm(q).split(" ").every((w) => w && h.includes(w)); };

const MAX = 8;

export function searchResults(app, q) {
  const { t } = app, cfg = app._vcfg(), states = app._hass.states, res = { devices: [], rooms: [], scenes: [], secretary: [], pages: [] };
  if (!norm(q)) return res;
  const rooms = new Map(cfg.rooms.map((r) => [r.id, r]));
  for (const { eid, pref } of visibleEntities(cfg)) {
    const st = states[eid], name = pref.name || st?.attributes?.friendly_name || eid;
    const room = rooms.get(pref.room || UNASSIGNED), rname = room ? roomName(room, t) : "";
    const group = t(`g_${GROUP_OF_CARD[pref.card] || "sensors"}`);
    if (!matches(`${name} ${rname} ${group} ${pref.card}`, q)) continue;
    const row = { eid, name, sub: [rname, group].filter(Boolean).join(" · "), room: pref.room || "", card: pref.card };
    (pref.card === "scene" || pref.card === "script" ? res.scenes : res.devices).push(row);
  }
  for (const r of visibleRooms(cfg)) if (matches(roomName(r, t), q)) res.rooms.push({ id: r.id, name: roomName(r, t) });
  for (const s of app._quick?.list || []) if (matches(s.name, q)) res.scenes.push({ eid: "", name: s.name, sub: t("nav_scenes"), room: "", card: "scenario" });
  for (const i of secState(app).data?.items || []) if (matches(`${i.title} ${i.note} ${i.place}`, q)) res.secretary.push(i);
  const pages = [["sec-open", t("sec_title")], ["mn-shop", t("mn_shop")], ["nav-scenes", t("nav_scenes")], ["nav-security", t("nav_security")], ["nav-rooms", t("rooms")], ...(app._carOn ? [["car-open", t("car_title")]] : []), ["mn-open", t("mn_title")], ["go-design", t("dz_title")]];
  for (const [act, label] of pages) if (matches(label, q)) res.pages.push({ act, label });
  return res;
}

const group = (title, rows) => rows.length ? `<section class="ss-sec"><h2>${esc(title)}</h2><ul class="ss-list">${rows.slice(0, MAX).join("")}${rows.length > MAX ? `<li class="muted small">+${rows.length - MAX}</li>` : ""}</ul></section>` : "";
const btn = (act, attrs, ic, main, sub) => `<li><button class="ss-row" data-act="${act}" ${attrs}><span class="ss-ic" aria-hidden="true">${icon(ic, "generic")}</span><span class="ss-t">${esc(main)}</span>${sub ? `<span class="ss-s muted">${esc(sub)}</span>` : ""}</button></li>`;

export function resultsHTML(app, q) {
  const { t } = app;
  if (!norm(q)) return `<p class="muted">${esc(t("ss_hint"))}</p>`;
  const r = searchResults(app, q);
  const html = group(t("ss_devices"), r.devices.map((d) => btn(d.room ? "open-room" : "go-home", d.room ? `data-room="${esc(d.room)}"` : "", "mdi:devices", d.name, d.sub)))
    + group(t("ss_rooms"), r.rooms.map((x) => btn("open-room", `data-room="${esc(x.id)}"`, "mdi:door", x.name, "")))
    + group(t("ss_scenes"), r.scenes.map((x) => btn("nav-scenes", "", "mdi:movie-open-play-outline", x.name, x.sub)))
    + group(t("ss_secretary"), r.secretary.map((i) => btn("sec-open", "", "mdi:calendar-check-outline", i.title, [i.date, t(`seck_${i.kind}`)].filter(Boolean).join(" · "))))
    + group(t("ss_pages"), r.pages.map((p) => btn(p.act, "", "mdi:arrow-top-left", p.label, "")));
  return html || `<p class="muted" role="status">${esc(t("ss_none"))}</p>`;
}

export function renderSearch(app) {
  const { t } = app;
  if (!secState(app).data && !secState(app).tried) import("./secretary.js").then((m) => m.loadSecretary(app));
  return `<div class="page ss-page"><h1>${esc(t("ss_title"))}</h1>
    <div class="field"><label class="label" for="ss-q">${esc(t("ss_ph"))}</label><input id="ss-q" class="input ss-input" type="search" data-act="ss-q" value="${esc(app._ssq || "")}" placeholder="${esc(t("ss_ph"))}" autocomplete="off" enterkeyhint="search"></div>
    <div data-ss-results aria-live="polite">${resultsHTML(app, app._ssq || "")}</div></div>`;
}

/** Typing updates only the results (the input keeps focus). */
export function searchInput(app, value) {
  app._ssq = value;
  const box = app._app.querySelector("[data-ss-results]");
  if (box) box.innerHTML = resultsHTML(app, value);
}
