// Phone push notifications per system (alarm, camera motion + snapshot, smoke/gas, leak, door).
// Shown in Settings and in the setup wizard.  Services come from HA's own notify.* list; nothing
// is sent anywhere else.  The test button is an explicit admin action.

import { esc } from "./util.js";

const CATS = ["alarm", "camera", "smoke", "leak", "door"];
const DEFAULT = () => ({ services: [], categories: { alarm: true, camera: true, smoke: true, leak: true, door: false }, cooldown: 60 });
const target = (app) => app._wiz?.work ?? app._cfg;
const cfgOf = (app) => (target(app).push ||= DEFAULT());
const st = (app) => (app._pushSt ||= { list: null, error: null, testing: false, result: null });
const rerender = (app) => { if (app._view.name === "settings" || app._wiz) app.render(); };

export function renderPush(app) {
  const { t } = app, s = st(app), cfg = cfgOf(app);
  if (s.list === null && !s.error) {
    app.callWS({ type: "infinitix/shopping/notify_services" }).then((r) => { s.list = r.services; })
      .catch((e) => { s.error = e?.message || String(e); s.list = []; }).finally(() => rerender(app));
  }
  const chosen = new Set(cfg.services);
  const all = [...new Set([...(s.list || []), ...chosen])].sort();
  const allOk = s.result && Object.values(s.result).every((v) => v === "ok");
  const res = s.result
    ? `<p class="${allOk ? "muted" : "note"}" role="status">${esc(allOk ? t("pu_test_ok", { n: Object.keys(s.result).length }) : t("pu_test_fail"))}${Object.entries(s.result).filter(([, v]) => v !== "ok").map(([k, v]) => `<br><span dir="ltr">${esc(k)}: ${esc(v)}</span>`).join("")}</p>` : "";
  return `<div class="panel" id="push-panel"><h2 style="margin-block-start:0">${esc(t("pu_title"))}</h2><p class="muted">${esc(t("pu_note"))}</p>
    <h3>${esc(t("pu_devices"))}</h3>
    ${s.list === null ? `<p class="muted">…</p>` : all.length ? all.map((n) => `<label class="row" style="min-height:44px"><input type="checkbox" class="chk" data-act="pu-svc" data-svc="${esc(n)}" ${chosen.has(n) ? "checked" : ""}> <span dir="ltr">${esc(n)}</span>${(s.list || []).includes(n) ? "" : ` <span class="note">${esc(t("shn_gone"))}</span>`}</label>`).join("") : `<p class="muted">${esc(t("pu_none"))}</p>`}
    ${s.error ? `<p class="note" role="alert">${esc(s.error)}</p>` : ""}
    <h3>${esc(t("pu_cats"))}</h3>
    ${CATS.map((c) => `<label class="row" style="min-height:44px;align-items:flex-start"><input type="checkbox" class="chk" data-act="pu-cat" data-cat="${c}" ${cfg.categories[c] ? "checked" : ""}>
      <span><b>${esc(t(`pu_cat_${c}`))}</b><br><span class="muted small">${esc(t(`pu_cat_${c}_d`))}</span></span></label>`).join("")}
    <div class="field"><label class="label" for="pu-cd">${esc(t("pu_cooldown"))}</label>
      <select id="pu-cd" data-act="pu-cd">${[0, 30, 60, 300, 900].map((n) => `<option value="${n}" ${n === cfg.cooldown ? "selected" : ""}>${esc(n === 0 ? t("pu_cd_none") : t("pu_cd_sec", { n }))}</option>`).join("")}</select></div>
    <p class="muted small">${esc(t("pu_snapshot_note"))}</p>
    <div class="row"><button class="btn" data-act="pu-test" ${s.testing || !cfg.services.length || app._wiz ? "disabled" : ""}>${esc(s.testing ? "…" : t("pu_test"))}</button>
      ${app._wiz ? `<span class="muted small">${esc(t("pu_test_after"))}</span>` : ""}</div>${res}</div>`;
}

export async function pushAct(app, act, el) {
  const cfg = cfgOf(app), s = st(app);
  const changed = () => { if (app._wiz) app.workChanged(); else app.persistSoon(); };
  if (act === "pu-svc") {
    const cur = new Set(cfg.services);
    el.checked ? cur.add(el.dataset.svc) : cur.delete(el.dataset.svc);
    cfg.services = [...cur].sort(); s.result = null; changed(); return app.render();
  }
  if (act === "pu-cat") { cfg.categories[el.dataset.cat] = el.checked; return changed(); }
  if (act === "pu-cd") { cfg.cooldown = Number(el.value) || 0; return changed(); }
  if (act === "pu-test") {
    s.testing = true; s.result = null; app.render();
    try { await app.flushSave(); s.result = (await app.callWS({ type: "infinitix/push/test" })).results; }
    catch (err) { s.result = { error: err?.message || String(err) }; }
    s.testing = false; return app.render();
  }
}
