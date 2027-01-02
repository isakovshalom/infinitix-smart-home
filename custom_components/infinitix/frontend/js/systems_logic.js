// Systems of the home (0.27.0): lighting, shading, climate, energy, security, media, sensors, plus the ones an administrator adds.
// Pure logic (no DOM, no Home Assistant) so it can be tested.  Every device belongs to exactly one system:
// the one an administrator assigned (pref.system), otherwise the automatic one from its card type and device class.

export const SYSTEMS = [
  { id: "lighting", ic: "mdi:lightbulb-outline", fb: "light" },
  { id: "shading", ic: "mdi:blinds", fb: "cover" },
  { id: "climate", ic: "mdi:thermostat", fb: "climate" },
  { id: "energy", ic: "mdi:lightning-bolt-outline", fb: "switch" },
  { id: "security", ic: "mdi:shield-lock-outline", fb: "lock" },
  { id: "media", ic: "mdi:television-play", fb: "media_player" },
  { id: "sensors", ic: "mdi:eye-outline", fb: "sensor" },
];
export const BUILTIN = SYSTEMS.map((s) => s.id);

const ENERGY_DC = new Set(["power", "energy", "battery", "current", "voltage", "apparent_power", "power_factor", "energy_storage"]);
const CLIMATE_DC = new Set(["temperature", "humidity"]);
const SECURITY_DC = new Set(["door", "window", "garage_door", "opening", "motion", "occupancy", "presence", "smoke", "gas", "carbon_monoxide", "moisture", "tamper", "safety", "lock", "vibration"]);

/** The automatic system of a device; null for things that are not devices of a system (scenes, scripts, lists). */
export function autoSystem(card, deviceClass) {
  switch (card) {
    case "light": return "lighting";
    case "cover": return "shading";
    case "climate": case "fan": return "climate";
    case "switch": case "outlet": return "energy";
    case "lock": case "alarm": case "camera": return "security";
    case "media_player": return "media";
    case "sensor": return ENERGY_DC.has(deviceClass) ? "energy" : CLIMATE_DC.has(deviceClass) ? "climate" : "sensors";
    case "binary_sensor": return SECURITY_DC.has(deviceClass) ? "security" : "sensors";
    case "scene": case "script": case "shopping": return null;
    default: return "sensors";
  }
}

/** All systems in display order: the built-in ones, then the administrator's own. */
export const allSystems = (cfg) => [...SYSTEMS.map((s) => ({ ...s, builtin: true })), ...(cfg.systems || []).map((s) => ({ id: s.id, name: s.name, icon: s.icon, builtin: false }))];

export const knownSystem = (cfg, id) => !!id && (BUILTIN.includes(id) || (cfg.systems || []).some((s) => s.id === id));

/** The system of one entity: the assigned one when it still exists, otherwise the automatic one. */
export function systemOf(cfg, pref, deviceClass) {
  if (pref.system && knownSystem(cfg, pref.system)) return pref.system;
  return autoSystem(pref.card, deviceClass);
}

/** [{eid, pref}] of one system. `list` is the dashboard's visible entities, `dc(eid)` gives the device class. */
export const inSystem = (cfg, list, dc, sysId) => list.filter((e) => systemOf(cfg, e.pref, dc(e.eid)) === sysId);

/** {systemId: count} for a list of entities. */
export function countBySystem(cfg, list, dc) {
  const out = {};
  for (const e of list) { const s = systemOf(cfg, e.pref, dc(e.eid)); if (s) out[s] = (out[s] || 0) + 1; }
  return out;
}

/** A fresh id for a custom system (never clashes with a built-in one or an existing custom one). */
export function newSystemId(cfg, rnd = Math.random) {
  for (;;) {
    const id = `x${Math.floor(rnd() * 36 ** 6).toString(36)}`;
    if (id.length > 1 && !(cfg.systems || []).some((s) => s.id === id)) return id;
  }
}

/** How a card looks for one person on one system page. */
export const ownPref = (pref, p, id) => (p?.size?.[id] || p?.names?.[id] ? { ...pref, ...(p.size?.[id] ? { size: p.size[id] } : {}), ...(p.names?.[id] ? { name: p.names[id] } : {}) } : pref);
/** The cards of a system the way one person wants them: {order, hidden, size, names}.  What is new comes last; hidden ones only while editing. */
export function arrange(items, p, edit = false) {
  const pos = new Map(p.order.map((id, i) => [id, i])), hid = new Set(p.hidden);
  return items.map((e, i) => ({ e, n: pos.has(e.eid) ? pos.get(e.eid) : 10000 + i })).sort((a, b) => a.n - b.n)
    .map(({ e }) => ({ ...e, hid: hid.has(e.eid), pref: ownPref(e.pref, p, e.eid) }))
    .filter((e) => edit || !e.hid);
}
/** `id` takes the place of `to`, and everything between them moves along. */
export function moved(ids, id, to) {
  const a = ids.indexOf(id), b = ids.indexOf(to); if (a < 0 || b < 0) return ids;
  const out = [...ids]; out.splice(a, 1); out.splice(b, 0, id); return out;
}
/** The saved order after the cards on the screen were put in a new one; cards that a chosen space hides keep their places. */
export function merged(saved, shown) {
  const on = new Set(shown), next = [...shown], out = saved.map((id) => (on.has(id) ? next.shift() : id));
  return [...out, ...next];
}
