// INFINITIX CAMERA settings: on which disk of this computer the recordings are kept, and moving them to another one.
// The server does the work step by step and puts everything back when a step fails; this only asks, confirms and shows how far it is.
import { esc } from "./util.js";
import { errorText } from "./nvr.js";
import { size } from "./nvrdisk.js";

const MB = 1024 * 1024, STEPS = { move: ["stop", "aside", "disk", "copy", "start", "check"], back: ["stop", "copy", "disk", "start", "check"] };
const here = (app, s) => app._ns === s && app._view.name === "nvrsetup";
const draw = (app, s) => { if (here(app, s)) app.render(); };

export async function loadDisks(app, s, what = {}) {
  clearTimeout(s.dkTimer);
  try {
    const was = s.dk?.busy; s.dk = await app.callWS({ type: "infinitix/nvr/disks", ...what }); s.dkErr = "";
    if (was && !s.dk.busy && here(app, s)) app._nvrDisksDone?.();
  } catch (e) { if (what.move || what.back || what.drop_old) app.toast(e?.code === "invalid" ? app.t("nk_bad") : errorText(app, e), true); else s.dkErr = errorText(app, e); }
  if (s.dk?.busy && here(app, s)) s.dkTimer = setTimeout(() => here(app, s) && loadDisks(app, s), 2000);
  draw(app, s);
}
const room = (t, d) => (d.total ? (d.free === null || d.free === undefined ? size(t, d.total / MB) : t("nk_room", { free: size(t, d.free / MB), total: size(t, d.total / MB) })) : "");

export function disksHTML(app, s) {
  const { t } = app, d = s.dk, head = `<h2>${esc(t("nk_title"))}</h2><p class="muted">${esc(t("nk_d"))}</p>`;
  if (!d) return `<div class="panel">${head}<p class="muted">${esc(s.dkErr || t("nv_loading"))}</p></div>`;
  if (d.busy) {
    const list = STEPS[s.dkKind || "move"], at = list.indexOf(d.step);
    return `<div class="panel">${head}<p class="note">${esc(t("nk_wait"))}</p><ol class="nk-steps" role="status">${list.map((k, i) => `<li ${i === at ? 'aria-current="step"' : ""} class="${i < at ? "done" : ""}">${esc(t(`nk_s_${k}`))}${k === "copy" && i === at ? ` <b>${d.share}%</b>` : ""}</li>`).join("")}</ol>${d.step === "undo" ? `<p>${esc(t("nk_s_undo"))}</p>` : ""}</div>`;
  }
  const r = d.result, told = r ? `<p class="${r.ok && r.code !== "elsewhere" ? "nk-ok" : "nv-red"}" role="status">${esc(t(r.ok ? (r.code ? `nk_r_${r.code}` : "nk_r_ok") : r.safe ? "nk_r_safe" : "nk_r_unsafe"))}${r.ok ? "" : ` ${esc(t(`nk_f_${r.code}`) === `nk_f_${r.code}` ? t("nk_f_host") : t(`nk_f_${r.code}`))}`}</p>` : "";
  if (d.why) return `<div class="panel">${head}${told}<p>${esc(t(`nk_w_${d.why}`))}</p></div>`;
  const line = (name, note, extra, on) => `<div class="nk-disk" ${on ? 'aria-current="true"' : ""}><span><b>${esc(name)}</b><small>${esc(note)}</small></span>${extra}</div>`;
  const tag = `<span class="badge">${esc(t("nk_here"))}</span>`, main = d.main || {};
  const others = d.now ? [] : d.disks.map((x) => line(x.name, [room(t, x), x.fs].filter(Boolean).join(", "), x.can ? `<button class="btn" data-act="ns-kmove" data-v="${esc(x.uuid)}">${esc(t("nk_move"))}</button>` : `<small class="muted">${esc(t(x.used_as === "backup" ? "nk_backup" : x.used_as === "share" ? "nk_share" : x.fs === "vfat" ? "nk_fat" : "nk_cannot"))}</small>`));
  return `<div class="panel">${head}${told}${line(t("nk_main"), room(t, main), d.now ? (d.now.type === "disk" ? `<button class="btn" data-act="ns-kback">${esc(t("nk_back"))}</button>` : "") : tag, !d.now)}
    ${d.now ? line(t(d.now.type === "disk" ? "nk_second" : "nk_net"), [room(t, d.now), d.now.fs].filter(Boolean).join(", "), d.now.ok ? tag : `<span class="nv-red">${esc(t("nk_gone"))}</span>`, true) : others.join("") || `<p class="muted">${esc(t("nk_none"))}</p>`}
    ${d.old && d.now?.ok ? `<div class="note"><p>${esc(t("nk_old", { n: d.old }))}</p><button class="btn" data-act="ns-kdrop">${esc(t("nk_drop"))}</button></div>` : ""}
    <div class="row"><button class="btn" data-act="ns-kload">${esc(t("nk_again"))}</button></div></div>`;
}

export async function disksAct(app, s, act, el) {
  const { t } = app, d = s.dk;
  if (act === "ns-kload") return loadDisks(app, s);
  if (act === "ns-kmove") {
    const x = d.disks.find((k) => k.uuid === el.dataset.v);
    if (!(await app._confirm(`${t("nk_move_q", { n: x.name })}${x.fs === "ntfs" ? ` ${t("nk_ntfs")}` : ""}`, { danger: false })).ok) return undefined;
    s.dkKind = "move"; return loadDisks(app, s, { move: x.uuid });
  }
  if (act === "ns-kback") { if (!(await app._confirm(t("nk_back_q"))).ok) return undefined; s.dkKind = "back"; return loadDisks(app, s, { back: true }); }
  if (act === "ns-kdrop") { if ((await app._confirm(t("nk_drop_q"))).ok) return loadDisks(app, s, { drop_old: true }); }
  return undefined;
}
