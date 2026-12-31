// INFINITIX CAR settings (technician): the switch, the demo car, and adding, checking, editing and removing a car.
// Accounts of a car maker are never asked here: the person signs in on the screen of the integration itself.
import { esc } from "./util.js";
import { has, missing, num, day, minutes, pressure } from "./carlogic.js";
import { openEditor } from "./images.js";
import { loadCar } from "./car.js";

const S = (app) => (app._cs ||= { data: null, draft: null, step: 1, preview: null, all: false });
const STEPS = 5;
const blank = () => ({ make: "", model: "", year: new Date().getFullYear(), type: "", name: "", color: "white", device_id: null, map: {}, tire: { front: null, rear: null, tolerance: 3 }, docs: {}, alerts: {}, track: true, capacity: null, viewers: null });
const pick = (c) => JSON.parse(JSON.stringify({ id: c.id, make: c.make, model: c.model, year: c.year, type: c.type, name: c.name, color: c.color, device_id: c.device_id, map: c.map, tire: c.tire, docs: c.docs, alerts: c.alerts, track: c.track, capacity: c.capacity, viewers: c.viewers }));

async function load(app) {
  const s = S(app);
  try { s.data = await app.callWS({ type: "infinitix/car/admin" }); s.error = ""; } catch (e) { s.error = e?.message || String(e); }
  if (app._view.name === "carsetup") app.render();
}
export function openCarSettings(app) { app._cs = null; app._go({ name: "carsetup" }); load(app); }

const sel = (act, items, cur, extra = "") => `<select class="input" data-act="${act}" ${extra}>${items.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur ?? "") ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
const field = (label, body, hint = "") => `<label class="field" style="margin:0"><span class="label">${esc(label)}</span>${body}${hint ? `<span class="muted small">${esc(hint)}</span>` : ""}</label>`;
const input = (f, v, extra = "") => `<input class="input" data-act="cs-f" data-f="${f}" value="${esc(v ?? "")}" ${extra}>`;
const check = (f, on, label, hint = "") => `<label class="row" style="min-height:48px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" class="chk" data-act="cs-f" data-f="${f}" ${on ? "checked" : ""}><span><b>${esc(label)}</b>${hint ? `<br><span class="muted small">${esc(hint)}</span>` : ""}</span></label>`;

const STEP = {
  1: (app, s) => `<p class="muted">${esc(app.t("cs_make_d"))}</p><div class="cs-makes">${Object.entries(s.data.makes).map(([k, m]) => `<button class="btn cs-make ${s.draft.make === k ? "primary" : ""}" data-act="cs-make" data-make="${esc(k)}">${esc(m.name)}</button>`).join("")}</div>`,
  2: (app, s) => {
    const { t } = app, d = s.draft, name = s.data.makes[d.make].name, found = s.data.found.filter((f) => f.make === d.make);
    const plats = Object.entries(s.data.platforms).filter(([, p]) => p.make === d.make);
    return `${found.length ? `<h3>${esc(t("cs_found"))}</h3>${found.map((f) => `<button class="btn" style="width:100%;justify-content:space-between;min-height:60px;margin-block-end:8px" data-act="cs-device" data-id="${esc(f.device_id)}"><span style="text-align:start"><b>${esc(f.name)}</b><br><small class="muted">${esc(f.via)} • ${esc(t("cs_entities", { n: f.keys }))}</small></span><span class="btn primary" style="pointer-events:none">${esc(t("add"))}</span></button>`).join("")}` : `<p><b>${esc(t("cs_not_found", { make: name }))}</b></p>`}
      <p class="muted">${esc(t("cs_how"))}</p>
      ${plats.map(([k, p]) => `<div class="cs-car"><span><b>${esc(p.name)}</b> <small class="muted">${esc(t(`cs_p_${p.state}`))}</small></span>${["absent", "ok"].includes(p.state) ? "" : `<button class="btn primary" data-act="cs-connect" data-id="${esc(k)}">${esc(t(p.state === "setup" ? "cs_connect" : p.state === "restart" ? "cs_restart" : "cs_open"))}</button>`}<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(t("cs_guide"))}</a></div>`).join("")}
      ${s.data.other.filter((o) => o.make === d.make).map((o) => `<p class="note">${esc(t("cs_other_i", { name: o.name }))}</p>`).join("")}
      ${{ chery: "cs_ipointer", byd: "cs_byd" }[d.make] ? `<p class="note">${esc(t({ chery: "cs_ipointer", byd: "cs_byd" }[d.make]))}</p>` : ""}<p class="muted small">🔒 ${esc(t("cs_secret"))}</p>
      <div class="row"><button class="btn" data-act="cs-recheck" ${s.busy ? "disabled" : ""}>${esc(t(s.busy ? "cs_checking" : "cs_recheck"))}</button><button class="btn" data-act="cs-device" data-id="">${esc(t("cs_nolink"))}</button><span class="muted small">${esc(t("cs_nolink_d"))}</span></div>`;
  },
  3: (app, s) => {
    const { t } = app, d = s.draft, m = s.data.makes[d.make];
    return `<div class="cs-form">
      ${field(t("cs_model"), `<input class="input" data-act="cs-f" data-f="model" list="cs-models" maxlength="40" value="${esc(d.model)}"><datalist id="cs-models">${m.models.map((x) => `<option value="${esc(x)}"></option>`).join("")}</datalist>`)}
      ${field(t("cs_year"), input("year", d.year, 'type="number" min="1990" max="2100" inputmode="numeric"'))}
      ${m.types.length > 1 ? field(t("cs_type"), sel("cs-f", m.types.map((x) => [x, t(`cs_ty_${x}`)]), d.type, 'data-f="type"')) : ""}
      ${field(t("cs_name"), input("name", d.name, 'maxlength="40"'))}
      ${field(t("cs_color"), sel("cs-f", s.data.colors.map((c) => [c, t(`cs_col_${c}`)]), d.color, 'data-f="color"'))}
      ${d.type !== "petrol" ? field(t("cs_capacity"), input("capacity", d.capacity, 'type="number" min="5" max="250" step="0.1" inputmode="decimal"'), t("cs_capacity_d")) : ""}</div><p class="muted small">${esc(t("cs_models_d"))}</p>
      <h3>${esc(t("car_tires"))}</h3><p class="muted small">${esc(t("cs_tire_d"))}</p><div class="cs-form">
      ${field(t("cs_tire_f"), input("tire.front", d.tire.front, 'type="number" min="15" max="80" step="0.5" inputmode="decimal"'))}${field(t("cs_tire_r"), input("tire.rear", d.tire.rear, 'type="number" min="15" max="80" step="0.5" inputmode="decimal"'))}${field(t("cs_tire_tol"), input("tire.tolerance", d.tire.tolerance, 'type="number" min="1" max="15" step="0.5" inputmode="decimal"'))}</div>`;
  },
  4: (app, s) => {
    const { t } = app, d = s.draft, p = s.preview;
    if (!p) return `<p class="muted">…</p>`;
    const keys = Object.keys(p.values).filter((k) => s.data.keys[k]), shown = keys.filter((k) => !["unsupported", "unset"].includes(p.values[k].q) || d.map[k] !== undefined), rest = keys.filter((k) => !shown.includes(k));
    const one = (k) => {
      const v = p.values[k], m = d.map[k], mode = m === undefined ? "auto" : m === "" ? "none" : "own";
      return `<div class="cs-map"><b>${esc(label(t, k))}</b><span class="${has(v) ? "" : "muted"}"><bdi dir="auto">${has(v) ? esc(text(app, k, v)) : esc(missing(v, t))}</bdi></span><span class="pick">${sel("cs-map", [["auto", `${t("cs_auto")}${p.auto[k] || has(v) ? "" : ` (${t("car_unsupported")})`}`], ["own", t("cs_other")], ["none", t("cs_hidden")]], mode, `data-k="${k}" aria-label="${esc(label(t, k))}"`)}</span>
        ${mode === "own" ? `<input class="input" dir="ltr" data-act="cs-ent" data-k="${k}" list="cs-e-${k}" value="${esc(m === "?" ? "" : m)}" placeholder="${esc(t("cs_entity"))}" aria-label="${esc(t("cs_entity"))}"><datalist id="cs-e-${k}">${Object.values(app._hass.states).filter((e) => s.data.domains[s.data.keys[k]].includes(e.entity_id.split(".")[0])).slice(0, 400).map((e) => `<option value="${esc(e.entity_id)}">${esc(e.attributes.friendly_name || "")}</option>`).join("")}</datalist>` : ""}</div>`;
    };
    return `<p class="muted">${esc(t("cs_check_d"))}</p>${shown.map(one).join("")}${rest.length ? (s.all ? rest.map(one).join("") : `<button class="btn" style="margin-block-start:12px" data-act="cs-all">${esc(t("cs_show_all", { n: rest.length }))}</button>`) : ""}`;
  },
  5: (app, s) => {
    const { t } = app, d = s.draft;
    return `<p class="muted small">${esc(t("cs_dates_d"))}</p><div class="cs-form">${["service_date", "licence_date", "insurance_date"].map((k) => field(t(`car_${k}`), input(`docs.${k}`, d.docs[k], 'type="date"'))).join("")}${field(t("cs_service_km"), input("docs.service_km", d.docs.service_km, 'type="number" min="0" inputmode="numeric"'))}</div>
      <h3>${esc(t("car_location"))}</h3>${check("track", d.track, t("cs_track"), t("cs_track_d"))}
      <h3>${esc(t("cs_alerts"))}</h3><p class="muted small">${esc(t("car_auto_note"))}</p>${s.data.alerts.filter((k) => !(d.type === "ev" && k === "low_fuel") && !(d.type === "petrol" && ["low_battery", "charge_done"].includes(k))).map((k) => check(`alerts.${k}`, d.alerts[k] !== false, t(`car_n_${k}`))).join("")}
      <h3>${esc(t("cs_viewers"))}</h3>${check("viewers", d.viewers === null, t("cs_viewers_all"), t("cs_viewers_d"))}${d.viewers === null ? "" : (s.users || []).filter((x) => !x.is_admin).map((x) => check(`@${x.id}`, d.viewers.includes(x.id), x.name || x.id)).join("") || `<p class="muted">${esc(t("cs_viewers_none"))}</p>`}
      <p class="note">${esc(t("cs_perm"))}</p>`;
  },
};
const label = (t, k) => (/^(door|window|tire)_(fl|fr|rl|rr)$/.test(k) ? `${t({ door: "car_doors", window: "car_windows", tire: "car_tires" }[k.split("_")[0]])}: ${t(`car_w_${k.slice(-2)}`)}` : t({ locked: "car_lock", tire_warn: "car_tire_warn", last_trip: "car_trips", doors_any: "car_doors", windows_any: "car_windows" }[k] || `car_${k}`));
function text(app, k, v) {
  const { t, lang } = app;
  if (k === "location") return v.v.address || (v.v.zone === "home" ? t("car_z_home") : v.v.zone === "not_home" ? t("car_z_away") : v.v.zone);
  if (k === "locked") return t(v.v ? "car_locked" : "car_unlocked");
  if (k === "doors_any" || k === "windows_any") return t(v.v ? "car_open_some" : "car_none_open");
  if (typeof v.v === "boolean") return /^(door|window)_|trunk|hood/.test(k) ? t(v.v ? "car_open" : "car_closed") : t(v.v ? "car_yes" : "car_no");
  if (k === "charge_left") return minutes(v.v, t);
  if (["seat_l", "seat_r", "wheel_heat", "keeper"].includes(k)) return ["off", "low", "medium", "high", "on", "auto", "dog", "camp", "keep"].includes(v.v) ? t(`car_lv_${v.v}`) : v.v;
  if (/_date$|last_trip/.test(k)) return day(v.v);
  if (v.u === "psi") { const p = pressure(v.v, "psi"); return `${p.n} ${p.u}`; }
  return typeof v.v === "number" ? `${num(v.v, lang, 1)} ${v.u || ""}` : v.v;
}

export function carSettingsHTML(app) {
  const { t } = app, s = S(app), back = `<button class="btn" data-act="cs-back">${esc(t("cs_back"))}</button>`;
  if (!s.data) return `<div class="page cs"><div class="row">${back}</div><div class="panel"><p class="muted">${esc(s.error || "…")}</p></div></div>`;
  if (s.draft) {
    const d = s.draft, title = s.edit ? `${t("cs_edit")}: ${d.name}` : t("cs_add");
    return `<div class="page cs"><div class="panel"><h1 style="margin-block-start:0">${esc(title)}</h1><p class="muted small">${esc(t("cs_step", { n: s.step }))} – <b>${esc(t(`cs_s${s.step}`))}</b></p><div class="cs-steps" aria-hidden="true">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= s.step ? "on" : ""}"></i>`).join("")}</div>
      ${STEP[s.step](app, s)}
      <div class="row" style="margin-block-start:20px;justify-content:space-between"><button class="btn" data-act="cs-prev">${esc(t(s.step === (s.edit ? 3 : 1) ? "cancel" : "back"))}</button>
      ${s.step >= 3 ? `<span class="row">${s.edit && s.step < STEPS ? `<button class="btn" data-act="cs-save">${esc(t("save"))}</button>` : ""}<button class="btn primary" data-act="${s.step === STEPS ? "cs-save" : "cs-next"}">${esc(t(s.step === STEPS ? "save" : "next"))}</button></span>` : ""}</div></div></div>`;
  }
  const rows = s.data.vehicles.map((c) => `<div class="cs-car"><span><b>${esc(c.name)}</b><br><small class="muted">${esc(s.data.makes[c.make].name)} ${esc(c.model)} ${c.year || ""} • ${c.connections.length ? c.connections.map((k) => `${esc(k.name)}: ${esc(t(`car_c_${k.state}`))}`).join(", ") : esc(t("car_c_none"))}</small></span>
    ${s.ask === c.id ? `<span class="row"><span>${esc(t("cs_remove_q", { name: c.name }))}</span><button class="btn danger" data-act="cs-forget" data-id="${esc(c.id)}">${esc(t("cs_remove"))}</button><button class="btn" data-act="cs-ask" data-id="">${esc(t("cancel"))}</button></span>`
    : `<span class="row"><button class="btn" data-act="cs-edit" data-id="${esc(c.id)}">${esc(t("cs_edit"))}</button><button class="btn" data-act="cs-photo" data-id="${esc(c.id)}">${esc(t("cs_photo"))}</button>${c.trips ? `<button class="btn" data-act="cs-clear" data-id="${esc(c.id)}">${esc(t("cs_clear", { n: c.trips }))}</button>` : ""}<button class="btn" data-act="cs-ask" data-id="${esc(c.id)}">${esc(t("cs_remove"))}</button></span>`}</div>`).join("");
  return `<div class="page cs"><div class="row" style="margin-block-end:12px">${back}${s.data.enabled ? `<button class="btn" data-act="car-open">${esc(t("cs_view"))}</button>` : ""}</div>
    <div class="panel"><h1 style="margin-block-start:0">${esc(t("cs_title"))}</h1>${check("!enabled", s.data.enabled, t("cs_enable"), t("cs_enable_d"))}${check("!demo", s.data.demo, t("cs_demo"), t("cs_demo_d"))}<p class="muted small">${esc(t("car_ro"))}</p></div>
    <div class="panel"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(t("cs_cars"))}</h2><button class="btn primary" data-act="cs-add">＋ ${esc(t("cs_add"))}</button></div>${rows || `<p class="muted">${esc(t("cs_none"))}</p>`}</div>
    <div class="panel"><p style="margin-block-start:0">${esc(t("cs_perm"))}</p><button class="btn" data-act="cs-perms">${esc(t("cs_perm_btn"))}</button></div></div>`;
}

const clean = (d) => ({ ...d, map: Object.fromEntries(Object.entries(d.map).filter(([, v]) => v !== "?")) });
async function preview(app) {
  const s = S(app), draft = s.draft;
  try { const p = await app.callWS({ type: "infinitix/car/preview", car: clean(draft) }); if (s.draft === draft) s.preview = p; } catch (e) { app.toast(app.t("cs_invalid", { m: e?.message || e }), true); }
  app.render();
}
async function set(app, msg, done) {
  const s = S(app);
  try { s.data = await app.callWS({ type: "infinitix/car/set", ...msg }); s.ask = null; if (done) app.toast(app.t(done)); } catch (e) { app.toast(`${app.t("save_failed")}: ${e?.message || e}`, true); }
  await refresh(app);
}
async function refresh(app) { app._carOn = !!S(app).data?.enabled; if (!app._carOn) app._car = null; await loadCar(app); app.render(); }

export async function carSettingsAct(app, act, el) {
  const s = S(app), d = s.draft, { t } = app;
  if (act === "cs-open") return openCarSettings(app);
  if (act === "cs-back") { app._cs = null; app._stTab = "tech"; app._tdTab = "dash"; return app._go({ name: "settings" }); }
  if (act === "cs-perms") { app._stTab = "tech"; app._tdTab = "users"; return app._go({ name: "settings" }); }
  if (act === "cs-f") {
    const f = el.dataset.f, v = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? null : Number(el.value)) : el.value;
    if (f[0] === "!") return set(app, { [f.slice(1)]: v });
    if (f === "viewers") { d.viewers = v ? null : []; if (!v && !s.users) { try { s.users = (await app.callWS({ type: "infinitix/permissions/get" })).users || []; } catch { s.users = []; } } return app.render(); }
    if (f[0] === "@") { d.viewers = v ? [...d.viewers, f.slice(1)] : d.viewers.filter((x) => x !== f.slice(1)); return undefined; }
    if (f.includes(".")) { const [a, b] = f.split("."); d[a][b] = v === "" ? null : v; } else d[f] = v;
    return undefined;   // the field keeps what was typed; nothing else on this step depends on it
  }
  if (act === "cs-add") { s.draft = blank(); s.edit = false; s.step = 1; s.preview = null; s.all = false; load(app); }
  else if (act === "cs-edit") { if (!s.users) app.callWS({ type: "infinitix/permissions/get" }).then((r) => { s.users = r.users || []; }).catch(() => {}); s.draft = pick(s.data.vehicles.find((c) => c.id === el.dataset.id)); s.edit = true; s.step = 3; s.preview = null; s.all = false; }
  else if (act === "cs-make") { d.make = el.dataset.make; d.type = d.make === "chery" ? "phev" : s.data.makes[d.make].types[0]; d.model = ""; d.device_id = null; d.map = {}; s.step = 2; }
  else if (act === "cs-recheck") {
    s.busy = true; app.render();
    await load(app);
    s.busy = false; app.render();
    const n = s.data.found.filter((f) => f.make === d.make).length;
    return app.toast(s.error ? `${t("cs_check_failed")}: ${s.error}` : t(n ? "cs_checked" : "cs_checked_none"), !!s.error);
  } else if (act === "cs-connect") {
    const id = el.dataset.id, state = s.data.platforms[id].state;
    return app.openHA(state === "setup" ? `/config/integrations/dashboard/add?domain=${id}` : state === "restart" ? "/config/system" : `/config/integrations/integration/${id}`);
  } else if (act === "cs-device") {
    const f = s.data.found.find((x) => x.device_id === el.dataset.id), m = s.data.makes[d.make];
    d.device_id = f?.device_id || null;
    if (f && d.make === "byd") d.type = f.fuel ? "phev" : "ev";   // only a hybrid has a fuel level
    if (f && !d.model) d.model = m.models.find((x) => `${f.name} ${f.model}`.toLowerCase().includes(x.toLowerCase())) || f.model.slice(0, 40);
    s.step = 3;
  } else if (act === "cs-next") {
    if (s.step === 3 && !d.model.trim()) return app.toast(t("cs_model_need"), true);
    s.step++; if (s.step === 4) { s.preview = null; preview(app); }
  } else if (act === "cs-prev") {
    if (s.step === (s.edit ? 3 : 1)) s.draft = null; else { s.step--; if (s.step === 4) preview(app); }
  } else if (act === "cs-all") s.all = true;
  else if (act === "cs-map") { const k = el.dataset.k; if (el.value === "auto") delete d.map[k]; else d.map[k] = el.value === "none" ? "" : "?"; el.blur(); return el.value === "own" ? app.render() : preview(app); }
  else if (act === "cs-ent") {
    const v = el.value.trim();
    if (v && !app._hass.states[v]) return app.toast(t("missing"), true);
    d.map[el.dataset.k] = v || "?"; return preview(app);
  } else if (act === "cs-save") {
    if (!d.model.trim()) return app.toast(t("cs_model_need"), true);
    try {
      const first = !s.data.enabled && !s.data.vehicles.length;
      s.data = await app.callWS({ type: "infinitix/car/save", car: clean(d) }); s.draft = null; app.toast(t("cs_saved"));
      if (first) return set(app, { enabled: true });   // the first car: the page is what the person came for
    } catch (e) { return app.toast(t("cs_invalid", { m: e?.message || e }), true); }
    return refresh(app);
  } else if (act === "cs-ask") s.ask = el.dataset.id || null;
  else if (act === "cs-forget") return set(app, { forget: el.dataset.id }, "cs_removed");
  else if (act === "cs-clear") return set(app, { clear_trips: el.dataset.id }, "cs_cleared");
  else if (act === "cs-photo") return openEditor(app, `car:${el.dataset.id}`, s.data.vehicles.find((c) => c.id === el.dataset.id).name, "facade");
  app.render();
  return undefined;
}
