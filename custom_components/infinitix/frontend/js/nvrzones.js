// INFINITIX CAMERA (technician): areas in the picture, such as the path to the door.  Frigate keeps them and decides who came in, by the feet.
// An area narrows only the alerts and the camera scenarios of whoever chose it; what is recorded stays as it is.
import { esc, clamp } from "./util.js";
import { inArea, crossed } from "./nvrlogic.js";
import { errorText } from "./nvr.js";

const Z = (app) => app._ns?.zones, COLORS = ["#00caec", "#ffb020", "#8ee04e", "#ff7ab8"], NAMES = ["nz_s_path", "nz_s_park", "nz_s_gate", "nz_s_yard"], CORNERS = 20;
const color = (i) => COLORS[i % COLORS.length], copy = (x) => JSON.parse(JSON.stringify(x));
const redraw = (app) => { if (app._view.name === "nvrsetup") app.render(); };
const row = (z) => z.data?.zones.find((x) => x.id === z.edit?.zone);
const changed = (z) => { const r = row(z); return !!z.edit && (!r || r.name !== z.edit.name || JSON.stringify(r.points) !== JSON.stringify(z.edit.points)); };
const ready = (z) => z.edit && z.edit.name.trim() && !crossed(z.edit.points);

function pick(z, id) { const r = z.data.zones.find((x) => x.id === id) || z.data.zones.find((x) => x.points); z.edit = r?.points ? { zone: r.id, name: r.name, points: copy(r.points) } : null; z.pt = -1; }
async function load(app, cam) {
  const z = Z(app); if (z.pic) URL.revokeObjectURL(z.pic); Object.assign(z, { cam, data: null, edit: null, err: "", pic: "", pt: -1 }); redraw(app);
  const still = () => Z(app) === z && z.cam === cam;
  app._hass.fetchWithAuth(`/api/infinitix/nvr/now/${cam}?big=1`).then(async (r) => { if (!r.ok) throw new Error(); const u = URL.createObjectURL(await r.blob()); if (!still()) return URL.revokeObjectURL(u); z.pic = u; return redraw(app); }).catch(() => { if (still()) { z.nopic = true; redraw(app); } });
  z.nopic = false;
  try { const r = await app.callWS({ type: "infinitix/nvr/zones", camera: cam }); if (!still()) return; z.data = r; pick(z); } catch (e) { if (!still()) return; z.err = errorText(app, e); }
  redraw(app);
}
export function openZones(app) { app._ns.zones = { walk: [0.5, 0.8] }; return load(app, app._ns.data.cameras[0].id); }

/** Areas, corners and the test person, over the picture.  Corners are buttons of a fixed size, so a finger finds them on every screen. */
function overHTML(t, z) {
  const rows = z.data?.zones || [], list = [...rows.map((r, i) => ({ c: color(i), p: r.id === z.edit?.zone ? z.edit.points : r.points, on: r.id === z.edit?.zone, id: r.id })), ...(z.edit && !z.edit.zone ? [{ c: color(rows.length), p: z.edit.points, on: true, id: "" }] : [])].filter((x) => x.p);
  const at = ([x, y]) => `left:${(x * 100).toFixed(2)}%;top:${(y * 100).toFixed(2)}%`, e = z.edit?.points || [], [wx, wy] = z.walk, tall = 12 + wy * 34;
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${list.map((x) => `<polygon data-zarea="${esc(x.id)}" points="${x.p.map(([a, b]) => `${a * 100},${b * 100}`).join(" ")}" fill="${x.c}" fill-opacity="${x.on ? 0.32 : 0.16}" stroke="${x.c}" stroke-width="${x.on ? 3 : 1.5}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`).join("")}</svg>
    <button type="button" class="nz-man" data-zwalk style="${at(z.walk)};height:${tall}%" aria-label="${esc(t("nz_man"))}" data-in="${list.some((x) => inArea(x.p, z.walk))}"><svg viewBox="0 0 40 100" aria-hidden="true"><circle cx="20" cy="11" r="9"/><path d="M8 24q12-7 24 0l2 34h-5l-2 42h-6l-1-36-1 36h-6l-2-42h-5z"/></svg><i></i></button>
    ${e.length < CORNERS ? e.map((p, i) => { const n = e[(i + 1) % e.length]; return `<button type="button" class="nz-mid" data-zmid="${i}" style="${at([(p[0] + n[0]) / 2, (p[1] + n[1]) / 2])}" aria-label="${esc(t("nz_add"))}">+</button>`; }).join("") : ""}
    ${e.map((p, i) => `<button type="button" class="nz-pt" data-zpt="${i}" aria-pressed="${i === z.pt}" style="${at(p)}" aria-label="${esc(t("nz_corner", { n: i + 1 }))}"></button>`).join("")}`;
}
function sayHTML(t, z) {
  const hit = [...(z.data?.zones || []).filter((r) => r.points && r.id !== z.edit?.zone && inArea(r.points, z.walk)).map((r) => r.name), ...(z.edit && inArea(z.edit.points, z.walk) ? [z.edit.name || t("nz_noname")] : [])];
  return hit.length ? `<b>${esc(t("nz_in", { n: hit.join(", ") }))}</b> ${esc(t("nz_in_d"))}` : `<b>${esc(t("nz_out"))}</b> ${esc(t("nz_out_d"))}`;
}
/** Follows the finger without drawing the page again. */
function paint(app) {
  const z = Z(app), root = app._app, { t } = app, over = root.querySelector("[data-zover]"); if (!over || !z) return;
  over.innerHTML = overHTML(t, z); root.querySelector("[data-zsay]").innerHTML = sayHTML(t, z);
  const x = root.querySelector("[data-zcross]"), del = root.querySelector('[data-act="ns-zpoint"]'), save = root.querySelector('[data-act="ns-zsave"]');
  if (x) x.hidden = !z.edit || !crossed(z.edit.points); if (del) del.disabled = z.pt < 0 || z.edit.points.length <= 3; if (save) save.disabled = !ready(z) || z.busy;
}

export function zonesHTML(app) {
  const { t } = app, z = Z(app), d = z.data, e = z.edit, r = row(z), cams = app._ns.data.cameras, i = e ? (r ? d.zones.indexOf(r) : d.zones.length) : 0;
  const head = `<div class="row" style="margin-block-end:12px"><button class="btn" data-act="ns-zback">${esc(t("cs_back"))}</button></div><h1>${esc(t("nz_title"))}</h1><p class="muted">${esc(t("nz_d"))}</p>
    <div class="row" role="group" aria-label="${esc(t("nz_cam"))}" style="margin-block:12px">${cams.map((c) => `<button class="chip" data-act="ns-zcam" data-cam="${esc(c.id)}" aria-pressed="${c.id === z.cam}">${esc(c.name)}</button>`).join("")}</div>`;
  if (!d) return `<div class="page nv nz">${head}<div class="panel"><p class="muted">${esc(z.err || t("nv_loading"))}</p>${z.err ? `<button class="btn" data-act="ns-zcam" data-cam="${esc(z.cam)}">${esc(t("ns_recheck"))}</button>` : ""}</div></div>`;
  const why = r?.needed ? t("nv_e_zone_needed") : r?.scenes.length ? t("nz_scene", { n: r.scenes.join(", ") }) : "";
  return `<div class="page nv nz">${head}<div class="nz-two"><div><div class="panel"><div class="nz-box" data-zbox>${z.pic ? `<img src="${z.pic}" alt="" draggable="false">` : `<p class="nz-wait">${esc(t(z.nopic ? "nz_nopic" : "nv_loading"))}</p>`}<div data-zover>${overHTML(t, z)}</div></div>
      <p class="muted small">${esc(t(e ? "nz_how" : "nz_none"))}</p><p class="nv-red" data-zcross role="alert" ${e && crossed(e.points) ? "" : "hidden"}>${esc(t("nz_cross"))}</p>
      <div class="row"><button class="btn ${d.zones.length || e ? "" : "primary"}" data-act="ns-znew" ${d.zones.length >= d.most || e && !e.zone ? "disabled" : ""}>${esc(t("nz_new"))}</button>${e ? `<button class="btn" data-act="ns-zpoint" ${z.pt < 0 || e.points.length <= 3 ? "disabled" : ""}>${esc(t("nz_point"))}</button>` : ""}</div></div>
    <div class="panel"><h2>${esc(t("nz_try"))}</h2><p class="muted">${esc(t("nz_try_d"))}</p><p data-zsay role="status">${sayHTML(t, z)}</p></div></div>
    <div><div class="panel"><h2>${esc(t("nz_list"))}</h2>${d.zones.length || e ? `<div class="nz-list">${d.zones.map((x, k) => `<button data-act="ns-zpick" data-zone="${esc(x.id)}" aria-pressed="${x.id === e?.zone}" ${x.points ? "" : "disabled"}><i style="background:${color(k)}"></i><span>${esc(x.id === e?.zone ? e.name : x.name)}${x.points ? "" : `<small>${esc(t("nz_odd"))}</small>`}${x.on ? "" : `<small>${esc(t("nz_offthere"))}</small>`}</span></button>`).join("")}${e && !e.zone ? `<button aria-pressed="true" disabled><i style="background:${color(i)}"></i><span>${esc(e.name || t("nz_noname"))}<small>${esc(t("nz_unsaved"))}</small></span></button>` : ""}</div>` : `<p class="muted">${esc(t("nz_empty"))}</p>`}</div>
    ${e ? `<div class="panel"><label class="field"><span class="label">${esc(t("nz_name"))}</span><input class="input" id="nz-name" data-act="ns-zname" maxlength="40" value="${esc(e.name)}"></label><div class="row">${NAMES.map((k) => t(k)).filter((n) => n !== e.name && !d.zones.some((x) => x.name === n)).map((n) => `<button class="chip" data-act="ns-zsay" data-v="${esc(n)}">${esc(n)}</button>`).join("")}</div>
      <div class="row"><button class="btn primary" data-act="ns-zsave" ${!ready(z) || z.busy ? "disabled" : ""}>${esc(t("save"))}</button><button class="btn" data-act="ns-zdel" ${z.busy || why ? "disabled" : ""}>${esc(t(e.zone ? "nz_del" : "cancel"))}</button></div>${why ? `<p class="muted small">${esc(why)}</p>` : ""}</div>` : ""}
    <div class="panel"><h2>${esc(t("nz_what"))}</h2><p>${esc(t("nz_what_d"))}</p></div></div></div></div>`;
}

export async function zonesAct(app, act, el) {
  const z = Z(app), { t } = app; if (act === "ns-zopen") return openZones(app); if (!z) return undefined;
  const leave = async () => !changed(z) || (await app._confirm(t("nz_leave_q"))).ok;
  const send = async (what, done) => {
    z.busy = true; redraw(app);
    try { const was = new Set(z.data.zones.map((x) => x.id)); z.data = await app.callWS({ type: "infinitix/nvr/zones", camera: z.cam, ...what }); pick(z, what.save ? what.save.zone || z.data.zones.find((x) => !was.has(x.id))?.id : ""); app.toast(t(done)); }
    catch (e) { app.toast(e?.code === "invalid" ? t("nz_bad") : errorText(app, e), true); }
    z.busy = false; redraw(app);
  };
  switch (act) {
    case "ns-zback": if (await leave()) { if (z.pic) URL.revokeObjectURL(z.pic); app._ns.zones = null; redraw(app); } return undefined;
    case "ns-zcam": return (await leave()) ? load(app, el.dataset.cam) : undefined;
    case "ns-zpick": if (el.dataset.zone !== z.edit?.zone && await leave()) { pick(z, el.dataset.zone); redraw(app); } return undefined;
    case "ns-znew": if (!(await leave())) return undefined; z.edit = { name: "", points: [[0.36, 0.55], [0.64, 0.55], [0.72, 0.9], [0.28, 0.9]] }; z.pt = -1; return redraw(app);
    case "ns-zpoint": if (z.pt >= 0 && z.edit.points.length > 3) { z.edit.points.splice(z.pt, 1); z.pt = -1; } return redraw(app);
    case "ns-zname": z.edit.name = el.value; return paint(app);
    case "ns-zsay": z.edit.name = el.dataset.v; return redraw(app);
    case "ns-zsave": return ready(z) ? send({ save: { ...(z.edit.zone ? { zone: z.edit.zone } : {}), name: z.edit.name.trim(), points: z.edit.points } }, "nz_saved") : undefined;
    case "ns-zdel": if (!z.edit.zone) { pick(z); return redraw(app); } return (await app._confirm(t("nz_del_q", { n: row(z).name }))).ok ? send({ drop: z.edit.zone }, "nz_deleted") : undefined;
  }
  return undefined;
}

/** Bound once, on the root: dragging a corner, a whole area or the test person; the arrow keys do the same. */
export function bindZones(app, root) {
  let g = null;
  const box = () => root.querySelector("[data-zbox]"), at = (e) => { const r = box().getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)].map((v) => Math.round(v * 1000) / 1000); };
  const moved = (was, dx, dy) => { const X = was.map((p) => p[0]), Y = was.map((p) => p[1]), x = clamp(dx, -Math.min(...X), 1 - Math.max(...X)), y = clamp(dy, -Math.min(...Y), 1 - Math.max(...Y)); return was.map((p) => [p[0] + x, p[1] + y].map((v) => Math.round(v * 1000) / 1000)); };
  root.addEventListener("pointerdown", (e) => {
    const b = e.target.closest?.("[data-zbox]"), z = Z(app); if (!b || !z?.data || e.button || g) return;
    const o = e.target.closest("[data-zpt],[data-zmid],[data-zwalk],[data-zarea]"); if (!o) return;
    const d = o.dataset, p = at(e);
    if (d.zpt !== undefined) { z.pt = Number(d.zpt); const c = z.edit.points[z.pt]; g = { kind: "pt", off: [c[0] - p[0], c[1] - p[1]] }; }
    else if (d.zmid !== undefined) { z.pt = Number(d.zmid) + 1; z.edit.points.splice(z.pt, 0, p); g = { kind: "pt", off: [0, 0] }; }
    else if (d.zwalk !== undefined) g = { kind: "walk", off: [z.walk[0] - p[0], z.walk[1] - p[1]] };
    else if (d.zarea === (z.edit?.zone || "")) g = { kind: "area", from: p, was: copy(z.edit.points) };
    else { if (d.zarea) zonesAct(app, "ns-zpick", { dataset: { zone: d.zarea } }); return; }
    e.preventDefault(); g.id = e.pointerId; try { b.setPointerCapture(e.pointerId); } catch { /* an old browser follows inside the picture only */ } paint(app);
  });
  root.addEventListener("pointermove", (e) => {
    const z = Z(app); if (!g || e.pointerId !== g.id || !box() || !z?.data) return; const p = at(e);
    if (g.kind === "area") z.edit.points = moved(g.was, p[0] - g.from[0], p[1] - g.from[1]);
    else { const q = [0, 1].map((i) => clamp(Math.round((p[i] + g.off[i]) * 1000) / 1000, 0, 1)); if (g.kind === "pt") z.edit.points[z.pt] = q; else z.walk = q; }
    paint(app);
  });
  const end = (e) => { if (g && e.pointerId === g.id) { g = null; paint(app); } };
  root.addEventListener("pointerup", end); root.addEventListener("pointercancel", end);
  root.addEventListener("input", (e) => { const z = Z(app); if (e.target.dataset?.act === "ns-zname" && z?.edit) { z.edit.name = e.target.value; paint(app); } });
  root.addEventListener("keydown", (e) => {
    const o = e.target.closest?.("[data-zpt],[data-zwalk],[data-zmid]"), z = Z(app); if (!o || !z?.data) return;
    if (o.dataset.zmid !== undefined) { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); const i = Number(o.dataset.zmid), a = z.edit.points[i], b = z.edit.points[(i + 1) % z.edit.points.length]; z.edit.points.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); z.pt = i + 1; paint(app); return root.querySelector(`[data-zpt="${z.pt}"]`)?.focus(); }
    const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!s) return; e.preventDefault(); e.stopPropagation();
    const go = (p) => p.map((v, i) => clamp(Math.round((v + s[i] * (e.shiftKey ? 0.05 : 0.01)) * 1000) / 1000, 0, 1)), walk = o.dataset.zwalk !== undefined;
    if (walk) z.walk = go(z.walk); else { z.pt = Number(o.dataset.zpt); z.edit.points[z.pt] = go(z.edit.points[z.pt]); }
    paint(app); root.querySelector(walk ? "[data-zwalk]" : `[data-zpt="${z.pt}"]`)?.focus();
  });
}
