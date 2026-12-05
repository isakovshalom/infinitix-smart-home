// Voice command on the main dashboard.  The spoken (or typed) sentence goes to the Home Assistant conversation agent
// that the administrator chose (Assist, or an AI one such as OpenAI).  Speech-to-text is the browser's own recogniser;
// the typed box is the fallback where a browser has none.  What the agent may control is decided in HA (exposed entities).

import { esc } from "./util.js";

const V = (app) => (app._vc ||= { cfg: null, loading: false, open: false, text: "", busy: false, reply: "", sent: "", error: "", listening: false, agents: null, convId: null });

export async function loadVoice(app, force = false) {
  const s = V(app);
  if (s.loading || (s.cfg && !force)) return;
  s.loading = true;
  try { s.cfg = await app.callWS({ type: "infinitix/voice/get" }); } catch { s.cfg = { enabled: false, agent_id: null, allowed: false }; }
  s.loading = false;
  app.render();
}

const usable = (app) => { const s = V(app); return !!(s.cfg?.enabled && s.cfg.allowed && app.can("voice")); };

/** Floating button on the main dashboard (and the sheet it opens). */
export function voiceHTML(app) {
  const { t } = app, s = V(app);
  if (!s.cfg && !s.loading) loadVoice(app);
  if (!usable(app) || app._wiz) return "";
  const fab = app._view.name === "home" ? `<button class="vc-fab" data-act="vc-open" aria-label="${esc(t("vc_title"))}" title="${esc(t("vc_title"))}">🎤</button>` : "";
  if (!s.open) return fab;
  return `${fab}<div class="vc-sheet" role="dialog" aria-modal="false" aria-label="${esc(t("vc_title"))}">
    <div class="row spread"><b>🎤 ${esc(t("vc_title"))}</b><button class="iconbtn" data-act="vc-close" aria-label="${esc(t("vc_close"))}">✕</button></div>
    <div class="row" style="margin-block-start:8px"><input id="vc-in" class="input" style="flex:1" maxlength="300" value="${esc(s.text)}" placeholder="${esc(t("vc_ph"))}" aria-label="${esc(t("vc_ph"))}">
      <button class="btn ${s.listening ? "primary" : ""}" data-act="vc-mic" aria-pressed="${s.listening}">${esc(s.listening ? t("vc_listening") : `🎤 ${t("vc_listen")}`)}</button>
      <button class="btn primary" data-act="vc-send" ${s.busy ? "disabled" : ""}>${esc(t("vc_send"))}</button></div>
    ${s.sent ? `<p class="muted small" style="margin-block:8px 0">${esc(t("vc_heard"))}: <q>${esc(s.sent)}</q></p>` : ""}
    ${s.busy ? `<p class="muted" role="status">…</p>` : s.reply ? `<p class="vc-reply" role="status"><b>${esc(t("vc_reply"))}:</b> ${esc(s.reply)}</p>` : ""}
    ${s.error ? `<p class="note" role="alert">${esc(s.error)}</p>` : ""}
    <p class="muted small" style="margin-block-end:0">${esc(t("vc_privacy"))}</p></div>`;
}

async function send(app, text) {
  const s = V(app), { t } = app;
  text = String(text || "").trim();
  if (!text || s.busy) return;
  Object.assign(s, { busy: true, sent: text, reply: "", error: "", text: "" }); app.render();
  try {
    const msg = { type: "conversation/process", text, language: app.lang };
    if (s.cfg.agent_id) msg.agent_id = s.cfg.agent_id;
    if (s.convId) msg.conversation_id = s.convId;
    const r = await app.callWS(msg);
    s.convId = r.conversation_id || null;
    s.reply = r.response?.speech?.plain?.speech || t("vc_none");
  } catch (e) { s.error = `${t("vc_err")}: ${e?.message || e}`; }
  s.busy = false; app.render();
}

function listen(app) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, s = V(app), { t } = app;
  if (!SR) { s.error = t("vc_no_speech"); return app.render(); }
  const r = new SR();
  r.lang = { he: "he-IL", en: "en-US", ru: "ru-RU" }[app.lang] || "he-IL"; r.interimResults = false; r.continuous = false;
  s.listening = true; s.error = ""; app.render();
  let heard = "";
  r.onresult = (e) => { heard = [...e.results].map((x) => x[0].transcript).join(" "); };
  r.onerror = (e) => { s.listening = false; s.error = `${t("vc_err")} (${e.error || "?"})`; app.render(); };
  r.onend = () => { s.listening = false; if (heard.trim()) send(app, heard); else app.render(); };
  try { r.start(); } catch { s.listening = false; app.render(); }
}

export async function voiceAct(app, act, el) {
  const s = V(app);
  switch (act) {
    case "vc-open": s.open = true; app.render(); return setTimeout(() => app._app.querySelector("#vc-in")?.focus(), 0);
    case "vc-close": s.open = false; return app.render();
    case "vc-mic": return listen(app);
    case "vc-send": return send(app, app._app.querySelector("#vc-in")?.value);
    case "vc-enable": case "vc-agent": return saveSetting(app, act === "vc-enable" ? { enabled: el.checked } : { agent_id: el.value || null });
  }
}

// ------------------------------------------------------------------ settings panel (administrator)
async function saveSetting(app, patch) {
  const s = V(app), { t } = app;
  if (!app._isAdmin) return app.toast(t("admin_only"), true);
  const next = { enabled: !!s.cfg?.enabled, agent_id: s.cfg?.agent_id ?? null, ...patch };
  try { const r = await app.callWS({ type: "infinitix/voice/set", ...next }); s.cfg = { ...s.cfg, ...r }; app.toast(t("vc_saved")); }
  catch (e) { app.toast(e?.message || String(e), true); }
  app.render();
}

async function loadAgents(app) {
  const s = V(app);
  if (s.agents || s.agentsLoading) return;
  s.agentsLoading = true;
  try { s.agents = (await app.callWS({ type: "conversation/agent/list", language: app.lang })).agents || []; } catch { s.agents = []; }
  s.agentsLoading = false; if (app._view.name === "settings") app.render();
}

export function renderVoicePanel(app) {
  const { t } = app, s = V(app);
  if (!app._isAdmin) return "";
  if (!s.cfg && !s.loading) loadVoice(app);
  loadAgents(app);
  const c = s.cfg || { enabled: false, agent_id: null };
  const opts = [`<option value="">${esc(t("vc_agent_default"))}</option>`, ...(s.agents || []).map((a) => `<option value="${esc(a.id)}" ${a.id === c.agent_id ? "selected" : ""}>${esc(a.name || a.id)}</option>`)].join("");
  return `<div class="panel" id="vc-panel"><h2 style="margin-block-start:0">${esc(t("vc_title"))}</h2><p class="muted">${esc(t("vc_note"))}</p>
    <label class="row"><input type="checkbox" class="chk" data-act="vc-enable" ${c.enabled ? "checked" : ""}> ${esc(t("vc_enable"))}</label>
    <div class="field"><label class="label" for="vc-agent">${esc(t("vc_agent"))}</label><select id="vc-agent" data-act="vc-agent">${opts}</select></div></div>`;
}
