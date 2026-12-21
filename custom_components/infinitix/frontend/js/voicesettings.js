// System Settings -> Technician -> Voice Assistant.  Only the administrator who passed the technician login sees it
// (the server enforces that on every call).  It never shows or asks for API keys: OpenAI / Gemini are Home Assistant
// integrations and are set up there.

import { esc } from "./util.js";
import { voiceState } from "./voice.js";
import { listenViaPipeline, browserListen, speak, toErr } from "./voicepipe.js";
import { startMic } from "./voiceaudio.js";

const DOMAINS = ["light", "switch", "climate", "media_player", "lock", "alarm_control_panel", "cover", "scene", "todo"];
const PROV = { assist: "INFINITIX Assist", openai: "OpenAI", gemini: "Google Gemini" };
const VS = (app) => (app._vs ||= { open: false, d: null, cfg: null, ents: null, staged: {}, q: "", dom: "", area: "", busy: false, msg: "", err: "", diag: null, tests: {}, dirty: false, loaded: false });

async function load(app, force = false) {
  const s = VS(app);
  if (s.loading || (s.loaded && !force)) return;
  s.loading = true;
  try {
    const [d, g, e, dg] = await Promise.all([app.callWS({ type: "infinitix/voice/discover" }), app.callWS({ type: "infinitix/voice/get" }), app.callWS({ type: "infinitix/voice/entities" }), app.callWS({ type: "infinitix/voice/diag" })]);
    Object.assign(s, { d, cfg: structuredClone(g.config), ents: e.entities, diag: dg.log, loaded: true, err: "" });
  } catch (e) { s.err = e?.message || String(e); }
  s.loading = false; app.render();
}

const get = (o, p) => p.split(".").reduce((a, k) => a?.[k], o);
const put = (o, p, v) => { const ks = p.split("."); const last = ks.pop(); ks.reduce((a, k) => (a[k] ||= {}), o)[last] = v; };
const opt = (v, cur, label) => `<option value="${esc(v)}" ${v === (cur ?? "") ? "selected" : ""}>${esc(label)}</option>`;
const sel = (path, cur, options, extra = "") => `<select data-act="vs-f" data-path="${path}" ${extra}>${options}</select>`;
const field = (label, inner, id) => `<div class="field"><label class="label" ${id ? `for="${id}"` : ""}>${esc(label)}</label>${inner}</div>`;
const providerOf = (s, agent) => s.d.agents.find((a) => a.entity_id === (agent || "conversation.home_assistant"))?.provider || "assist";

function wakeStatus(app, s) {
  const c = s.cfg, wm = c.wake_model, { t } = app;
  if (!c.wake_phrase && !wm.entity_id) return ["notset", t("vv_ws_notset")];
  const eng = s.d.wake_word.find((w) => w.entity_id === wm.entity_id);
  if (wm.entity_id && eng) return eng.available ? ["ready", t("vv_ws_ready")] : ["error", t("vv_ws_error")];
  if (wm.entity_id && !eng) return ["error", t("vv_ws_error")];
  return ["prep", t("vv_ws_prep")];
}

function compat(s) {
  const p = (s.cfg.wake_phrase || "").trim().toLowerCase();
  if (!p) return null;
  for (const w of s.d.wake_word) for (const x of w.wake_words || []) if ((x.name || x.id).toLowerCase().includes(p.replace(/^(hey|היי|הי)\s+/, "")) || p.includes((x.name || x.id).toLowerCase())) return { entity_id: w.entity_id, wake_word_id: x.id, name: x.name || x.id };
  return null;
}

function providerCards(app, s) {
  const { t } = app, cur = providerOf(s, s.cfg.conversation.agent_id);
  return `<div class="vs-prov">${Object.entries(PROV).map(([k, label]) => {
    const installed = k === "assist" || s.d.integrations[k];
    return `<div class="vs-card ${cur === k ? "sel" : ""}"><b>${esc(label)}</b><span class="badge ${installed ? "ok" : "warn"}">${esc(t(installed ? "vv_installed" : "vv_not_installed"))}</span>
      ${installed ? `<button class="btn ${cur === k ? "primary" : ""}" data-act="vs-prov" data-p="${k}">${esc(t(cur === k ? "vv_selected" : "vv_select"))}</button>` : `<button class="btn" data-act="vs-setup" data-p="${k}">${esc(t("vv_setup_ha"))}</button>`}</div>`;
  }).join("")}</div><p class="muted small">${esc(t("vv_keys_note"))}</p>`;
}

function entitiesPanel(app, s) {
  const { t } = app, q = s.q.toLowerCase();
  const rows = (s.ents || []).filter((r) => (!s.dom || r.domain === s.dom) && (!s.area || (r.area_id || "") === s.area) && (!q || r.name.toLowerCase().includes(q) || r.entity_id.includes(q)));
  const areas = [...new Map((s.ents || []).filter((r) => r.area_id).map((r) => [r.area_id, r.area])).entries()];
  const eff = (r) => (r.entity_id in s.staged ? s.staged[r.entity_id] : r.exposed);
  const n = Object.keys(s.staged).length;
  return `<h3>${esc(t("vv_ent_title"))}</h3><p class="muted small">${esc(t("vv_ent_note"))}</p>
    <div class="row" style="flex-wrap:wrap"><input class="input" data-act="vs-q" placeholder="${esc(t("vv_search"))}" value="${esc(s.q)}" aria-label="${esc(t("vv_search"))}" style="max-width:220px">
      <select data-act="vs-dom" aria-label="${esc(t("vv_domain"))}">${opt("", s.dom, t("vv_all_domains"))}${[...new Set((s.ents || []).map((r) => r.domain))].sort().map((d) => opt(d, s.dom, d)).join("")}</select>
      <select data-act="vs-area" aria-label="${esc(t("vv_area"))}">${opt("", s.area, t("vv_all_areas"))}${areas.map(([id, name]) => opt(id, s.area, name)).join("")}</select>
      ${s.area ? `<button class="btn" data-act="vs-area-on">${esc(t("vv_area_on"))}</button><button class="btn" data-act="vs-area-off">${esc(t("vv_area_off"))}</button>` : ""}</div>
    <div class="vs-ents">${rows.slice(0, 200).map((r) => `<label class="vs-ent ${r.entity_id in s.staged ? "chg" : ""}" data-eid="${esc(r.entity_id)}"><input type="checkbox" class="chk" data-act="vs-exp" ${eff(r) ? "checked" : ""}>
      <span><b>${esc(r.name)}</b> <span class="muted small" dir="ltr">${esc(r.entity_id)}</span>${r.area ? ` <span class="muted small">· ${esc(r.area)}</span>` : ""}</span>
      ${!r.available ? `<span class="badge warn">${esc(t("vv_unavailable_ent"))}</span>` : ""}<span class="badge ${eff(r) ? "ok" : ""}">${esc(t(eff(r) ? "vv_can_control" : "vv_cannot"))}</span></label>`).join("") || `<p class="muted">—</p>`}</div>
    ${rows.length > 200 ? `<p class="muted small">${esc(t("vv_more", { n: rows.length - 200 }))}</p>` : ""}
    <div class="row"><button class="btn primary" data-act="vs-exp-save" ${n ? "" : "disabled"}>${esc(t("vv_exp_save", { n }))}</button>${n ? `<button class="btn" data-act="vs-exp-reset">${esc(t("cancel"))}</button>` : ""}</div>
    <h3>${esc(t("vv_conf_title"))}</h3><p class="muted small">${esc(t("vv_conf_note"))}</p>
    <div class="vs-pol">${DOMAINS.map((d) => `<label class="row"><span style="min-width:150px">${esc(d)}</span>${sel(`confirm.${d}`, s.cfg.confirm[d], ["now", "confirm", "blocked"].map((v) => opt(v, s.cfg.confirm[d], t(`vv_pol_${v}`))).join(""))}</label>`).join("")}</div>`;
}

function satellites(app, s) {
  const { t } = app;
  if (!s.d.satellites.length) return `<p class="muted">${esc(t("vv_no_sat"))}</p>`;
  return s.d.satellites.map((x) => `<label class="vs-ent"><input type="checkbox" class="chk" data-act="vs-sat" data-eid="${esc(x.entity_id)}" ${s.cfg.satellites.includes(x.entity_id) ? "checked" : ""}>
    <span><b>${esc(x.name)}</b> <span class="muted small">${esc(x.area || "")}</span><br><span class="muted small">${esc(t("vv_pipeline"))}: ${esc(x.pipeline || "—")} · ${esc(t("vv_wake_model"))}: ${esc(s.cfg.wake_model.wake_word_id || "—")}</span></span>
    <span class="badge ${x.online ? "ok" : "warn"}">${esc(t(x.online ? "vv_online" : "vv_offline"))}</span></label>`).join("") +
    `<button class="btn" data-act="vs-assign" ${s.cfg.satellites.length ? "" : "disabled"}>${esc(t("vv_assign"))}</button><p class="muted small">${esc(t("vv_sat_note"))}</p>`;
}

function diagnostics(app, s) {
  const { t } = app, c = s.cfg, conn = app._hass.connection?.connected !== false;
  const pl = s.d.pipelines.find((p) => p.id === c.pipeline_id);
  const line = (k, v) => `<tr><th scope="row">${esc(t(k))}</th><td>${esc(v ?? "—")}</td></tr>`;
  const icon = (r) => (r === undefined ? "–" : r.ok ? "✓" : r.skipped ? "–" : "✗");
  const res = (k) => (s.tests[k] ? `<span class="${s.tests[k].ok ? "ok" : "bad"}">${icon(s.tests[k])} ${esc(s.tests[k].text || "")}</span>` : "");
  const last = (s.diag || [])[0];
  return `<table class="vs-diag"><tbody>${line("vv_d_conn", t(conn ? "vv_online" : "vv_offline"))}${line("vv_d_pipeline", pl?.name || (c.pipeline_id ? c.pipeline_id : t("vv_pl_preferred")))}
    ${line("vv_d_agent", c.conversation.agent_id || "conversation.home_assistant")}${line("vv_d_stt", pl?.stt_engine || c.stt_entity)}${line("vv_d_tts", pl?.tts_engine || c.tts_entity)}
    ${line("vv_d_wake", wakeStatus(app, s)[1])}${line("vv_d_sat", s.d.satellites.map((x) => `${x.name}: ${x.online ? "online" : "offline"}`).join("; "))}
    ${line("vv_d_mic", s.mic || "—")}${line("vv_d_ms", last?.ms != null ? `${last.ms} ms (${last.stage})` : "—")}${line("vv_d_err", (s.diag || []).find((x) => x.error)?.error)}</tbody></table>
    <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="vs-t-mic">${esc(t("vv_t_mic"))}</button> ${res("mic")}
      <button class="btn" data-act="vs-t-wake">${esc(t("vv_t_wake"))}</button> ${res("wake")}
      <button class="btn" data-act="vs-t-cmd">${esc(t("vv_t_cmd"))}</button> ${res("cmd")}
      <button class="btn" data-act="vs-t-tts">${esc(t("vv_t_tts"))}</button> ${res("tts")}</div>
    <div class="row" style="margin-block-start:8px"><button class="btn primary" data-act="vs-t-full" ${s.busy ? "disabled" : ""}>${esc(t("vv_t_full"))}</button></div>
    ${["mic", "stt", "cmd", "perm", "tts", "wake"].some((k) => s.tests["f_" + k]) ? `<ol class="vs-steps">${["mic", "stt", "cmd", "perm", "tts", "wake"].map((k) => s.tests["f_" + k] ? `<li class="${s.tests["f_" + k].ok ? "ok" : s.tests["f_" + k].skipped ? "" : "bad"}">${icon(s.tests["f_" + k])} ${esc(t(`vv_f_${k}`))}${s.tests["f_" + k].text ? ` — ${esc(s.tests["f_" + k].text)}` : ""}</li>` : "").join("")}</ol>` : ""}
    <p class="muted small">${esc(t("vv_wake_counters_note"))}</p>
    ${(s.diag || []).length ? `<details><summary>${esc(t("vv_log"))}</summary><ul class="vs-log">${s.diag.slice(0, 15).map((x) => `<li>${x.ok ? "✓" : "✗"} ${esc(x.stage)} ${x.ms != null ? `${x.ms} ms` : ""} ${x.error ? `— ${esc(x.error)}` : ""}</li>`).join("")}</ul></details>` : ""}`;
}

export function renderVoiceSettings(app) {
  const { t } = app, s = VS(app);
  if (!app._isAdmin) return "";
  const head = `<div class="row spread"><h2 style="margin:0">${esc(t("vv_set_title"))}</h2><button class="btn" data-act="vs-toggle" aria-expanded="${s.open}">${esc(t(s.open ? "vv_hide" : "vv_open"))}</button></div><p class="muted small">${esc(t("vv_set_path"))}</p>`;
  if (!s.open) return `<div class="panel" id="vs-panel">${head}</div>`;
  load(app);
  if (!s.loaded) return `<div class="panel" id="vs-panel">${head}${s.err ? `<p class="note" role="alert">${esc(s.err)}</p>` : "<p class=\"muted\">…</p>"}</div>`;
  const c = s.cfg, [wk, wtext] = wakeStatus(app, s), match = compat(s);
  const sttOpts = opt("", c.stt_entity, t("vv_pl_default")) + s.d.stt.map((x) => opt(x.entity_id, c.stt_entity, x.name)).join("");
  const tts = s.d.tts.find((x) => x.entity_id === c.tts_entity);
  const ttsOpts = opt("", c.tts_entity, t("vv_pl_default")) + s.d.tts.map((x) => opt(x.entity_id, c.tts_entity, x.name)).join("");
  const agentOpts = (cur, blank) => (blank ? opt("", cur, "—") : "") + s.d.agents.map((a) => opt(a.entity_id, cur, `${a.name} (${PROV[a.provider] || a.provider})`)).join("");
  return `<div class="panel" id="vs-panel">${head}${s.err ? `<p class="note" role="alert">${esc(s.err)}</p>` : ""}${s.msg ? `<p class="note" role="status">${esc(s.msg)}</p>` : ""}
    <label class="row"><input type="checkbox" class="chk" data-act="vs-f" data-path="enabled" ${c.enabled ? "checked" : ""}> ${esc(t("vv_enable"))}</label>
    ${field(t("vv_name"), `<input id="vs-name" class="input" data-act="vs-f" data-path="name" maxlength="30" value="${esc(c.name)}" placeholder="${esc(t("vv_name_ph"))}">`, "vs-name")}
    ${field(t("vv_activation"), sel("activation", c.activation, ["button", "wake_and_button", "wake_only"].map((v) => opt(v, c.activation, t(`vv_act_${v}`))).join("")))}
    ${field(t("vv_wake"), `<input id="vs-wake" class="input" data-act="vs-f" data-path="wake_phrase" maxlength="40" value="${esc(c.wake_phrase)}" placeholder="${esc(t("vv_wake_ph"))}">`, "vs-wake")}
    <p><span class="badge ${wk === "ready" ? "ok" : wk === "error" ? "warn" : ""}">${esc(wtext)}</span> <span class="badge">${esc(t("vv_ws_browser"))}</span></p>
    ${c.wake_phrase && !c.wake_model.entity_id ? `<p class="note" role="status">${esc(t("vv_wake_need_model"))}${match ? ` <button class="btn" data-act="vs-wake-use">${esc(t("vv_wake_use", { x: match.name }))}</button>` : ""}</p>` : ""}
    ${field(t("vv_wake_model"), `<select data-act="vs-wakemodel"><option value="">${esc(t("vv_ws_notset"))}</option>${s.d.wake_word.flatMap((w) => (w.wake_words || []).map((x) => `<option value="${esc(w.entity_id)}|${esc(x.id)}" ${c.wake_model.entity_id === w.entity_id && c.wake_model.wake_word_id === x.id ? "selected" : ""}>${esc(x.name || x.id)} (${esc(w.name)})</option>`)).join("")}</select>`)}
    <p class="muted small">${esc(t(s.d.wake_word.length ? "vv_wake_engines_note" : "vv_wake_no_engine"))}</p>
    ${field(t("vv_language"), sel("language", c.language, ["he", "en", "auto"].map((v) => opt(v, c.language, t(`vv_lang_${v}`))).join("")))}
    <h3>${esc(t("vv_prov_title"))}</h3>${providerCards(app, s)}
    ${field(t("vv_primary"), sel("conversation.agent_id", c.conversation.agent_id, agentOpts(c.conversation.agent_id, false)))}
    ${field(t("vv_secondary"), sel("conversation.secondary_agent_id", c.conversation.secondary_agent_id, agentOpts(c.conversation.secondary_agent_id, true)))}
    <label class="row"><input type="checkbox" class="chk" data-act="vs-f" data-path="conversation.native_fallback" ${c.conversation.native_fallback ? "checked" : ""}> ${esc(t("vv_native_fb"))}</label>
    ${field(t("vv_timeout"), `<input id="vs-to" class="input" type="number" min="3" max="120" data-act="vs-f" data-path="conversation.timeout" value="${c.conversation.timeout}" style="max-width:100px">`, "vs-to")}
    <h3>${esc(t("vv_stt_tts"))}</h3>
    ${field(t("vv_stt"), sel("stt_entity", c.stt_entity, sttOpts))}${!s.d.stt.length ? `<p class="muted small">${esc(t("vv_no_stt"))}</p>` : ""}
    ${field(t("vv_tts"), sel("tts_entity", c.tts_entity, ttsOpts))}${!s.d.tts.length ? `<p class="muted small">${esc(t("vv_no_tts"))}</p>` : ""}
    ${tts?.voices?.length ? field(t("vv_voice"), sel("tts_voice", c.tts_voice, opt("", c.tts_voice, t("vv_pl_default")) + tts.voices.map((v) => opt(v.id, c.tts_voice, v.name)).join(""))) : ""}
    <label class="row"><input type="checkbox" class="chk" data-act="vs-f" data-path="tts_enabled" ${c.tts_enabled ? "checked" : ""}> ${esc(t("vv_speak"))}</label>
    <label class="row"><input type="checkbox" class="chk" data-act="vs-f" data-path="continuous" ${c.continuous !== false ? "checked" : ""}> ${esc(t("vv_continuous"))}</label><p class="muted small">${esc(t("vv_continuous_d"))}</p>
    <label class="row"><input type="checkbox" class="chk" data-act="vs-f" data-path="speaker_boost" ${c.speaker_boost !== false ? "checked" : ""}> ${esc(t("vv_boost"))}</label><p class="muted small">${esc(t("vv_boost_d"))}</p>
    <label class="row"><input type="checkbox" class="chk" data-act="vs-f" data-path="voice_shopping" ${c.voice_shopping !== false ? "checked" : ""}> ${esc(t("vv_opt_shop"))}</label>
    <label class="row"><input type="checkbox" class="chk" data-act="vs-f" data-path="voice_secretary" ${c.voice_secretary !== false ? "checked" : ""}> ${esc(t("vv_opt_sec"))}</label><p class="muted small">${esc(t("vv_opt_d"))}</p>
    <h3>${esc(t("vv_pl_title"))}</h3>
    ${field(t("vv_pipeline"), sel("pipeline_id", c.pipeline_id, opt("", c.pipeline_id, t("vv_pl_preferred")) + s.d.pipelines.map((p) => opt(p.id, c.pipeline_id, `${p.name}${p.stt_engine ? "" : ` (${t("vv_pl_nostt")})`}`)).join("")))}
    <div class="row"><button class="btn" data-act="vs-pl-create" ${s.busy ? "disabled" : ""}>+ ${esc(t("vv_pl_create"))}</button></div><p class="muted small">${esc(t("vv_pl_note"))}</p>
    ${field(t("vv_test_entity"), sel("test_entity", c.test_entity, opt("", c.test_entity, "—") + (s.ents || []).filter((r) => ["light", "switch", "input_boolean"].includes(r.domain)).map((r) => opt(r.entity_id, c.test_entity, r.name)).join("")))}
    ${entitiesPanel(app, s)}
    <h3>${esc(t("vv_sat_title"))}</h3>${satellites(app, s)}
    <div class="row" style="margin-block-start:14px"><button class="btn primary" data-act="vs-save" ${s.busy ? "disabled" : ""}>${esc(t("save"))}</button>${s.dirty ? `<span class="note">${esc(t("vv_unsaved"))}</span>` : ""}</div>
    <h3>${esc(t("vv_diag_title"))}</h3>${diagnostics(app, s)}</div>`;
}

async function save(app) {
  const s = VS(app), { t } = app;
  s.busy = true; s.msg = ""; s.err = ""; app.render();
  try {
    const r = await app.callWS({ type: "infinitix/voice/set", config: s.cfg });
    s.cfg = structuredClone(r.config); s.dirty = false; s.msg = t("vc_saved");
    voiceState(app).cfg = { ...voiceState(app).cfg, ...r, config: undefined };   // the dashboard picks up the new name immediately
  } catch (e) { s.err = e?.message || String(e); }
  s.busy = false; app.render();
}

const rec = (s, k, ok, text, skipped = false) => { s.tests[k] = { ok, text, skipped }; };

async function micTest(app, s) {
  let max = 0;
  try { const m = await startMic({ onChunk() {}, onLevel: (l) => { max = Math.max(max, l); } }); await new Promise((r) => setTimeout(r, 1500)); m.stop(); s.mic = app.t("vv_mic_ok"); return { ok: true, text: `${app.t("vv_mic_ok")} (${max.toFixed(3)})` }; }
  catch (e) { const c = toErr(e).code; s.mic = app.t(`vv_err_${c}`); return { ok: false, text: app.t(`vv_err_${c}`) }; }
}

async function fullTest(app, s) {
  const { t } = app; s.busy = true; s.tests = {}; app.render();
  const name = s.cfg.name, put2 = (k, r) => { s.tests["f_" + k] = r; app.render(); };
  put2("mic", await micTest(app, s));
  // speech-to-text: needs the technician to say something; skipped when the microphone failed
  if (s.tests.f_mic.ok) {
    app.toast(t("vv_say_now"));
    try { let text; try { text = await listenViaPipeline(app, s.cfg, {}); } catch (e) { if (e.code !== "stt_unavailable") throw e; text = await browserListen(app, {}); put2("stt", { ok: !!text.trim(), text: `${text} (${t("vv_browser_stt")})` }); text = text.trim() ? text : null; } if (!s.tests.f_stt) put2("stt", { ok: !!text?.trim(), text: text || t("vv_err_nothing_heard") }); }
    catch (e) { put2("stt", { ok: false, text: t(`vv_err_${toErr(e).code}`) }); }
  } else put2("stt", { ok: false, skipped: true, text: t("vv_skipped") });
  try { const r = await app.callWS({ type: "infinitix/voice/command", text: t("vv_test_phrase") }); put2("cmd", { ok: r.ok, text: r.ok ? `${r.reply}${r.fell_back ? ` (${t("vv_fallback_used")})` : ""}` : r.error || r.reply }); }
  catch (e) { put2("cmd", { ok: false, text: e?.message || String(e) }); }
  try { const r = await app.callWS({ type: "infinitix/voice/test_entity" }); put2("perm", !r.entity_id ? { ok: false, skipped: true, text: t("vv_no_test_entity") } : { ok: r.found && r.exposed, text: !r.found ? t("vv_te_missing") : !r.exposed ? t("vv_te_hidden") : r.available ? t("vv_te_ok") : t("vv_te_unavail") }); }
  catch (e) { put2("perm", { ok: false, text: e?.message || String(e) }); }
  try { await speak(app, s.cfg, t("vv_test_tts", { n: name })); put2("tts", { ok: true, text: "" }); } catch (e) { put2("tts", { ok: false, text: t(`vv_err_${toErr(e).code}`) }); }
  put2("wake", s.cfg.wake_model.entity_id ? { ok: true, skipped: true, text: t("vv_wake_sat_only") } : { ok: false, skipped: true, text: t("vv_ws_notset") });
  s.busy = false; await load(app, true);
}

export async function voiceSettingsAct(app, act, el) {
  const s = VS(app), { t } = app;
  if (!app._isAdmin) return app.toast(t("admin_only"), true);
  switch (act) {
    case "vs-toggle": s.open = !s.open; return app.render();
    case "vs-f": {
      const path = el.dataset.path; let v = el.type === "checkbox" ? el.checked : el.value;
      if (path === "conversation.timeout") v = Number(v);
      if (["conversation.secondary_agent_id", "stt_entity", "tts_entity", "tts_voice", "pipeline_id", "test_entity"].includes(path) && v === "") v = null;
      put(s.cfg, path, v); s.dirty = true; return app.render();
    }
    case "vs-prov": { const a = s.d.agents.find((x) => x.provider === el.dataset.p); if (a) { s.cfg.conversation.agent_id = a.entity_id; s.dirty = true; } return app.render(); }
    case "vs-setup": history.pushState(null, "", `/config/integrations/dashboard/add?domain=${s.d.setup_domain[el.dataset.p]}`); return window.dispatchEvent(new CustomEvent("location-changed"));
    case "vs-wakemodel": { const [e, id] = el.value ? el.value.split("|") : [null, null]; s.cfg.wake_model = { entity_id: e, wake_word_id: id }; s.dirty = true; return app.render(); }
    case "vs-wake-use": { const m = compat(s); if (m) { s.cfg.wake_model = { entity_id: m.entity_id, wake_word_id: m.wake_word_id }; s.dirty = true; } return app.render(); }
    case "vs-q": s.q = el.value; return app.render();
    case "vs-dom": s.dom = el.value; return app.render();
    case "vs-area": s.area = el.value; return app.render();
    case "vs-area-on": case "vs-area-off": for (const r of s.ents.filter((x) => x.area_id === s.area)) { const want = act === "vs-area-on"; if (r.exposed === want) delete s.staged[r.entity_id]; else s.staged[r.entity_id] = want; } return app.render();
    case "vs-exp": { const eid = el.closest("[data-eid]").dataset.eid, row = s.ents.find((r) => r.entity_id === eid); if (el.checked === row.exposed) delete s.staged[eid]; else s.staged[eid] = el.checked; return app.render(); }
    case "vs-exp-reset": s.staged = {}; return app.render();
    case "vs-exp-save": {
      try { const r = await app.callWS({ type: "infinitix/voice/expose", changes: s.staged }); s.ents = r.entities; s.staged = {}; s.msg = t("vv_exp_saved", { n: r.changed }); } catch (e) { s.err = e?.message || String(e); }
      return app.render();
    }
    case "vs-sat": { const eid = el.dataset.eid, a = new Set(s.cfg.satellites); el.checked ? a.add(eid) : a.delete(eid); s.cfg.satellites = [...a]; s.dirty = true; return app.render(); }
    case "vs-assign": {
      await save(app);
      try { const r = await app.callWS({ type: "infinitix/voice/assign" }); s.msg = r.results.map((x) => `${x.entity_id}: ${x.ok ? "✓" : x.reason}`).join(" | "); } catch (e) { s.err = e?.message || String(e); }
      await load(app, true); return;
    }
    case "vs-pl-create": {
      s.busy = true; app.render();
      try {
        const lang = s.cfg.language === "en" ? "en" : "he", sttE = s.cfg.stt_entity, ttsE = s.cfg.tts_entity, ttsVoice = s.cfg.tts_voice, wm = s.cfg.wake_model;
        const r = await app.callWS({ type: "assist_pipeline/pipeline/create", name: `INFINITIX PRO (${s.cfg.name})`.slice(0, 60), language: lang, conversation_engine: s.cfg.conversation.agent_id || "conversation.home_assistant", conversation_language: lang,
          stt_engine: sttE, stt_language: sttE ? lang : null, tts_engine: ttsE, tts_language: ttsE ? lang : null, tts_voice: ttsE ? ttsVoice : null, wake_word_entity: wm.entity_id, wake_word_id: wm.wake_word_id });
        s.cfg.pipeline_id = r.id; s.dirty = true; s.msg = t("vv_pl_created"); await save(app); await load(app, true);
      } catch (e) { s.err = e?.message || String(e); }
      s.busy = false; return app.render();
    }
    case "vs-save": return save(app);
    case "vs-t-mic": { s.busy = true; const r = await micTest(app, s); rec(s, "mic", r.ok, r.text); s.busy = false; return app.render(); }
    case "vs-t-wake": rec(s, "wake", false, s.cfg.wake_model.entity_id ? t("vv_wake_sat_only") : t("vv_wake_need_model_short"), true); return app.render();
    case "vs-t-cmd": { try { const r = await app.callWS({ type: "infinitix/voice/command", text: t("vv_test_phrase") }); rec(s, "cmd", r.ok, r.ok ? r.reply : (r.error || r.reply)); } catch (e) { rec(s, "cmd", false, e?.message || String(e)); } await load(app, true); return; }
    case "vs-t-tts": { try { await speak(app, s.cfg, t("vv_test_tts", { n: s.cfg.name })); rec(s, "tts", true, ""); } catch (e) { rec(s, "tts", false, t(`vv_err_${toErr(e).code}`)); } return app.render(); }
    case "vs-t-full": return fullTest(app, s);
  }
}
