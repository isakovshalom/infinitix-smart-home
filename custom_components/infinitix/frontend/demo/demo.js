// DEMO MODE: a fake `hass` object so the panel can be opened in a plain browser.
// Everything here is simulated and clearly marked in the UI (orange banner).
// It does NOT talk to INFINITIX; real behaviour is verified separately.
import "../infinitix-panel.js";

const fx = await (await fetch(new URL("./fixture.json", import.meta.url))).json();
const clone = (o) => JSON.parse(JSON.stringify(o));

// fictional household organiser data, dated relative to today so the demo always looks alive
const CHATS = {
  core: { members: ["m1", "m2", "m3"], link: "", posts: [{ id: "p1", author: "u-x", name: "יוסי", text: "מי אוסף את נועה היום?", at: new Date(Date.now() - 3600e3).toISOString() }, { id: "p2", author: "u-me", name: "דנה", text: "אני אוספת אחרי העבודה", at: new Date(Date.now() - 3000e3).toISOString() }] },
  extended: { members: [], link: "", posts: [] },
};
const SEC = (() => {
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const base = { audience: [], assignee: "", place: "", note: "", end: "", time: "", completions: [], status: "open", repeat: "none", lead: 0, scope: "family", owner: "u-me", created: new Date().toISOString() };
  return {
    members: [{ id: "m1", name: "דנה", role: "adult", user_id: "u-me" }, { id: "m2", name: "יוסי", role: "adult", user_id: "" }, { id: "m3", name: "נועה", role: "child", user_id: "" }],
    items: [
      { ...base, id: "s1", kind: "doctor", title: "תור לרופאת ילדים", date: day(0), time: "16:30", end: "17:00", place: "קופת חולים", lead: 60 },
      { ...base, id: "s2", kind: "pickup", title: "איסוף נועה מהחוג", date: day(0), time: "18:00", repeat: "weekly", assignee: "m2" },
      { ...base, id: "s3", kind: "task", title: "להזמין שרברב לדוד", date: day(-1) },
      { ...base, id: "s4", kind: "birthday", title: "יום הולדת לסבתא", date: day(3), repeat: "yearly", lead: 1440 },
      { ...base, id: "s5", kind: "maintenance", title: "טיפול שנתי למזגן", date: day(20), repeat: "yearly" },
      { ...base, id: "s6", kind: "contact", title: "חשמלאי – אבי", note: "050-0000000" },
      { ...base, id: "s7", kind: "task", title: "לחדש דרכון ליוסי", scope: "selected", audience: ["m1", "m2"] },
      { ...base, id: "s8", kind: "notice", title: "ארוחת שישי אצל סבתא בשבע" },
    ],
  };
})();
let states = clone(fx.states);
states["todo.qnyvt_lshbt"] = { entity_id: "todo.qnyvt_lshbt", state: "0", attributes: { friendly_name: "קניות לשבת" } };
const params = new URLSearchParams(location.search);
let stored = {
  home: { name: "", language: "he", screen: "tablet" }, mode: "auto",
  theme: { mode: "auto", accent: null, layout: "grid" },
  wizard: { completed: false, step: 0, draft: {} },
  rooms: [], entities: {}, room_temp_sensor: {}, weather_entity: null, tablet: { hide_nav: false }, seen_entities: [],
};
if (params.get("done") !== "0") { // the wizard is skipped by default; add ?done=0 to start it
  stored = { ...stored, ...clone(fx.proposal), wizard: { completed: true, step: 0, draft: {} } };
  stored.home.name = "הבית של דנה";
  for (const id of ["light.living_main", "cover.living_blind", "climate.living_ac", "lock.front_door"]) if (stored.entities[id]) stored.entities[id].favorite = true;
}
const IS_ADMIN = location.hash !== "#member";
// #tech = the administrator has set a technician password (demo password: tech1234) and starts locked
const TECH = { has: location.hash === "#tech", unlocked: location.hash !== "#tech", pw: "tech1234" };
const PERMS = { defaults: { scan: true, finance: false, voice: true }, users: { u2: {} } };   // demo user table for the permissions panel
const VOICE = { enabled: true, name: "רוני", activation: "button", wake_phrase: "", wake_model: { entity_id: null, wake_word_id: null }, language: "he",
  conversation: { agent_id: null, secondary_agent_id: null, native_fallback: true, timeout: 20 }, pipeline_id: null, stt_entity: null, tts_entity: null, tts_voice: null, tts_enabled: true,
  satellites: [], test_entity: "light.living", confirm: { light: "now", switch: "now", climate: "now", media_player: "now", lock: "confirm", alarm_control_panel: "confirm", cover: "confirm", scene: "now", todo: "now" } };
const VPUB = () => ({ enabled: VOICE.enabled, name: VOICE.name, activation: VOICE.activation, language: VOICE.language, tts_enabled: VOICE.tts_enabled, pipeline_id: VOICE.pipeline_id, has_wake: false, tts_voice: null, allowed: true });
const CAR = { enabled: true, demo: true, vehicles: [], found: [{ device_id: "d1", make: "chery", via: "Chery Connect", name: "Chery Tiggo 8 PHEV", model: "TIGGO 8", keys: 21 }], alerts: ["charge_done", "low_battery", "low_fuel", "tire", "v12", "docs", "unlocked"],
  colors: ["white", "black", "gray", "silver", "blue", "red", "green", "other"], keys: { odometer: "km", fuel: "pct", locked: "locked" }, domains: { km: ["sensor"], pct: ["sensor"], locked: ["lock", "binary_sensor"] },
  makes: { chery: { name: "Chery", types: ["petrol", "phev", "ev"], models: ["Tiggo 8 PHEV", "Tiggo 7"] }, tesla: { name: "Tesla", types: ["ev"], models: ["Model 3", "Model Y"] }, byd: { name: "BYD", types: ["ev", "phev"], models: ["Atto 3", "Seal"] } },
  platforms: { chery_connect: { make: "chery", name: "Chery Connect", url: "https://github.com/ziv-daniel/hass-chery-connect-il", installed: true }, tesla_fleet: { make: "tesla", name: "Tesla Fleet", url: "https://www.home-assistant.io/integrations/tesla_fleet/", installed: false }, byd_vehicle: { make: "byd", name: "BYD Vehicle", url: "https://github.com/jkaberg/hass-byd-vehicle", installed: false } } };
const VEXP = {}; const VDIAG = []; const VCLAIM = new Set();
const FIN = () => IS_ADMIN || window.__fin === true;
const techErr = (code, message = "") => Object.assign(new Error(message || code), { code }); // #member shows what a household member sees
addEventListener("hashchange", () => location.reload());
const CATS = ["alarm", "camera", "smoke", "leak", "door", "shopping"];
const RULE = () => ({ mode: "always", from: "22:00", to: "07:00", days: [0, 1, 2, 3, 4, 5, 6], cooldown: 0 });
const people = {
  me: { user_id: "u-me", name: "דנה כהן", phones: [{ service: "notify.mobile_app_pixel_dana", name: "Pixel של דנה" }], categories: { alarm: true, camera: true, smoke: true, leak: true, door: false, shopping: true }, rules: { camera: { ...RULE(), mode: "schedule", from: "23:00", to: "06:00", cooldown: 15 } } },
  yossi: { user_id: "u-yossi", name: "יוסי כהן", phones: [{ service: "notify.mobile_app_iphone_yossi", name: "iPhone של יוסי" }], categories: { alarm: true, camera: false, smoke: true, leak: true, door: false, shopping: true } },
  noa: { user_id: "u-noa", name: "נועה כהן", phones: [], categories: { alarm: false, camera: false, smoke: false, leak: false, door: false, shopping: true } },
};
let todo0 = [
  { uid: "1", summary: "חלב 3%", status: "needs_action" }, { uid: "2", summary: "לחם אחיד", status: "needs_action" },
  { uid: "3", summary: "עגבניות", status: "needs_action" }, { uid: "4", summary: "אורז", status: "completed" },
];
const todos = { "todo.shopping_list": todo0, "todo.qnyvt_lshbt": [] };
const tdo = (eid) => (todos[eid || "todo.shopping_list"] ||= []);
let LISTS = { connected: ["todo.shopping_list", "todo.qnyvt_lshbt"], default: "todo.shopping_list", names: { "todo.shopping_list": "Shopping list", "todo.qnyvt_lshbt": "קניות לשבת" } };
const listsView = () => ({ managed: true, lists: LISTS.connected.map((e) => ({ registry_id: "rid-" + e, entity_id: e, name: LISTS.names[e], available: true, resolved: true, moved: false })), default: "rid-" + LISTS.default, default_entity: LISTS.default, issue: null,
  available: Object.keys(LISTS.names).map((e) => ({ entity_id: e, registry_id: "rid-" + e, name: LISTS.names[e], platform: "local_todo", connected: LISTS.connected.includes(e), available: true })) });
let prices = {
  "חלב 3%": { name: "חלב 3%", price: 6.9, at: "2026-12-04T10:00:00Z", store: "שופרסל", history: [{ at: "2026-11-20T10:00:00Z", price: 6.5, store: "שופרסל" }, { at: "2026-12-04T10:00:00Z", price: 6.9, store: "שופרסל" }] },
  "עגבניות": { name: "עגבניות", price: 9.9, at: "2026-12-04T10:00:00Z", store: "שופרסל", history: [{ at: "2026-12-04T10:00:00Z", price: 9.9, store: "שופרסל" }] },
  "לחם אחיד": { name: "לחם אחיד", price: 7.5, at: "2026-11-20T10:00:00Z", store: "רמי לוי", history: [{ at: "2026-11-20T10:00:00Z", price: 7.5, store: "רמי לוי" }] },
  "אורז": { name: "אורז", price: 12.9, at: "2026-11-20T10:00:00Z", store: "רמי לוי", history: [{ at: "2026-11-01T10:00:00Z", price: 13.9, store: "רמי לוי" }, { at: "2026-11-20T10:00:00Z", price: 12.9, store: "רמי לוי" }] },
};
let purchases = [
  { id: "p5", at: "2026-11-07T10:00:00Z", store: "שופרסל", who: "דנה כהן", total: 24.9, items: [{ name: "ביצים L", price: 24.9 }] },
  { id: "p4", at: "2026-10-24T10:00:00Z", store: "שופרסל", who: "דנה כהן", total: 23.9, items: [{ name: "ביצים L", price: 23.9 }] },
  { id: "p3", at: "2026-10-10T10:00:00Z", store: "רמי לוי", who: "דנה כהן", total: 22.9, items: [{ name: "ביצים L", price: 22.9 }] },
  { id: "p2", at: "2026-12-04T10:00:00Z", store: "שופרסל", who: "דנה כהן", total: 16.8, items: [{ name: "חלב 3%", price: 6.9 }, { name: "עגבניות", price: 9.9 }] },
  { id: "p1", at: "2026-11-20T10:00:00Z", store: "רמי לוי", who: "דנה כהן", total: 20.4, items: [{ name: "לחם אחיד", price: 7.5 }, { name: "אורז", price: 12.9 }] },
];
for (const p of Object.values(people)) { const own = p.rules || {}; p.rules = {}; for (const c of CATS) p.rules[c] = { ...RULE(), ...(own[c] || {}) }; }
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const panel = document.createElement("infinitix-panel");
document.body.append(panel);

function setState(eid, patch) {
  const cur = states[eid];
  states = { ...states, [eid]: { ...cur, ...patch, attributes: { ...cur.attributes, ...(patch.attributes || {}) } } };
  push();
}
function push() { panel.hass = makeHass(); }

const SERVICES = {
  async "turn_on"(d, eid) {
    const a = {};
    if (d.brightness_pct != null) a.brightness = Math.round((d.brightness_pct / 100) * 255);
    if (d.color_temp_kelvin != null) a.color_temp_kelvin = d.color_temp_kelvin;
    if (d.hs_color) a.hs_color = d.hs_color;
    setState(eid, { state: eid.startsWith("scene.") ? "2026-01-01T00:00:00" : "on", attributes: a });
  },
  async "turn_off"(d, eid) { setState(eid, { state: "off" }); },
  async set_cover_position(d, eid) { setState(eid, { state: d.position ? "open" : "closed", attributes: { current_position: d.position } }); },
  async open_cover(d, eid) { setState(eid, { state: "open", attributes: { current_position: 100 } }); },
  async close_cover(d, eid) { setState(eid, { state: "closed", attributes: { current_position: 0 } }); },
  async stop_cover() {},
  async set_temperature(d, eid) { setState(eid, { attributes: { temperature: d.temperature } }); },
  async set_hvac_mode(d, eid) { setState(eid, { state: d.hvac_mode }); },
  async set_fan_mode(d, eid) { setState(eid, { attributes: { fan_mode: d.fan_mode } }); },
  async set_percentage(d, eid) { setState(eid, { attributes: { percentage: d.percentage } }); },
  async oscillate(d, eid) { setState(eid, { attributes: { oscillating: d.oscillating } }); },
  async lock(d, eid) { setState(eid, { state: "locked" }); },
  async unlock(d, eid) { setState(eid, { state: "unlocked" }); },
  async alarm_arm_home(d, eid) { setState(eid, { state: "armed_home" }); },
  async alarm_arm_away(d, eid) { setState(eid, { state: "armed_away" }); },
  async alarm_disarm(d, eid) {
    if (d.code !== "1234") throw new Error("Invalid code (demo code is 1234)");
    setState(eid, { state: "disarmed" });
  },
  async volume_set(d, eid) { setState(eid, { attributes: { volume_level: d.volume_level } }); },
  async add_item(d, eid) { const todo = tdo(eid); for (const line of String(d.item).split("\n")) if (line.trim()) todo.push({ uid: String(Date.now() + Math.random()), summary: line.trim(), status: "needs_action" }); },
  async remove_item(d, eid) { const k = [].concat(d.item); todos[eid || "todo.shopping_list"] = tdo(eid).filter((i) => !k.includes(i.uid) && !k.includes(i.summary)); },
  async update_item(d, eid) { const it = tdo(eid).find((i) => i.uid === d.item || i.summary === d.item); if (it && d.status) it.status = d.status; },
  async media_play_pause(d, eid) { setState(eid, { state: states[eid].state === "playing" ? "paused" : "playing" }); },
};

function makeHass() {
  return {
    __demo: true, fetchWithAuth: async (url) => ({ ok: true, status: 200, json: async () => (String(url).includes("/api/infinitix/receipt/scan") ? { image_type: "printed_list", store: "", date: "", total: null, items: [{ name: "חלב", quantity: 2, unit: "בקבוק", price: null, confidence: 0.95 }, { name: "ביצים", quantity: 1, unit: "", price: null, confidence: 0.7 }, { name: "xq7z לא קריא", quantity: null, unit: "", price: null, confidence: 0.3 }] } : {}) }), states, language: "he", user: { name: "דנה כהן", is_admin: IS_ADMIN },
    config: { unit_system: { temperature: "°C" } }, themes: { darkMode: matchMedia("(prefers-color-scheme: dark)").matches },
    hassUrl: (p) => p,
    async callService(domain, service, data, target) {
      await delay(150);
      const eid = data.entity_id || target?.entity_id;
      if (domain === "todo") { await SERVICES[service]?.(data, eid); return; }
      if (eid === "light.hallway_unavailable") throw new Error("Entity unavailable");
      const fn = SERVICES[service];
      if (!fn) throw new Error(`demo: service ${domain}.${service} not simulated`);
      await fn(data, eid);
    },
    async callWS(msg) {
      await delay(60);
      switch (msg.type) {
        case "infinitix/get_config": { const mgr = IS_ADMIN && (!TECH.has || TECH.unlocked); const cfgOut = clone(stored); if (!FIN()) { delete cfgOut.prices; delete cfgOut.purchases; cfgOut.shopping = { ...(cfgOut.shopping || {}), budget: null }; }
          return { config: cfgOut, is_admin: mgr, perms: { scan: true, finance: FIN(), voice: true, design: true, layout: true, rooms: true, scenes: true, car: true, car_location: true, cameras: true, recordings: true, camera_download: true }, car: CAR.enabled, tech: { admin: IS_ADMIN, has_password: TECH.has, unlocked: mgr }, options: {} }; }
        case "logbook/get_events": { // demo only: invented history for the first few entities
          const ids = (msg.entity_ids || []).slice(0, 9), now = Date.now() / 1000, sts = ["on", "off", "on", "off", "on", "off", "on", "off", "on"];
          return ids.map((eid, i) => ({ when: now - (i + 1) * 1450 - (i > 6 ? 86400 : 0), entity_id: eid, state: eid.startsWith("lock.") ? "locked" : eid.startsWith("cover.") ? "open" : eid.startsWith("climate.") ? "cool" : eid.startsWith("media_player.") ? "playing" : sts[i] }));
        }
        case "infinitix/technician/login": if (msg.password !== TECH.pw) throw techErr("wrong_password"); TECH.unlocked = true; return { unlocked: true };
        case "infinitix/technician/lock": TECH.unlocked = false; return {};
        case "infinitix/technician/set":
          if (TECH.has && msg.current_password !== TECH.pw) throw techErr("wrong_password");
          if (msg.password == null) { TECH.has = false; return { has_password: false }; }
          if (msg.password.length < 6) throw techErr("too_short", "6");
          TECH.has = true; TECH.pw = msg.password; TECH.unlocked = true; return { has_password: true };
        case "infinitix/get_inventory": return clone(fx.inventory);
        case "infinitix/scan": return { inventory: clone(fx.inventory), proposal: clone(fx.proposal), new_entities: stored.wizard.completed ? ["switch.garden_pump"] : [], missing_entities: [] };
        case "infinitix/save_wizard": stored.wizard = { ...stored.wizard, step: msg.step, draft: msg.draft }; return {};
        case "infinitix/save_config": stored = clone(msg.config); return { config: clone(stored) };
        case "infinitix/dismiss_new": return {};
        case "infinitix/user_notify/get": return { me: clone(people.me), users: IS_ADMIN ? [clone(people.yossi), clone(people.noa)] : [], categories: CATS };
        case "infinitix/user_notify/set": {
          const row = msg.user_id ? Object.values(people).find((p) => p.user_id === msg.user_id) : people.me;
          if (!row) throw new Error("unknown user");
          if (msg.user_id && !IS_ADMIN) throw new Error("only an administrator can change another person's notifications");
          Object.assign(row.categories, msg.categories || {}); for (const [c, r] of Object.entries(msg.rules || {})) row.rules[c] = { ...RULE(), ...r }; return { categories: clone(row.categories), rules: clone(row.rules) };
        }
        case "infinitix/user_notify/test": {
          const row = msg.user_id ? Object.values(people).find((p) => p.user_id === msg.user_id) : people.me;
          if (!row.phones.length) throw Object.assign(new Error("no phone with the INFINITIX app is registered for this user"), { code: "no_phone" });
          return { results: Object.fromEntries(row.phones.map((p) => [p.service, "ok"])) };
        }
        case "todo/item/list": return { items: clone(tdo(msg.entity_id)) };
        case "infinitix/lists/get": return listsView();
        case "infinitix/lists/create": { const slug = "todo.new_" + Object.keys(LISTS.names).length; LISTS.names[slug] = msg.name; states[slug] = { entity_id: slug, state: "0", attributes: { friendly_name: msg.name } }; if (msg.connect) LISTS.connected.push(slug); return { ...listsView(), result: { entity_id: slug, registry_id: "rid-" + slug, name: msg.name } }; }
        case "infinitix/lists/connect": if (!LISTS.connected.includes(msg.entity_id)) LISTS.connected.push(msg.entity_id); if (msg.make_default) LISTS.default = msg.entity_id; return listsView();
        case "infinitix/lists/set_default": LISTS.default = msg.key.replace("rid-", ""); return listsView();
        case "infinitix/lists/disconnect": LISTS.connected = LISTS.connected.filter((e) => "rid-" + e !== msg.key); if ("rid-" + LISTS.default === msg.key) LISTS.default = LISTS.connected[0]; return listsView();
        case "infinitix/lists/rename": LISTS.names[msg.entity_id] = msg.name; if (states[msg.entity_id]) states[msg.entity_id].attributes.friendly_name = msg.name; return listsView();
        case "infinitix/purchases/list": return { purchases: FIN() ? clone(purchases) : [], hidden: !FIN() };
        case "infinitix/purchases/delete": purchases = purchases.filter((p) => p.id !== msg.purchase_id); return {};
        case "infinitix/prices/set_many": {
          const items = msg.items.filter((i) => i.name && i.price > 0), at = new Date().toISOString();
          for (const i of items) prices[i.name.toLowerCase()] = { name: i.name, price: i.price, at, store: msg.store, history: [{ at, price: i.price, store: msg.store }] };
          const purchase = { id: String(Date.now()), at, store: msg.store, who: "דנה כהן", total: items.reduce((a, i) => a + i.price, 0), items };
          purchases.unshift(purchase); return { prices: clone(prices), purchase };
        }
        case "infinitix/prices/list": return { prices: FIN() ? clone(prices) : {}, hidden: !FIN() };
        case "infinitix/prices/set": if (msg.price == null) delete prices[msg.name]; else prices[msg.name] = { price: msg.price, store: "" }; return { prices: clone(prices) };
        case "infinitix/receipt/status": return { available: true, has_ai: true, has_media_dir: true, ai_entities: IS_ADMIN ? [{ entity_id: "ai_task.demo", name: "Demo AI" }] : [] };
        case "infinitix/floors": return { floors: [{ id: "f1", name: "קומה 1", level: 1, icon: null }, { id: "f0", name: "קומת קרקע", level: 0, icon: null }], areas: Object.fromEntries((fx.inventory.areas || []).map((a, i) => [a.id, i % 2 ? "f1" : "f0"])) };
        case "infinitix/secretary/list": return { items: clone(SEC.items), members: clone(SEC.members), me: "u-me", admin: IS_ADMIN };
        case "infinitix/secretary/save": { const it = { created: new Date().toISOString(), completions: [], status: "open", repeat: "none", lead: 0, audience: [], assignee: "", place: "", note: "", end: "", time: "", date: "", ...msg.item, owner: "u-me", id: msg.item.id || "d" + Math.random().toString(36).slice(2, 8) }; if (!String(it.title || "").trim()) throw { code: "invalid_format", message: "title is required" }; const i = SEC.items.findIndex((x) => x.id === it.id); if (i >= 0) SEC.items[i] = it; else SEC.items.push(it); return { item: clone(it) }; }
        case "infinitix/secretary/delete": SEC.items = SEC.items.filter((x) => x.id !== msg.item_id); return { deleted: true };
        case "infinitix/secretary/done": { const it = SEC.items.find((x) => x.id === msg.item_id); if (!it) throw { code: "not_found", message: "no such item" }; if (it.repeat === "none") it.status = msg.value ? "done" : "open"; else { const d = new Set(it.completions); if (msg.value) d.add(msg.day); else d.delete(msg.day); it.completions = [...d].sort(); } return { item: clone(it) }; }
        case "infinitix/secretary/member_save": { const m = { id: msg.member.id || "m" + Math.random().toString(36).slice(2, 6), name: msg.member.name, role: msg.member.role || "adult", user_id: msg.member.user_id || "" }; const i = SEC.members.findIndex((x) => x.id === m.id); if (i >= 0) SEC.members[i] = m; else SEC.members.push(m); return { member: clone(m) }; }
        case "infinitix/chat/list": return { chats: Object.fromEntries(Object.entries(CHATS).map(([k, c]) => { const joined = c.members.includes("m1"); return [k, { members: [...c.members], joined, link: joined ? c.link : "", posts: joined ? clone(c.posts) : [] }]; })) };
        case "infinitix/chat/post": CHATS[msg.chat].posts.push({ id: "p" + Math.random().toString(36).slice(2, 7), author: "u-me", name: "דנה", text: msg.text, at: new Date().toISOString() }); return { post: {} };
        case "infinitix/chat/delete_post": CHATS[msg.chat].posts = CHATS[msg.chat].posts.filter((p) => p.id !== msg.post_id); return { deleted: true };
        case "infinitix/chat/config": if (msg.link && !/^https:\/\/chat\.whatsapp\.com\/[\w-]{12,80}\/?$/.test(msg.link)) throw { code: "invalid_format", message: "not a WhatsApp group invite link" }; CHATS[msg.chat].members = msg.members; CHATS[msg.chat].link = msg.link; return { ok: true };
        case "infinitix/secretary/import": { let n = 0; for (const it of msg.items) { if (!it.title) continue; SEC.items.push({ audience: [], assignee: "", completions: [], status: "open", lead: 0, end: "", ...it, id: "i" + Math.random().toString(36).slice(2, 8), scope: msg.scope, owner: "u-me", created: new Date().toISOString() }); n++; } return { added: n, skipped: msg.items.length - n }; }
        case "infinitix/secretary/assign": { const it = SEC.items.find((x) => x.id === msg.item_id); if (!it) throw { code: "not_found", message: "no such item" }; it.assignee = msg.assignee; return { item: clone(it) }; }
        case "infinitix/secretary/member_delete": SEC.members = SEC.members.filter((x) => x.id !== msg.item_id); return { deleted: true };
        case "infinitix/audit/list": { // fictional entries, newest last in this table
          const T = (m) => new Date(Date.now() - m * 60000).toISOString();
          const all = [
            { cat: "access", action: "login_new_device", user: "דנה כהן", detail: "iPhone של דנה", m: 600 }, { cat: "users", action: "user_created", user: "נועה", detail: "", m: 420 },
            { cat: "users", action: "user_admin_changed", user: "נועה", detail: "False -> True", m: 419 }, { cat: "technician", action: "login_failed", user: "אבי הטכנאי", detail: "", ok: false, m: 200 },
            { cat: "technician", action: "login", user: "אבי הטכנאי", detail: "", m: 198 }, { cat: "config", action: "permissions/set", user: "אבי הטכנאי", detail: "", n: 3, m: 190 },
            { cat: "security", action: "alarm_control_panel.alarm_disarm", user: "דנה כהן", detail: "alarm_control_panel.home", m: 60 }, { cat: "security", action: "lock.unlock", user: "יוסי", detail: "lock.front_door", m: 30 },
            { cat: "denied", action: "permissions/set", user: "נועה", detail: "", ok: false, m: 12 }, { cat: "access", action: "panel_open", user: "דנה כהן", detail: "admin", m: 2 },
          ].map((e, i) => ({ id: i + 1, ts: T(e.m), ok: true, user_id: "u" + i, ...e }));
          const rows = all.filter((e) => (!msg.cat || e.cat === msg.cat) && (!msg.before || e.id < msg.before));
          return { entries: rows.slice(-(msg.limit || 100)).reverse(), more: false, total: all.length, max: 2000 };
        }
        case "infinitix/permissions/get": return IS_ADMIN ? { mine: { scan: true, finance: true, voice: true }, keys: ["scan", "finance", "voice"], defaults: PERMS.defaults, users: [
          { id: "u1", name: "דנה כהן", is_admin: true, active: true, overrides: {}, effective: { scan: true, finance: true, voice: true } },
          ...[["u2", "יוסי כהן"], ["u3", "נועה כהן"]].map(([id, name]) => ({ id, name, is_admin: false, active: true, overrides: PERMS.users[id] || {}, effective: { ...PERMS.defaults, ...(PERMS.users[id] || {}) } }))] } : { mine: { scan: true, finance: false, voice: true }, keys: ["scan", "finance", "voice"] };
        case "infinitix/permissions/set": { if (msg.defaults) Object.assign(PERMS.defaults, msg.defaults); if (msg.user_id) { if (msg.perms) PERMS.users[msg.user_id] = msg.perms; else delete PERMS.users[msg.user_id]; } return { defaults: PERMS.defaults, users: PERMS.users }; }
        case "infinitix/car/get": return { enabled: CAR.enabled, demo: CAR.demo, vehicles: [], price: { kwh: 0.64, currency: "₪" } };
        case "infinitix/car/admin": return clone(CAR);
        case "infinitix/car/set": { for (const k of ["enabled", "demo"]) if (k in msg) CAR[k] = msg[k]; if (msg.forget) CAR.vehicles = CAR.vehicles.filter((c) => c.id !== msg.forget); return clone(CAR); }
        case "infinitix/car/preview": return { values: { odometer: { v: 12458, u: "km", q: "ok", src: "Chery Connect" }, fuel: { v: 65, u: "%", q: "ok", src: "Chery Connect" }, locked: { q: "unsupported" } }, auto: { odometer: "sensor.a", fuel: "sensor.b" } };
        case "infinitix/car/save": { const c = { ...msg.car, id: msg.car.id || "abcd1234", connections: [{ name: "Chery Connect", state: "ok" }], trips: 0 }; CAR.vehicles = [...CAR.vehicles.filter((x) => x.id !== c.id), c]; return clone(CAR); }
        case "infinitix/image/set_scene": { (stored.images ||= {})[msg.key] = { scene: msg.scene, ...Object.fromEntries(Object.entries(msg.params || {})), v: 1 }; return { key: msg.key }; }
        case "infinitix/image/params": { const e = (stored.images ||= {})[msg.key]; if (!e) throw new Error("no picture"); Object.assign(e, msg.params); return { key: msg.key }; }
        case "infinitix/prefs/get": return { prefs: stored.__prefs || { template: null, anim: "full", layout: { order: [], hidden: [], size: {}, names: {} }, rooms: [] } };
        case "infinitix/prefs/set": stored.__prefs = msg.prefs; return { prefs: msg.prefs };
        case "infinitix/image/clear": { delete (stored.images ||= {})[msg.key]; return { key: msg.key }; }
        case "infinitix/template/set": return { template: msg.template };
        case "infinitix/voice/get": return IS_ADMIN ? { ...VPUB(), config: clone(VOICE) } : VPUB();
        case "infinitix/voice/set": Object.assign(VOICE, clone(msg.config)); return { ...VPUB(), config: clone(VOICE) };
        case "infinitix/voice/discover": return { pipelines: [{ id: "p1", name: "INFINITIX", language: "he", conversation_engine: "conversation.home_assistant", stt_engine: null, tts_engine: null, tts_voice: null, wake_word_entity: null, wake_word_id: null }],
          agents: [{ entity_id: "conversation.home_assistant", name: "INFINITIX", provider: "assist", available: true }], stt: [], tts: [], wake_word: [], satellites: [],
          integrations: { openai: false, gemini: false }, setup_domain: { openai: "openai_conversation", gemini: "google_generative_ai_conversation" } };
        case "infinitix/voice/entities": return { entities: Object.entries(states).filter(([e]) => /^(light|switch|cover|lock|climate)\./.test(e)).map(([e, st]) => ({ entity_id: e, name: st.attributes?.friendly_name || e, domain: e.split(".")[0], area_id: null, area: null, available: st.state !== "unavailable", exposed: VEXP[e] ?? true, policy: null })), policy: clone(VOICE.confirm) };
        case "infinitix/voice/expose": Object.assign(VEXP, msg.changes); return { changed: Object.keys(msg.changes).length };
        case "infinitix/voice/command": {
          const tx = String(msg.text || ""); VDIAG.unshift({ at: Date.now() / 1000, stage: "command", ok: true, ms: 120, error: null });
          if (!msg.confirm_token && /תריס|shutter|cover/i.test(tx)) return { ok: true, needs_confirmation: true, confirm_token: "demo-token", entities: ["תריס חדר שינה"], reply: "" };
          return { ok: true, reply: `(דמו) קיבלתי: ${tx}`, conversation_id: "demo", agent_used: "conversation.home_assistant", fell_back: false, primary_errors: [], response_type: "action_done", ms: 120 };
        }
        case "infinitix/voice/claim": { if (VCLAIM.has(msg.key)) return { first: false }; VCLAIM.add(msg.key); return { first: true }; }
        case "infinitix/voice/diag": return { log: clone(VDIAG) };
        case "infinitix/voice/diag_report": VDIAG.unshift({ at: Date.now() / 1000, stage: msg.stage, ok: msg.ok, ms: msg.ms, error: msg.error }); return {};
        case "infinitix/voice/assign": return { assigned: 0 };
        case "infinitix/voice/test_entity": return { entity_id: VOICE.test_entity, found: true, exposed: VEXP[VOICE.test_entity] ?? true, available: true };
        case "assist_pipeline/pipeline/list": return { pipelines: [{ id: "p1", name: "INFINITIX" }], preferred_pipeline: "p1" };
        case "assist_pipeline/pipeline/create": return { id: "p2", ...msg };
        case "infinitix/receipt/scan": return msg.smart ? { image_type: "printed_list", store: "", date: "", total: null, items: [{ name: "חלב", quantity: 2, unit: "בקבוק", price: null, confidence: 0.95 }, { name: "ביצים", quantity: 1, unit: "", price: null, confidence: 0.7 }, { name: "xq7z לא קריא", quantity: null, unit: "", price: null, confidence: 0.3 }] } : { store: "", items: [] };
        case "infinitix/shopping/learn": { const cur = (window.__aliases ||= []); for (const a of msg.aliases) { const k = cur.findIndex((x) => x.alias === a.alias); k >= 0 ? (cur[k] = a) : cur.push(a); } return { aliases: cur }; }
        case "media_source/local_source/remove": return {};
        case "infinitix/shopping/notify_services": return { services: [] };
        default: throw Object.assign(new Error(`demo: ${msg.type} is not simulated (covered by backend tests)`), { code: "demo_unsupported" });
      }
    },
    connection: { subscribeMessage: async () => () => {} },
  };
}
push();
window.__demo = { panel, setState, getStored: () => clone(stored), states: () => states };
