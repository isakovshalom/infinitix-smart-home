// "Add automatic scenarios" at USER level (0.27.2): ready-made personal scenarios built from the devices THIS user already sees.
// They are stored in the user's own settings (infinitix/prefs/set), run with the user's own Home Assistant login, and need no technician
// password.  The household version (scenarios.js, administrator + technician) is a separate setting.

import { esc } from "./util.js";
import { roomName, visibleEntities, visibleRooms, entitiesOfRoom } from "./logic.js";
import { autoSystem } from "./systems_logic.js";
import { savePrefs, canScenes } from "./prefs.js";

const MAX_PERSONAL = 30, MAX_ACTIONS = 30, ROOM_DOMS = ["light", "fan", "media_player"];
const dom = (eid) => eid.split(".")[0];
const safe = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);

/** Proposals that fit this user's real devices; ones already added (same id or name) are left out. Pure: no network, no state change. */
export function personalProposals(app, existing = []) {
  const { t } = app, cfg = app._cfg, st = app._hass.states, out = [];
  if (!cfg) return out;
  const vis = visibleEntities(cfg).filter(({ eid }) => st[eid]);
  const of = (pred) => vis.filter(({ eid, pref }) => pred(eid, pref)).map(({ eid }) => eid);
  const add = (key, icon, name, ids, action) => {
    const actions = [...new Set(ids)].slice(0, MAX_ACTIONS).map((entity_id) => ({ entity_id, action }));
    const id = `sauto_${key}`.slice(0, 40);
    if (!actions.length || existing.some((x) => x.id === id || x.name === name)) return;
    out.push({ key, name, n: actions.length, scenario: { id, name, icon, actions } });
  };
  const lights = of((e) => dom(e) === "light");
  const shades = of((e, p) => dom(e) === "cover" && autoSystem(p.card, st[e].attributes?.device_class) === "shading" && !["garage", "gate", "door"].includes(st[e].attributes?.device_class));
  add("lights_off", "🌙", t("pa_lights_off"), lights, "off");
  add("lights_on", "☀️", t("pa_lights_on"), lights, "on");
  add("covers_open", "🏠", t("pa_covers_open"), shades, "open");
  add("covers_close", "🌙", t("pa_covers_close"), shades, "close");
  for (const r of visibleRooms(cfg).slice(0, 8)) {
    const ids = entitiesOfRoom(cfg, r.id).map((e) => e.eid).filter((e) => st[e] && ROOM_DOMS.includes(dom(e)));
    if (ids.length >= 2) add(`off_${safe(r.id)}`, "🌙", t("pa_room_off", { room: roomName(r, t) }), ids, "off");
  }
  return out.slice(0, Math.max(0, MAX_PERSONAL - existing.length));
}

export function autoMeButton(app) {
  return canScenes(app) ? `<button class="btn primary" data-act="ed-sc-auto">⚡ ${esc(app.t("pa_btn"))}</button>` : "";
}

export function openAutoPersonal(app) {
  const { t } = app;
  if (!canScenes(app)) return app.toast(t("pa_denied"), true);
  const existing = app._prefs?.scenes || [], props = personalProposals(app, existing);
  if (!props.length) return app.toast(t("pa_none"));
  app.openModal({
    title: t("pa_title"), wide: true,
    body: `<p class="muted">${esc(t("pa_note"))}</p><div class="ed-list">${props.map((p) => `<label class="ed-row row" style="gap:10px"><input type="checkbox" class="chk" data-mf="p_${esc(p.key)}" checked>
      <span style="flex:1;min-width:0"><b>${esc(p.scenario.icon)} ${esc(p.name)}</b><br><span class="muted small">${esc(p.n === 1 ? t("pa_acts1") : t("pa_acts", { n: p.n }))}</span></span></label>`).join("")}</div>`,
    actions: [{ id: "cancel", label: t("cancel") }, { id: "add", label: t("pa_add"), cls: "primary" }],
    onAction: async (a, form) => {
      if (a !== "add") return true;
      const chosen = props.filter((p) => form[`p_${p.key}`]);
      if (!chosen.length) return true;
      await savePrefs(app, (n) => { n.scenes = [...(n.scenes || []), ...chosen.map((p) => p.scenario)].slice(0, MAX_PERSONAL); });
      if ((app._prefs?.scenes || []).some((s) => s.id === chosen[0].scenario.id)) app.toast(t("pa_done", { n: chosen.length }));
      return true;
    },
  });
}
