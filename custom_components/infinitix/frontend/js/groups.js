// Device groups for scenarios and the home screen (0.42.0).  The server owns every rule (allowed domains, excluded entities,
// permissions, the confirmation); this file only shows state, asks for the confirmation the server names, and reports the result.

import { esc } from "./util.js";
import { roomName } from "./logic.js";

const ALLOWED = ["light", "switch", "fan", "input_boolean"];
const dom = (e) => e.split(".", 1)[0];
const UNAV = ["unavailable", "unknown", ""];
const st = (app) => (app._grp ||= { loaded: false, loading: false, data: null, busy: null, err: "", tab: "" });
export const groupsOn = (app) => !!st(app).data?.enabled;

export async function loadGroups(app, force = false) {
  const s = st(app);
  if (s.loading || (s.loaded && !force)) return;
  s.loading = true;
  try { s.data = await app.callWS({ type: "infinitix/scenario_ext/state" }); s.err = ""; } catch (e) { s.data = null; s.err = e?.message || ""; }
  s.loading = false; s.loaded = true;
  app.render();
}
export const resetGroups = (app) => { app._grp = null; };

const devName = (app, eid) => app._hass.states[eid]?.attributes?.friendly_name || app._invMap?.get(eid)?.name || app._invMap?.get(eid)?.original_name || eid;

/** Live numbers from Home Assistant's states (the server recomputes everything when a button is pressed). */
export function liveCounts(app, g) {
  let on = 0, unavailable = 0, missing = 0;
  for (const e of g.members) {
    const s = app._hass.states[e]?.state;
    if (s === undefined) missing += 1; else if (UNAV.includes(s)) unavailable += 1; else if (s === "on") on += 1;
  }
  return { on, unavailable, missing, total: g.members.length, available: g.members.length - unavailable - missing };
}

// ------------------------------------------------------------------ run, with the server's confirmation
export async function runGroup(app, gid, action) {
  const { t } = app, s = st(app), g = s.data?.groups?.find((x) => x.id === gid);
  if (!g || s.busy) return;
  s.busy = gid; app.render();
  try {
    const pv = await app.callWS({ type: "infinitix/scenario_ext/group_preview", group_id: gid, action });
    if (pv.nothing) { app.toast(t("grp_none_available"), true); return; }
    let confirm = false;
    if (pv.confirm.length) {
      const lines = [t(pv.resolved === "on" ? "grp_will_on" : "grp_will_off", { n: pv.targets, name: g.name })];
      if (pv.partial) lines.push(t("grp_partial_warn", { skipped: pv.skipped.filter((x) => !x.reason.startsWith("already_")).length }));
      lines.push(t("grp_why") + " " + pv.confirm.map((w) => t("grp_why_" + w)).join(", "));
      const r = await app._confirm(lines.join("\n"), { danger: false });
      if (!r.ok) return;
      confirm = true;
    }
    const res = await app.callWS({ type: "infinitix/scenario_ext/group_run", group_id: gid, action, confirm });
    const o = res.operation, c = o.counts;
    app.toast(t("grp_result", { ok: c.succeeded, failed: c.failed, skipped: c.skipped }), o.result === "failed" || o.result === "partial");
  } catch (e) {
    app.toast(e?.code === "busy" ? t("grp_busy") : (e?.message || t("failed")), true);
  } finally { s.busy = null; app.render(); }
}

// ------------------------------------------------------------------ home screen tiles (every signed-in user)
export function groupsHTML(app) {
  const s = st(app), { t } = app;
  if (app._wiz || app._hass.__demo || !app._cfg) return "";
  if (!s.loaded && !s.loading) loadGroups(app);
  const gs = s.data?.enabled ? s.data.groups || [] : [];
  if (!gs.length) return "";
  const tiles = gs.map((g) => {
    const c = liveCounts(app, g), next = c.available === 0 ? "" : c.on > 0 ? "off" : "on", busy = s.busy === g.id;
    const sub = c.available === 0 ? t("grp_none_available") : t(next === "off" ? "grp_press_off" : "grp_press_on");
    const warn = c.unavailable + c.missing ? ` · ${esc(t("grp_unavail", { n: c.unavailable + c.missing }))}` : "";
    return `<div class="grp-tile ${c.on ? "on" : ""} ${busy ? "busy" : ""}" data-gid="${esc(g.id)}">
      <button class="grp-main" data-act="grp-run" data-action="toggle" ${s.busy ? "disabled" : ""} aria-label="${esc(g.name)}: ${esc(sub)}">
        <span class="grp-ic" aria-hidden="true">${esc(g.icon || "💡")}</span><span class="grp-nm">${esc(g.name)}</span>
        <span class="grp-st">${esc(t("grp_on_of", { on: c.on, total: c.total }))}${warn}</span><span class="grp-hint muted small">${esc(sub)}</span></button>
      <div class="grp-btns"><button class="btn" data-act="grp-run" data-action="on" ${s.busy ? "disabled" : ""}>${esc(t("grp_all_on"))}</button><button class="btn" data-act="grp-run" data-action="off" ${s.busy ? "disabled" : ""}>${esc(t("grp_all_off"))}</button></div></div>`;
  }).join("");
  return `<h2>${esc(t("grp_title"))}</h2><div class="grp-row">${tiles}</div>`;
}

// ------------------------------------------------------------------ management page (technician)
const modal = (app, o) => app.openModal(o);
const checks = (app, list, picked) => list.map((e) => `<label class="grp-pick"><input type="checkbox" class="chk" data-gm="${esc(e.entity_id)}" ${picked.includes(e.entity_id) ? "checked" : ""}> <span>${esc(devName(app, e.entity_id))}</span> <small class="muted" dir="ltr">${esc(e.entity_id)}</small></label>`).join("");

function candidates(app, excluded) {
  const ex = new Set(excluded.map((x) => x.entity_id));
  return (app._inv?.entities || []).filter((e) => ALLOWED.includes(dom(e.entity_id)) && !e.default_hidden && !ex.has(e.entity_id));
}

export function groupsPageHTML(app) {
  const s = st(app), { t } = app;
  const head = `<div class="row spread"><h1>${esc(t("grp_page"))}</h1><button class="btn" data-act="s-td">${esc(t("td_title"))}</button></div>`;
  if (!s.loaded) { loadGroups(app); return `<div class="page">${head}<div class="em-cards em-skel" aria-busy="true"><div class="em-card"><small>&nbsp;</small><b>&nbsp;</b></div></div></div>`; }
  const d = s.data;
  if (!d || !d.can_manage) return `<div class="page">${head}<div class="empty">${esc(s.err || t("dmg_locked"))}</div></div>`;
  const on = d.enabled;
  const sw = `<div class="note">${esc(t("grp_note"))}</div>
    <div class="dmg-rt"><b>${esc(t("dmg_rt_state"))}:</b> <span class="dmg-badge ${on ? "dmg-published" : "dmg-never"}">${esc(t(on ? "dmg_rt_on" : "dmg_rt_off"))}</span>
      <button class="btn ${on ? "danger" : "primary"}" data-act="grp-flag" data-on="${on ? "" : "1"}">${esc(t(on ? "grp_turn_off" : "grp_turn_on"))}</button></div>
    <p class="muted small">${esc(t(on ? "grp_on_d" : "grp_off_d"))}</p>`;
  if (!on) return `<div class="page">${head}${sw}${downgradeHTML(app, d)}</div>`;
  const rows = (d.groups || []).map((g) => {
    const c = liveCounts(app, g);
    return `<li class="dmg-row" data-gid="${esc(g.id)}"><div class="dmg-main"><div class="dmg-tl"><span aria-hidden="true">${esc(g.icon || "💡")}</span> <b>${esc(g.name)}</b>${g.whole_home ? ` <span class="dmg-badge dmg-def">${esc(t("grp_whole_home"))}</span>` : ""}</div>
      <small class="muted">${esc(t("grp_on_of", { on: c.on, total: c.total }))} · ${esc(t("grp_avail", { a: c.available, u: c.unavailable, m: c.missing }))}${g.in_use.length ? ` · ${esc(t("grp_in_use", { names: g.in_use.join(", ") }))}` : ""}</small></div>
      <div class="dmg-btns"><button class="btn" data-act="grp-run" data-action="on">${esc(t("grp_all_on"))}</button><button class="btn" data-act="grp-run" data-action="off">${esc(t("grp_all_off"))}</button><button class="btn" data-act="grp-run" data-action="toggle">${esc(t("grp_toggle"))}</button>
        <button class="btn" data-act="grp-edit">${esc(t("edit"))}</button><button class="btn danger" data-act="grp-del">${esc(t("remove"))}</button></div></li>`;
  }).join("");
  const ex = (d.excluded || []).map((x) => `<li class="dmg-row"><div class="dmg-main"><b>${esc(devName(app, x.entity_id))}</b> <small class="muted" dir="ltr">${esc(x.entity_id)}</small><small class="muted">${esc(x.reason || "")}</small></div>
      <div class="dmg-btns"><button class="btn" data-act="grp-ex-del" data-eid="${esc(x.entity_id)}">${esc(t("grp_ex_remove"))}</button></div></li>`).join("");
  return `<div class="page dmg-page">${head}${sw}
    <h2>${esc(t("grp_groups"))}</h2>${rows ? `<ul class="dmg-list">${rows}</ul>` : `<div class="empty"><p>${esc(t("grp_empty"))}</p></div>`}
    <div class="row"><button class="btn primary" data-act="grp-new">${esc(t("grp_new"))}</button></div>
    <h2>${esc(t("grp_ex_title"))}</h2><p class="muted small">${esc(t("grp_ex_d"))}</p>${ex ? `<ul class="dmg-list">${ex}</ul>` : ""}
    <div class="row"><button class="btn" data-act="grp-ex-add">${esc(t("grp_ex_add"))}</button></div>
    ${downgradeHTML(app, d)}</div>`;
}

function downgradeHTML(app, d) {
  const { t } = app;
  return `<h2>${esc(t("grp_dg_title"))}</h2><p class="muted small">${esc(t("grp_dg_d"))}</p>
    <div class="row"><button class="btn" data-act="grp-dg">${esc(t("grp_dg_btn"))}</button></div>
    ${d.downgrade?.last_backup ? `<p class="muted small">${esc(t("grp_dg_last", { file: d.downgrade.last_backup.file }))}</p>` : ""}`;
}

function groupModal(app, g) {
  const { t } = app, d = st(app).data;
  const cand = candidates(app, d.excluded || []).sort((a, b) => devName(app, a.entity_id).localeCompare(devName(app, b.entity_id)));
  const pick = g?.members || [];
  const room = (eid) => roomName((app._cfg?.rooms || []).find((r) => r.id === app._cfg?.entities?.[eid]?.room), t);
  modal(app, {
    title: g ? t("grp_edit") : t("grp_new"),
    body: `<div class="field"><label class="label">${esc(t("dmg_name"))}</label><input class="input" data-mf="name" value="${esc(g?.name || "")}" maxlength="40" autocomplete="off"></div>
      <div class="field"><label class="label">${esc(t("grp_members"))}</label><p class="muted small">${esc(t("grp_members_d"))}</p>
      <div class="grp-picklist" id="grp-picklist">${checks(app, cand, pick) || `<p class="muted">${esc(t("grp_no_candidates"))}</p>`}</div></div>
      <label class="check"><input type="checkbox" data-mf="whole" ${g?.whole_home ? "checked" : ""}> ${esc(t("grp_whole_home_opt"))}</label>
      <label class="check"><input type="checkbox" data-mf="confirm_off" ${g?.confirm_off ? "checked" : ""}> ${esc(t("grp_confirm_off_opt"))}</label>`,
    actions: [{ id: "no", label: t("cancel") }, { id: "ok", label: t("save"), cls: "primary" }],
    onAction: async (id, form) => {
      if (id !== "ok") return true;
      const members = [...app._overlay.querySelectorAll("[data-gm]")].filter((x) => x.checked).map((x) => x.dataset.gm);
      try {
        st(app).data = await app.callWS({ type: "infinitix/scenario_ext/group_save", ...(g ? { group_id: g.id } : {}), group: { name: form.name, members, whole_home: !!form.whole, confirm_off: !!form.confirm_off, icon: g?.icon || "" } });
        app.toast(t("dmg_saved")); app.closeModal(); app.render();
      } catch (e) { app.toast(e?.message || t("failed"), true); }
      return false;
    },
  });
}

export async function groupsAct(app, act, el) {
  const s = st(app), { t } = app, gid = el?.closest("[data-gid]")?.dataset.gid;
  if (!s.data) return loadGroups(app, true);
  const guard = async (fn) => { try { s.data = await fn(); } catch (e) { app.toast(e?.message || t("failed"), true); } app.render(); };
  switch (act) {
    case "grp-run": return runGroup(app, gid, el.dataset.action);
    case "grp-new": return groupModal(app, null);
    case "grp-edit": return groupModal(app, s.data.groups.find((x) => x.id === gid));
    case "grp-del": {
      const g = s.data.groups.find((x) => x.id === gid);
      const r = await app._confirm(t("grp_del_q", { name: g.name }), { danger: true });
      if (!r.ok) return undefined;
      return guard(() => app.callWS({ type: "infinitix/scenario_ext/group_delete", group_id: gid, confirm: true }));
    }
    case "grp-flag": {
      const on = !!el.dataset.on, r = await app._confirm(t(on ? "grp_q_on" : "grp_q_off"), { danger: !on });
      if (!r.ok) return undefined;
      await guard(() => app.callWS({ type: "infinitix/scenario_ext/flag_set", enabled: on, confirm: true }));
      resetScenariosHook(app);
      return loadGroups(app, true);  // fresh state (and a render) for the new switch position
    }
    case "grp-ex-add": {
      const cur = new Set((s.data.excluded || []).map((x) => x.entity_id));
      const list = (app._inv?.entities || []).filter((e) => ["switch", "light", "fan", "input_boolean"].includes(dom(e.entity_id)) && !cur.has(e.entity_id)).sort((a, b) => devName(app, a.entity_id).localeCompare(devName(app, b.entity_id)));
      return modal(app, {
        title: t("grp_ex_add"),
        body: `<div class="field"><label class="label">${esc(t("grp_ex_pick"))}</label><select class="input" data-mf="eid">${list.map((e) => `<option value="${esc(e.entity_id)}">${esc(devName(app, e.entity_id))} (${esc(e.entity_id)})</option>`).join("")}</select></div>
          <div class="field"><label class="label">${esc(t("grp_ex_reason"))}</label><input class="input" data-mf="reason" maxlength="80" placeholder="${esc(t("grp_ex_reason_ph"))}"></div>`,
        actions: [{ id: "no", label: t("cancel") }, { id: "ok", label: t("grp_ex_add"), cls: "primary" }],
        onAction: async (id, form) => {
          if (id !== "ok") return true;
          if (!form.eid) return false;
          try { s.data = await app.callWS({ type: "infinitix/scenario_ext/excluded_set", entity_id: form.eid, excluded: true, reason: form.reason || "" }); app.closeModal(); app.render(); } catch (e) { app.toast(e?.message || t("failed"), true); }
          return false;
        },
      });
    }
    case "grp-ex-del": return guard(() => app.callWS({ type: "infinitix/scenario_ext/excluded_set", entity_id: el.dataset.eid, excluded: false }));
    case "grp-dg": {
      let rep;
      try { rep = await app.callWS({ type: "infinitix/scenario_ext/downgrade_preview" }); } catch (e) { return app.toast(e?.message || t("failed"), true); }
      const list = rep.scenarios.map((x) => `<li>${esc(x.name)} <small class="muted">(${esc(x.uses.map((u) => t("grp_use_" + u)).join(", "))})</small></li>`).join("") || `<li class="muted">${esc(t("grp_dg_none"))}</li>`;
      return modal(app, {
        title: t("grp_dg_title"),
        body: `<p>${esc(t("grp_dg_will"))}</p><ul>${list}</ul><p class="muted small">${esc(rep.config_scenarios_valid_for_older_versions ? t("grp_dg_valid") : t("grp_dg_invalid"))}</p>`,
        actions: [{ id: "no", label: t("cancel") }, { id: "ok", label: t("grp_dg_go"), cls: "danger" }],
        onAction: async (id) => {
          if (id !== "ok") return true;
          try {
            const r = await app.callWS({ type: "infinitix/scenario_ext/downgrade_prepare", confirm: true });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([r.content], { type: "application/json" })); a.download = r.file; a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 4000);
            app.toast(t("grp_dg_done", { file: r.file })); app.closeModal();
            resetGroups(app); loadGroups(app, true);
          } catch (e) { app.toast(e?.message || t("failed"), true); }
          return false;
        },
      });
    }
    default: return undefined;
  }
}

// the scenario screen keeps its own copy of the extended scenarios; after the switch it must reload
function resetScenariosHook(app) { app._sc = null; app._quick = null; app._grp = null; }
