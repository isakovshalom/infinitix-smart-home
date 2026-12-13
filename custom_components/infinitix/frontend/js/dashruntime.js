// Applying the published dashboard the server chose (0.41.0, stage C).  Pure functions: they take the app's own configuration and
// the answer of `infinitix/dashboards/resolve` and return what to show.  Nothing here is trusted for security: the server decides
// who may do what; this only decides how the screens look.
//
// What a dashboard changes: colour scheme (template, mode, accent, layout), navigation (order, names, icons and hiding of the
// section buttons that have a view), the view shown first, the "hide navigation" option and the kiosk display mode.
// What it never changes: rooms, devices, permissions, scenarios, anything a person may not already see.

/** Built-in view -> the app screen(s) behind it and the section button that opens it (null: no button of its own). */
export const VIEW_MAP = {
  home: { tab: "home", route: "home", screens: [] },
  rooms: { tab: "rooms", route: "rooms", screens: ["rooms", "room"] },
  security: { tab: "systems", route: "security", screens: ["systems", "system", "security"] },
  cameras: { tab: null, route: "cameracenter", screens: ["cameracenter"] },
  energy: { tab: null, route: "energy", screens: ["energy"] },
  floors: { tab: null, route: "home", screens: [] },
  settings: { tab: "more", route: "more", screens: ["more"] },
};
const TAB_TO_VIEW = Object.fromEntries(Object.entries(VIEW_MAP).filter(([, v]) => v.tab).map(([k, v]) => [v.tab, k]));
/** What a kiosk display may open: everything a household member uses, none of the management screens. */
export const KIOSK_SCREENS = ["home", "rooms", "room", "systems", "system", "security", "scenes", "secretary", "cameracenter", "energy", "search", "shopping", "prices"];

/** The answer to apply, or null (legacy layout): only a resolved, applied, well-formed published dashboard. */
export function active(rt) {
  const c = rt?.applied && rt.content;
  if (!c || !Array.isArray(c.views) || !c.views.some((v) => v.visible) || !c.views.some((v) => v.visible && v.id === c.default_view)) return null;
  return rt;
}

/** Is this display locked into kiosk mode right now?  A technician who left kiosk (password) or an exempt administrator is not. */
export const kioskLocked = (rt, exited = false) => !!(active(rt) && rt.kiosk_mode && !rt.kiosk_exempt && !exited);

/** The home configuration with the dashboard's colour scheme and navigation option laid over it (the original is not changed). */
export function overlayCfg(cfg, rt) {
  const r = active(rt);
  if (!cfg || !r) return cfg;
  const c = r.content, th = c.theme || {};
  return {
    ...cfg,
    template: th.template || cfg.template,
    theme: { ...cfg.theme, mode: th.mode || cfg.theme.mode, accent: th.accent === undefined ? cfg.theme.accent : th.accent, layout: th.layout || cfg.theme.layout },
    tablet: { ...cfg.tablet, hide_nav: !!(c.kiosk && c.kiosk.hide_nav) },
  };
}

/** Section buttons after the dashboard: mapped buttons follow the dashboard's view order, names and icons; hidden ones disappear.
 *  Buttons without a view (scenarios, secretary) stay where they were.  An administrator always keeps "more" (the way to the settings). */
export function tabsFor(tabs, rt, { isAdmin = false, locked = false } = {}) {
  const r = active(rt);
  if (!r) return tabs;
  const views = r.content.views, byType = Object.fromEntries(views.map((v) => [v.type, v]));
  const mapped = tabs.filter((t) => TAB_TO_VIEW[t[0]]);
  const order = [...mapped].sort((a, b) => byType[TAB_TO_VIEW[a[0]]].order - byType[TAB_TO_VIEW[b[0]]].order);
  let k = 0;
  const arranged = tabs.map((t) => (TAB_TO_VIEW[t[0]] ? order[k++] : t));
  return arranged.filter((t) => {
    const v = byType[TAB_TO_VIEW[t[0]]];
    if (!TAB_TO_VIEW[t[0]]) return true;
    if (t[0] === "more") return !locked && (isAdmin || v.visible);
    return v.visible;
  }).map((t) => {
    const v = byType[TAB_TO_VIEW[t[0]]];
    return v ? [t[0], t[1], v.icon || t[2], t[3], v.title || ""] : t;
  });
}

/** The screen the dashboard wants first (never a hidden or blocked one). */
export function startScreen(rt, ctx) {
  const r = active(rt);
  if (!r) return null;
  const v = r.content.views.find((x) => x.id === r.content.default_view);
  const name = VIEW_MAP[v.type]?.route || "home";
  return isBlocked(rt, name, ctx) ? "home" : name;
}

/** May this screen be opened under the dashboard (and the kiosk lock)?  Hidden views block their screens; the home screen is the
 *  safe landing place and is never blocked, so nobody ends on an empty page. */
export function isBlocked(rt, screen, { isAdmin = false, locked = false } = {}) {
  const r = active(rt);
  if (!r || screen === "home") return false;
  if (locked && !KIOSK_SCREENS.includes(screen)) return true;
  for (const v of r.content.views) {
    if (v.visible) continue;
    const m = VIEW_MAP[v.type];
    if (!m?.screens.includes(screen)) continue;
    if (v.type === "settings" && isAdmin) continue;  // an administrator must always reach the settings
    return true;
  }
  return false;
}
