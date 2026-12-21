// A/C card body (dial, modes, fan speeds, scene with air animation).  Cards are strings; events are handled in app.js through data-act.
// Dark look: three-quarter ring.  Light look: half circle.  Both are in the markup and CSS shows the one that matches the theme.

import { esc } from "./util.js";
import { GEO, arcPath, knobAt, ticks, fracOf, acModel, statusKey, fanKey, fanBars, fmt } from "./climatelogic.js";

const AC_P = {
  power: '<path d="M12 3v8"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  cool: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5L12 6.5l2.5-2M9.5 19.5l2.5-2 2.5 2M3.5 10.5l3-.5-.7-3M20.5 13.5l-3 .5.7 3M3.5 13.5l3 .5-.7 3M20.5 10.5l-3-.5.7-3"/>',
  heat: '<path d="M12 3c.8 3.2 5 5 5 10a5 5 0 0 1-10 0c0-2 .8-3.4 2-4.5 0 2 .8 3 2 3 0-3-.8-5 1-8.5z"/>',
  dry: '<path d="M12 3.5c3.5 4 6 7 6 10.5a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-10.5z"/>',
  fan: '<circle cx="12" cy="12" r="1.6"/><path d="M12 10.4C11 6 12 3.5 14.5 3.5c2 0 2.5 2.5 1 4.5-.9 1.2-2.2 2-3.5 2.4z"/><path d="M12 10.4C11 6 12 3.5 14.5 3.5c2 0 2.5 2.5 1 4.5-.9 1.2-2.2 2-3.5 2.4z" transform="rotate(120 12 12)"/><path d="M12 10.4C11 6 12 3.5 14.5 3.5c2 0 2.5 2.5 1 4.5-.9 1.2-2.2 2-3.5 2.4z" transform="rotate(240 12 12)"/>',
  auto: '<path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6z"/><path d="M18 16l.6 1.4L20 18l-1.4.6L18 20l-.6-1.4L16 18l1.4-.6z"/>',
  wave: '<path d="M3 12c2-6 4-6 6 0s4 6 6 0 4-6 6 0"/>', line: '<path d="M5 12h14"/>',
  wind: '<path d="M3 8h9a3 3 0 1 0-3-3"/><path d="M3 12h14a3 3 0 1 1-3 3"/><path d="M3 16h6"/>',
  letterA: '<circle cx="12" cy="12" r="9"/><path d="M8.5 16l3.5-8 3.5 8M9.7 13.5h4.6"/>',
  b1: '<path d="M6 18v-3"/><path d="M10 18v-6M14 18v-9M18 18V6" opacity=".28"/>',
  b2: '<path d="M6 18v-3M10 18v-6"/><path d="M14 18v-9M18 18V6" opacity=".28"/>',
  b3: '<path d="M6 18v-3M10 18v-6M14 18v-9"/><path d="M18 18V6" opacity=".28"/>',
  b4: '<path d="M6 18v-3M10 18v-6M14 18v-9M18 18V6"/>',
  more: '<path d="M6 9l6 6 6-6"/>',
};
const svg = (n, cls = "") => `<svg class="acic ${cls}" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${AC_P[n] || ""}</svg>`;

const MODE_ICON = { cool: "cool", heat: "heat", dry: "dry", fan_only: "fan", auto: "auto", heat_cool: "auto" };
const FAM_GLYPH = { cool: "cool", heat: "wave", dry: "dry", fan: "line", auto: "auto" };
const FAM_COUNT = { cool: 8, heat: 8, dry: 7, fan: 6, auto: 5 };
const BAN = { cool: "ac_ban_cool", heat: "ac_ban_heat", dry: "ac_ban_dry", fan: "ac_ban_fan", auto: "ac_ban_auto" };
const UNIT_DARK = new URL("../brand/ac-unit-dark.jpg", import.meta.url).href;
const UNIT_LIGHT = new URL("../brand/ac-unit-light.jpg", import.meta.url).href;

const modeName = (t, m) => { const k = `ac_m_${m}`; const v = t(k); return v === k ? m : v; };
const fanName = (t, m) => { const k = fanKey(m); const v = k ? t(k) : null; return v && v !== k ? v : String(m); };

/** Status line: "פועל • קירור", "ממתין", "כבוי", "לא זמין". */
export function acStatus(t, m) {
  if (m.unavailable || !m.on || m.action === "idle") return t(statusKey(m));
  const auto = m.mode === "auto" || m.mode === "heat_cool";
  return `${t("ac_on")} • ${modeName(t, auto && m.fam !== "auto" ? ({ cool: "cool", heat: "heat", dry: "dry", fan: "fan_only" })[m.fam] || m.mode : m.mode)}`;
}

function particles(fam) {
  const n = FAM_COUNT[fam] || 0, g = FAM_GLYPH[fam] || "cool";
  let out = "";
  for (let i = 0; i < n; i++) { // fixed, evenly spread values: the same markup on every render, so a refresh never restarts the motion differently
    const left = 8 + (i * 84) / Math.max(1, n) + (i % 3) * 2, x = ((i * 37) % 80) - 40, d = 2.6 + ((i * 7) % 18) / 10, dl = -(((i * 11) % 35) / 10);
    const top = fam === "fan" ? `top:${10 + i * 9}px;` : "";
    out += `<span class="acp" style="inset-inline-start:${left.toFixed(1)}%;${top}--x:${fam === "fan" ? (i % 2 ? -1 : 1) * (34 + (i % 4) * 8) : x}px;--d:${d.toFixed(1)}s;--dl:${dl.toFixed(1)}s">${svg(g)}</span>`;
  }
  return out;
}
const AIR = '<svg viewBox="0 0 300 90" preserveAspectRatio="none" aria-hidden="true"><path d="M70 0 C60 30 40 50 30 88"/><path d="M110 0 C105 30 95 55 90 88"/><path d="M150 0 L150 88"/><path d="M190 0 C195 30 205 55 210 88"/><path d="M230 0 C240 30 260 50 270 88"/></svg>';

function dialSvg(t, m, kind) {
  const g = kind === "ring" ? GEO.ring : GEO.arc, inside = kind === "ring";
  const f = m.tgt == null ? 0 : fracOf(m.tgt, m.min, m.max), [kx, ky] = knobAt(g, f), d = arcPath(g);
  const tk = ticks(g, inside).map(([x1, y1, x2, y2, big]) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="${big ? "tk big" : "tk"}"/>`).join("");
  return `<svg class="ac-svg" viewBox="0 0 ${g.W} ${g.H}" role="slider" tabindex="0" aria-label="${esc(t("ac_dial"))}" aria-valuemin="${m.min}" aria-valuemax="${m.max}" aria-valuenow="${m.tgt ?? m.min}" aria-valuetext="${esc(fmt(m.tgt))}°">${tk}<path class="trk" d="${d}"/><path class="prg" d="${d}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${(100 - f * 100).toFixed(2)}"/><circle class="knob" r="${kind === "ring" ? 13 : 15}" cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}"/></svg>`;
}

/** The A/C card body.  `st` is the climate entity state; `unit` the temperature unit of Home Assistant. */
export function climateBody(ctx, eid, st, unit, open) {
  const t = ctx.t, m = acModel(st, unit);
  const status = acStatus(t, m);
  const pw = (cls) => `<button class="${cls}" data-act="ac-power" aria-pressed="${m.on}" aria-label="${esc(t("ac_power"))}">${svg("power")}</button>`;
  if (m.unavailable) {
    return { right: "", noState: false, state: null, body: `<div class="ac" data-anim="off" data-on="0"><div class="ac-un" role="alert"><p>${esc(t("ac_unavail_msg"))}</p><button class="btn" data-act="ac-retry">${esc(t("ac_retry"))}</button></div></div>` };
  }
  const tgt = m.tgt, hasT = tgt != null && !m.range;
  const unitImgs = `<img class="ac-u dk" src="${UNIT_DARK}" alt="" loading="lazy" decoding="async"><img class="ac-u lt" src="${UNIT_LIGHT}" alt="" loading="lazy" decoding="async">`;
  const scene = `<div class="ac-scene">${unitImgs}<div class="ac-air">${AIR}</div><div class="ac-pt">${particles(m.anim)}</div><span class="ac-halo"></span></div>`;
  const curTxt = m.cur != null ? `${fmt(m.cur)}°` : "–";
  const lim = `<span class="ac-lim l">${fmt(m.min)}°</span><span class="ac-lim r">${fmt(m.max)}°</span>`;
  const stepBtn = (dir, cls) => `<button class="${cls}" data-act="ac-step" data-dir="${dir}" aria-label="${esc(t(dir > 0 ? "ac_plus" : "ac_minus"))}"${hasT ? "" : " disabled"}>${svg(dir > 0 ? "plus" : "minus")}</button>`;
  const attrs = `data-min="${m.min}" data-max="${m.max}" data-step="${m.step}"`;
  const famIcon = svg(({ cool: "cool", heat: "heat", dry: "dry", fan: "fan", auto: "auto" })[m.fam] || "cool", "ic");

  let dial;
  if (hasT) {
    dial = `<div class="ac-dial ac-dk" ${attrs} data-geo="ring">${dialSvg(t, m, "ring")}<div class="ac-ctr"><small>${esc(t("ac_target"))}</small><b class="ac-tgt big">${esc(fmt(tgt))}°</b>${famIcon}<hr><small>${esc(t("ac_room"))}</small><span class="ac-cur">${esc(curTxt)}</span></div>${lim}${stepBtn(-1, "ac-side minus")}${stepBtn(1, "ac-side plus")}</div>
      <div class="ac-dial ac-lt" ${attrs} data-geo="arc">${dialSvg(t, m, "arc")}<div class="ac-ctr"><b class="ac-tgt big">${esc(fmt(tgt))}°</b>${famIcon}<span class="ac-room">${esc(t("ac_room_line", { n: curTxt }))}</span></div>${lim}</div>
      <div class="ac-ctrls ac-lt">${stepBtn(-1, "ac-rb")}${pw("ac-pwr pwb")}${stepBtn(1, "ac-rb")}</div>`;
  } else {
    const note = m.range ? `${esc(t("ac_range"))}: ${esc(fmt(m.low))}–${esc(fmt(m.high))}°` : esc(t("ac_no_target"));
    dial = `<div class="ac-notgt"><span class="ac-cur-big">${esc(curTxt)}</span><span class="muted small">${esc(t("ac_room"))}</span><span class="muted small">${note}</span></div><div class="ac-ctrls ac-lt">${pw("ac-pwr pwb")}</div>`;
  }

  const modes = m.modes.length ? `<div class="ac-sec"><h4 class="ac-h ac-lt">${esc(t("ac_mode_title"))}</h4><div class="ac-grid" role="group" aria-label="${esc(t("ac_mode_title"))}">${m.modes.filter((x) => x !== "off").map((x) => `<button class="ac-opt" data-act="ac-mode" data-v="${esc(x)}" data-fam="${esc(x === "cool" ? "cool" : x === "heat" ? "heat" : x === "dry" ? "dry" : x === "fan_only" ? "fan" : "auto")}" aria-pressed="${m.on && m.mode === x}">${svg(MODE_ICON[x] || "auto")}<span>${esc(modeName(t, x))}</span></button>`).join("")}</div></div>` : "";
  const fans = m.fans.length ? `<div class="ac-sec"><h4 class="ac-h">${esc(t("ac_fan_speed"))}${svg("fan", "ac-dk h-ic")}</h4><div class="ac-grid" role="group" aria-label="${esc(t("ac_fan_speed"))}">${m.fans.map((x) => {
    const bars = fanBars(m.fans, x), ic = String(x).toLowerCase() === "auto" ? "letterA" : bars ? `b${Math.min(4, Math.max(1, Math.round(bars * 4 / 5)))}` : "line";
    return `<button class="ac-opt" data-act="ac-fan" data-v="${esc(x)}" data-fam="auto" aria-pressed="${m.on && m.fan === x}">${svg(ic)}<span>${esc(fanName(t, x))}</span></button>`; }).join("")}</div></div>` : "";
  const adv = m.swings.length || m.presets.length ? `<div class="ac-sec ac-advw"><button class="ac-advb" data-act="ac-adv" aria-expanded="${open}">${esc(t("ac_more"))}${svg("more", "chev")}</button>${open ? `<div class="ac-adv">
    ${m.swings.length ? `<label class="ac-sel"><span>${esc(t("ac_swing"))}</span><select data-act="ac-sel" data-kind="swing">${m.swings.map((x) => `<option value="${esc(x)}" ${m.swing === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>` : ""}
    ${m.presets.length ? `<label class="ac-sel"><span>${esc(t("ac_preset"))}</span><select data-act="ac-sel" data-kind="preset">${m.presets.map((x) => `<option value="${esc(x)}" ${m.preset === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>` : ""}</div>` : ""}</div>` : "";
  const banKey = m.action === "idle" ? "ac_ban_idle" : m.on ? (BAN[m.fam] || "ac_ban_auto") : "ac_ban_off";
  const ban = `<div class="ac-ban ac-lt"><span>${esc(t(banKey))}</span>${svg("wind")}</div>`;

  const body = `<div class="ac" data-anim="${esc(m.anim)}" data-fam="${esc(m.fam)}" data-on="${m.on ? 1 : 0}">
    <div class="ac-full">${scene}${dial}${modes}${fans}${adv}${ban}</div>
    <div class="ac-compact"><div class="ac-cmp"><button class="ac-sm" data-act="ac-step" data-dir="-1" aria-label="${esc(t("ac_minus"))}"${hasT ? "" : " disabled"}>${svg("minus")}</button><b class="ac-tgt">${hasT ? esc(fmt(tgt)) + "°" : esc(curTxt)}</b><button class="ac-sm" data-act="ac-step" data-dir="1" aria-label="${esc(t("ac_plus"))}"${hasT ? "" : " disabled"}>${svg("plus")}</button></div></div>
  </div>`;
  return { body, state: status, right: pw("ac-pw ac-dk-only pwb") };
}
