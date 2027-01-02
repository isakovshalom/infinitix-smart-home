// INFINITIX CAMERA: the people whom the cameras recognise.  Only administrators and extended members get here; the server checks it again.
// Frigate learns who somebody is, never who somebody is not, so a mistake is corrected by giving the right person better pictures.
import { esc } from "./util.js";
import { S, D, nameOf, errorText, clock, openEvent, pictures, row } from "./nvr.js";
import { quality, strength, peopleChoice } from "./nvrlogic.js";

const GROUPS = ["family", "staff", "guest"], FIRST = 5, PAGE = 60;
const blank = () => ({ name: "", group: "family", photos: [], agreed: false });
const K = (app) => (S(app).faces ||= { data: null, err: "", view: "people", who: "", sel: new Set(), mv: new Set(), fix: "", visits: null, form: blank(), test: null, me: null, show: PAGE, pics: new Map(), q: new Map(), busy: false });
const here = (app) => app._view.name === "nvr" && S(app).tab === "faces" && !S(app).cam;
const draw = (app) => here(app) && app.render();
const person = (k, n = k.who) => k.data?.people.find((p) => p.name === n);
const say = (app, e) => (e?.code === "invalid" ? app.t("nf_e_invalid") : errorText(app, e));

export async function loadFaces(app, view) {
  const k = K(app); if (view) go(app, view); k.err = "";
  const me = app.callWS({ type: "infinitix/user_notify/get" }).then((r) => { k.me = r.me; }).catch(() => {});
  try { take(app, await app.callWS({ type: "infinitix/nvr/faces" })); } catch (e) { k.err = say(app, e); }
  await me; draw(app);
}
function take(app, data) {
  const k = K(app); k.data = data;
  const there = new Set(data.seen.map((x) => x.id)); for (const id of k.sel) if (!there.has(id)) k.sel.delete(id);
  if (k.next && person(k, k.next)) k.who = k.next;   // just renamed
  const mine = new Set(person(k)?.images); for (const id of k.mv) if (!mine.has(id)) k.mv.delete(id);
  if (k.view === "person" && !person(k)) k.view = "people";
}
function go(app, view) { const k = K(app); k.view = view; k.mv.clear(); k.fix = ""; if (view !== "add") k.sel.clear(); }
/** One change on the server; the answer is the new state of everything. */
async function edit(app, job, done) {
  const k = K(app); k.busy = true; draw(app);
  try { take(app, await app.callWS({ type: "infinitix/nvr/faces_edit", ...job })); if (done) app.toast(done); return true; }
  catch (e) { app.toast(say(app, e), true); if (e?.code === "invalid") loadFaces(app); return false; }
  finally { k.busy = false; draw(app); }
}
async function visits(app) {
  const k = K(app), name = k.who, day = new Date(); day.setHours(0, 0, 0, 0); k.visits = null;
  try { const r = await app.callWS({ type: "infinitix/nvr/events", name, after: day / 1000, limit: 50 }); if (k.who === name) k.visits = r.events; } catch { k.visits = []; }
  draw(app);
}
const open = (app, name) => { const k = K(app); go(app, "person"); k.who = name; draw(app); app._app.querySelector(".content")?.scrollTo?.(0, 0); return visits(app); };

// ---- pictures ----
const url = (who, file) => `/api/infinitix/nvr/face/${encodeURIComponent(who)}/${encodeURIComponent(file)}`;
const img = (k, who, file) => { const key = `${who}/${file}`, src = k.pics.get(key); return `<img class="nf-i" data-nfp="${esc(key)}" alt="" ${src ? `src="${src}"` : ""}>`; };
const avatar = (k, p) => (p.images[0] ? img(k, p.name, p.images[0]) : '<span class="nf-i nf-none">?</span>');
const tag = (t, k, x) => { const q = x.match >= k.data.need && x.name ? "known" : k.q.get(x.id) || ""; return `<span class="badge ${q === "known" || q === "" ? "" : q === "ok" ? "ok" : "warn"}" data-nfq="${esc(x.id)}">${esc(t(`nf_q_${q || "wait"}`))}</span>`; };
/** After every redraw: brings the pictures that are not there yet, and looks at how good a face is. */
export function facesMount(app) {
  const k = S(app).faces; if (!k || !here(app)) return;
  pictures(app);
  app._app.querySelectorAll("img[data-nfp]:not([src])").forEach(async (el) => {
    const key = el.dataset.nfp, [who, file] = [key.slice(0, key.indexOf("/")), key.slice(key.indexOf("/") + 1)];
    try {
      const r = await app._hass.fetchWithAuth(url(who, file)); if (!r.ok) return;
      const blob = await r.blob(); if (k.pics.size > 600) { const [old, u] = k.pics.entries().next().value; URL.revokeObjectURL(u); k.pics.delete(old); }
      if (!k.pics.has(key)) k.pics.set(key, URL.createObjectURL(blob));
      if (el.isConnected) el.src = k.pics.get(key);
      if (who === "train" && !k.q.has(file)) {
        const b = await createImageBitmap(blob), c = new OffscreenCanvas(b.width, b.height).getContext("2d", { willReadFrequently: true }); c.drawImage(b, 0, 0);
        k.q.set(file, quality(c.getImageData(0, 0, b.width, b.height).data, b.width, b.height));
        const x = k.data.seen.find((s) => s.id === file), old = app._app.querySelector(`[data-nfq="${CSS.escape(file)}"]`); if (x && old) old.outerHTML = tag(app.t, k, x);
      }
    } catch { /* a picture that does not come leaves an empty place */ }
  });
}
/** Makes a photo of the phone small, upright and a JPEG (also from HEIC where the browser can read it); its place and time do not go along. */
async function shrink(file) {
  const b = await createImageBitmap(file, { imageOrientation: "from-image" }), f = Math.min(1, 1600 / Math.max(b.width, b.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(b.width * f), height: Math.round(b.height * f) });
  c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.9);
}
const raw = (data) => data.slice(data.indexOf(",") + 1);

// ---- the page ----
const meter = (t, n) => `<span class="nf-m" aria-hidden="true">${[1, 2, 3].map((i) => `<i class="${strength(n) >= i ? "on" : ""}"></i>`).join("")}</span><small>${esc(t(`nf_s${strength(n)}`))}, ${esc(t(n === 1 ? "nf_pic1" : "nf_pics", { n }))}</small>`;
const pick = (app, act, but) => { const k = K(app); return `<div class="row nf-pick">${k.data.people.filter((p) => p.name !== but).map((p) => `<button class="btn nf-who" data-act="${act}" data-n="${esc(p.name)}" ${k.busy ? "disabled" : ""}>${avatar(k, p)}${esc(p.name)}</button>`).join("")}</div>`; };
const files = (t, text, more, cls = "btn") => `<label class="${cls}">${esc(t(text))}<input type="file" class="nv-sr" accept="image/*" data-act="nf-file" ${more}></label>`;
const last = (app, p) => (p.last ? app.t("nf_last", { t: clock(app, p.last.at, new Date(p.last.at * 1000).toDateString() !== new Date().toDateString()).replace(/:\d\d(?=$|\s)/, ""), c: nameOf(app, p.last.camera) }) : app.t("nf_last0"));

const VIEWS = {
  people(app) {
    const k = K(app), { t } = app, n = k.me?.nvr, on = !!(k.me?.categories.nvr && n);
    return `<div class="nf-ppl">${k.data.people.map((p) => `<button class="nf-p" data-act="nf-open" data-n="${esc(p.name)}">${avatar(k, p)}<span><b>${esc(p.name)}</b>${p.group ? ` <i>${esc(t(`nf_g_${p.group}`))}</i>` : ""}<small>${esc(last(app, p))}</small>${meter(t, p.images.length)}</span></button>`).join("")}<button class="nf-p" data-act="nf-new"><span class="nf-i nf-none">+</span><span><b>${esc(t("nf_new"))}</b><small>${esc(t("nf_new_d"))}</small></span></button></div>
    <div class="panel"><h2>${esc(t("nf_al"))}</h2>${!n ? "" : on ? ["", ...k.data.people.map((p) => p.name)].map((p) => `<label class="nv-set"><span><b>${esc(p || t("nm_k_unknown"))}</b><small class="muted">${esc(p ? t("nf_al_d", { n: p }) : t("nf_al_u"))}</small></span><input type="checkbox" class="chk" data-act="nf-al" data-n="${esc(p)}" ${(p ? peopleChoice(n, k.data.people.map((x) => x.name)).includes(p) : n.kinds.includes("unknown")) ? "checked" : ""}></label>`).join("") : `<p class="muted">${esc(t("nf_al_off"))}</p>`}<p class="muted small">${esc(t("nf_al_me"))}</p><button class="btn" data-act="nf-my">${esc(t("nf_al_my"))}</button></div>
    <div class="panel"><h2>${esc(t("nf_priv"))}</h2><p>${esc(t("nf_priv_1"))}</p><p>${esc(t("nf_priv_2"))}</p><p class="muted">${esc(t("nf_priv_3"))}</p></div>`;
  },
  seen(app) {
    const k = K(app), { t } = app, all = k.data.seen, chosen = all.filter((x) => k.sel.has(x.id)), bad = [...new Set(chosen.map((x) => (x.name && x.match >= k.data.need ? "known" : k.q.get(x.id))).filter((q) => q && q !== "ok"))];
    return `<p class="muted">${esc(t("nf_seen_d"))}</p>${all.length ? `<div class="nf-g">${all.slice(0, k.show).map((x) => `<button class="nf-t" data-act="nf-sel" data-id="${esc(x.id)}" aria-pressed="${k.sel.has(x.id)}">${img(k, "train", x.id)}<b>${esc(x.name ? t("nf_maybe", { n: x.name }) : t("nf_unknown"))} ${x.match ? `<small dir="ltr">${x.match}%</small>` : ""}</b><small>${esc(x.camera ? nameOf(app, x.camera) : t("nf_nocam"))}</small><small>${esc(clock(app, x.at, true))}</small>${tag(t, k, x)}</button>`).join("")}</div>${all.length > k.show ? `<button class="btn" data-act="nf-more">${esc(t("nv_more"))}</button>` : ""}` : `<div class="empty">${esc(t("nf_seen0"))}</div>`}
    ${chosen.length ? `<section class="panel nf-bar" aria-label="${esc(t("nf_whois"))}"><div class="row nf-sp"><h2>${esc(t("nf_whois"))} <small>${esc(t(chosen.length === 1 ? "nf_sel1" : "nf_sel", { n: chosen.length }))}</small></h2><button class="btn" data-act="nf-clear">${esc(t("nf_clear"))}</button></div>${bad.map((q) => `<p class="note">${esc(t(`nf_w_${q}`))}</p>`).join("")}${pick(app, "nf-learn")}<div class="row"><button class="btn" data-act="nf-new" data-keep="1">${esc(t("nf_new"))}</button><button class="btn danger" data-act="nf-toss" ${k.busy ? "disabled" : ""}>${esc(t("nf_toss"))}</button></div></section>` : ""}`;
  },
  person(app) {
    const k = K(app), { t } = app, p = person(k), n = p.images.length;
    return `<div class="panel nf-head">${avatar(k, p)}<div><h2>${esc(p.name)}</h2><small>${esc(last(app, p))}</small>${meter(t, n)}</div></div>
    <div class="panel"><div class="row nf-sp"><h2>${esc(t("nf_learn"))}</h2>${files(t, "nf_addpics", "multiple")}</div><p class="muted">${esc(t(n < 8 ? "nf_tip1" : n < 20 ? "nf_tip2" : "nf_tip3"))} ${esc(t("nf_tap"))}</p><div class="nf-g small">${p.images.map((f, i) => `<button class="nf-t" data-act="nf-mark" data-id="${esc(f)}" aria-pressed="${k.mv.has(f)}" aria-label="${esc(t("nf_pic_n", { n: i + 1 }))}">${img(k, p.name, f)}</button>`).join("")}</div>${k.mv.size ? `<div class="nf-do"><b>${esc(t(k.mv.size === 1 ? "nf_sel1" : "nf_sel", { n: k.mv.size }))}</b>${k.data.people.length > 1 ? `<span>${esc(t("nf_moveto"))}</span>${pick(app, "nf-move", p.name)}` : ""}<div class="row"><button class="btn danger" data-act="nf-drop">${esc(t("nf_drop"))}</button><button class="btn" data-act="nf-unmark">${esc(t("nf_clear"))}</button></div></div>` : ""}</div>
    <div class="panel"><h2>${esc(t("nf_today"))}</h2>${k.visits === null ? `<p class="muted">${esc(t("nv_loading"))}</p>` : k.visits.length ? `<div class="nv-list">${k.visits.map((e) => `<div class="nf-v">${row(app, e, false, true).replace('"nv-play"', '"nf-play"')}${k.fix === e.id ? `<div class="nf-do"><b>${esc(t("nf_really"))}</b>${pick(app, "nf-fix", p.name)}<div class="row"><button class="btn" data-act="nf-fix" data-n="">${esc(t("nf_unknown"))}</button><button class="btn" data-act="nf-wrong" data-id="">${esc(t("cancel"))}</button></div><small class="muted">${esc(t("nf_fix_d"))}</small></div>` : `<button class="btn" data-act="nf-wrong" data-id="${esc(e.id)}">${esc(t("nf_not", { n: p.name }))}</button>`}</div>`).join("")}</div>` : `<p class="muted">${esc(t("nf_today0"))}</p>`}</div>
    <div class="panel"><h2>${esc(t("nf_set"))}</h2><label class="nv-set"><span><b>${esc(t("nf_group"))}</b></span><select class="input" data-act="nf-group">${["", ...GROUPS].map((g) => `<option value="${g}" ${p.group === g ? "selected" : ""}>${esc(t(`nf_g_${g || "none"}`))}</option>`).join("")}</select></label><div class="row"><button class="btn" data-act="nf-rename">${esc(t("nf_rename"))}</button><button class="btn danger" data-act="nf-forget">${esc(t("nf_forget"))}</button></div><p class="muted small">${esc(t("nf_gate"))}</p></div>`;
  },
  add(app) {
    const k = K(app), { t } = app, f = k.form, many = k.sel.size + f.photos.length, room = many < FIRST;
    return `<div class="panel nf-add"><h2>${esc(t("nf_new"))}</h2><label class="field"><span class="label">${esc(t("nf_name"))}</span><input class="input" data-act="nf-f" data-k="name" maxlength="40" autocomplete="off" value="${esc(f.name)}"></label><label class="field"><span class="label">${esc(t("nf_group"))}</span><select class="input" data-act="nf-f" data-k="group">${["", ...GROUPS].map((g) => `<option value="${g}" ${f.group === g ? "selected" : ""}>${esc(t(`nf_g_${g || "none"}`))}</option>`).join("")}</select></label>
      <div><b>${esc(t("nf_photos"))}</b><p class="muted">${esc(t("nf_photos_d"))}</p></div>${many ? `<div class="nf-g small">${[...k.sel].map((id) => `<div class="nf-t">${img(k, "train", id)}</div>`).join("")}${f.photos.map((p, i) => `<button class="nf-t" data-act="nf-unphoto" data-i="${i}" aria-label="${esc(t("nf_unphoto"))}" title="${esc(t("nf_unphoto"))}"><img class="nf-i" alt="" src="${p}"></button>`).join("")}</div>` : ""}
      ${room ? `<div class="row">${files(t, "nf_camera", 'capture="user"')}${files(t, "nf_gallery", "multiple")}</div>` : ""}<label class="row nf-ok"><input type="checkbox" class="chk" data-act="nf-f" data-k="agreed" ${f.agreed ? "checked" : ""}><span><b>${esc(t("nf_agreed"))}</b><br><small class="muted">${esc(t("nf_agreed_d"))}</small></span></label><button class="btn primary" data-act="nf-save" ${k.busy ? "disabled" : ""}>${esc(t("nf_save"))}</button></div>`;
  },
  test(app) {
    const k = K(app), { t } = app, x = k.test, r = x?.r;
    return `<div class="panel nf-add"><h2>${esc(t("nf_test"))}</h2><p class="muted">${esc(t("nf_test_d"))}</p><div class="row">${files(t, "nf_camera", 'capture="environment" data-test="1"')}${files(t, "nf_gallery", 'data-test="1"')}</div>${x ? `<img class="nf-big" alt="" src="${x.url}"><div role="status">${x.err ? `<p class="note">${esc(x.err)}</p>` : !r ? `<p class="muted">${esc(t("nv_loading"))}</p>` : `<p class="nf-res">${esc(r.match >= r.need && r.name ? r.name : t("nf_unknown"))}</p><p>${esc(r.name && r.match < r.need ? t("nf_near", { n: r.name, m: r.match, x: r.need }) : t("nf_match", { m: r.match ?? 0, x: r.need }))}</p><p class="muted">${esc(t("nf_test_n"))}</p>`}</div>` : ""}</div>`;
  },
};
export function facesHTML(app) {
  const k = K(app), { t } = app;
  if (!k.data) return k.err ? `<p class="note" role="alert">${esc(k.err)}</p>` : `<p class="muted">${esc(t("nv_loading"))}</p>`;
  if (!k.data.on) return `<div class="panel"><h2>${esc(t("nf_off"))}</h2><p>${esc(t(app._isAdmin ? "nf_off_a" : "nf_off_d"))}</p>${app._isAdmin ? `<button class="btn primary" data-act="ns-open">${esc(t("nv_setup"))}</button>` : ""}</div>`;
  const sub = k.view === "person" || k.view === "add";
  return `<div class="nf">${k.err ? `<p class="note" role="alert">${esc(k.err)}</p>` : ""}${sub ? `<div><button class="btn" data-act="nf-view" data-v="people">${esc(t("nf_back"))}</button></div>` : `<div class="row" role="group" aria-label="${esc(t("nv_t_faces"))}">${["people", "seen", "test"].map((v) => `<button class="chip" data-act="nf-view" data-v="${v}" aria-pressed="${k.view === v}">${esc(t(`nf_v_${v}`, { n: k.data.seen.length }))}</button>`).join("")}</div>`}${VIEWS[k.view](app)}</div>`;
}

// ---- what a person does ----
async function picked(app, el) {
  const k = K(app), { t } = app, list = [...el.files]; el.value = "";
  const small = []; for (const f of list) { try { small.push(await shrink(f)); } catch { app.toast(t("nf_badfile"), true); } }
  if (!small.length) return;
  if (el.dataset.test) {
    const x = k.test = { url: small[0] }; draw(app);
    try { x.r = await app.callWS({ type: "infinitix/nvr/face_test", image: raw(small[0]) }); } catch (e) { x.err = say(app, e); }
    return draw(app);
  }
  if (k.view === "add") { const room = FIRST - k.sel.size - k.form.photos.length; if (small.length > room) app.toast(t("nf_max", { n: FIRST }), true); k.form.photos.push(...small.slice(0, Math.max(0, room))); return draw(app); }
  const name = k.who; let n = 0; for (const p of small) if (await edit(app, { do: "photo", name, image: raw(p) })) n++;
  if (n) app.toast(t(n === 1 ? "nf_added1" : "nf_added", { n, p: name }));
}
async function save(app) {
  const k = K(app), { t } = app, f = k.form, name = f.name.trim().replace(/\s+/g, " ");
  const same = k.data.people.some((p) => p.name.toLowerCase() === name.toLowerCase());
  if (!name) return app.toast(t("nf_needname"), true);
  if (!/^[\p{L}\p{N}_' ׳’]{1,40}$/u.test(name)) return app.toast(t("nf_badname"), true);
  if (same) return app.toast(t("nf_same", { n: name }), true);
  if (!k.sel.size && !f.photos.length) return app.toast(t("nf_needpic"), true);
  if (!f.agreed) return app.toast(t("nf_needok"), true);
  const who = { name, group: f.group, agreed: true }; let n = 0;
  if (k.sel.size) { if (!(await edit(app, { do: "learn", files: [...k.sel], ...who }))) return undefined; n++; }
  while (f.photos.length) { const p = f.photos[0]; if (!(await edit(app, { do: "photo", image: raw(p), ...who }))) { if (!n) return undefined; } else n++; f.photos.shift(); }
  k.form = blank(); app.toast(t("nf_saved", { n: name }));
  return open(app, k.data.people.find((p) => p.name.toLowerCase() === name.replace(/[׳’]/g, "'").toLowerCase())?.name || name);
}
async function alerts(app, el) {
  const k = K(app), n = k.me.nvr, all = k.data.people.map((p) => p.name), who = el.dataset.n, on = el.checked, next = { ...n };
  if (!who) next.kinds = on ? [...new Set([...n.kinds, "unknown"])] : n.kinds.filter((x) => x !== "unknown");
  else {
    const list = new Set(peopleChoice(n, all)); if (on) list.add(who); else list.delete(who);
    next.people = [...list]; next.kinds = list.size ? [...new Set([...n.kinds, "known"])] : n.kinds.filter((x) => x !== "known");
  }
  k.me.nvr = next; draw(app);
  try { k.me.nvr = (await app.callWS({ type: "infinitix/user_notify/set", nvr: { kinds: next.kinds, people: next.people } })).nvr; } catch (e) { k.me.nvr = n; app.toast(say(app, e), true); }
  app._mn = null; draw(app);
}
export async function facesAct(app, what, el) {
  const k = K(app), { t } = app, { id, n } = el.dataset, flip = (set) => { if (set.has(id)) set.delete(id); else set.add(id); return draw(app); }, sure = async (key, x) => (await app._confirm(t(key, x))).ok;
  switch (what) {
    case "nf-view": go(app, el.dataset.v); if (el.dataset.v === "seen") loadFaces(app); return draw(app);
    case "nf-open": return open(app, n);
    case "nf-new": if (!el.dataset.keep) k.sel.clear(); k.form = blank(); go(app, "add"); return draw(app);
    case "nf-f": k.form[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; return undefined;
    case "nf-file": return picked(app, el);
    case "nf-unphoto": k.form.photos.splice(Number(el.dataset.i), 1); return draw(app);
    case "nf-save": return save(app);
    case "nf-sel": return flip(k.sel);
    case "nf-clear": k.sel.clear(); return draw(app);
    case "nf-more": k.show += PAGE; return draw(app);
    case "nf-learn": { const m = k.sel.size; return edit(app, { do: "learn", name: n, files: [...k.sel] }, t(m === 1 ? "nf_added1" : "nf_added", { n: m, p: n })); }
    case "nf-toss": return (await sure("nf_toss_q")) && edit(app, { do: "drop", files: [...k.sel] }, t("nf_gone"));
    case "nf-mark": return flip(k.mv);
    case "nf-unmark": k.mv.clear(); return draw(app);
    case "nf-move": { const m = k.mv.size; return edit(app, { do: "move", name: k.who, to: n, files: [...k.mv] }, t(m === 1 ? "nf_added1" : "nf_added", { n: m, p: n })); }
    case "nf-drop": return (await sure(k.mv.size === person(k).images.length ? "nf_drop_all" : "nf_drop_q", { n: k.who })) && edit(app, { do: "drop", name: k.who, files: [...k.mv] }, t("nf_gone"));
    case "nf-play": return openEvent(app, id);
    case "nf-wrong": k.fix = id; return draw(app);
    case "nf-fix": { const event = k.fix; if (await edit(app, { do: "fix", event, name: n }, t("nf_fixed"))) { k.fix = ""; S(app).rows = null; return visits(app); } return undefined; }
    case "nf-group": return edit(app, { do: "group", name: k.who, group: el.value });
    case "nf-forget": return (await sure("nf_forget_q", { n: k.who })) && edit(app, { do: "forget", name: k.who }, t("nf_forgot", { n: k.who }));
    case "nf-rename": return app.openModal({ title: t("nf_rename"), body: `<div class="field"><input class="input" data-mf="name" maxlength="40" value="${esc(k.who)}"></div><p class="muted small">${esc(t("nf_rename_d"))}</p>`, actions: [{ id: "cancel", label: t("cancel") }, { id: "save", label: t("save"), cls: "primary" }],
      onAction: async (a, f) => {
        if (a === "cancel") return true; const to = (f.name || "").trim().replace(/\s+/g, " ").replace(/[׳’]/g, "'"); if (!to) { app.toast(t("nf_needname"), true); return false; }
        if (!/^[\p{L}\p{N}_' ]{1,40}$/u.test(to)) { app.toast(t("nf_badname"), true); return false; }
        if (k.data.people.some((p) => p.name !== k.who && p.name.toLowerCase() === to.toLowerCase())) { app.toast(t("nf_same", { n: to }), true); return false; }
        k.next = to; const ok = await edit(app, { do: "rename", name: k.who, to }, t("nf_renamed")); k.next = ""; if (ok) open(app, to); return ok;
      } });
    case "nf-al": return alerts(app, el);
    case "nf-my": return app._go({ name: "mynotify" });
  }
  return undefined;
}
