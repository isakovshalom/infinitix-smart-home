// "Property structure" (0.29.0): the first wizard step.  A short questionnaire (name, private/business, template) and an
// editor for floors -> spaces -> zones.  Saving creates the floors and areas in Home Assistant's own registries (admin commands);
// the next wizard step then offers them as rooms.  Home Assistant has no sub-areas, so a zone becomes an area named "Space · Zone".

import { esc } from "./util.js";

const MAX_FLOORS = 50, MAX_SPACES = 100, MAX_ZONES = 50;

/** Template contents: [floor name key, [[space key, [zone keys]]]].  Names come from the strings, so they follow the language. */
const TEMPLATES = {
  apartment: [["", [["entry"], ["living"], ["kitchen"], ["master"], ["kids"], ["bath"], ["balcony"]]]],
  villa: [["pr2_f_ground", [["entry"], ["living"], ["kitchen"], ["dining"], ["bath"], ["yard"]]], ["pr2_f_first", [["master", ["closet"]], ["kids"], ["kids"], ["bath"]]]],
  duplex: [["pr2_f_lower", [["living"], ["kitchen"], ["balcony"]]], ["pr2_f_upper", [["master", ["closet"]], ["kids"], ["study"]]]],
  empty: [["", []]],
};

export const newProp = () => ({ mode: "new", type: "private", preset: "", name: "", floors: [], msg: "", err: "", busy: false });

const spaceName = (t, k) => t(`pr2_n_${k}`);
export function applyTemplate(t, prop, id) {
  prop.preset = id;
  prop.floors = TEMPLATES[id].map(([f, spaces]) => ({
    name: f ? t(f) : "",
    rooms: spaces.map(([k, zones = []]) => ({ name: spaceName(t, k), zones: zones.map((z) => spaceName(t, z)) })),
  }));
}

/** The draft's names, trimmed, empty ones dropped, duplicates in one list removed. */
export function cleanFloors(floors) {
  const uniq = (list) => { const seen = new Set(); return list.filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())); };
  return floors.map((f) => {
    const merged = new Map(); // same name (any case) on one floor = one space; its zones are joined
    for (const r of f.rooms) {
      const n = (r.name || "").trim();
      if (!n) continue;
      const k = n.toLowerCase();
      merged.set(k, { name: merged.get(k)?.name || n, zones: [...(merged.get(k)?.zones || []), ...r.zones] });
    }
    return { name: (f.name || "").trim(), rooms: [...merged.values()].map((r) => ({ name: r.name, zones: uniq(r.zones.map((z) => (z || "").trim())) })) };
  }).filter((f) => f.name || f.rooms.length);
}

export function renderProperty(app, wz) {
  const { t } = app, p = wz.prop;
  const chip = (act, val, cur, label) => `<button class="choice" data-act="${act}" data-val="${esc(val)}" aria-pressed="${val === cur}"><b>${esc(label)}</b></button>`;
  const floors = p.floors.map((f, fi) => `<section class="pr-floor" data-fi="${fi}">
      <div class="field"><label class="label">${esc(t("pr2_floor"))}</label><input class="input" data-field="pp.floor" value="${esc(f.name)}" maxlength="60" placeholder="${esc(t("pr2_floor_ph"))}"></div>
      <div class="row"><button class="btn primary" data-act="pp-add-space">＋ ${esc(t("pr2_add_space"))}</button><button class="btn" data-act="pp-copy-floor">${esc(t("pr2_copy_floor"))}</button><button class="btn danger" data-act="pp-del-floor">${esc(t("pr2_del_floor"))}</button></div>
      ${f.rooms.map((r, ri) => `<div class="pr-space" data-fi="${fi}" data-ri="${ri}">
        <div class="field"><label class="label">${esc(t("pr2_space"))}</label><input class="input" data-field="pp.space" value="${esc(r.name)}" maxlength="60" placeholder="${esc(t("pr2_space_ph"))}"></div>
        ${r.zones.length ? r.zones.map((z, zi) => `<div class="row pr-zone" data-zi="${zi}"><input class="input" style="flex:1" data-field="pp.zone" value="${esc(z)}" maxlength="60" aria-label="${esc(t("pr2_zone"))}" placeholder="${esc(t("pr2_zone"))}"><button class="btn" data-act="pp-del-zone">${esc(t("pr2_del_zone"))}</button></div>`).join("") : `<p class="muted small">${esc(t("pr2_one_space"))}</p>`}
        <div class="row"><button class="btn" data-act="pp-add-zone">＋ ${esc(t("pr2_add_zone"))}</button><button class="btn danger" data-act="pp-del-space">${esc(t("pr2_del_space"))}</button></div></div>`).join("")}
    </section>`).join("");
  return `<div class="panel"><h2 style="margin-block-start:0">${esc(t("wst_names")[0])}</h2>
    <div class="choice-grid">${chip("pp-mode", "new", p.mode, t("pr2_mode_new"))}${chip("pp-mode", "existing", p.mode, t("pr2_mode_exist"))}</div>
    ${p.mode === "new" ? `<div class="field"><label class="label" for="pp-name">${esc(t("pr2_name"))}</label><input id="pp-name" class="input" data-field="pp.name" value="${esc(p.name)}" maxlength="60" placeholder="${esc(t("pr2_name_ph"))}"></div>` : `<p class="muted">${esc(t("pr2_existing_note"))}</p>`}
    <div class="field"><span class="label">${esc(t("pr2_type"))}</span><div class="choice-grid">${chip("pp-type", "private", p.type, t("pr2_private"))}${chip("pp-type", "business", p.type, t("pr2_business"))}</div></div>
    <div class="field"><span class="label">${esc(t("pr2_tpl"))}</span><div class="choice-grid">${["apartment", "villa", "duplex", "empty"].map((k) => chip("pp-tpl", k, p.preset, t(`pr2_${k}`))).join("")}</div></div>
    <h3>${esc(t("pr2_struct"))}</h3><p class="muted">${esc(t("pr2_struct_d"))}</p>
    ${floors || `<p class="muted">${esc(t("pr2_nothing"))}</p>`}
    <div class="row"><button class="btn" data-act="pp-add-floor">＋ ${esc(t("pr2_add_floor"))}</button>
      <button class="btn primary" data-act="pp-save" ${p.busy ? "disabled" : ""}>${esc(p.busy ? t("saving") : t("pr2_save"))}</button></div>
    ${p.err ? `<p class="note" role="alert">${esc(p.err)}</p>` : ""}${p.msg ? `<p class="badge ok" role="status">${esc(p.msg)}</p>` : ""}</div>`;
}

export function propertyField(app, field, el) {
  const p = app._wiz.prop;
  if (field === "pp.name") { p.name = el.value; app._wiz.work.home.name = el.value.trim() || app._wiz.work.home.name; return; }
  const fi = Number(el.closest("[data-fi]")?.dataset.fi), ri = Number(el.closest("[data-ri]")?.dataset.ri), zi = Number(el.closest("[data-zi]")?.dataset.zi);
  const f = p.floors[fi];
  if (!f) return;
  if (field === "pp.floor") f.name = el.value;
  else if (field === "pp.space" && f.rooms[ri]) f.rooms[ri].name = el.value;
  else if (field === "pp.zone" && f.rooms[ri]) f.rooms[ri].zones[zi] = el.value;
}

/** Returns true when it handled the action (the caller re-renders and saves). */
export async function propertyAct(app, act, el) {
  const { t } = app, wz = app._wiz, p = wz.prop, val = el.dataset.val;
  const fi = Number(el.closest("[data-fi]")?.dataset.fi), ri = Number(el.closest("[data-ri]")?.dataset.ri), zi = Number(el.closest("[data-zi]")?.dataset.zi);
  const f = p.floors[fi], r = f?.rooms[ri];
  const limit = (m) => { p.err = m; };
  p.err = ""; p.msg = "";
  switch (act) {
    case "pp-mode": p.mode = val; break;
    case "pp-type": p.type = val; wz.work.home.property_type = val; break;
    case "pp-tpl": applyTemplate(t, p, val); break;
    case "pp-add-floor": if (p.floors.length >= MAX_FLOORS) limit(t("pr2_limit")); else p.floors.push({ name: "", rooms: [] }); break;
    case "pp-copy-floor": if (f && p.floors.length < MAX_FLOORS) p.floors.splice(fi + 1, 0, { name: "", rooms: f.rooms.map((x) => ({ name: x.name, zones: [...x.zones] })) }); else limit(t("pr2_limit")); break;
    case "pp-del-floor": if (f) p.floors.splice(fi, 1); break;
    case "pp-add-space": if (f && f.rooms.length >= MAX_SPACES) limit(t("pr2_limit")); else f?.rooms.push({ name: "", zones: [] }); break;
    case "pp-del-space": if (f) f.rooms.splice(ri, 1); break;
    case "pp-add-zone": if (r && r.zones.length >= MAX_ZONES) limit(t("pr2_limit")); else r?.zones.push(""); break;
    case "pp-del-zone": if (r) r.zones.splice(zi, 1); break;
    case "pp-save": await saveStructure(app); break;
    default: return false;
  }
  return true;
}

/** Creates the missing floors and areas in Home Assistant (never changes or deletes an existing one). */
async function saveStructure(app) {
  const { t } = app, wz = app._wiz, p = wz.prop;
  const floors = cleanFloors(p.floors);
  if (!floors.some((f) => f.rooms.length)) { p.err = t("pr2_nothing"); return; }
  p.busy = true; app.render();
  let nf = 0, na = 0;
  try {
    const haFloors = await app.callWS({ type: "config/floor_registry/list" });
    const haAreas = await app.callWS({ type: "config/area_registry/list" });
    const norm = (s) => (s || "").trim().toLowerCase();
    for (const [i, f] of floors.entries()) {
      let floor = f.name ? haFloors.find((x) => norm(x.name) === norm(f.name)) : null;
      if (!floor && f.name) { floor = await app.callWS({ type: "config/floor_registry/create", name: f.name, level: i }); haFloors.push(floor); nf++; }
      const names = f.rooms.flatMap((r) => [r.name, ...r.zones.map((z) => `${r.name} · ${z}`)]);
      for (const wanted of names) {
        // Home Assistant keeps area names unique across the whole home: the same floor + name is reused; the same name on another
        // floor becomes "Name (Floor)"; nothing existing is renamed or moved.
        let area = haAreas.find((a) => norm(a.name) === norm(wanted) && (a.floor_id || "") === (floor?.floor_id || ""));
        if (!area) {
          const clash = haAreas.some((a) => norm(a.name) === norm(wanted));
          const name = clash && f.name ? `${wanted} (${f.name})` : wanted;
          area = clash && !f.name ? haAreas.find((a) => norm(a.name) === norm(wanted)) : haAreas.find((a) => norm(a.name) === norm(name) && (a.floor_id || "") === (floor?.floor_id || ""));
          if (!area) { area = await app.callWS({ type: "config/area_registry/create", name, ...(floor ? { floor_id: floor.floor_id } : {}) }); haAreas.push(area); na++; }
        }
        if (!(app._inv.areas || []).some((x) => x.id === area.area_id)) (app._inv.areas ||= []).push({ id: area.area_id, name: area.name, icon: area.icon || null });
        const rooms = wz.work.rooms;
        if (!rooms.some((x) => x.area_id === area.area_id)) rooms.push({ id: `room_${area.area_id}`, area_id: area.area_id, name: area.name, icon: area.icon || "mdi:door", order: rooms.length, visible: true });
      }
    }
    if (p.mode === "new" && p.name.trim()) wz.work.home.name = p.name.trim();
    wz.work.home.property_type = p.type;
    p.msg = t("pr2_saved", { f: nf, a: na });
    wz.scan = null; // the rooms step rescans so the new areas are offered
  } catch (err) { p.err = `${t("room_create_failed")}: ${err?.message || err}`; }
  p.busy = false;
}
