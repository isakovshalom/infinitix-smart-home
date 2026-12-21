// A/C card events: buttons, dial drag, keyboard.  Home Assistant stays the source of truth: a changed target is shown at once,
// sent after a short pause (so a drag or quick presses make one command), and if Home Assistant has not confirmed it after a few seconds
// the card goes back to the real value and says so.

import { GEO, acModel, stepTarget, modeForTurnOn, fracFromPoint, fracOf, knobAt, valueOf, fmt } from "./climatelogic.js";

export const SEND_MS = 350, REVERT_MS = 6000;
const unitOf = (app) => app._hass.config?.unit_system?.temperature || "°C";
const S = (app) => (app._ac ||= { pend: {}, send: {}, rev: {}, last: {}, drag: null });

/** True while a sent value waits for Home Assistant; the card must not be redrawn with the old value meanwhile. */
export function acPending(app, eid, st) {
  const s = S(app), p = s.pend[eid];
  if (!p) return false;
  const now = Number(st?.attributes?.temperature);
  if (Number.isFinite(now) && Math.abs(now - p.v) < 0.05) { clear(app, eid); return false; }
  return true;
}
function clear(app, eid) { const s = S(app); delete s.pend[eid]; clearTimeout(s.send[eid]); clearTimeout(s.rev[eid]); delete s.send[eid]; delete s.rev[eid]; }

/** Draw a target in every dial of the card without re-rendering it. */
function show(card, v, m) {
  card.querySelectorAll(".ac-dial").forEach((d) => {
    const g = d.dataset.geo === "ring" ? GEO.ring : GEO.arc, f = fracOf(v, m.min, m.max), [x, y] = knobAt(g, f);
    d.querySelector(".prg")?.setAttribute("stroke-dashoffset", (100 - f * 100).toFixed(2));
    const k = d.querySelector(".knob"); if (k) { k.setAttribute("cx", x.toFixed(1)); k.setAttribute("cy", y.toFixed(1)); }
    d.querySelector(".ac-svg")?.setAttribute("aria-valuenow", String(v));
  });
  card.querySelectorAll(".ac-tgt").forEach((e) => { e.textContent = `${fmt(v)}°`; });
}

function queue(app, eid, v, ms = SEND_MS) {
  const s = S(app);
  s.pend[eid] = { v };
  clearTimeout(s.send[eid]);
  s.send[eid] = setTimeout(() => {
    delete s.send[eid];
    app._call(eid, "climate", "set_temperature", { entity_id: eid, temperature: v });
    clearTimeout(s.rev[eid]);
    s.rev[eid] = setTimeout(() => {
      if (!s.pend[eid]) return;
      delete s.pend[eid];
      app.toast(`${app.t("failed")}: ${app.t("ac_dial")}`, true);
      app.render?.();
    }, REVERT_MS);
  }, ms);
}

/** Handle one data-act of the A/C card.  Returns true when it was an A/C act. */
export function climateAct(app, act, el, card, eid, st, call) {
  const m = acModel(st, unitOf(app)), s = S(app);
  switch (act) {
    case "ac-power": {
      if (m.on) { s.last[eid] = m.mode; return call("climate", m.canOff ? "set_hvac_mode" : "turn_off", m.canOff ? { hvac_mode: "off" } : {}); }
      const mode = modeForTurnOn(m.modes, s.last[eid]);
      return mode ? call("climate", "set_hvac_mode", { hvac_mode: mode }) : call("climate", "turn_on");
    }
    case "ac-mode": s.last[eid] = el.dataset.v; return call("climate", "set_hvac_mode", { hvac_mode: el.dataset.v });
    case "ac-fan": return call("climate", "set_fan_mode", { fan_mode: el.dataset.v });
    case "ac-sel": return el.dataset.kind === "swing" ? call("climate", "set_swing_mode", { swing_mode: el.value }) : call("climate", "set_preset_mode", { preset_mode: el.value });
    case "ac-adv": {
      const set = (app._acAdv ||= new Set());
      set.has(eid) ? set.delete(eid) : set.add(eid);
      return app._refreshCard(card, st);
    }
    case "ac-step": {
      if (m.range || m.tgt == null) return;
      const next = stepTarget(m, s.pend[eid]?.v, Number(el.dataset.dir));
      if (next == null) return;
      show(card, next, m);
      return queue(app, eid, next);
    }
    default: return undefined;
  }
}

/** Dial drag (pointer events work for mouse, touch and pen) and arrow keys on the dial. */
export function bindClimate(app) {
  const root = app._app, s = S(app);
  const to = (e) => {
    const d = s.drag, r = d.svg.getBoundingClientRect();
    if (!r.width) return;
    const x = ((e.clientX - r.left) / r.width) * d.geo.W, y = ((e.clientY - r.top) / r.height) * d.geo.H;
    const v = valueOf(fracFromPoint(d.geo, x, y), d.m.min, d.m.max, d.m.step);
    if (v === d.v) return;
    d.v = v; show(d.card, v, d.m); s.pend[d.eid] = { v };
  };
  root.addEventListener("pointerdown", (e) => {
    const svg = e.target.closest?.(".ac-svg");
    if (!svg) return;
    const card = svg.closest(".ix-card"), eid = card?.dataset.eid;
    if (!card || card.classList.contains("inert") || app._view.name === "wizard") return;
    const m = acModel(app._hass.states[eid], unitOf(app));
    if (m.unavailable || m.tgt == null || m.range) return;
    const dial = svg.closest(".ac-dial");
    s.drag = { svg, card, eid, m, geo: dial?.dataset.geo === "ring" ? GEO.ring : GEO.arc, v: null };
    app._drag = eid;
    try { svg.setPointerCapture(e.pointerId); } catch { /* not supported: the move events still come while over the dial */ }
    e.preventDefault();
    to(e);
  });
  root.addEventListener("pointermove", (e) => { if (s.drag) to(e); });
  const end = () => {
    const d = s.drag; if (!d) return;
    s.drag = null; app._drag = null;
    if (d.v != null) queue(app, d.eid, d.v, 120); else delete s.pend[d.eid];
  };
  root.addEventListener("pointerup", end);
  root.addEventListener("pointercancel", end);
  // the animation stops while a card is off screen
  if (typeof IntersectionObserver !== "undefined" && typeof MutationObserver !== "undefined") {
    const io = new IntersectionObserver((es) => es.forEach((x) => x.target.classList.toggle("ac-paused", !x.isIntersecting)));
    const watch = () => root.querySelectorAll(".ac:not([data-w])").forEach((el) => { el.dataset.w = "1"; io.observe(el); });
    new MutationObserver(() => requestAnimationFrame(watch)).observe(root, { childList: true, subtree: true });
    watch();
  }
  root.addEventListener("keydown", (e) => {
    const svg = e.target.closest?.(".ac-svg");
    if (!svg || !["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"].includes(e.key)) return;
    const card = svg.closest(".ix-card"), eid = card?.dataset.eid;
    if (!card || card.classList.contains("inert")) return;
    const m = acModel(app._hass.states[eid], unitOf(app));
    if (m.unavailable || m.tgt == null || m.range) return;
    e.preventDefault();
    const next = stepTarget(m, s.pend[eid]?.v, e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : -1);
    if (next != null) { show(card, next, m); queue(app, eid, next); }
  });
}
