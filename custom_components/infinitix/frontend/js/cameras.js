// Add ONVIF cameras: discovery on the network or by address, then placed in a room.
// The password goes straight to Home Assistant's own ONVIF flow (server side) and is
// never kept in INFINITIX state: the form field is cleared as soon as the call returns.

import { esc } from "./util.js";
import { UNASSIGNED, roomName } from "./logic.js";

const fresh = () => ({ brands: null, brand: null, method: null, discovering: false, searched: false, devices: [], form: null, picked: null, adding: false, error: null, added: [] });

export const camState = (app) => (app._cam ||= fresh());
export const resetCameras = (app) => { app._cam = fresh(); };

/** The config being edited: the wizard draft, or the live config in settings. */
const target = (app) => app._wiz?.work ?? app._cfg;

function roomOptions(app) {
  const cfg = target(app), { t } = app;
  const rooms = [...cfg.rooms].sort((a, b) => a.order - b.order).filter((r) => r.id !== UNASSIGNED && r.visible !== false);
  return [...rooms.map((r) => [r.id, roomName(r, t)]), [UNASSIGNED, t("unassigned")]];
}

export function renderCamerasPage(app) {
  return `<div class="page"><div class="row spread"><h1>${esc(app.t("cam_title"))}</h1><button class="btn" data-act="c-back">${esc(app.t("back"))}</button></div>${renderCameras(app)}</div>`;
}

export function renderCameras(app) {
  const { t } = app, c = camState(app);
  const rooms = roomOptions(app);
  if (c.brands === null && !c.brandsErr) {
    app.callWS({ type: "infinitix/camera/brands" }).then((r) => { c.brands = r.brands; }).catch((e) => { c.brands = []; c.brandsErr = e?.message || String(e); }).finally(() => app.render());
  }
  const brand = c.brands?.find((b) => b.id === c.brand);
  const tiles = (c.brands || []).map((b) => `<button class="brand-tile" data-act="c-brand" data-brand="${esc(b.id)}" aria-pressed="${b.id === c.brand}">
      <span class="brand-logo"><img alt="" src="/infinitix_static/brands/${esc(b.id)}.svg" onerror="if(!this.dataset.t){this.dataset.t=1;this.src=this.src.replace('.svg','.png')}else{this.remove()}"></span>
      <span class="brand-name">${esc(b.name)}</span></button>`).join("");
  let html = `<div class="panel"><h2 style="margin-block-start:0">${esc(t("cam_title"))}</h2><p class="muted">${esc(t("cam_note"))}</p>
    <h3>${esc(t("cam_brand_title"))}</h3><p class="muted small">${esc(t("cam_brand_note"))}</p>
    ${c.brands === null ? `<p class="muted">…</p>` : `<div class="brand-grid">${tiles}<button class="brand-tile" data-act="c-manual" aria-pressed="${!c.brand && !!c.form}"><span class="brand-name">${esc(t("cam_other"))}</span></button></div>`}
    <p class="muted small">${esc(t("cam_logo_hint"))}</p>
    <div class="row"><button class="btn primary" data-act="c-discover" ${c.discovering ? "disabled" : ""}>${esc(c.discovering ? t("cam_searching") : t("cam_search"))}</button>
    <button class="btn" data-act="c-manual">${esc(t("cam_add_manual"))}</button></div>`;

  const f = c.form;
  if (c.error && !f) html += `<p class="note" role="alert">${esc(c.error)}</p>`;
  if (c.searched && !c.discovering) {
    html += c.devices.length
      ? `<h2>${esc(t("cam_found", { n: c.devices.length }))}</h2><div class="elist">${c.devices.map((d, i) => `<div class="erow" data-dev="${i}"><span></span>
          <div class="meta"><div class="nm">${esc(d.name)}${d.brand ? ` <span class="badge">${esc(c.brands?.find((b) => b.id === d.brand)?.name || d.brand)}</span>` : ""}</div><div class="id">${esc(d.host)}:${esc(d.port)}${d.hardware ? ` · ${esc(d.hardware)}` : ""}</div></div>
          <div class="acts"><button class="btn" data-act="c-pick">${esc(t(f && c.picked === `${d.host}:${d.port}` ? "cam_picked" : "cam_use"))}</button></div></div>`).join("")}</div>`
      : `<p class="note">${esc(t("cam_none_found"))}</p>`;
  }

  if (f) {
    const fields = f.brand ? (brand?.fields?.[f.method] || []) : ["host", "port", "username", "password"];
    const show = (k) => fields.includes(k);
    const inp = (k, label, type = "text", extra = "") => `<div class="field"><label class="label" for="cam-${k}">${esc(label)}</label>
      <input id="cam-${k}" class="input" type="${type}" data-field="c.${k}" value="${esc(f[k] ?? "")}" ${extra}></div>`;
    const methods = f.brand ? brand?.methods || [] : [];
    html += `<h2 id="cam-form" tabindex="-1">${esc(f.brand ? brand?.name || f.brand : t(c.picked ? "cam_add_picked" : "cam_add_manual"))}</h2>
      ${f.detected ? `<p class="muted small">${esc(t("cam_detected", { brand: brand?.name || f.brand }))}</p>` : ""}
      ${methods.length > 1 ? `<div class="field"><label class="label" for="cam-method">${esc(t("cam_method"))}</label>
        <select id="cam-method" data-act="c-method">${methods.map((m) => `<option value="${m}" ${m === f.method ? "selected" : ""}>${esc(t(`cam_m_${m}`))}</option>`).join("")}</select></div>` : ""}
      ${f.brand === "provision" ? `<p class="muted small">${esc(t("cam_brand_hint_provision"))}</p>` : ""}
      ${f.method === "rtsp" ? `<p class="muted small">${esc(t("cam_brand_hint_rtsp"))}</p>` : ""}
      ${inp("name", t("cam_name"), "text", 'maxlength="60"')}
      <div class="row">${inp("host", t("cam_host"), "text", 'inputmode="decimal" autocomplete="off" dir="ltr"')}${show("port") ? inp("port", t("cam_port"), "number", 'min="1" max="65535" dir="ltr" style="max-width:120px"') : ""}</div>
      ${show("channel") && f.brand !== "nx" ? inp("channel", t("cam_channel"), "number", 'min="1" max="128" dir="ltr" style="max-width:120px"') : ""}
      ${show("camera_id") ? inp("camera_id", t("cam_camera_id"), "text", 'autocomplete="off" dir="ltr"') : ""}
      <div class="row">${inp("username", t("cam_user"), "text", 'autocomplete="off" dir="ltr"')}${inp("password", t("cam_pass"), "password", 'autocomplete="new-password" dir="ltr"')}</div>
      <p class="muted small">${esc(t("cam_pass_note"))}</p>
      <div class="field"><label class="label" for="cam-room">${esc(t("cam_room"))}</label>
        <select id="cam-room" data-field="c.room">${rooms.map(([id, n]) => `<option value="${esc(id)}" ${id === f.room ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>
      ${c.adding ? `<p class="muted small" role="status">${esc(t("cam_wait"))}</p>` : ""}
      ${c.error ? `<p class="note" role="alert">${esc(c.error)}</p>` : ""}
      <div class="row"><button class="btn primary" data-act="c-add" ${c.adding || !f.host ? "disabled" : ""}>${esc(c.adding ? t("cam_adding") : t("cam_connect"))}</button>
      <button class="btn" data-act="c-cancel">${esc(t("cancel"))}</button></div>`;
  }

  if (c.added.length) {
    html += `<h2>${esc(t("cam_added_list"))}</h2><div class="elist">${c.added.map((a) => `<div class="erow"><span class="badge ok">✓</span>
      <div class="meta"><div class="nm">${esc(a.name)}</div><div class="id">${esc(a.entity_id)}</div></div><span></span></div>`).join("")}</div>`;
  }
  return `${html}</div>`;
}

/** The form opens under the brands and the list of found cameras, often below the visible part of the screen: go there. */
function showForm(app) {
  app.render();
  const title = app._app?.querySelector("#cam-form");
  title?.scrollIntoView({ block: "start" });
  title?.focus({ preventScroll: true });
}

const blankForm = (app, extra = {}) => ({ name: "", host: "", port: 80, username: "", password: "", channel: 1, camera_id: "", room: roomOptions(app)[0]?.[0] ?? UNASSIGNED, ...extra });

function openBrand(app, id, extra = {}, method = null) {
  const c = camState(app), b = c.brands.find((x) => x.id === id);
  if (!b) return;
  const m = method && b.methods.includes(method) ? method : b.methods[0];
  c.brand = id; c.error = null;
  c.form = blankForm(app, { brand: id, method: m, port: m === "rtsp" ? (b.port === 7001 ? 7001 : 554) : b.port, ...extra });
}

export function cameraField(app, field, el) {
  const c = camState(app);
  if (!c.form) return;
  const key = field.slice(2);
  c.form[key] = key === "port" || key === "channel" ? Number(el.value) || (key === "port" ? 80 : 1) : el.value;
  if (key === "host") {
    const btn = app._app.querySelector('[data-act="c-add"]');
    if (btn) btn.disabled = c.adding || !c.form.host.trim();
  }
}

export async function camerasAct(app, act, el) {
  const { t } = app, c = camState(app);
  if (act === "c-back") { app._go({ name: "settings" }); return; }
  if (act === "c-manual") { c.brand = null; c.picked = null; c.form = blankForm(app); c.error = null; return showForm(app); }
  if (act === "c-brand") { c.picked = null; openBrand(app, el.dataset.brand); return showForm(app); }
  if (act === "c-method") {
    const b = c.brands.find((x) => x.id === c.form.brand);
    c.form.method = el.value; c.form.port = el.value === "rtsp" ? (b.port === 7001 ? 7001 : 554) : b.port;
    return app.render();
  }
  if (act === "c-cancel") { c.form = null; c.picked = null; c.error = null; return app.render(); }
  if (act === "c-pick") {
    const d = c.devices[Number(el.closest("[data-dev]").dataset.dev)];
    c.form = blankForm(app, { name: d.name, host: d.host, port: d.port }); c.error = null; c.brand = null; c.picked = `${d.host}:${d.port}`;
    if (d.brand && c.brands?.some((b) => b.id === d.brand)) openBrand(app, d.brand, { name: d.name, host: d.host, port: d.port, detected: true }, "onvif");
    return showForm(app);
  }
  if (act === "c-discover") {
    c.discovering = true; c.error = null; app.render();
    try { c.devices = (await app.callWS({ type: "infinitix/camera/discover" })).devices; }
    catch (err) { c.devices = []; c.error = errText(app, err); }
    c.discovering = false; c.searched = true;
    return app.render();
  }
  if (act === "c-add") {
    const f = c.form;
    if (!f || c.adding) return;
    c.adding = true; c.error = null; app.render();
    try {
      const common = { host: f.host.trim(), port: f.port, name: f.name.trim(), username: f.username, password: f.password };
      const r = await app.callWS(f.brand
        ? { type: "infinitix/camera/brand_add", brand: f.brand, method: f.method, ...common, channel: f.channel || 1, camera_id: f.camera_id || "" }
        : { type: "infinitix/camera/add", ...common });
      f.password = ""; // never keep the secret in panel state
      await app._loadInventory();
      const room = f.room, cfg = target(app);
      if (!r.entity_ids.length) c.error = t("cam_no_entities");
      let order = Object.keys(cfg.entities).length;
      for (const eid of r.entity_ids) {
        cfg.entities[eid] ||= { card: "camera", name: null, icon: null, room, hidden: false, favorite: false, size: "m", order: order++ };
        c.added.push({ name: app._invMap.get(eid)?.name || eid, entity_id: eid });
      }
      if (r.entity_ids.length) { c.form = null; c.devices = c.devices.filter((d) => d.host !== f.host.trim()); c.picked = null; app.toast(t("cam_added")); }
      if (app._wiz) app.workChanged(); else app.persistSoon(true);
    } catch (err) {
      f.password = "";
      c.error = errText(app, err);
    }
    c.adding = false;
    return app.render();
  }
}

function errText(app, err) {
  const code = err?.code;
  const key = `cam_err_${code}`;
  const msg = app.t(key);
  const detail = err?.message && err.message !== code ? ` (${String(err.message).replace(/^\{'error': "?|"?\}$/g, "").slice(0, 160)})` : "";
  return msg === key ? `${app.t("cam_err_unknown")}${detail}` : code === "onvif_error" ? `${msg}${detail}` : msg;
}
