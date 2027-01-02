// INFINITIX panel: the custom element Home Assistant mounts.
// Data and actions are real: states come from `hass.states`, control goes through
// `hass.callService` (so HA authorizes every call for the logged-in user), and
// configuration lives behind the server-side WebSocket API (admin-protected).

import { CSS } from "./styles.js";
import { makeT, LANGUAGES, RTL_LANGS } from "./i18n.js";

export const DEVICES = ["mobile", "tablet", "desktop"];
import { esc, clamp, clone, formatClock, formatDate, greetingKey, domainOf, renumber } from "./util.js";
import { cardHTML, icon } from "./cards.js";
import { openWeekly } from "./weekly.js";
import { homeHTML, roomHTML, roomStateHTML, roomTempText, weatherHTML } from "./dashboard.js";
import { UNASSIGNED, entitiesOfRoom, visibleRooms, roomName, GROUP_OF_CARD } from "./logic.js";
import { CARD_TYPES_UI, ROOM_ICONS } from "./constants.js";
import { iconPicker } from "./icongrid.js";
import { startWizard, renderWizard, wizardAct, wizardField, wizardWorkChanged } from "./wizard.js";
import { renderScenariosPage, scenariosAct, resetScenarios } from "./scenarios.js";
import { renderPairingPage, pairingAct } from "./pairing.js";
import { startGuard, guardAct } from "./energyguard.js";
import { verifyOwner } from "./ownerverify.js";
import { groupsPageHTML, groupsAct, loadGroups, resetGroups } from "./groups.js";
import { energyMgmtHTML, energyMgmtAct, energyMgmtOpen, historyHealthHTML } from "./energymgmt.js";
import { renderPropMap, propmapAct, bindPropMap, propmapEditOn, refreshPropMap } from "./propmap.js";
import { renderMediaPage, mediaAct } from "./media.js";
import { renderAlarmPage, alarmAct } from "./alarm.js";
import { renderPricesPage, pricesAct } from "./prices.js";
import { menuButton, drawerHTML } from "./menu.js";
import { renderMyNotify, myNotifyAct } from "./mynotify.js";
import { musicAct } from "./music.js";
import { smartAct, refreshShopWidget } from "./shopsmart.js";
import { importAct } from "./shopimport.js";
import { listsAct, loadLists, unwatch } from "./lists.js";
import { permsAct } from "./perms.js";
import { auditAct } from "./auditui.js";
import { voiceAct, voiceHTML } from "./voice.js";
import { voiceSettingsAct } from "./voicesettings.js";
import { techAct, techLoginModal, superLoginModal } from "./techlogin.js";
import { whatsOnAct, refreshWhatsOn } from "./whatson.js";
import { refreshStatus } from "./status.js";
import { bellHTML, openBell, trackAlerts, refreshBell } from "./bell.js";
import { bindClimate, climateAct, acPending } from "./climateact.js";
import { renderSecretary, secretaryAct } from "./secretary.js";
import { renderSearch, searchInput } from "./search.js";
import { loadFloors } from "./floors.js";
import { cameraCenterHTML, energyCenterHTML, refreshCameras, refreshEnergy } from "./centers.js";
import { systemsPageHTML, systemPageHTML, systemsAct } from "./systems.js";
import { sectionTabsHTML, phoneBarHTML, roomsPageHTML, scenesPageHTML, securityPageHTML, morePageHTML } from "./tabs.js";
import { carPageHTML, carAct, loadCar, stopCar } from "./car.js";
import { carSettingsHTML, carSettingsAct } from "./carsettings.js";
import { CAR_CSS } from "./carstyles.js";
import { ownPref } from "./systems_logic.js";
import { nvrPageHTML, act as nvrAct, loadNvr, stopNvr, mountNvr, bindNvr, openLink } from "./nvr.js";
import { bindZones } from "./nvrzones.js";
import { nvrSettingsHTML, nvrSettingsAct, nvrInput } from "./nvrset.js";
import { facesAct } from "./nvrfaces.js";
import { NVR_CSS } from "./nvrstyles.js";
import { sheetHTML, fillSheet, sheetAct, onKey, loadLog, lastEventText } from "./sheets.js";
import { displayName, bindDrag, sceneAct, bindPrefs, editAct, loadPrefs, personalize, canEditHome, myTemplate } from "./prefs.js";
import { showSplash, bootHTML, inApp, leaveBoot } from "./splash.js";
import { bindEditor, hydrate as hydrateImages, imageAct, subscribeImages } from "./images.js";
import { renderShoppingPage, shoppingAct, openShopping, subscribeShopping } from "./shopping.js";
import { pushAct } from "./push.js";
import { renderCamerasPage, camerasAct, cameraField, resetCameras } from "./cameras.js";
import { hideAppSplash, changeAddressUrl } from "./appshell.js";
import { loginBrandAct } from "./loginbrand.js";
import { renderDesignPage, templateAct, templateOf, picFilterAct } from "./templates.js";
import { renderSettings, renderManage, settingsAct, settingsField, openSettings, openManage, refreshSuggestions } from "./settings.js";

export class InfinitixPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null; this._cfg = null; this._inv = { areas: [], entities: [] }; this._invMap = new Map();
    this._view = { name: "home" }; this._edit = false; this._isAdmin = false; this._perms = { scan: true, finance: false, voice: true }; this._loading = true; this._error = null;
    this._narrow = false; this._navShown = false; this._lazy = []; this._token = 0; this._modal = null;
    this._wiz = null; this._manage = null; this._import = null; this._suggest = null; this._newSet = new Set();
    this._drag = null; this._viewKey = ""; this._lang = "he"; this.t = makeT("he");

    const style = document.createElement("style");
    style.textContent = CSS + CAR_CSS + NVR_CSS;
    this._app = document.createElement("div");
    this._app.className = "app";
    this._overlay = document.createElement("div");
    this._toastEl = document.createElement("div");
    this._toastEl.setAttribute("aria-live", "polite");
    this.shadowRoot.append(style, this._app, this._overlay, this._toastEl);
    this._app.addEventListener("click", (e) => this._onClick(e));
    // Stage layout: swipe between rooms (direction follows the reading direction).
    this._app.addEventListener("touchstart", (e) => { this._tx = e.touches[0].clientX; this._ty = e.touches[0].clientY; }, { passive: true });
    this._app.addEventListener("touchend", (e) => {
      if (this._layout() !== "stage" || this._tx == null || this._modal) return;
      const dx = e.changedTouches[0].clientX - this._tx, dy = e.changedTouches[0].clientY - this._ty;
      this._tx = null;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5 || e.target.closest("input,select,[data-act='slider']")) return;
      if (!["home", "room"].includes(this._view.name)) return;
      this._stageGo((this.dir === "rtl" ? dx > 0 : dx < 0) ? 1 : -1);
    }, { passive: true });
    this._app.addEventListener("change", (e) => this._onChange(e));
    this._app.addEventListener("input", (e) => this._onInput(e));
    this._overlay.addEventListener("click", (e) => this._onOverlay(e));
    bindEditor(this); bindPrefs(this); bindPropMap(this); bindDrag(this); bindClimate(this); bindNvr(this); bindZones(this, this._app); this._prefs = null; this._pedit = false;
    this.shadowRoot.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this._sheet) { this._sheet = null; this.render(); }
      else if (e.key === "Escape" && this._drawer) { this._drawer = false; this.render(); }
      else if ((e.key === "Enter" || e.key === " ") && e.target?.matches?.("[data-whatson]")) { e.preventDefault(); this._sheet = "on"; this.render(); }
      else if (e.key === "Escape" && this._modal) this.closeModal();
      else if (e.key === "Enter" && e.target?.id === "vc-in") { e.preventDefault(); this._app.querySelector('[data-act="vc-send"]')?.click(); }
      else if (e.key === "Enter" && e.target?.id === "sw-in") { e.preventDefault(); this._app.querySelector('[data-act="sm-wadd"]')?.click(); }
      else if (e.key === "Enter" && !e.shiftKey && e.target?.id === "sh-in") { e.preventDefault(); this._app.querySelector('[data-act="sh-add"]')?.click(); }
    });
  }

  // ------------------------------------------------------------ HA properties
  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) this._init();
    else this._onHass();
  }
  get hass() { return this._hass; }
  set narrow(v) { const c = this._narrow !== !!v; this._narrow = !!v; if (c && !this._loading) this.render(); }
  set panel(p) { this._panelCfg = p; }
  set route(r) { this._route = r; }

  connectedCallback() {
    this._langAttrs(); // attributes must not be set in the constructor (custom element rules)
    this._onResize = () => { this._fitDock(); clearTimeout(this._rz); this._rz = setTimeout(() => { if (!this._loading && this._curMode && this._mode() !== this._curMode) this.render(); }, 150); };
    window.addEventListener("resize", this._onResize);
    this._onVis = () => { if (!this._loading) mountNvr(this); if (!document.hidden && this._cfg && !this._loading) loadLists(this, true); }; // back from Home Assistant's own pages: refresh the lists
    document.addEventListener("visibilitychange", this._onVis);
    this._onLink = () => { if (!this._loading && this._nvr) openLink(this); };   // a tap on a message while the app is open
    window.addEventListener("location-changed", this._onLink); window.addEventListener("popstate", this._onLink); this._onLink();
    this._onDocKey = (e) => { if (e.key === "Escape" && this._sheet) { this._sheet = null; this.render(); } }; // focus may have left the window after a re-render
    document.addEventListener("keydown", this._onDocKey);
    this._watchLongTasks();
    this._clock = setInterval(() => this._tick(), 20000);
    this._camTimer = setInterval(() => this._refreshCameras(), 10000);
  }
  /** Keep a short record of stretches where the screen was blocked (> 200 ms) so a freeze can be pinned to a page and a time. */
  _watchLongTasks() {
    if (this._ltObs || typeof PerformanceObserver === "undefined") return;
    this._perf = { n: 0, worst: 0, log: [] };
    try {
      this._ltObs = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.duration < 200) continue;
          const p = this._perf; p.n++; p.worst = Math.max(p.worst, Math.round(e.duration));
          p.log.push({ at: new Date().toISOString(), ms: Math.round(e.duration), view: this._view?.name || "" }); p.log.splice(0, p.log.length - 30);
        }
      });
      this._ltObs.observe({ type: "longtask", buffered: true });
    } catch { this._ltObs = null; }
  }

  disconnectedCallback() {
    this._unpaintBehind();
    clearInterval(this._clock); clearInterval(this._camTimer);
    window.removeEventListener("resize", this._onResize); document.removeEventListener("keydown", this._onDocKey); document.removeEventListener("visibilitychange", this._onVis); window.removeEventListener("location-changed", this._onLink); window.removeEventListener("popstate", this._onLink); clearTimeout(this._rz);
    try { this._unsubRegistry?.(); } catch { /* ignore */ }
    try { this._unsubShop?.(); } catch { /* ignore */ }
    this._unsubShop = null;
    stopCar(this); stopNvr(this);
  }

  // ------------------------------------------------------------ small API for modules
  get lang() { return this._lang; }
  get dir() { return RTL_LANGS.includes(this._lang) ? "rtl" : "ltr"; }
  /** May this user use an INFINITIX feature (scan / finance / voice)?  The server enforces it too; this only hides the buttons. */
  can(key) { return !!(this._perms && this._perms[key]); }

  setLang(l) {
    this._lang = LANGUAGES.some(([k]) => k === l) ? l : "he";
    this.t = makeT(this._lang);
    if (this.isConnected) this._langAttrs();
  }
  /** The language this person chose on this device (☰ menu), else the home's default from Settings. */
  _ownLang() { try { const l = localStorage.getItem("infinitix.lang"); return LANGUAGES.some(([k]) => k === l) ? l : null; } catch { return null; } }
  _pickLang(l) { try { l ? localStorage.setItem("infinitix.lang", l) : localStorage.removeItem("infinitix.lang"); } catch { /* storage may be unavailable: the choice then lasts until reload */ } this.setLang(l || this._cfg.home.language); }
  /** phone / tablet / desktop: this person's choice on this device (☰ menu), else from the width of the dashboard. */
  _ownDevice() { try { const d = localStorage.getItem("infinitix.device"); return DEVICES.includes(d) ? d : null; } catch { return null; } }
  _pickDevice(d) { try { d ? localStorage.setItem("infinitix.device", d) : localStorage.removeItem("infinitix.device"); } catch { /* lasts until reload */ } this.render(); }
  _mode() {
    const own = this._ownDevice();
    if (own) return own;
    const w = this.getBoundingClientRect().width || window.innerWidth;
    return w < 640 ? "mobile" : w < 1100 ? "tablet" : "desktop";
  }
  _langAttrs() {
    this.setAttribute("dir", this.dir);
    this.setAttribute("lang", this._lang);
  }
  callWS(msg) { return this._hass.callWS(msg); }
  workCfg() { return this._wiz?.work ?? this._manage?.draft; }
  workChanged() { if (this._wiz) wizardWorkChanged(this); }
  effectiveCfg() { return this._wiz?.work ?? this._base(); }
  _base() { return this._cfg; }
  _kioskLocked() { return false; }
  _viewCfg() { return this._view.name === "wizard" ? this._previewCfg : this._cfg; }
  _rebuildInvMap() { this._invMap = new Map(this._inv.entities.map((e) => [e.entity_id, e])); }

  /** Template in force: my own choice, else the home's. */
  _tpl() { return (!this._wiz && !this._kioskLocked() && myTemplate(this)) || templateOf(this.effectiveCfg() || this._cfg); }
  /** The configuration as this user sees it (order, hidden rooms, names, personal rooms). */
  _vcfg() { return this._wiz ? this._cfg : !this._prefs ? this._base() : personalize(this._base(), this._prefs, this._pedit); }
  /** The phone's status-bar / notch strip and any gap under the panel show the page behind it (white in Home Assistant's light theme):
   *  paint it in the panel's own background while the panel is open, and put it back when the panel is left (0.29.1). */
  _paintBehind() {
    const bg = getComputedStyle(this).getPropertyValue("--ix-bg").trim();
    if (!bg || !this.isConnected) return;
    this._behind ||= { html: document.documentElement.style.backgroundColor, body: document.body.style.backgroundColor, meta: document.querySelector('meta[name="theme-color"]')?.content };
    document.documentElement.style.backgroundColor = bg; document.body.style.backgroundColor = bg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
  }
  _unpaintBehind() {
    if (!this._behind) return;
    document.documentElement.style.backgroundColor = this._behind.html; document.body.style.backgroundColor = this._behind.body;
    if (this._behind.meta) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", this._behind.meta);
    this._behind = null;
  }

  applyTheme() {
    const c = this.effectiveCfg();
    if (!c) return;
    let dark;
    if (c.theme.mode === "dark") dark = true;
    else if (c.theme.mode === "light") dark = false;
    else dark = typeof this._hass?.themes?.darkMode === "boolean" ? this._hass.themes.darkMode : !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const tpl = this._tpl();
    if (tpl === "night" || tpl === "edge" || tpl === "obsidian" || tpl === "pro") dark = true;
    if (tpl === "soft" || tpl === "glass") dark = false;                      // these two are light looks by definition                       // the night template is a dark look by definition
    this.classList.toggle("dark", dark);
    const paintKey = `${dark}|${tpl}|${c.theme?.accent ?? ""}`;
    if (paintKey !== this._paintKey) { this._paintKey = paintKey; requestAnimationFrame(() => this._paintBehind()); }   // only when the look changed
    this.classList.toggle("tpl-night", tpl === "night");
    this.classList.toggle("tpl-hotel", tpl === "hotel");
    this.classList.toggle("tpl-signature", tpl === "signature");
    this.classList.toggle("tpl-edge", tpl === "edge");
    const P = this._prefs || {};
    this.classList.toggle("no-anim", P.anim === "off");
    this.classList.toggle("reduce-anim", P.anim === "reduced");
    this.classList.toggle("compact", !!P.compact || P.dens === "dense");
    this.classList.toggle("roomy", P.dens === "roomy");
    this.classList.toggle("hc", !!P.hc);
    this.classList.toggle("home2", P.home2 !== false);
    this.classList.toggle("tpl-soft", tpl === "soft");
    this.classList.toggle("tpl-glass", tpl === "glass");
    this.classList.toggle("tpl-obsidian", tpl === "obsidian" || tpl === "pro");   // PRO shares the obsidian structure, its colours come from tpl-pro
    this.classList.toggle("tpl-pro", tpl === "pro");
    const setv = (k, v) => (v == null ? this.style.removeProperty(k) : this.style.setProperty(k, v));
    setv("--ix-fsx", P.fs && P.fs !== 100 ? String(P.fs / 100) : null);
    setv("--ix-radius-lg", P.radius != null ? `${P.radius}px` : null);
    setv("--ix-radius-md", P.radius != null ? `${Math.round(P.radius * 0.7)}px` : null);
    setv("--ix-radius-sm", P.radius != null ? `${Math.max(4, Math.round(P.radius * 0.45))}px` : null);
    setv("--ix-shadow", P.shadow != null ? ["none", "0 1px 4px rgba(0,0,0,.18)", null, "0 14px 38px rgba(0,0,0,.45)"][P.shadow] ?? null : null);
    setv("--ix-card-min", { xs: "130px", s: "150px", l: "210px" }[P.csize] ?? null);
    setv("--ix-touch", P.big ? "56px" : null);
    if (c.theme.accent) this.style.setProperty("--ix-accent", c.theme.accent); else this.style.removeProperty("--ix-accent");
  }

  toast(text, err = false, ms = 3500) {
    clearTimeout(this._tt);
    this._toastEl.innerHTML = `<div class="toast ${err ? "err" : ""}" role="status">${esc(text)}</div>`;
    this._tt = setTimeout(() => { this._toastEl.innerHTML = ""; }, ms);
  }

  openModal(m) { this._modal = m; this._renderModal(); this._overlay.querySelector("input,select,.btn")?.focus(); }
  closeModal() { this._modal = null; this._renderModal(); }
  _renderModal() {
    const m = this._modal;
    if (!m) { this._overlay.innerHTML = ""; return; }
    this._overlay.innerHTML = `<div class="overlay"><div class="modal${m.wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(m.title)}"><h3>${esc(m.title)}</h3>${m.body || ""}
      <div class="row">${m.actions.map((a) => `<button class="btn ${a.cls || ""}" data-ma="${esc(a.id)}">${esc(a.label)}</button>`).join("")}</div></div></div>`;
  }
  async _onOverlay(e) {
    const b = e.target.closest("[data-ma]");
    if (!b || !this._modal) return;
    const form = {};
    this._overlay.querySelectorAll("[data-mf]").forEach((x) => { form[x.dataset.mf] = x.type === "checkbox" ? x.checked : x.value; });
    const m = this._modal;
    const keep = await m.onAction?.(b.dataset.ma, form);
    if (keep !== false && this._modal === m) this.closeModal();
  }
  /** Promise-based confirmation (optionally asking for a code). */
  _confirm(title, { code = false, danger = true } = {}) {
    return new Promise((resolve) => {
      this.openModal({
        title,
        body: code ? `<div class="field"><label class="label">${esc(this.t("code"))}</label><input class="input" data-mf="code" type="password" autocomplete="off" inputmode="numeric"></div>` : "",
        actions: [{ id: "no", label: this.t("cancel") }, { id: "yes", label: this.t("confirm"), cls: danger ? "danger" : "primary" }],
        onAction: (id, form) => { resolve({ ok: id === "yes", code: form.code || undefined }); return true; },
      });
    });
  }

  // ------------------------------------------------------------ loading
  async _init() {
    this.render();
    try {
      const r = await this.callWS({ type: "infinitix/get_config" });
      this._cfg = r.config; this._isAdmin = r.is_admin; this._perms = r.perms || this._perms; this._options = r.options; this._tech = r.tech || { admin: r.is_admin, has_password: false, unlocked: r.is_admin }; this._access = r.access || { has_super: false, super: false, role: "manager", may_open_ha: !!r.is_admin };
      this.setLang(this._ownLang() || this._cfg.home.language);
      await this._loadInventory();
      loadFloors(this).then(() => { if (["home", "rooms"].includes(this._view.name)) this.render(); });
      await loadPrefs(this);
      loadLists(this);
      this._carOn = !!r.car; loadCar(this); this._nvrOn = !!r.nvr; loadNvr(this);
      this._loading = false;
      if (!this._cfg.wizard.completed && this._isAdmin) { startWizard(this); }
      else { this.render(); showSplash(this); }
      if (!this._hass.__demo) { subscribeShopping(this); subscribeImages(this); startGuard(this); }
      if (this._isAdmin && !this._hass.__demo) {
        this._hass.connection.subscribeMessage(() => this._onRegistry(), { type: "infinitix/subscribe_registry" })
          .then((u) => { this._unsubRegistry = u; }).catch(() => {});
      }
    } catch (err) {
      this._loading = false;
      this._error = err?.message || String(err);
      this.render();
    }
  }
  /** Re-read the configuration and permissions (after the technician logs in or out, or the password changes). */
  async _reloadConfig() {
    const r = await this.callWS({ type: "infinitix/get_config" });
    this._cfg = r.config; this._isAdmin = r.is_admin; this._perms = r.perms || this._perms; this._options = r.options; this._tech = r.tech || this._tech; this._access = r.access || this._access;
    if (this._isAdmin) { try { await this._loadInventory(); } catch { /* ignore */ } }
    this._carOn = !!r.car; loadCar(this); this._nvrOn = !!r.nvr; loadNvr(this);
    this.render();
  }
  async _loadInventory() {
    this._inv = await this.callWS({ type: "infinitix/get_inventory" });
    this._rebuildInvMap();
  }
  _onRegistry() {
    clearTimeout(this._regTimer);
    this._regTimer = setTimeout(async () => {
      if (this._wiz || this._manage || this._modal) return; // never disturb an editing session
      try {
        await this._loadInventory();
        if (this._isAdmin) refreshSuggestions(this);
        if (["home", "room", "rooms", "scenes", "security"].includes(this._view.name)) this.render();
      } catch { /* ignore */ }
    }, 1500);
  }

  persistSoon(immediate = false) {
    if (!this._isAdmin) return;
    clearTimeout(this._saveTimer);
    const go = async () => {
      try { await this.callWS({ type: "infinitix/save_config", config: this._cfg }); }
      catch (err) { this.toast(`${this.t("save_failed")}: ${err?.message || err}`, true); }
    };
    immediate ? go() : (this._saveTimer = setTimeout(go, 600));
  }

  /** Save the live config now and wait for it (used before server-side actions that read the saved config). */
  async flushSave() {
    clearTimeout(this._saveTimer);
    if (!this._isAdmin) return;
    await this.callWS({ type: "infinitix/save_config", config: this._cfg });
  }

  // ------------------------------------------------------------ rendering
  /** The panel sits beside Home Assistant's own sidebar; the fixed microphone must sit in the panel's corner, not the window's. */
  _fitDock() {
    const r = this.getBoundingClientRect(), w = window.innerWidth;
    this.style.setProperty("--ix-vend", `${Math.max(0, Math.round(this.dir === "rtl" ? r.left : w - r.right))}px`);
  }

  render() {
    this._token++;
    this._lazy = [];
    this._postRender = null;
    const prevScroll = this._app.querySelector(".content")?.scrollTop ?? 0;
    const key = `${this._view.name}:${this._view.room || ""}:${this._wiz?.step ?? ""}`;
    this.applyTheme();
    let html;
    if (this._loading) html = bootHTML(inApp(this));   // branded, so nothing else flashes before the configuration arrives
    else if (this._error) html = `<div class="content"><div class="page"><div class="panel"><b>${esc(this.t("load_failed"))}</b><p class="note">${esc(this._error)}</p></div></div></div>`;
    else if (!this._cfg.wizard.completed && !this._isAdmin) html = `<div class="content"><div class="page"><div class="empty">${esc(this.t("setup_needed_user"))}</div></div></div>`;
    else html = this._shell();
    const boot = this._loading ? null : this._app.querySelector(":scope > .splash.boot");
    this._app.innerHTML = html;
    if (boot) leaveBoot(this, boot);
    hideAppSplash();   // INFINITIX Pro app only: lets go of its native launch screen as soon as our own dark screen is up
    this._fitDock();
    const sc = this._app.querySelector(".content");
    if (sc) sc.scrollTop = key === this._viewKey ? prevScroll : 0;
    this._viewKey = key;
    this._afterRender();
  }

  /** The layout actually used: Rail needs width, so narrow screens fall back to Mosaic. */
  _layout() {
    const l = (this._wiz ? this._previewCfg : this._base())?.theme.layout || "mosaic";
    return l === "rail" && this._mode() === "mobile" ? "mosaic" : l;
  }

  _slides(cfg) { return ["", ...visibleRooms(cfg).map((r) => r.id)]; }

  _shell() {
    const { t } = this;
    const cfg = this._vcfg(), v = this._view.name;
    const layout = this._layout();
    const dash = v === "home" || v === "room";
    const rail = dash && layout === "rail", stage = dash && layout === "stage";
    const banner = (this._hass.__demo ? `<div class="banner">${esc(t("demo_banner"))}</div>` : "");
    let content = "";
    if (v === "car") { this._app.className = "app"; return `${carPageHTML(this)}${drawerHTML(this)}${sheetHTML(this)}`; }   // its own full page
    if (v === "wizard") content = renderWizard(this);
    else if (v === "settings") content = renderSettings(this);
    else if (v === "nvr") content = nvrPageHTML(this);
    else if (v === "nvrsetup" && this._isAdmin) content = nvrSettingsHTML(this);
    else if (v === "carsetup" && this._isAdmin) content = carSettingsHTML(this);
    else if (v === "manage" && this._isAdmin) content = renderManage(this);
    else if (v === "cameras" && this._isAdmin) content = renderCamerasPage(this);
    else if (v === "scenarios") content = renderScenariosPage(this);
    else if (v === "pairing" && this._isAdmin) content = renderPairingPage(this);
    else if (v === "propmap") content = renderPropMap(this);
    else if (v === "media" && this._isAdmin) content = renderMediaPage(this);
    else if (v === "alarm" && this._isAdmin) content = renderAlarmPage(this);
    else if (v === "rooms") content = roomsPageHTML(this, cfg);
    else if (v === "scenes") content = scenesPageHTML(this, cfg);
    else if (v === "security") content = securityPageHTML(this, cfg);
    else if (v === "more") content = morePageHTML(this);
    else if (v === "design") content = renderDesignPage(this);
    else if (v === "mynotify") content = renderMyNotify(this);
    else if (v === "secretary") content = renderSecretary(this);
    else if (v === "systems") content = systemsPageHTML(this, cfg);
    else if (v === "system") content = systemPageHTML(this, cfg);
    else if (v === "cameracenter") content = cameraCenterHTML(this);
    else if (v === "energy") content = energyCenterHTML(this);
    else if (v === "energymgmt" && this._isAdmin) content = energyMgmtHTML(this);
    else if (v === "histhealth" && this._isAdmin) content = historyHealthHTML(this);
    else if (v === "groups" && this._isAdmin) content = groupsPageHTML(this);
    else if (v === "search") content = renderSearch(this);
    else if (v === "prices") content = renderPricesPage(this);
    else if (v === "shopping" && this._shop) content = renderShoppingPage(this);
    else if (v === "room") {
      content = roomHTML(this, cfg, this._view.room, { back: !rail && !stage, title: !stage });
      if (this._edit && this._isAdmin) content += `<div class="page" style="margin-block-start:16px"><button class="btn" data-act="add-card" data-room="${esc(this._view.room)}">+ ${esc(t("add_card"))}</button></div>`;
    } else if (v === "home" && this._tpl() === "pro") content = renderPropMap(this);
    else content = homeHTML(this, cfg, { hero: !rail, roomsGrid: !rail && !stage });
    if (stage) content = this._stageHead(cfg) + content;

    const mode = this._mode(); this._curMode = mode;
    const phone = mode === "mobile";
    const bar5 = phone || (mode === "tablet" && !rail); // phone and tablet: fixed bottom bar
    const hideNav = !bar5 && dash && cfg.tablet.hide_nav && !this._navShown;
    const menu = menuButton(this);
    const roomTabs = visibleRooms(cfg).map((r) => `<button class="tab" data-act="open-room" data-room="${esc(r.id)}" aria-current="${v === "room" && this._view.room === r.id ? "page" : "false"}"><span class="ti" aria-hidden="true">${icon(r.icon || "mdi:door", "generic")}</span><span>${esc(roomName(r, t))}</span></button>`).join("");
    const homeTab = `<button class="tab" data-act="go-home" aria-current="${v === "home" ? "page" : "false"}"><span class="ti" aria-hidden="true">${icon("mdi:home-variant-outline", "generic")}</span><span>${esc(t("home"))}</span></button>`;
    const deskTabs = mode === "desktop" && !rail && !stage;
    const nav = deskTabs ? `<nav class="nav sections" aria-label="${esc(t("nav_main"))}">${sectionTabsHTML(this)}</nav>` : dash || v === "settings" || v === "manage" || v === "cameras" || v === "scenarios" || v === "pairing" || v === "energymgmt" || v === "histhealth" || v === "dashmgr" || v === "propmap" || v === "media" || v === "alarm" || v === "shopping" || v === "mynotify" || v === "secretary" || v === "search" || v === "cameracenter" || v === "nvr" || v === "energy" || v === "design" || v === "prices"
      ? `<nav class="nav" aria-label="${esc(t("rooms"))}">${homeTab}${roomTabs}</nav>` : `<div style="flex:1"></div>`;
    const admin = bellHTML(this);
    // the real INFINITIX logo (the light-letters file on dark surfaces); plain text only if the image cannot load
    const logoDark = !!(rail && !hideNav) || this.classList.contains("dark");
    const brand = `<div class="brand"><img class="brand-img" src="${new URL(`../brand/infinitix-logo${logoDark ? "-dark" : ""}.png`, import.meta.url).href}" alt="INFINITIX" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'INFINITIX'}))"></div>`;
    const floating = hideNav ? `<button class="iconbtn floating-nav" data-act="tablet-menu" aria-label="menu">⋯</button>` : "";
    this._app.className = `app lay-${layout} mode-${mode}`;

    if (rail && !hideNav) {
      const now = new Date();
      return `${banner}<div class="rail-wrap"><aside class="rail" aria-label="${esc(t("rooms"))}">${brand}
        <div class="rail-clock" data-clock aria-live="off">${esc(formatClock(now, this.lang))}</div>
        <div class="rail-date" data-date>${esc(formatDate(now, this.lang))}${cfg.home.name ? ` · ${esc(cfg.home.name)}` : ""}</div>
        ${weatherHTML(this, cfg)}
        <nav class="rail-nav">${homeTab}${roomTabs}</nav><div class="rail-admin">${bellHTML(this)}${menu}</div></aside>
        <main class="content layout-rail">${content}</main></div>${floating}${drawerHTML(this)}${sheetHTML(this)}${voiceHTML(this)}`;
    }
    if (bar5) { // phone / tablet: slim top bar, navigation at the thumb at the bottom
      const bar = v === "wizard" ? "" : phoneBarHTML(this);
      return `${banner}<header class="topbar">${brand}${bellHTML(this)}</header><main class="content layout-${esc(layout)}">${content}</main>${bar}${drawerHTML(this)}${sheetHTML(this)}${voiceHTML(this)}`;
    }
    const top = hideNav ? "" : `<header class="topbar">${menu}${brand}${nav}${admin}</header>`;
    return `${banner}${top}<main class="content layout-${esc(layout)}">${content}</main>${floating}${drawerHTML(this)}${sheetHTML(this)}${voiceHTML(this)}`;
  }

  _stageHead(cfg) {
    const { t } = this, slides = this._slides(cfg), cur = this._view.name === "room" ? this._view.room : "";
    const i = Math.max(0, slides.indexOf(cur));
    const room = cfg.rooms.find((r) => r.id === cur);
    const rtl = this.dir === "rtl";
    return `<div class="stage-head"><button class="iconbtn" data-act="stage-prev" aria-label="${esc(t("move_up"))}">${rtl ? "→" : "←"}</button>
      <h1 class="stage-title">${esc(cur ? roomName(room, t) : t("home"))}</h1>
      <button class="iconbtn" data-act="stage-next" aria-label="${esc(t("next"))}">${rtl ? "←" : "→"}</button></div>
      <div class="stage-dots" aria-hidden="true">${slides.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")}</div>`;
  }

  _stageGo(delta) {
    const slides = this._slides(this._cfg), cur = this._view.name === "room" ? this._view.room : "";
    const i = (Math.max(0, slides.indexOf(cur)) + delta + slides.length) % slides.length;
    this._go(slides[i] ? { name: "room", room: slides[i] } : { name: "home" });
  }

  _ctx() {
    return { hass: this._hass, images: this._cfg?.images, t: this.t, invMap: this._invMap, acAdv: (this._acAdv ||= new Set()), edit: this._edit && this._view.name === "room" && !this._wiz, inert: this._view.name === "wizard" };
  }

  _afterRender() {
    const token = this._token;
    const ctx = this._ctx();
    for (const job of this._lazy) {
      const grid = this._app.querySelector(`[data-lazy="${job.id}"]`);
      if (!grid) continue;
      let i = 0;
      const step = () => {
        if (token !== this._token || !grid.isConnected) return;
        const chunk = job.items.slice(i, i + 24);
        grid.insertAdjacentHTML("beforeend", chunk.map((e) => (e.wrap ? e.wrap(cardHTML(ctx, e.eid, e.pref)) : cardHTML(ctx, e.eid, e.pref))).join(""));
        this._bindCards(grid);
        i += 24;
        if (i < job.items.length) requestAnimationFrame(step);
      };
      step();
    }
    const mb = this._app.querySelector("ha-menu-button");
    if (mb) { mb.hass = this._hass; mb.narrow = this._narrow; }
    fillSheet(this);
    hydrateImages(this);
    mountNvr(this);
    this._postRender?.();
    this._postRender = null;
  }

  _bindCards(root) {
    root.querySelectorAll(".ix-card[data-eid]").forEach((el) => { el._st = this._hass.states[el.dataset.eid]; });
  }

  // ------------------------------------------------------------ live updates
  /** Home Assistant sets `hass` on every state change of the whole house; a busy house sends dozens a second.  Refresh at most
   *  about eight times a second, always with the newest states, so the screen never works through a queue of updates. */
  _onHass() {
    if (this._hassQ) return;
    this._hassQ = setTimeout(() => { this._hassQ = 0; this._onHassNow(); }, 120);
  }

  _onHassNow() {
    if (!this._cfg || this._loading) return;
    this.applyTheme();
    const active = this.shadowRoot.activeElement;
    for (const el of this._app.querySelectorAll(".ix-card[data-eid]")) {
      const eid = el.dataset.eid, st = this._hass.states[eid];
      if (el._st === st || this._drag === eid || acPending(this, eid, st)) continue;
      // Skip only while a value is being typed or dragged (input/select); a tapped button keeps focus but must still refresh.
      if (active && el.contains(active) && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) continue;
      this._refreshCard(el, st);
    }
    refreshWhatsOn(this, this._viewCfg() || this._cfg);
    refreshStatus(this, this._viewCfg() || this._cfg);
    trackAlerts(this, this._viewCfg() || this._cfg); refreshBell(this);
    if (this._view.name === "energy") refreshEnergy(this);
    refreshShopWidget(this);
    refreshPropMap(this);
    if (this._view.name !== "shopping") unwatch(this, "page");
    if (this._sheet === "on" && onKey(this).split(",").some((e) => e && !(this._sheetKey || "").split(",").includes(e)) && !(active && this._app.querySelector(".sheet")?.contains(active) && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) && !this._drag) this.render();
    this._app.querySelectorAll("[data-room-temp]").forEach((n) => { n.textContent = roomTempText(this, this._viewCfg() || this._cfg, n.dataset.roomTemp); });
    for (const n of this._app.querySelectorAll("[data-room-on]")) {  // what is on in each room tile
      const html = roomStateHTML(this, this._viewCfg() || this._cfg, n.dataset.roomOn, Number(n.dataset.total) || 0);
      if (n.innerHTML !== html) { n.innerHTML = html; n.closest(".room-tile")?.classList.toggle("on", html.includes("rt-dot")); }
    }
    const w = this._app.querySelector("[data-weather]");
    if (w) { const tpl = document.createElement("template"); tpl.innerHTML = weatherHTML(this, this._viewCfg() || this._cfg); if (tpl.content.firstElementChild) w.replaceWith(tpl.content.firstElementChild); }
  }

  _refreshCard(el, st) {
    const eid = el.dataset.eid;
    let pref = this._viewCfg()?.entities[eid];
    if (!pref) return;
    if (this._view.name === "system") pref = ownPref(pref, this._prefs?.sys?.[this._view.sys], eid);   // the name and size this person gave it here
    el._st = st;
    if (el.dataset.card === "camera" && el.querySelector("img[data-cam]")) {
      const img = el.querySelector("img[data-cam]");
      const pic = st?.attributes?.entity_picture;
      if (pic) img.dataset.src = this._hass.hassUrl?.(pic) ?? pic;
      return;
    }
    const tpl = document.createElement("template");
    tpl.innerHTML = cardHTML(this._ctx(), eid, pref);
    const n = tpl.content.firstElementChild;
    n._st = st;
    const act = this.shadowRoot.activeElement;
    const idx = act && el.contains(act) ? [...el.querySelectorAll("button,[tabindex]")].indexOf(act) : -1;
    el.replaceWith(n);
    hydrateImages(this, n);
    if (idx >= 0) n.querySelectorAll("button,[tabindex]")[idx]?.focus({ preventScroll: true }); // keep keyboard focus
  }

  _refreshCameras(force = false) {
    if (document.hidden && !force) return;
    this._app.querySelectorAll("img[data-cam]").forEach((img) => {
      const r = img.getBoundingClientRect();
      if (!force && (r.bottom < 0 || r.top > window.innerHeight)) return; // only what is on screen
      const base = img.dataset.src;
      if (base) img.src = `${base}${base.includes("?") ? "&" : "?"}_t=${Date.now()}`;
    });
  }

  _refreshSheet() {
    if (this._sheet === "log") this.render();
    else if (this._view.name === "home") { const n = this._app.querySelector("[data-lgcard] .muted"); if (n) n.textContent = lastEventText(this) || this.t("lg_sub"); }
  }
  _tick() {
    const now = new Date();
    if (this._sheet === "log" || this._view.name === "home") loadLog(this, true);
    const set = (sel, text) => { const n = this._app.querySelector(sel); if (n) n.textContent = text; };
    set("[data-clock]", formatClock(now, this._lang));
    const first = displayName(this);
    set("[data-greet]", `${this.t(greetingKey(now.getHours()))}${first ? `, ${first}` : ""}`);
    set("[data-date]", `${formatDate(now, this._lang)}${this._cfg?.home.name ? ` · ${this._cfg.home.name}` : ""}`);
  }

  // ------------------------------------------------------------ events
  _onClick(e) {
    const ha = e.target.closest?.('a[href^="/config"]');  // every link from a screen into Home Assistant's settings goes through the same gate
    if (ha && this._access?.may_open_ha === false) { e.preventDefault(); return this.openHA(ha.getAttribute("href")); }
    const el = e.target.closest("[data-act]");
    if (!el || el.tagName === "SELECT" || (el.tagName === "INPUT" && el.type !== "button")) return;
    this._dispatch(el);
  }
  _onChange(e) {
    const el = e.target;
    if (el.dataset?.act && (el.tagName === "SELECT" || el.tagName === "INPUT")) { this._drag = null; return this._dispatch(el); }
    if (el.dataset?.field && (el.tagName === "SELECT" || el.type === "checkbox" || el.type === "color")) this._field(el);
  }
  _onInput(e) {
    const el = e.target;
    if (el.dataset?.act === "slider") {
      this._drag = el.closest("[data-eid]")?.dataset.eid || null;
      el.style.setProperty("--pct", `${((Number(el.value) - Number(el.min)) / ((Number(el.max) - Number(el.min)) || 1)) * 100}%`);  // the filled part of the track
      const out = el.parentElement.querySelector("output");
      if (out) out.textContent = `${Math.round(el.value)}${out.textContent.replace(/^[\d.\-]+/, "")}`;
    } else if (el.dataset?.act === "ns-v" || el.dataset?.act === "ns-r") nvrInput(el, this.t);
    else if (el.dataset?.act === "ss-q") searchInput(this, el.value);
    else if (el.dataset?.field && el.type !== "checkbox" && el.type !== "color" && el.tagName === "INPUT") this._field(el);
  }
  _field(el) {
    const f = el.dataset.field;
    if (f.startsWith("c.") && !this._wiz) return cameraField(this, f, el);
    if (this._wiz) return wizardField(this, f, el);
    if (this._view.name === "settings" || this._view.name === "manage") return settingsField(this, f, el);
    if (this._view.name === "cameras") return cameraField(this, f, el);
  }

  _dispatch(el) {
    const act = el.dataset.act;
    if (el.closest?.(".drawer") && act !== "dm-open") this._drawer = false; // choosing an entry closes the menu
    if (act.startsWith("sx-")) return sheetAct(this, act, el);
    if (act.startsWith("car-")) return carAct(this, act, el);
    if (act.startsWith("nv-")) return nvrAct(this, act, el);
    if (act.startsWith("nf-")) return facesAct(this, act, el);
    if (act.startsWith("ns-")) return nvrSettingsAct(this, act, el);
    if (act.startsWith("cs-")) return carSettingsAct(this, act, el);
    if (act.startsWith("sm-")) return smartAct(this, act, el);
    if (act.startsWith("im-")) return importAct(this, act, el);
    if (act.startsWith("ls-")) return listsAct(this, act, el);
    if (act.startsWith("pm-")) return permsAct(this, act, el);
    if (act.startsWith("au-")) return auditAct(this, act, el);
    if (act.startsWith("sec-")) return secretaryAct(this, act, el);
    if (act.startsWith("lb-")) return loginBrandAct(this, act, el);
    if (act === "pro-change") { window.location.href = changeAddressUrl(); return undefined; }
    if (act.startsWith("pic-")) return picFilterAct(this, act, el);
    if (act === "ss-q") return undefined;  // typing is handled by _onInput; the box keeps its focus
    if (act === "ss-open") { this._ssq = ""; return this._go({ name: "search" }); }
    if (act === "cc-open") return this._go({ name: "cameracenter" });
    if (act === "s-groups") { resetGroups(this); return this._go({ name: "groups" }); }
    if (act.startsWith("grp-")) return groupsAct(this, act, el);
    if (act === "s-histhealth") { energyMgmtOpen(this); return this._go({ name: "histhealth" }); }
    if (act === "s-energymgmt") { energyMgmtOpen(this); return this._go({ name: "energymgmt" }); }
    if (act.startsWith("em-")) return energyMgmtAct(this, act, el);
    if (act === "eg-save") return guardAct(this, act);
    if (act === "pmap") return propmapAct(this, el);
    if (act === "pmv-edit") { propmapEditOn(this); return this._go({ name: "propmap" }); }
    if (act === "pmv-open") return this._go({ name: "propmap" });
    if (act === "en-open") return this._go({ name: "energy" });
    if (act === "cc-refresh") return refreshCameras(this);
    if (act === "sp-set") { this._space = el.value; return this.render(); }
    if (act === "sp-room") {  // on a room page the drop-down switches rooms; a floor or "whole home" goes to the spaces list
      this._space = el.value;
      return el.value.startsWith("r:") ? (this._lastRoom = el.value.slice(2), this._go({ name: "room", room: el.value.slice(2) })) : this._go({ name: "rooms" });
    }
    if (act === "sys-manage") return openManage(this);
    if (act.startsWith("sys-") || act === "pk-system") return systemsAct(this, act, el);
    if (act.startsWith("tpl-")) return templateAct(this, act, el);
    if (act.startsWith("ig-")) return imageAct(this, act, el);
    if (act.startsWith("ed-sc-")) return sceneAct(this, act, el);
    if (act.startsWith("ed-")) return editAct(this, act, el);
    if (act.startsWith("vc-")) return voiceAct(this, act, el);
    if (act.startsWith("vs-")) return voiceSettingsAct(this, act, el);
    if (act.startsWith("tl-") || act.startsWith("acc-")) return techAct(this, act);
    if (act === "wx-open") return openWeekly(this);
    if (act === "bell-open") return openBell(this);
    if (act === "wo-more") return whatsOnAct(this, act);
    if (act.startsWith("c-")) return camerasAct(this, act, el);
    if (act.startsWith("sc-")) return scenariosAct(this, act, el);
    if (act.startsWith("ph-")) return pricesAct(this, act, el);
    if (act.startsWith("pr-")) return pairingAct(this, act, el);
    if (act.startsWith("md-")) return mediaAct(this, act, el);
    if (act.startsWith("al-")) return alarmAct(this, act, el);
    if (act.startsWith("mu-")) return musicAct(this, act, el);
    if (act.startsWith("sh-")) return shoppingAct(this, act, el);
    if (act.startsWith("mn-")) return myNotifyAct(this, act, el);
    if (act.startsWith("pu-")) return pushAct(this, act, el);
    if (this._wiz && (act.startsWith("w-") || act.startsWith("pk-") || act.startsWith("pp-"))) return wizardAct(this, act, el);
    if (/^(s|i|m)-/.test(act) || (this._view.name === "manage" && act.startsWith("pk-"))) return settingsAct(this, act, el);
    return this._dashAct(act, el);
  }

  _go(view) {
    if (this._sysEdit && (view.sys || "all") !== this._sysEdit) this._sysEdit = "";
    this._view = view; this.render();
  }

  async _dashAct(act, el) {
    const t = this.t;
    switch (act) {
      case "dm-open": this._drawer = true; this.render(); return this._app.querySelector(".drawer .dm-item")?.focus();
      case "dm-device": this._drawer = false; return this._pickDevice(el.dataset.device || null);
      case "dm-lang": this._drawer = false; this._pickLang(el.dataset.lang); return this.render();
      case "dm-close": this._drawer = false; return this.render();
      case "dm-ha": this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true })); return;
      case "go-home": return this._go({ name: "home" });
      case "open-room": this._lastRoom = el.dataset.room; return this._go({ name: "room", room: el.dataset.room });
      case "nav-rooms": case "nav-systems": case "nav-scenes": case "nav-security": case "nav-secretary": case "nav-more": return this._go({ name: act.slice(4) });
      case "open-settings": return openSettings(this);
      case "toggle-edit": this._edit = !this._edit; return this.render();
      case "add-card": return this._isAdmin ? openManage(this, el.dataset.room) : undefined;
      case "exit-admin": return this._exitToAdmin();
      case "tl-login-open": return techLoginModal(this);
      case "tablet-menu": this._drawer = true; return this.render();
      case "stage-prev": return this._stageGo(-1);
      case "stage-next": return this._stageGo(1);
      case "shop-open": { const c = el.closest(".ix-card"); return c && !c.classList.contains("inert") && this._view.name !== "wizard" ? openShopping(this, c.dataset.eid) : undefined; }
      default:
    }
    const card = el.closest(".ix-card");
    if (!card) return;
    if (card.classList.contains("inert") || this._view.name === "wizard") return; // preview never operates devices
    const eid = card.dataset.eid, domain = domainOf(eid), st = this._hass.states[eid];
    const caps = this._invMap.get(eid)?.capabilities ?? [];
    if (act.startsWith("e-")) return this._editAct(act, eid, card);
    if (act === "ac-retry") return this.render?.();
    if (!st || st.state === "unavailable") return;
    const a = st.attributes;
    const call = (d, s, data = {}) => this._call(eid, d, s, { entity_id: eid, ...data });

    switch (act) {
      case "toggle": {
        const on = domain === "media_player" ? st.state !== "off" : st.state === "on";
        card?.classList?.add("pending");   // "sending…" until Home Assistant answers (the next render replaces the card)
        clearTimeout(this._pendT); this._pendT = setTimeout(() => this.render?.(), 4000);
        return call(domain, on ? "turn_off" : "turn_on");
      }
      case "slider": {
        const v = Number(el.value);
        this._drag = null;
        switch (el.dataset.kind) {
          case "brightness_pct": return call("light", "turn_on", { brightness_pct: v });
          case "color_temp_kelvin": return call("light", "turn_on", { color_temp_kelvin: v });
          case "hue": return call("light", "turn_on", { hs_color: [v, a.hs_color?.[1] ?? 100] });
          case "cover_position": return call("cover", "set_cover_position", { position: v });
          case "fan_pct": return call("fan", "set_percentage", { percentage: v });
          case "volume": return call("media_player", "volume_set", { volume_level: v / 100 });
          default: return;
        }
      }
      case "cover": return call("cover", el.dataset.svc);
      case "oscillate": return call("fan", "oscillate", { oscillating: !a.oscillating });
      case "temp": {
        const unit = this._hass.config?.unit_system?.temperature || "°C";
        const step = Number(a.target_temp_step) || (unit === "°F" ? 1 : 0.5);
        const cur = Number(a.temperature);
        if (!Number.isFinite(cur)) return;
        const next = clamp(Math.round((cur + Number(el.dataset.dir) * step) / step) * step, Number(a.min_temp) || -Infinity, Number(a.max_temp) || Infinity);
        return call("climate", "set_temperature", { temperature: Number(next.toFixed(1)) });
      }
      case "select":
        return el.dataset.kind === "hvac_mode" ? call("climate", "set_hvac_mode", { hvac_mode: el.value }) : call("climate", "set_fan_mode", { fan_mode: el.value });
      case "ac-power": case "ac-mode": case "ac-fan": case "ac-sel": case "ac-adv": case "ac-step": return climateAct(this, act, el, card, eid, st, call);
      case "activate": return call("scene", "turn_on");
      case "run": return call("script", "turn_on");
      case "media": return call("media_player", el.dataset.svc);
      case "lock-lock": return call("lock", "lock");
      case "lock-unlock": case "lock-open": {
        const r = await this._confirm(act === "lock-open" ? t("confirm_open_lock") : t("confirm_unlock"));
        return r.ok ? call("lock", act === "lock-open" ? "open" : "unlock") : undefined;
      }
      case "alarm": {
        let code;
        if (a.code_arm_required && a.code_format) { const r = await this._confirm(t(`act_${el.dataset.svc.replace("alarm_", "")}`), { code: true, danger: false }); if (!r.ok) return; code = r.code; }
        return call("alarm_control_panel", el.dataset.svc, code ? { code } : {});
      }
      case "alarm-disarm": {
        const r = await this._confirm(t("confirm_disarm"), { code: !!a.code_format });
        if (!r.ok) return;
        if (this._cfg.home.alarm_verify !== false) {   // the person must pass the phone's own fingerprint / face / screen lock
          const v = await verifyOwner(this._hass?.user?.name);
          if (!v.ok && !(v.reason === "unsupported" && this._cfg.home.alarm_verify_fallback !== "block")) return this.toast(t(`av_${v.reason}`), true);
          if (!v.ok) this.toast(t("av_unsupported_allowed"));
        }
        return call("alarm_control_panel", "alarm_disarm", r.code ? { code: r.code } : {});
      }
      case "cam-snap": return this._refreshCameras(true);
      case "cam-live": return this._camLive(eid, card);
      default:
    }
  }

  /** Service call with visible progress / success / error.  "Success" is shown only
   *  after Home Assistant has accepted and executed the service call; the displayed
   *  state itself always comes from HA, never from an optimistic guess. */
  async _call(eid, domain, service, data) {
    const cardEl = () => this._app.querySelector(`.ix-card[data-eid="${CSS_ESCAPE(eid)}"]`);
    cardEl()?.classList.add("busy");
    try {
      await this._hass.callService(domain, service, data);
      const c = cardEl(); c?.classList.remove("busy"); this._flash(c, "ok");
    } catch (err) {
      const c = cardEl(); c?.classList.remove("busy"); this._flash(c, "err");
      this.toast(`${this.t("failed")}: ${err?.message || err}`, true);
    }
  }
  _flash(c, kind) { if (!c) return; c.classList.add(`flash-${kind}`); setTimeout(() => c.classList.remove(`flash-${kind}`), 900); }

  async _camLive(eid, card) {
    const wrap = card.querySelector("[data-cam-wrap]");
    try {
      const r = await this._hass.callWS({ type: "camera/stream", entity_id: eid });
      const v = document.createElement("video");
      v.className = "cam"; v.autoplay = true; v.muted = true; v.playsInline = true; v.controls = true;
      if (!v.canPlayType("application/vnd.apple.mpegurl")) { this.toast(this.t("stream_unsupported"), true); return; }
      v.src = this._hass.hassUrl?.(r.url) ?? r.url;
      wrap.replaceChildren(v);
    } catch (err) {
      this.toast(`${this.t("stream_failed")}: ${err?.message || err}`, true);
    }
  }

  /** Open one of Home Assistant's own pages.  Once a super code exists, only a senior technician may: others are asked for the code. */
  openHA(path = "/config") {
    if (this._access?.may_open_ha === false) {
      if (this._access?.has_super && this._tech?.admin) return superLoginModal(this, () => this.openHA(path));
      return this.toast(this.t("sp_need"), true);
    }
    history.pushState(null, "", path);
    window.dispatchEvent(new CustomEvent("location-changed"));
  }

  _exitToAdmin() { this.openHA("/config"); }
  _tabletMenu() {
    const t = this.t;
    this.openModal({
      title: t("brand"),
      body: "",
      actions: [
        { id: "nav", label: t("show_nav") },
        { id: "mynotify", label: t("mn_title") },
        { id: "design", label: t("dz_title") },
        { id: "settings", label: t("settings") },
        ...(this._tech?.admin && !this._isAdmin ? [{ id: "tech", label: t("tl_title") }] : []),
        ...(this._isAdmin && this._access?.may_open_ha !== false ? [{ id: "admin", label: t("tl_ha") }] : []),
        ...(this._isAdmin && this._access?.has_super && !this._access?.super ? [{ id: "sp", label: t("sp_login_btn") }] : []),
        { id: "close", label: t("close"), cls: "primary" },
      ],
      onAction: (id) => {
        if (id === "sp") superLoginModal(this);
        if (id === "nav") { this._navShown = true; this.render(); }
        if (id === "settings") openSettings(this);
        if (id === "mynotify") myNotifyAct(this, "mn-open", null);
        if (id === "design") templateAct(this, "tpl-open", null);
        if (id === "admin") this._exitToAdmin();
        if (id === "tech") techLoginModal(this);
        return true;
      },
    });
  }

  // ------------------------------------------------------------ edit mode
  _editAct(act, eid, card) {
    if (!this._isAdmin) return this.toast(this.t("admin_only"), true);
    const cfg = this._cfg, pref = cfg.entities[eid];
    if (!pref) return;
    if (act === "e-edit") return this._entityDialog(eid);
    if (act === "e-size") pref.size = { s: "m", m: "l", l: "s" }[pref.size] || "m";
    else if (act === "e-fav") pref.favorite = !pref.favorite;
    else if (act === "e-hide") pref.hidden = true;
    else if (act === "e-up" || act === "e-down") {
      const room = pref.room || UNASSIGNED;
      const all = entitiesOfRoom(cfg, room);
      all.forEach((e, i) => { e.pref.order = i; });
      const group = GROUP_OF_CARD[pref.card];
      const sib = all.filter((e) => GROUP_OF_CARD[e.pref.card] === group);
      const i = sib.findIndex((e) => e.eid === eid), j = i + (act === "e-up" ? -1 : 1);
      if (j >= 0 && j < sib.length) { const a = sib[i].pref.order; sib[i].pref.order = sib[j].pref.order; sib[j].pref.order = a; }
    }
    this.persistSoon();
    this.render();
  }

  _entityDialog(eid) {
    const t = this.t, cfg = this._cfg, pref = cfg.entities[eid];
    const rooms = [...cfg.rooms].sort((a, b) => a.order - b.order);
    const o = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`;
    this.openModal({
      title: t("entity_settings"),
      body: `<div class="muted small" style="direction:ltr;text-align:start">${esc(eid)}</div>
        <div class="field"><label class="label">${esc(t("display_name"))}</label><input class="input" data-mf="name" value="${esc(pref.name || "")}" maxlength="120"></div>
        <div class="field"><label class="label">${esc(t("icon"))}</label>${iconPicker(pref.icon || "", { none: t("icon_default") })}</div>
        <div class="field"><label class="label">${esc(t("assign_to"))}</label><select data-mf="room">${rooms.map((r) => o(r.id, roomName(r, t), pref.room || UNASSIGNED)).join("")}</select></div>
        <div class="field"><label class="label">${esc(t("card_type"))}</label><select data-mf="card">${CARD_TYPES_UI.map((c) => o(c, c, pref.card)).join("")}</select></div>
        <div class="field"><label class="label">${esc(t("entity_size"))}</label><select data-mf="size">${o("s", t("size_s"), pref.size)}${o("m", t("size_m"), pref.size)}${o("l", t("size_l"), pref.size)}</select></div>`,
      actions: [{ id: "cancel", label: t("cancel") }, { id: "save", label: t("save"), cls: "primary" }],
      onAction: (id, f) => {
        if (id !== "save") return true;
        pref.name = f.name.trim() || null;
        pref.icon = f.icon.trim().startsWith("mdi:") ? f.icon.trim() : null;
        pref.room = f.room; pref.card = f.card; pref.size = f.size;
        this.persistSoon(); this.render();
        return true;
      },
    });
  }
}

const CSS_ESCAPE = (s) => (window.CSS?.escape ? window.CSS.escape(s) : s.replace(/"/g, "\\\""));
