// Technician settings: the INFINITIX knobs (knobs.py).  The switch, the one-time approval of a new knob, and removing one.  What a knob
// shows is chosen on the knob's own page, not here.
import { esc } from "./util.js";

const POLL = 2000;
const load = (app) => app.callWS({ type: "infinitix/knobs/get" }).then((r) => {
  const changed = JSON.stringify(r) !== JSON.stringify(app._kn);
  app._kn = r;
  if (changed) app.render();
}).catch(() => { app._kn = app._kn || false; });

// A knob that asks to join appears by itself, for as long as this card is on the screen.
function watch(app) {
  if (app._knTimer) return;
  app._knTimer = setTimeout(async () => {
    app._knTimer = null;
    if (!(app.shadowRoot || app).querySelector?.("[data-kn]")) { app._kn = undefined; return; }
    await load(app);
    if (app._kn?.enabled) watch(app);
  }, POLL);
}

export function knobsHTML(app) {
  if (app._kn === undefined) { app._kn = null; load(app); }
  const s = app._kn; if (!s) return "";
  if (s.enabled) watch(app);
  const t = (k, v) => esc(app.t(k, v));
  const w = s.waiting;
  const ask = w?.code ? `<div class="note" role="alert" data-kn-ask style="color:var(--ix-text)"><b>${t(w.known ? "kn_again" : "kn_new")}</b><div dir="ltr" style="font-size:44px;font-weight:700;letter-spacing:4px;text-align:center;margin:10px 0">${esc(w.code.slice(0, 3))} ${esc(w.code.slice(3))}</div>
    <p>${t("kn_compare")}</p><div class="row"><button class="btn primary" data-act="s-kn-approve" data-code="${esc(w.code)}">${t("kn_same")}</button><button class="btn" data-act="s-kn-refuse" data-code="${esc(w.code)}">${t("kn_other")}</button></div></div>` : "";
  const rows = s.knobs.map((k) => `<div class="row" style="min-height:52px;justify-content:space-between;gap:12px"><span><b>${esc(k.name || app.t("kn_unnamed"))}</b> <small class="muted">${t(k.online ? "kn_online" : "kn_offline")}${k.online && k.version ? `, <bdi>${esc(k.version)}</bdi>` : ""}, ${t("kn_items", { n: k.items })}</small></span>
    ${app._knAsk === `pin-${k.id}` ? `<span class="row"><button class="btn primary" data-act="s-kn-unlock" data-id="${esc(k.id)}">${t("kn_pin_yes")}</button><button class="btn" data-act="s-kn-ask" data-id="">${t("cancel")}</button></span>` : app._knAsk === k.id ? `<span class="row"><button class="btn danger" data-act="s-kn-forget" data-id="${esc(k.id)}">${t("kn_remove_yes")}</button><button class="btn" data-act="s-kn-ask" data-id="">${t("cancel")}</button></span>` : `<span class="row">${k.unlock ? `<small class="muted">${t("kn_pin_wait")}</small>` : k.pin ? `<button class="btn" data-act="s-kn-ask" data-id="pin-${esc(k.id)}">${t("kn_pin")}</button>` : ""}<button class="btn" data-act="s-kn-ask" data-id="${esc(k.id)}">${t("kn_remove")}</button></span>`}</div>`).join("");
  return `<div class="panel" data-kn><h2 style="margin-block-start:0">${t("kn_title")}</h2><p class="muted small">${t("kn_note")}</p>
    <label class="row" style="min-height:48px"><input type="checkbox" class="chk" data-act="s-kn-toggle" ${s.enabled ? "checked" : ""}> <span>${t("kn_switch")}</span></label>
    ${s.enabled ? ask || (rows ? "" : `<p class="muted small">${t("kn_none")}</p>`) : ""}${rows}</div>`;
}

export async function knobsAct(app, act, el) {
  if (act === "s-kn-ask") { app._knAsk = el.dataset.id || null; return app.render(); }
  const msg = { type: "infinitix/knobs/set" };
  if (act === "s-kn-toggle") msg.enabled = !!el.checked;
  else if (act === "s-kn-approve") msg.approve = el.dataset.code;
  else if (act === "s-kn-refuse") msg.refuse = el.dataset.code;
  else if (act === "s-kn-unlock") msg.unlock = el.dataset.id;
  else if (act === "s-kn-forget") msg.forget = el.dataset.id;
  else return;
  app._knAsk = null;
  try {
    app._kn = await app.callWS(msg);
    app.toast(app.t(msg.approve ? "kn_approved" : msg.refuse ? "kn_refused" : msg.forget ? "kn_removed" : msg.unlock ? "kn_pin_done" : "wp_saved"));
  } catch (err) {
    app.toast(err?.code === "gone" ? app.t("kn_gone") : `${app.t("save_failed")}: ${err?.message || err}`, true);
    load(app);
  }
  app.render();
}
