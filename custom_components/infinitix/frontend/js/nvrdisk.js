// INFINITIX CAMERA settings: the disk, a calculator, and how to record on a network drive.
import { esc } from "./util.js";
import { daysFor, plan } from "./nvrlogic.js";

/** Megabytes in words. */
export function size(t, mb) { const gb = mb / 1024, tb = gb >= 1000, n = tb ? gb / 1024 : gb; return t(tb ? "nd_tb" : "nd_gb", { n: n >= 100 ? Math.round(n) : Math.round(n * 10) / 10 }); }
const dayCount = (n) => (n >= 10 ? Math.floor(n) : Math.floor(n * 10) / 10);

/** Under the recording settings: what they will need, while the sliders move. */
export function planHTML(app, s) {
  const { t } = app, info = s.disk; if (!info || !s.rec) return "";
  const p = plan(info, s.rscope, s.rec); if (p.room === null || !info.cameras.some((c) => c.hour)) return `<p class="muted small">${esc(t("nd_nomeasure"))}</p>`;
  if (!p.need) return "";
  return `<p class="${p.fits ? "muted" : "nv-red"}">${esc(t(p.fits ? "nd_fits" : "nd_toomuch", { need: size(t, p.need), room: size(t, p.room) }))}${p.sure ? "" : ` ${esc(t("nd_guess"))}`}</p>`;
}
export function diskHTML(app, s) {
  const { t } = app, info = s.disk, c = s.calc ||= { tb: 4, cams: 4, mbit: 4 };
  const calc = `<h3>${esc(t("nd_calc"))}</h3><p class="muted small">${esc(t("nd_calc_d"))}</p><div class="row nd-calc">${[["tb", "nd_c_tb", 0.1, 200, 0.1], ["cams", "nd_c_cams", 1, 64, 1], ["mbit", "nd_c_mbit", 0.5, 50, 0.5]].map(([k, l, lo, hi, step]) => `<label class="field"><span class="label">${esc(t(l))}</span><input class="input" type="number" inputmode="decimal" dir="ltr" data-act="ns-calc" data-k="${k}" min="${lo}" max="${hi}" step="${step}" value="${c[k]}"></label>`).join("")}</div><p><b data-ndcalc>${esc(calcText(app, s))}</b></p>`;
  if (!info) return `<div class="panel"><h2>${esc(t("nd_title"))}</h2><p class="muted">${esc(s.diskErr || t(s.data.online ? "nd_measuring" : "nv_down"))}</p>${calc}</div>`;
  const d = info.disk, used = info.cameras.reduce((n, x) => n + x.used, 0), other = d ? Math.max(0, d.total - d.free - used) : 0, pct = (mb) => (d ? `${((mb / d.total) * 100).toFixed(2)}%` : "0"), p = plan(info);
  return `<div class="panel"><div class="row spread"><h2>${esc(t("nd_title"))}</h2><button class="btn" data-act="ns-disk">${esc(t("nd_again"))}</button></div>
    ${info.was_network && !info.network ? `<p class="nv-red" role="alert">${esc(t("nd_lost"))}</p><button class="btn" data-act="ns-local">${esc(t("nd_local"))}</button>` : ""}
    ${d ? `<div class="nd-bar" aria-hidden="true"><i class="rec" style="width:${pct(used)}"></i><i class="other" style="width:${pct(other)}"></i></div>
    <ul class="nv-legend nd-legend"><li class="rec">${esc(t("nd_rec"))}: <b>${esc(size(t, used))}</b></li><li class="other">${esc(t("nd_other"))}: <b>${esc(size(t, other))}</b></li><li class="free">${esc(t("nd_free"))}: <b>${esc(size(t, d.free))}</b></li></ul>
    <p>${esc(t("nd_total", { n: size(t, d.total) }))} ${esc(t(info.network ? "nd_net" : "nd_disk"))}</p>` : `<p class="note">${esc(t("nc_nodisk"))}</p>`}
    ${p.all === null ? "" : `<p><b>${esc(t("nd_alldays", { n: dayCount(p.all) }))}</b></p>`}<p class="${p.fits === false ? "nv-red" : "muted"}">${esc(p.fits === null || !p.need ? "" : t(p.fits ? "nd_now_fits" : "nd_now_toomuch", { need: size(t, p.need), room: size(t, p.room) }))}${p.sure || p.fits === null || !p.need ? "" : ` ${esc(t("nd_guess"))}`}</p>
    <div class="nd-table"><table><thead><tr><th>${esc(t("nv_cam"))}</th><th>${esc(t("nd_used"))}</th><th>${esc(t("nd_perday"))}</th></tr></thead><tbody>${info.cameras.map((x) => `<tr><td>${esc(s.data.cameras.find((y) => y.id === x.id)?.name || x.id)}</td><td>${esc(size(t, x.used))}</td><td>${esc(x.hour ? size(t, x.hour * 24) : "-")}</td></tr>`).join("")}</tbody></table></div><p class="muted small">${esc(t("nd_perday_d"))}</p>${calc}
    <details class="nd-nas"><summary><b>${esc(t("nd_nas"))}</b></summary><p class="muted">${esc(t("nd_nas_d"))}</p>${info.here ? `<ol>${[1, 2, 3, 4, 5].map((i) => `<li>${esc(t(`nd_nas_${i}`))}</li>`).join("")}</ol><p class="nv-red">${esc(t("nd_nas_warn"))}</p><button class="btn" data-act="ns-nas">${esc(t("nd_nas_open"))}</button>` : `<p>${esc(t("nd_nas_far"))}</p>`}</details></div>`;
}
export function calcText(app, s) { const { tb, cams, mbit } = s.calc, n = daysFor(tb, cams, mbit); return Number.isFinite(n) && n > 0 ? app.t("nd_calc_r", { n: dayCount(n) }) : app.t("nd_calc_bad"); }
