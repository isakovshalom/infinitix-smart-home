// Icon picker shown as pictures (0.29.0): every place that asks for an icon uses this, so no screen shows a raw "mdi:…" name.
// Icons are drawn by Home Assistant's own <ha-icon> (its built-in Material Design set; no downloads, works offline).

import { esc } from "./util.js";
import { icon } from "./cards.js";

export const ICONS = ["mdi:star-outline", "mdi:home", "mdi:sofa", "mdi:bed", "mdi:bed-king", "mdi:baby-face-outline", "mdi:baby-carriage", "mdi:silverware-fork-knife", "mdi:countertop", "mdi:fridge-outline", "mdi:shower",
  "mdi:desk", "mdi:laptop", "mdi:book-open-variant", "mdi:television", "mdi:movie-open", "mdi:gamepad-variant-outline", "mdi:piano", "mdi:dumbbell", "mdi:yoga", "mdi:door", "mdi:door-open", "mdi:stairs", "mdi:elevator", "mdi:garage", "mdi:car", "mdi:bicycle",
  "mdi:washing-machine", "mdi:iron", "mdi:hanger", "mdi:wardrobe-outline", "mdi:balcony", "mdi:flower", "mdi:tree-outline", "mdi:pool", "mdi:grill-outline", "mdi:sprinkler", "mdi:fence", "mdi:paw", "mdi:fish", "mdi:shield-home-outline", "mdi:cctv", "mdi:lightbulb-outline",
  "mdi:fan", "mdi:air-conditioner", "mdi:radiator", "mdi:water-boiler", "mdi:blinds", "mdi:window-closed-variant", "mdi:lock-outline", "mdi:tools", "mdi:warehouse", "mdi:office-building-outline", "mdi:store-outline", "mdi:weather-sunny", "mdi:weather-night", "mdi:party-popper"];

const btn = (i, cur, act) => `<button type="button" class="ic-b" ${act ? `data-act="${act}" data-val="${esc(i)}"` : `data-ic="${esc(i)}"`} aria-pressed="${i === cur}" aria-label="${esc(i.replace("mdi:", ""))}" title="${esc(i.replace("mdi:", ""))}">${icon(i, "generic")}</button>`;

/** Picture grid.  Without `act` it keeps the choice in a hidden `data-mf="icon"` field (forms); with `act` each button fires that action with data-val
 *  (inside a collapsible so a long list of rooms stays short).  `none` adds a "default icon" choice (empty value). */
export function iconPicker(cur, { act = "", none = "" } = {}) {
  const list = [...new Set([cur, ...ICONS].filter(Boolean))];
  const noneBtn = none ? `<button type="button" class="ic-b ic-none" ${act ? `data-act="${act}" data-val=""` : 'data-ic=""'} aria-pressed="${!cur}">${esc(none)}</button>` : "";
  const grid = `<div class="ic-grid" role="group">${noneBtn}${list.map((i) => btn(i, cur, act)).join("")}</div>`;
  if (act) return `<details class="ic-det"><summary class="ic-sum" aria-label="${esc((cur || "").replace("mdi:", ""))}">${cur ? icon(cur, "generic") : "•"}</summary>${grid}</details>`;
  return `<input type="hidden" data-mf="icon" value="${esc(cur || "")}">${grid}`;
}

if (typeof document !== "undefined" && !globalThis.__ixIconPick) {
  globalThis.__ixIconPick = true;
  document.addEventListener("click", (e) => {  // form mode: one delegated listener (works inside the shadow DOM)
    const b = e.composedPath().find((n) => n?.dataset && "ic" in n.dataset);
    if (!b) return;
    const box = b.closest(".field") || b.parentElement?.parentElement;
    const hid = box?.querySelector('input[data-mf="icon"]');
    if (hid) hid.value = b.dataset.ic;
    box?.querySelectorAll("[data-ic]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }, true);
}
