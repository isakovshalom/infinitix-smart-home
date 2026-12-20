// Talking to Home Assistant's Assist pipeline over the existing websocket connection (assist_pipeline/run).
// Audio goes out as binary frames [handler id byte + 16 kHz PCM]; HA does speech-to-text and text-to-speech with the
// engines configured in the selected pipeline.  Nothing here knows about OpenAI / Gemini – that is the conversation agent.

import { SAMPLE_RATE, startMic, playUrl } from "./voiceaudio.js";

const lost = (e) => e === 3 || e?.code === 3 || e?.code === "connection_lost" || /connection lost/i.test(e?.message || "");
/** Normalise whatever HA or the browser threw into {code, message}. */
export function toErr(e) {
  if (e && typeof e === "object" && typeof e.code === "string" && !lost(e)) return { code: e.code, message: e.message || "" };
  if (lost(e)) return { code: "ha_disconnected", message: "" };
  return { code: "error", message: e?.message || String(e) };
}
const pipelineErr = (code, message) => {
  const c = String(code || "");
  if (c.startsWith("stt")) return { code: "stt_unavailable", message };
  if (c.startsWith("tts")) return { code: "tts_unavailable", message };
  if (c === "timeout" || c === "wake-word-timeout") return { code: "timeout", message };
  if (c.startsWith("intent")) return { code: "provider_unavailable", message };
  return { code: "pipeline_error", message: `${c} ${message || ""}`.trim() };
};

const connected = (app) => app._hass.connection && app._hass.connection.connected !== false;

/** Record what happened (stage, duration, sanitised error) for the technician; fire and forget. */
export function report(app, stage, ok, ms, error) { app.callWS({ type: "infinitix/voice/diag_report", stage, ok, ms: Math.round(ms), error: error || null }).catch(() => {}); }

/** One spoken request -> text via the pipeline's STT.  ctl lets the UI stop/cancel; onLevel drives the waveform. */
export async function listenViaPipeline(app, cfg, ctl, { onLevel, onPartial } = {}) {
  if (!connected(app)) throw { code: "ha_disconnected" };
  const t0 = performance.now(), socket = app._hass.connection.socket;
  let handler = null, queue = [], mic = null, finished = false, unsub = null, timer = null;
  const frame = (pcm) => { const f = new Uint8Array(1 + (pcm ? pcm.byteLength : 0)); f[0] = handler; if (pcm) f.set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), 1); return f; };
  const send = (pcm) => { try { socket.send(frame(pcm)); } catch { /* connection closing */ } };
  const endAudio = () => { if (mic) { mic.stop(); mic = null; } if (handler != null && !finished) send(null); };
  const cleanup = () => { finished = true; clearTimeout(timer); if (mic) { mic.stop(); mic = null; } ctl.stop = ctl.cancel = () => {}; if (unsub) { unsub(); unsub = null; } };
  return new Promise(async (resolve, reject) => {
    const fail = (e) => { cleanup(); reject(e); };
    ctl.cancel = () => fail({ code: "cancelled" });
    ctl.stop = () => endAudio();
    try {
      mic = await startMic({ onLevel, onChunk: (pcm) => { if (handler == null) queue.push(pcm.slice()); else send(pcm); } });
    } catch (e) { return fail(toErr(e)); }
    timer = setTimeout(() => fail({ code: "timeout" }), 25000);
    try {
      unsub = await app._hass.connection.subscribeMessage((ev) => {
        if (finished) return;
        switch (ev.type) {
          case "run-start": handler = ev.data?.runner_data?.stt_binary_handler_id ?? null; queue.forEach(send); queue = []; break;
          case "stt-vad-end": endAudio(); break;
          case "stt-end": { const text = ev.data?.stt_output?.text || ""; report(app, "stt", true, performance.now() - t0); cleanup(); resolve(text); break; }
          case "error": { const e = pipelineErr(ev.data?.code, ev.data?.message); report(app, "stt", false, performance.now() - t0, `${ev.data?.code}`); fail(e); break; }
          case "run-end": if (!finished) { cleanup(); resolve(""); } break;
        }
      }, { type: "assist_pipeline/run", start_stage: "stt", end_stage: "stt", input: { sample_rate: SAMPLE_RATE }, ...(cfg.pipeline_id ? { pipeline: cfg.pipeline_id } : {}), timeout: 20 });
    } catch (e) {
      // Home Assistant refuses the run when the chosen pipeline has no speech-to-text engine ("validation-error: the pipeline does
      // not support speech-to-text"): treat it like a missing engine so the browser recogniser can take over.
      const er = toErr(e);
      fail(/speech-to-text|stt/i.test(`${er.code} ${er.message}`) ? { code: "stt_unavailable", message: er.message } : er);
    }
  });
}

/** Text -> speech URL through the pipeline's TTS engine. */
export async function ttsUrl(app, cfg, text) {
  if (!connected(app)) throw { code: "ha_disconnected" };
  const t0 = performance.now();
  return new Promise(async (resolve, reject) => {
    let unsub = null, done = false;
    const end = (fn, v) => { if (done) return; done = true; clearTimeout(timer); if (unsub) unsub(); fn(v); };
    const timer = setTimeout(() => end(reject, { code: "timeout" }), 15000);
    try {
      unsub = await app._hass.connection.subscribeMessage((ev) => {
        if (ev.type === "tts-end" && ev.data?.tts_output?.url) { report(app, "tts", true, performance.now() - t0); end(resolve, ev.data.tts_output.url); }
        else if (ev.type === "error") { report(app, "tts", false, performance.now() - t0, `${ev.data?.code}`); end(reject, pipelineErr(ev.data?.code || "tts", ev.data?.message)); }
        else if (ev.type === "run-end" && !done) end(reject, { code: "tts_unavailable" });
      }, { type: "assist_pipeline/run", start_stage: "tts", end_stage: "tts", input: { text }, ...(cfg.pipeline_id ? { pipeline: cfg.pipeline_id } : {}), timeout: 15 });
    } catch (e) { end(reject, toErr(e)); }
  });
}

export async function speak(app, cfg, text) {
  const url = await ttsUrl(app, cfg, text);
  try { await playUrl(app, url); } catch (e) { throw toErr(e); }
}

/** Fallback when the pipeline has no speech-to-text: the browser's own recogniser (labelled as such in diagnostics). */
export function browserListen(app, ctl) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  return new Promise((resolve, reject) => {
    if (!SR) return reject({ code: "stt_unavailable" });
    const r = new SR(); let heard = "";
    r.lang = { he: "he-IL", en: "en-US", ru: "ru-RU" }[app.lang] || "he-IL"; r.interimResults = false; r.continuous = false;
    r.onresult = (e) => { heard = [...e.results].map((x) => x[0].transcript).join(" "); };
    r.onerror = (e) => reject({ code: e.error === "not-allowed" || e.error === "service-not-allowed" ? "mic_denied" : "stt_unavailable", message: e.error });
    r.onend = () => resolve(heard);
    ctl.stop = () => { try { r.stop(); } catch { /* ended */ } }; ctl.cancel = () => { try { r.abort(); } catch { /* ended */ } reject({ code: "cancelled" }); };
    try { r.start(); } catch (e) { reject(toErr(e)); }
  });
}

export const micMessage = (code) => code;
