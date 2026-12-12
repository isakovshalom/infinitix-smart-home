// Energy guard (0.33.0): the pop-up that asks to turn off a light that has been on for a long time in an empty room, and the
// administrator's settings for it.  The decisions are made on the server (energy_guard.py); this file only shows the pending
// lights with a countdown and sends the answer.  The countdown is driven by the seconds the server reports, not by the clock here.

import { esc } from "./util.js";
import { visibleEntities } from "./logic.js";

export function startGuard(app) {
  if (app._guardOn || app._hass?.__demo) return;
  app._guardOn = true;
  app._hass.connection.subscribeMessage((ev) => { app._guard = { items: ev.pending || [], at: Date.now() }; paint(app); }, { type: "infinitix/energy_guard/subscribe" })
    .catch(() => { app._guardOn = false; });
  setInterval(() => { if (app._guard?.items?.length) paint(app, true); }, 1000);
}

function paint(app, tickOnly = false) {
  const g = app._guard, items = g?.items || [];
  let el = app._guardEl;
  if (!items.length) { el?.remove(); app._guardEl = null; return; }
  if (!el) {
    el = app._guardEl = document.createElement("div");
    el.className = "eg-pop"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-live", "assertive");
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-eg]"); if (!b) return;
      app.callWS({ type: "infinitix/energy_guard/respond", eid: b.dataset.e, action: b.dataset.eg }).catch((err) => app.toast(err?.message || "", true));
    });
    app.shadowRoot.append(el);
  }
  const { t } = app, secs = (i) => Math.max(0, i.left - Math.floor((Date.now() - g.at) / 1000));
  if (tickOnly && el.dataset.n === String(items.length)) { el.querySelectorAll("[data-left]").forEach((s) => { const i = items.find((x) => x.eid === s.dataset.left); if (i) s.textContent = String(secs(i)); }); return; }
  el.dataset.n = String(items.length);
  el.innerHTML = `<div class="eg-box"><b>${esc(t("eg_title"))}</b>
    <ul>${items.map((i) => `<li><div class="eg-t"><span>${esc(i.name)}${i.room ? ` <small>${esc(i.room)}</small>` : ""}</span><small>${esc(t("eg_auto"))} <span data-left="${esc(i.eid)}">${secs(i)}</span> ${esc(t("eg_sec"))}</small></div>
      <div class="eg-b"><button class="btn primary" data-eg="off" data-e="${esc(i.eid)}">${esc(t("eg_off"))}</button><button class="btn" data-eg="keep" data-e="${esc(i.eid)}">${esc(t("eg_keep"))}</button></div></li>`).join("")}</ul></div>`;
}

/** Settings block for administrators (shown on the energy page); null while loading or when the technician login is needed. */
export function guardSettingsHTML(app) {
  if (!app._isAdmin || app._hass?.__demo) return "";
  const { t } = app, s = app._guardSet;
  if (s === undefined) {
    app._guardSet = null;
    app.callWS({ type: "infinitix/energy_guard/get" }).then((r) => { app._guardSet = r.settings; app.render(); }).catch(() => { app._guardSet = false; });
    return "";
  }
  if (!s) return "";
  const lights = visibleEntities(app._vcfg()).filter((e) => e.pref.card === "light");
  const num = (id, label, v, min, max) => `<div class="field"><label class="label" for="${id}">${esc(label)}</label><input id="${id}" class="input" type="number" inputmode="numeric" min="${min}" max="${max}" value="${v}"></div>`;
  return `<div class="page eg-set"><h2>${esc(t("eg_set_title"))}</h2><p class="muted small">${esc(t("eg_set_note"))}</p>
    <label class="row lk-sw" style="min-height:48px"><input id="eg-on" type="checkbox" class="chk" ${s.enabled ? "checked" : ""}> <span>${esc(t("eg_enable"))}</span></label>
    <label class="row lk-sw" style="min-height:48px"><input id="eg-push" type="checkbox" class="chk" ${s.push !== false ? "checked" : ""}> <span>${esc(t("eg_push"))}</span></label><p class="muted small">${esc(t("eg_push_note"))}</p>
    ${num("eg-after", t("eg_after"), s.after_min, 10, 1440)}${num("eg-grace", t("eg_grace"), s.grace_sec, 30, 600)}${num("eg-keep", t("eg_keepmin"), s.keep_min, 10, 720)}
    ${lights.length ? `<h3>${esc(t("eg_exclude"))}</h3><div class="eg-ex">${lights.map((e) => `<label class="row" style="min-height:40px"><input type="checkbox" class="chk eg-exc" value="${esc(e.eid)}" ${s.exclude.includes(e.eid) ? "checked" : ""}> <span>${esc(e.pref.name || app._hass.states[e.eid]?.attributes?.friendly_name || e.eid)}</span></label>`).join("")}</div>` : ""}
    <div class="row"><button class="btn primary" data-act="eg-save">${esc(t("eg_save"))}</button></div></div>`;
}

export async function guardAct(app, act) {
  if (act !== "eg-save") return;
  const r = app.shadowRoot, n = (id) => Number(r.getElementById(id)?.value);
  const settings = { enabled: !!r.getElementById("eg-on")?.checked, push: !!r.getElementById("eg-push")?.checked, after_min: n("eg-after"), grace_sec: n("eg-grace"), keep_min: n("eg-keep"), exclude: [...r.querySelectorAll(".eg-exc:checked")].map((c) => c.value) };
  try { const res = await app.callWS({ type: "infinitix/energy_guard/set", settings }); app._guardSet = res.settings; app.toast(app.t("eg_saved")); app.render(); }
  catch (e) { app.toast(e?.message || app.t("eg_err"), true); }
}
