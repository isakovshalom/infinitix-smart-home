// INFINITIX Voice on the main dashboard: microphone button + assistant name, listening / thinking / answer / error states.
// Flow: mic -> Assist pipeline STT -> (shopping request handled here, everything else) infinitix/voice/command
// (conversation agent chain with fallback, executed by Home Assistant for exposed entities only) -> pipeline TTS.

import { esc } from "./util.js";
import { listenViaPipeline, browserListen, speak, toErr, report } from "./voicepipe.js";
import { voiceShopping } from "./shopimport.js";
import { voiceSecretary } from "./voicesecretary.js";
import { normalize } from "./shoptext.js";
import { stopAudio, unlockAudio, setSpeakerBoost } from "./voiceaudio.js";

const V = (app) => (app._vc ||= { cfg: null, loading: false, open: false, phase: "idle", heard: "", reply: "", err: null, convId: null, confirm: null, tts: "", ctl: {}, level: 0, typed: "" });
export const voiceState = V;

export async function loadVoice(app, force = false) {
  const s = V(app);
  if (s.loading || (s.cfg && !force)) return;
  s.loading = true;
  try { s.cfg = await app.callWS({ type: "infinitix/voice/get" }); } catch { s.cfg = { enabled: false, allowed: false, name: "INFINITIX" }; }
  s.loading = false;
  app.render();
}

export const usable = (app) => { const c = V(app).cfg; return !!(c?.enabled && c.allowed && app.can("voice")); };
const nm = (app) => V(app).cfg?.name || "INFINITIX";
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`);

function bars() { return `<div class="vc-wave" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<span style="--m:${[0.5, 0.8, 0.6, 1, 0.7, 0.9, 0.55, 0.85, 0.6][i]}"></span>`).join("")}</div>`; }

export function voiceHTML(app) {
  const { t } = app, s = V(app);
  if (!s.cfg && !s.loading) loadVoice(app);
  if (!usable(app) || app._wiz) return "";
  const c = s.cfg, name = nm(app);
  const online = app._hass.connection?.connected !== false;
  const wakeNote = c.activation === "wake_only" && !c.has_wake ? `<p class="note small" role="status">${esc(t("vv_wake_missing_dash", { n: name }))}</p>` : c.activation !== "button" ? `<p class="muted small">${esc(t("vv_wake_device_note"))}</p>` : "";
  const dock = `<div class="vc-dock"><button class="vc-fab ${s.phase === "listening" ? "on" : ""}" data-act="vc-open" aria-label="${esc(t("vv_talk", { n: name }))}" title="${esc(t("vv_talk", { n: name }))}"><span class="vc-ring" aria-hidden="true"></span><svg class="vc-mic" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"/></svg></button>
      <span class="vc-name">${esc(name)}</span><span class="vc-dot ${online ? "ok" : "off"}" role="img" aria-label="${esc(t(online ? "vv_available" : "vv_unavailable"))}"></span></div>`;
  if (!s.open) return dock;
  const phase = s.phase;
  let body = "";
  if (phase === "listening") body = `${bars()}<p class="vc-state" role="status">${esc(t("vv_listening", { n: name }))}</p>${s.partial ? `<p class="muted"><q>${esc(s.partial)}</q></p>` : ""}${s.viaBrowser ? `<p class="muted small">${esc(t("vv_browser_stt_nostt"))}</p>` : ""}
    <div class="row"><button class="btn primary" data-act="vc-stop">${esc(t("vv_stop"))}</button><button class="btn" data-act="vc-cancel">${esc(t("cancel"))}</button></div>`;
  else if (phase === "thinking") body = `<div class="vc-think" aria-hidden="true"><span></span><span></span><span></span></div><p class="vc-state" role="status">${esc(t("vv_thinking", { n: name }))}</p>${s.heard ? `<p class="muted small">${esc(t("vc_heard"))}: <q>${esc(s.heard)}</q></p>` : ""}`;
  else if (phase === "confirm") body = `<p class="vc-state" role="alert">${esc(t("vv_confirm", { x: s.confirm.entities.join(", ") }))}</p><div class="row"><button class="btn primary" data-act="vc-yes">${esc(t("vv_yes"))}</button><button class="btn" data-act="vc-no">${esc(t("vv_no"))}</button></div>`;
  else if (phase === "response") body = `${s.heard ? `<p class="muted small">${esc(t("vc_heard"))}: <q>${esc(s.heard)}</q></p>` : ""}<p class="vc-reply" role="status"><b>${esc(name)}:</b> ${esc(s.reply)}</p>
    ${s.ttsErr ? `<p class="note small" role="alert">${esc(t(`vv_err_${s.ttsErr}`))}${s.ttsDetail ? ` (${esc(s.ttsDetail)})` : ""}</p>` : ""}
    <div class="row"><button class="btn" data-act="vc-replay">▶ ${esc(t("vv_replay"))}</button><button class="btn primary" data-act="vc-again">🎤 ${esc(t("vv_again"))}</button></div>`;
  else if (phase === "error") body = `<p class="note" role="alert">${esc(t(`vv_err_${s.err?.code}`) !== `vv_err_${s.err?.code}` ? t(`vv_err_${s.err?.code}`, { n: name }) : t("vv_err_error"))}${(() => { const known = t(`vv_err_${s.err?.code}`) !== `vv_err_${s.err?.code}`; const d = [!known && s.err?.code && s.err.code !== "error" ? s.err.code : "", s.err?.message && (!known || s.err.code === "error") ? s.err.message.slice(0, 120) : ""].filter(Boolean).join(": "); return d ? ` <small class="muted">(${esc(d)})</small>` : ""; })()}</p>
    <div class="row"><button class="btn primary" data-act="vc-again">🎤 ${esc(t("vv_again"))}</button></div>`;
  else body = `<div class="row"><button class="btn primary" data-act="vc-again">🎤 ${esc(t("vv_talk", { n: name }))}</button></div>`;
  return `${dock}<div class="vc-sheet" role="dialog" aria-label="${esc(name)}">
    <div class="row spread"><b>🎤 ${esc(name)}</b><button class="iconbtn" data-act="vc-close" aria-label="${esc(t("vc_close"))}">✕</button></div>
    <div class="vc-body">${body}</div>
    <div class="row" style="margin-block-start:10px"><input id="vc-in" class="input" style="flex:1" maxlength="300" placeholder="${esc(t("vc_ph"))}" aria-label="${esc(t("vc_ph"))}"><button class="btn" data-act="vc-send">${esc(t("vc_send"))}</button></div>
    ${wakeNote}<p class="muted small" style="margin-block-end:0">${esc(t("vc_privacy"))}</p></div>`;
}

function set(app, patch) { Object.assign(V(app), patch); app.render(); }
const fail = (app, e) => set(app, { phase: "error", err: toErr(e), heard: V(app).heard });

const END_WORDS = new Set(["תודה", "תודה רבה", "סיימנו", "סיימתי", "זהו", "די", "עצור", "להתראות", "ביי", "לא תודה", "לא צריך", "thanks", "thank you", "stop", "bye"]);
const MAX_TURNS = 8; // a conversation without a tap ends by itself after this many answers

/** Conversation mode: after the answer has been spoken, listen again without a tap (see `continuous` in the voice settings). */
function maybeFollow(app) {
  const s = V(app), c = s.cfg;
  if (c?.continuous === false || !c?.tts_enabled || !s.open || s.phase !== "response" || s.ttsErr || (s.turns || 0) >= MAX_TURNS) return;
  const id = s.reqId;
  setTimeout(() => { const n = V(app); if (n.open && n.phase === "response" && n.reqId === id) activate(app, true); }, 600);
}

async function activate(app, follow = false) {
  const s = V(app), cfg = s.cfg;
  s.turns = follow ? (s.turns || 0) + 1 : 0;
  setSpeakerBoost(cfg?.speaker_boost);
  unlockAudio();
  stopAudio();
  Object.assign(s, { viaBrowser: null, open: true, phase: "listening", heard: "", reply: "", err: null, partial: "", confirm: null, ttsErr: null, ttsDetail: "", ctl: {} });
  app.render();
  const onLevel = (lvl) => app._app.querySelector(".vc-wave")?.style.setProperty("--lvl", String(Math.min(1, lvl * 8)));
  let text = "";
  try {
    try { text = await listenViaPipeline(app, cfg, s.ctl, { onLevel }); }
    catch (e) {
      // No speech-to-text in the pipeline: use the browser's recogniser instead (the technician sees this in diagnostics).
      // A missing secure connection (HTTPS) is NOT worked around: Roni then says HTTPS is needed.
      if (e.code === "stt_unavailable") {
        report(app, "stt-fallback-browser", true, 0, e.code);
        s.viaBrowser = e.code; app.render();
        try { text = await browserListen(app, s.ctl); }
        catch (e2) { if (e2.code === "stt_unavailable") throw e; throw e2; }
      } else throw e;
    }
  } catch (e) {
    if (e.code === "cancelled") return set(app, { open: false, phase: "idle" });
    if (follow && e.code === "nothing_heard") return set(app, { open: false, phase: "idle" }); // silence ends a conversation quietly
    return fail(app, e);
  }
  if (!text.trim()) return follow ? set(app, { open: false, phase: "idle" }) : fail(app, { code: "nothing_heard" });
  if (follow && END_WORDS.has(normalize(text))) return set(app, { open: false, phase: "idle" });
  return process(app, text);
}

export async function process(app, text, confirmToken) {
  const s = V(app), cfg = s.cfg;
  if (!confirmToken) { s.reqId = uuid(); s.heard = text; }
  set(app, { phase: "thinking", open: true });
  const t0 = performance.now();
  try {
    const shop = confirmToken || cfg.voice_shopping === false ? null : await voiceShopping(app, text, s.reqId, [cfg.name, cfg.wake_phrase]);
    const sec = shop || confirmToken || cfg.voice_secretary === false ? null : await voiceSecretary(app, text, s.reqId, [cfg.name, cfg.wake_phrase]);
    let reply, ok = true;
    if (shop || sec) { const x = shop || sec; reply = x.reply; ok = x.ok; }
    else {
      const limit = ((cfg.conversation?.timeout || 20) * 3 + 8) * 1000;
      const r = await Promise.race([
        app.callWS({ type: "infinitix/voice/command", text, conversation_id: s.convId, confirm_token: confirmToken || null }),
        new Promise((_, rej) => setTimeout(() => rej({ code: "timeout" }), limit)),
      ]);
      if (r.needs_confirmation) { s.confirm = { token: r.confirm_token, entities: r.entities, text }; set(app, { phase: "confirm" }); return speakQuiet(app, app.t("vv_confirm", { x: r.entities.join(", ") })); }
      if (r.error === "blocked_by_policy") throw { code: "permission_denied" };
      if (r.error === "confirmation_expired") throw { code: "confirm_expired" };
      if (r.error === "all_agents_failed") throw { code: r.primary_errors?.every((x) => x.error === "timeout") ? "timeout" : "provider_unavailable" };
      s.convId = r.conversation_id || s.convId; ok = r.ok;
      const said = r.reply || (r.response_type === "action_done" ? (r.done?.length ? app.t("vv_done", { x: r.done.join(", ") }) : app.t("vv_done_plain")) : app.t("vv_no_answer"));
      reply = (r.fell_back ? app.t("vv_fallback_note", { a: r.agent_used }) + " " : "") + said;
    }
    report(app, "request", ok, performance.now() - t0);
    set(app, { phase: "response", reply, ttsErr: null });
    await speakQuiet(app, reply);
    return maybeFollow(app);
  } catch (e) {
    const er = toErr(e);
    report(app, "request", false, performance.now() - t0, er.code);
    return fail(app, e?.code === "unauthorized" ? { code: "permission_denied" } : e);
  }
}

async function speakQuiet(app, text) {
  const s = V(app);
  if (!s.cfg.tts_enabled) return;
  try { s.lastSpoken = text; await speak(app, s.cfg, text); }
  catch (e) { const er = toErr(e), c = er.code; if (c !== "cancelled") { s.ttsErr = c === "tts_blocked" ? "tts_blocked" : "tts_unavailable"; s.ttsDetail = c === "tts_blocked" ? "" : `${c}${er.message ? `: ${String(er.message).slice(0, 160)}` : ""}`; app.render(); } }
}

export async function voiceAct(app, act, el) {
  const s = V(app);
  switch (act) {
    case "vc-open": if (s.open && s.phase !== "idle" && s.phase !== "response" && s.phase !== "error") { s.open = false; s.ctl.cancel?.(); return set(app, { phase: "idle" }); } return activate(app);
    case "vc-again": return activate(app);
    case "vc-close": s.ctl.cancel?.(); stopAudio(); return set(app, { open: false, phase: "idle" });
    case "vc-cancel": return s.ctl.cancel?.();
    case "vc-stop": return s.ctl.stop?.();
    case "vc-replay": return speakQuiet(app, s.lastSpoken || s.reply);
    case "vc-send": { unlockAudio(); const text = app._app.querySelector("#vc-in")?.value || ""; return text.trim() ? process(app, text.trim()) : undefined; }
    case "vc-yes": return process(app, s.confirm.text, s.confirm.token);
    case "vc-no": return set(app, { phase: "response", reply: app.t("vv_cancelled"), confirm: null });
  }
}
