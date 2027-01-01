// INFINITIX's own side menu (not Home Assistant's sidebar).  One ☰ button opens a drawer that lists
// everything the system offers; administrator-only entries appear only for administrators.
// Entries reuse the existing actions, so nothing here changes what a page does.

import { canEditHome } from "./prefs.js";
import { icon } from "./cards.js";
import { esc } from "./util.js";
import { shoppingEid } from "./mynotify.js";
import { LANGUAGES } from "./i18n.js";
import { roomName, visibleRooms } from "./logic.js";
import { cameras, hasEnergy } from "./centers.js";

const LOGO = (dark) => new URL(`../brand/infinitix-logo${dark ? "-dark" : ""}.png`, import.meta.url).href;

export const menuButton = (app) => app._view.name === "wizard" || app._kioskLocked?.() ? "" :
  `<button class="iconbtn" data-act="ss-open" aria-label="${esc(app.t("ss_title"))}" title="${esc(app.t("ss_title"))}">${icon("mdi:magnify", "generic")}</button><button class="iconbtn" data-act="dm-open" aria-label="${esc(app.t("dm_menu"))}" aria-haspopup="dialog" aria-expanded="${app._drawer ? "true" : "false"}">${icon("mdi:menu", "generic")}</button>`;

const item = (act, icon, label, extra = "") => `<button class="dm-item" data-act="${act}" ${extra}><span class="dm-ic" aria-hidden="true">${icon}</span><span>${esc(label)}</span></button>`;

/** The menu entries, as HTML.  `withRooms` adds the home + room list (the side drawer); the phone "More" page leaves it out
 *  because rooms have their own button in the bottom bar. */
/** The senior-technician entries: "Technician admin" (Home Assistant) only for a senior technician once a super code exists. */
function superItems(app, item, t) {
  const a = app._access || {};
  if (!a.has_super) return item("tl-ha", "⏏", t("tl_ha"));
  return a.super ? item("tl-ha", "⏏", t("tl_ha")) + item("acc-lock", "🛡", t("sp_lock_btn")) : item("acc-login", "🛡", t("sp_login_btn"));
}

export function menuGroups(app, withRooms = true) {
  const { t } = app, cfg = app._vcfg(), admin = app._isAdmin, v = app._view.name;
  const rooms = visibleRooms(cfg);
  const group = (title, body) => body ? `<div class="dm-group"><div class="dm-title">${esc(title)}</div>${body}</div>` : "";
  return `
    ${withRooms ? group(t("dm_home"), item("go-home", "⌂", t("home"), v === "home" ? 'aria-current="page"' : "") + rooms.map((r) => item("open-room", "▫", roomName(r, t), `data-room="${esc(r.id)}" ${v === "room" && app._view.room === r.id ? 'aria-current="page"' : ""}`)).join("")) : ""}
    ${group(t("dm_me"), (shoppingEid(app) ? item("mn-shop", "🛒", t("mn_shop")) : "") + (app.can("finance") ? item("ph-open", "🧾", t("ph_title")) : "") + (app._carOn ? item("car-open", "🚗", t("car_title")) : "") + (app._nvrOn ? item("nv-open", "📹", t("nv_title"), v === "nvr" ? 'aria-current="page"' : "") : "") + item("sec-open", "🗓", t("sec_title")) + item("nav-security", "🛡", t("nav_security")) + item("ss-open", "🔍", t("ss_title")) + item("pmv-open", "🗺", t("pmp_title"), v === "propmap" ? 'aria-current="page"' : "") + (cameras(cfg).length ? item("cc-open", "📷", t("cc_title"), v === "cameracenter" ? 'aria-current="page"' : "") : "") + (hasEnergy(app) ? item("en-open", "⚡", t("en_title"), v === "energy" ? 'aria-current="page"' : "") : "") + item("mn-open", "🔔", t("mn_title")) + item("tpl-open", "🎨", t("dz_title")) + (canEditHome(app) ? item("ed-toggle", "✎", t("ed_mode"), `aria-pressed="${app._pedit}"`) : ""))}
    ${!admin ? group(t("dm_system"), item("open-settings", "⚙", t("settings"))) : ""}
    ${admin ? group(t("dm_system"), item("open-settings", "⚙", t("settings")) + item("s-wizard", "✦", t("reopen_wizard")) + item("s-handover", "⇩", t("ho_btn")) + (app._tech?.has_password ? item("tl-lock", "🔒", t("tl_leave")) : "") + superItems(app, item, t)) : ""}
    ${group(t("dm_lang"), `<div class="row" role="group" aria-label="${esc(t("dm_lang"))}" style="flex-wrap:wrap;gap:6px;padding-inline:8px">${LANGUAGES.map(([k, n]) => `<button class="chip" data-act="dm-lang" data-lang="${k}" aria-pressed="${app.lang === k}" lang="${k}">${esc(n)}</button>`).join("")}</div>`)}
    ${group(t("dm_device"), `<div class="row" role="group" aria-label="${esc(t("dm_device"))}" style="flex-wrap:wrap;gap:6px;padding-inline:8px">${[["", t("dm_dev_auto")], ["mobile", t("screen_mobile")], ["tablet", t("screen_tablet")], ["desktop", t("screen_desktop")]].map(([k, n]) => `<button class="chip" data-act="dm-device" data-device="${k}" aria-pressed="${(app._ownDevice() || "") === k}">${esc(n)}</button>`).join("")}</div><p class="muted small" style="padding-inline:8px">${esc(t("dm_device_now", { m: t(`screen_${app._curMode || "desktop"}`) }))}</p>`)}
`;
}

export function drawerHTML(app) {
  if (!app._drawer) return "";
  const { t } = app;
  return `<div class="dm-back" data-act="dm-close"></div>
  <aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(t("dm_menu"))}">
    <div class="dm-head"><img class="dm-logo" src="${LOGO(app.classList.contains("dark"))}" alt="INFINITIX" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'INFINITIX'}))">
      <button class="iconbtn" data-act="dm-close" aria-label="${esc(t("close"))}">✕</button></div>
    ${menuGroups(app)}
  </aside>`;
}
