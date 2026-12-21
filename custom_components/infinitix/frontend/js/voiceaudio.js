// Microphone capture (16 kHz mono 16-bit PCM, the format Home Assistant's Assist pipeline expects) and playback.
// No audio is stored anywhere: chunks go straight to the Home Assistant websocket and are dropped.

export const SAMPLE_RATE = 16000;

const errCode = (e) => (e && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "mic_denied" : e && (e.name === "NotFoundError" || e.name === "OverconstrainedError") ? "mic_missing" : "mic_error");

/** Start the microphone.  Returns {stop(), level()}; rejects with {code}. onChunk receives Int16Array at 16 kHz. */
let boost = true, micEnded = 0;
/** Phone loudspeaker fix (voice setting `speaker_boost`): echo cancellation puts Android into "call" mode, which routes the answer to the quiet earpiece. */
export function setSpeakerBoost(on) { boost = on !== false; }

export async function startMic({ onChunk, onLevel }) {
  if (!navigator.mediaDevices?.getUserMedia) throw { code: "mic_unsupported" };
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: !boost, noiseSuppression: true } }); }
  catch (e) { throw { code: errCode(e), message: e?.message }; }
  const Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx();
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain();
  mute.gain.value = 0;                                  // the processor must be connected to run; nothing is played back
  const ratio = ctx.sampleRate / SAMPLE_RATE;
  let pos = 0, last = 0, stopped = false;
  proc.onaudioprocess = (e) => {
    if (stopped) return;
    const input = e.inputBuffer.getChannelData(0), out = new Int16Array(Math.ceil((input.length - pos) / ratio));
    let n = 0, sum = 0;
    for (; pos < input.length && n < out.length; pos += ratio) {
      const s = Math.max(-1, Math.min(1, input[Math.floor(pos)]));
      out[n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    pos -= input.length;
    for (let i = 0; i < input.length; i += 8) sum += input[i] * input[i];
    last = Math.sqrt(sum / (input.length / 8));
    onLevel?.(last);
    if (n) onChunk(out.subarray(0, n));
  };
  src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
  return {
    level: () => last,
    stop() {
      if (stopped) return; stopped = true;
      try { proc.disconnect(); src.disconnect(); } catch { /* already gone */ }
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
      micEnded = Date.now();
    },
  };
}

let current = null;
let shared = null;  // one element for all speech: once a tap has unlocked it, later answers may play without a new tap
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
export function stopAudio() { if (current) { current.pause(); current = null; } }

/** Call from a tap/click handler: lets the browser play the spoken answer later, when it arrives from the server. */
let ctx = null;  // second route: Web Audio, unlocked by the same tap (some WebViews allow it when <audio> is refused)
export function unlockAudio() {
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume().catch(() => {}); } catch { /* none */ }
  try {
    if (!shared) shared = new Audio();
    if (shared.dataset.unlocked) return;
    shared.src = SILENCE;
    shared.play().then(() => { shared.dataset.unlocked = "1"; shared.pause(); }).catch(() => {});
  } catch { /* the answer text is still shown, with a play button */ }
}

/** Play a Home Assistant TTS URL (relative paths are resolved against the HA base URL). */
export async function playUrl(app, url) {
  stopAudio();
  if (boost && micEnded) { const wait = 600 - (Date.now() - micEnded); if (wait > 0) await new Promise((r) => setTimeout(r, wait)); } // let the phone leave call mode first
  if (!shared) shared = new Audio();
  const a = shared;
  a.src = app._hass.hassUrl ? app._hass.hassUrl(url) : url;
  current = a;
  // Any failure of the <audio> element (not only a refused autoplay) falls back to Web Audio; the reason is kept so the screen can show it.
  const why = (e) => (e?.name ? `${e.name}${e.message ? `: ${String(e.message).slice(0, 60)}` : ""}` : e?.message || "");
  let first = "";
  const ok = await new Promise((resolve) => {
    a.onended = () => resolve(true);
    a.onerror = () => { first = `media error ${a.error?.code ?? "?"}`; resolve(false); };
    a.play().catch((e) => { first = why(e) || "play refused"; resolve(false); });
  });
  if (ok) return true;
  try { await playViaContext(a.src, a); return true; }
  catch (e) { throw { code: "tts_playback", message: `${first}; web audio: ${why(e) || "failed"}` }; }
}

async function playViaContext(src, owner) {
  if (!ctx || ctx.state !== "running") { try { await ctx?.resume(); } catch { /* blocked */ } }
  if (!ctx || ctx.state !== "running") throw new Error("blocked");
  const buf = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer());
  await new Promise((done) => {
    const n = ctx.createBufferSource(); n.buffer = buf; n.connect(ctx.destination); n.onended = () => { delete owner.pause; done(); };
    owner.pause = () => { try { n.stop(); } catch { /* ended */ } };  // stopAudio() on this element now also stops the Web Audio source
    n.start();
  });
}
