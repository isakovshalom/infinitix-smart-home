// A/C card logic: no DOM, no Home Assistant calls, so it can be tested on its own.
// Everything is read from the climate entity's state and attributes; nothing is assumed about which modes or fan speeds exist.

export const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Dial geometry.  `ring` is the three-quarter ring (dark look), `arc` the half circle (light look). */
export const GEO = {
  ring: { cx: 153, cy: 128, r: 98, a0: 135, sw: 270, W: 306, H: 250 },
  arc: { cx: 153, cy: 134, r: 108, a0: 180, sw: 180, W: 306, H: 190 },
};

export const polar = (cx, cy, r, deg) => { const a = (deg * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
const f1 = (n) => Math.round(n * 100) / 100;
export function arcPath(g) {
  const [x0, y0] = polar(g.cx, g.cy, g.r, g.a0), [x1, y1] = polar(g.cx, g.cy, g.r, g.a0 + g.sw);
  return `M${f1(x0)} ${f1(y0)} A${g.r} ${g.r} 0 ${g.sw > 180 ? 1 : 0} 1 ${f1(x1)} ${f1(y1)}`;
}
/** Position of the knob for a fraction 0..1 of the track. */
export const knobAt = (g, f) => polar(g.cx, g.cy, g.r, g.a0 + g.sw * f);
/** Fraction 0..1 for a pointer position (x, y in the svg's own coordinates); the gap of the ring snaps to the nearer end. */
export function fracFromPoint(g, x, y) {
  const d = (Math.atan2(y - g.cy, x - g.cx) * 180) / Math.PI;
  const ph = (((d - g.a0) % 360) + 360) % 360;
  if (ph > g.sw) return ph - g.sw < (360 - g.sw) / 2 ? 1 : 0;
  return ph / g.sw;
}
export function ticks(g, inside) {
  const out = [];
  for (let i = 0; i <= 28; i++) {
    const big = i % 7 === 0, a = g.a0 + (g.sw * i) / 28;
    const r1 = inside ? g.r - 13 : g.r + 15, r2 = inside ? g.r - (big ? 27 : 22) : g.r + (big ? 30 : 24);
    out.push([...polar(g.cx, g.cy, r1, a), ...polar(g.cx, g.cy, r2, a), big]);
  }
  return out;
}

/** Round to the entity's step (default 0.5 for C and 1 for F), inside min..max. */
export function snap(v, min, max, step) {
  const n = Math.round(v / step) * step;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}
export const fracOf = (v, min, max) => (max > min ? Math.min(1, Math.max(0, (v - min) / (max - min))) : 0);
export const valueOf = (f, min, max, step) => snap(min + f * (max - min), min, max, step);

const FAN_ALIAS = { mid: "medium", middle: "medium", med: "medium", min: "low", minimum: "low", max: "high", maximum: "high", top: "high", silent: "quiet" };
const FAN_KNOWN = new Set(["auto", "low", "medium", "high", "quiet", "turbo", "medium_low", "medium_high", "middle_low", "middle_high", "off", "on", "focus", "diffuse"]);
/** Translation key for a fan mode, or null when we do not know it (then the entity's own word is shown). */
export function fanKey(m) {
  const k = String(m).toLowerCase().replace(/[\s-]+/g, "_");
  const n = FAN_ALIAS[k] || k;
  return FAN_KNOWN.has(n) ? `ac_fan_${n}` : null;
}
/** How many signal bars to draw for fan mode i of the list (auto has its own icon). */
export function fanBars(modes, m) {
  const speeds = modes.filter((x) => String(x).toLowerCase() !== "auto");
  const i = speeds.indexOf(m);
  if (i < 0) return 0;
  return speeds.length <= 1 ? 3 : 1 + Math.round((i * 4) / (speeds.length - 1)); // 1..5
}

const MODE_ORDER = ["cool", "heat", "dry", "fan_only", "auto", "heat_cool"];
/** The accent family for the colours / animation: cool, heat, dry, fan, auto, off. */
export function family(mode, action) {
  if (mode === "off") return "off";
  if (mode === "auto" || mode === "heat_cool") return action === "cooling" ? "cool" : action === "heating" ? "heat" : "auto";
  if (mode === "cool") return "cool";
  if (mode === "heat") return "heat";
  if (mode === "dry") return "dry";
  if (mode === "fan_only") return "fan";
  return "auto";
}
/** The animation looks at the real activity when the entity reports it. */
export function animFamily(mode, action) {
  if (mode === "off") return "off";
  if (action === "cooling") return "cool";
  if (action === "heating") return "heat";
  if (action === "drying") return "dry";
  if (action === "fan") return "fan";
  return family(mode, action);
}

/** One flat model of the entity for the UI.  `fahrenheit` comes from Home Assistant's unit system. */
export function acModel(st, unit) {
  const a = st?.attributes || {};
  const f = unit === "°F";
  const unavailable = !st || st.state === "unavailable" || st.state === "unknown";
  const modes = Array.isArray(a.hvac_modes) ? a.hvac_modes.filter((m) => typeof m === "string") : [];
  const step = num(a.target_temp_step) || (f ? 1 : 0.5);
  const min = num(a.min_temp) ?? (f ? 60 : 16), max = num(a.max_temp) ?? (f ? 86 : 30);
  const range = num(a.target_temp_low) != null && num(a.target_temp_high) != null && num(a.temperature) == null;
  const mode = unavailable ? "unavailable" : st.state;
  const action = typeof a.hvac_action === "string" ? a.hvac_action : "";
  return {
    unavailable, on: !unavailable && mode !== "off", mode, action, fahrenheit: f,
    cur: num(a.current_temperature), tgt: num(a.temperature), low: num(a.target_temp_low), high: num(a.target_temp_high), range,
    min, max, step, modes: MODE_ORDER.filter((m) => modes.includes(m)).concat(modes.filter((m) => m !== "off" && !MODE_ORDER.includes(m))),
    canOff: modes.includes("off"),
    fan: a.fan_mode ?? null, fans: Array.isArray(a.fan_modes) ? a.fan_modes : [],
    swing: a.swing_mode ?? null, swings: Array.isArray(a.swing_modes) ? a.swing_modes : [],
    preset: a.preset_mode ?? null, presets: Array.isArray(a.preset_modes) ? a.preset_modes : [],
    fam: unavailable ? "off" : family(mode, action), anim: unavailable ? "off" : animFamily(mode, action),
  };
}

/** Which mode to switch to when the A/C is turned on from "off": the last mode we saw, else cool/heat/auto in that order. */
export function modeForTurnOn(modes, last) {
  const usable = modes.filter((m) => m !== "off");
  if (last && usable.includes(last)) return last;
  return ["cool", "auto", "heat", "heat_cool", "fan_only", "dry"].find((m) => usable.includes(m)) || usable[0] || null;
}

/** Status key: what the A/C is really doing. */
export function statusKey(m) {
  if (m.unavailable) return "ac_st_unavailable";
  if (!m.on) return "ac_st_off";
  if (m.action === "idle") return "ac_st_idle";
  return `ac_st_${m.fam === "off" ? "idle" : m.fam}`;
}

/** Next target after a + / - press, starting from a pending value if the last press has not been sent yet. */
export function stepTarget(m, pending, dir) {
  const base = pending ?? m.tgt;
  if (base == null) return null;
  return snap(base + dir * m.step, m.min, m.max, m.step);
}

/** Order of the fan list for display; unknown names stay as they are. */
export const fanList = (m) => m.fans.slice();

/** A small trailing debounce: returns a function that runs `fn(...args)` once, `ms` after the last call. */
export function debounce(fn, ms, timers = globalThis) {
  let t = null;
  const d = (...args) => { timers.clearTimeout(t); t = timers.setTimeout(() => { t = null; fn(...args); }, ms); };
  d.cancel = () => { timers.clearTimeout(t); t = null; };
  return d;
}

/** Number as shown: no trailing ".0". */
export const fmt = (v) => (v == null ? "–" : Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10));
