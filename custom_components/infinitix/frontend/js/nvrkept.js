// INFINITIX CAMERA: locked recordings (files that nothing deletes by itself) and what this person has watched already.
import { esc } from "./util.js";
import { S, D, nameOf, errorText, clock } from "./nvr.js";
import { title } from "./nvrlogic.js";

const K = (app) => (S(app).keep ||= { rows: null, err: "", now: "", el: null, timer: 0, pics: new Map() });
const here = (app) => app._view.name === "nvr" && S(app).tab === "kept" && !S(app).cam;

// ---- watched ----
export async function countUnseen(app, what = {}) {
  if (!D(app).rewind) return;
  try { S(app).left = (await app.callWS({ type: "infinitix/nvr/seen", ...what })).left; } catch { return; }
  const el = app._app.querySelector("[data-nvleft]"); if (el) { el.hidden = !S(app).left; el.textContent = leftText(app); }
}
export const leftText = (app) => (S(app).left >= 100 ? "99+" : String(S(app).left || ""));
/** This person opened an event. */
export function watched(app, id) {
  const s = S(app); for (const list of [s.rows, s.rec?.events, s.recent]) for (const e of list || []) if (e.id === id) e.seen = true;
  app._app.querySelectorAll(`.nv-ev[data-id="${CSS.escape(id)}"] .nv-new`).forEach((x) => x.remove());
  countUnseen(app, { event: id });
}

// ---- locking ----
/** Asks for a file of the recording and says when it is really there. */
export async function lock(app, { camera, start, end, event = "" }) {
  const { t } = app;
  try {
    const got = await app.callWS({ type: "infinitix/nvr/keep", camera, start, end, event });
    if (got.again) return app.toast(t("nk_again"));
    app.toast(t("nk_started"));
    for (const list of [S(app).rows, S(app).rec?.events]) for (const e of list || []) if (e.id === event) e.locked = true;
    for (let i = 0; i < 60; i++) {
      await new Promise((ok) => setTimeout(ok, 2000));
      const row = (await app.callWS({ type: "infinitix/nvr/kept" })).rows.find((x) => x.id === got.id);
      if (row?.state === "ready") { if (here(app)) loadKept(app); return app.toast(t("nk_done")); }
      if (row?.state === "failed" || (!row && i > 12)) return app.toast(t("nk_failed"), true);
    }
    return app.toast(t("nk_slow"), true);
  } catch (e) { return app.toast(e?.code === "invalid" ? t("nr_nothing") : errorText(app, e), true); }
}

// ---- the list ----
export async function loadKept(app) {
  const k = K(app); k.err = "";
  try { k.rows = (await app.callWS({ type: "infinitix/nvr/kept" })).rows; } catch (e) { k.rows ||= []; k.err = errorText(app, e); }
  clearTimeout(k.timer); if (here(app)) { app.render(); if (k.rows.some((x) => x.state === "busy")) k.timer = setTimeout(() => here(app) && loadKept(app), 4000); }
}
const nameFor = (app, x) => (x.event || x.label ? title(app.t, x) : x.at ? app.t("nk_part") : x.name || app.t("nk_part"));
const long = (t, x) => { const n = Math.round(x.end - x.start); return x.end ? (n < 60 ? t("nr_sec", { n }) : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`) : ""; };
export function keptHTML(app) {
  const k = K(app), { t } = app, d = D(app);
  return `<p class="muted">${esc(t("nk_d"))}</p>${k.err ? `<p class="note" role="alert">${esc(k.err)}</p>` : ""}<div data-nvkept></div>${k.rows === null ? `<p class="muted">${esc(t("nv_loading"))}</p>` : k.rows.length ? `<div class="nv-list">${k.rows.map((x) => `<div class="nv-ev nv-kv" ${k.now === x.id ? 'aria-current="true"' : ""}><img data-nvkp="${esc(x.id)}" alt=""><span><b>${esc(nameFor(app, x))}</b><small>${esc(nameOf(app, x.camera))}</small><small>${esc(clock(app, x.start, true))}${x.end ? `, ${esc(long(t, x))}` : ""}</small>${x.state === "ready" ? "" : `<small class="${x.state === "failed" ? "nv-red" : ""}">${esc(t(`nk_${x.state}`))}</small>`}${x.by ? `<small>${esc(t("nk_by", { n: x.by }))}</small>` : x.at ? "" : `<small>${esc(t("nk_frigate"))}</small>`}</span>
    <span class="row">${x.state === "ready" ? `<button class="btn primary" data-act="nv-kopen" data-id="${esc(x.id)}">${esc(t("nm_watch"))}</button>${d.download ? `<button class="btn" data-act="nv-ksave" data-id="${esc(x.id)}">${esc(t("nk_get"))}</button>` : ""}` : ""}${app._isAdmin ? `<button class="btn danger" data-act="nv-kdel" data-id="${esc(x.id)}">${esc(t("remove"))}</button>` : ""}</span></div>`).join("")}</div>` : k.err ? "" : `<p class="muted">${esc(t("nk_none"))}</p>`}`;
}
/** After every redraw: the player goes back to its place, and the small pictures come. */
export function keptMount(app) {
  const k = S(app).keep; if (!k) return;
  const at = here(app) ? app._app.querySelector("[data-nvkept]") : null;
  if (!at) { if (k.el) { k.el.pause(); k.el.remove(); k.el = null; k.now = ""; } clearTimeout(k.timer); return; }
  if (k.el) { const on = !k.el.paused; at.append(k.el); if (on) k.el.play().catch(() => {}); }
  app._app.querySelectorAll("img[data-nvkp]:not([src])").forEach(async (img) => {
    const id = img.dataset.nvkp; if (k.rows?.find((x) => x.id === id)?.state !== "ready") return;
    if (!k.pics.has(id)) { try { const r = await app._hass.fetchWithAuth(`/api/infinitix/nvr/kept/${id}`); if (!r.ok) return; k.pics.set(id, URL.createObjectURL(await r.blob())); } catch { return; } }
    if (img.isConnected) img.src = k.pics.get(id);
  });
}
const full = (app, u) => (app._hass.hassUrl ? app._hass.hassUrl(u) : u);
export async function keptAct(app, what, el) {
  const k = K(app), { id } = el.dataset, { t } = app;
  try {
    if (what === "nv-kopen") {
      const { url } = await app.callWS({ type: "infinitix/nvr/kept", open: id });
      k.now = id; k.el ||= Object.assign(document.createElement("video"), { className: "nv-big", controls: true, playsInline: true });
      k.el.src = full(app, url); app.render(); k.el.scrollIntoView({ block: "center" }); return k.el.play().catch(() => {});
    }
    if (what === "nv-ksave") { const { url } = await app.callWS({ type: "infinitix/nvr/kept", open: id, download: true }); const a = document.createElement("a"); a.href = full(app, url); a.download = ""; document.body.append(a); a.click(); a.remove(); return app.toast(t("nr_saved")); }
    if (what === "nv-kdel") {
      if (!(await app._confirm(t("nk_del_q"))).ok) return undefined;
      const got = await app.callWS({ type: "infinitix/nvr/unkeep", key: id }); if (k.now === id) { k.el?.pause(); k.el?.remove(); k.el = null; k.now = ""; }
      k.rows = got.rows; return app.render();
    }
  } catch (e) { return app.toast(errorText(app, e), true); }
  return undefined;
}
