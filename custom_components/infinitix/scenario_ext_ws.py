"""WebSocket API for toggle, groups and extended scenarios (0.42.0).

Managing (groups, exclusions, extended scenarios, the switch, the downgrade tool): an administrator with the technician login open.
Reading a group's state and running a group: any signed-in user, but only the members HA lets THAT user control, and a run that
needs confirmation is refused on the server until ``confirm`` is true."""

from __future__ import annotations

import json
import re

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import Context, HomeAssistant, callback
from homeassistant.exceptions import Unauthorized

from . import scenario_ext as ext
from .const import DOMAIN

_ID = vol.All(str, vol.Length(min=1, max=64))


def _store(hass: HomeAssistant) -> ext.ExtStore | None:
    return hass.data.get(DOMAIN, {}).get("scenario_ext")


def _manager(hass):
    return hass.data[DOMAIN]["manager"]


def _manage_ok(hass, connection) -> bool:
    from . import permissions, technician

    cfg = _manager(hass).data
    return bool(connection.user.is_admin and technician.allowed(hass, cfg, connection.user.id) and permissions.allowed(cfg, connection.user, "scenes"))


def _tech(func):
    def wrapper(hass, connection, msg):
        if not _manage_ok(hass, connection):
            raise Unauthorized()
        return func(hass, connection, msg)

    wrapper.__name__ = func.__name__
    wrapper._hass_callback = getattr(func, "_hass_callback", False)  # keep HA's own marker when the wrapped handler is a callback
    return wrapper


def _note(hass, connection, action: str, detail: str = "", ok: bool = True) -> None:
    from .websocket_api import _note as note

    note(hass, connection, "config", action, detail, ok)


def _ready(hass, connection, msg):
    st = _store(hass)
    if st is None:
        connection.send_error(msg["id"], "unavailable", "scenario extensions are not loaded")
    return st


def _room_of(hass):
    ents = (_manager(hass).data.get("entities") or {})
    return lambda eid: (ents.get(eid) or {}).get("room") or ""


def _group_view(st: ext.ExtStore, g, hass) -> dict:
    states = st.states(g["members"])
    ex = ext.excluded_ids(st.data)
    plan = ext.plan_group(states, g["members"], ex, "toggle")
    missing = sum(s is None for s in states.values())
    unavailable = sum(1 for s in states.values() if s in ext.UNAVAILABLE and s is not None)
    return {**{k: g[k] for k in ("id", "name", "icon", "members", "whole_home", "confirm_off")},
            "on": plan["on"], "total": len(g["members"]), "available": plan["available"], "missing": missing, "unavailable": unavailable,
            "next": plan["resolved"], "in_use": ext.users_of_group(st.data, g["id"])}


def _view(hass, connection, st: ext.ExtStore) -> dict:
    manage = _manage_ok(hass, connection)
    out = {"enabled": st.enabled, "can_manage": manage, "store": st.state}
    if not st.enabled and not manage:
        return out
    runner = hass.data[DOMAIN].get("runner")
    out["groups"] = [_group_view(st, g, hass) for g in st.data["groups"]]
    out["scenarios"] = [{**(sc if manage or not sc.get("camera") else {k: v for k, v in sc.items() if k != "camera"} | {"last_run": None, "hidden": True}), "next_run": runner.next_run(sc) if runner and sc.get("enabled") and st.enabled else None, "editable": manage} for sc in st.data["scenarios"]]
    if manage:
        out["excluded"] = st.data["settings"]["excluded"]
        out["downgrade"] = st.data["downgrade"]
    return out


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/state"})
@callback
def ws_state(hass, connection, msg) -> None:
    if (st := _ready(hass, connection, msg)) is None:
        return
    connection.send_result(msg["id"], _view(hass, connection, st))


def _fail(connection, msg, err: ext.ExtError) -> None:
    connection.send_error(msg["id"], err.code, err.message)


async def _change(hass, connection, msg, action: str, fn, detail=lambda r: ""):
    """Apply a change under the store's lock; audit it; answer with the fresh view."""
    st = _ready(hass, connection, msg)
    if st is None:
        return
    try:
        result = await st.async_mutate(fn)
    except ext.ExtError as err:
        _note(hass, connection, f"scenario_ext/{action}", err.code, ok=False)
        _fail(connection, msg, err)
        return
    _note(hass, connection, f"scenario_ext/{action}", detail(result))
    connection.send_result(msg["id"], _view(hass, connection, st))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/group_save", vol.Optional("group_id"): _ID, vol.Required("group"): dict})
@_tech
@websocket_api.async_response
async def ws_group_save(hass, connection, msg) -> None:
    uid = connection.user.name

    def fn(d):
        if msg.get("group_id"):
            g, before = ext.op_group_update(d, msg["group_id"], msg["group"])
            return f"{g['name']}: {','.join(before['members'])} -> {','.join(g['members'])}"
        g = ext.op_group_create(d, msg["group"], uid)
        return f"created {g['name']}: {','.join(g['members'])}"

    await _change(hass, connection, msg, "group_save", fn, lambda r: r)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/group_delete", vol.Required("group_id"): _ID, vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
async def ws_group_delete(hass, connection, msg) -> None:
    await _change(hass, connection, msg, "group_delete", lambda d: ext.op_group_delete(d, msg["group_id"]), lambda g: g["name"])


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/excluded_set", vol.Required("entity_id"): str, vol.Required("excluded"): bool,
                                  vol.Optional("reason", default=""): str})
@_tech
@websocket_api.async_response
async def ws_excluded_set(hass, connection, msg) -> None:
    who = connection.user.name
    await _change(hass, connection, msg, "excluded_set", lambda d: ext.op_excluded_set(d, msg["entity_id"], msg["excluded"], msg["reason"], who),
                  lambda r: f"{msg['entity_id']} excluded={msg['excluded']}")


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/flag_set", vol.Required("enabled"): bool, vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
async def ws_flag_set(hass, connection, msg) -> None:
    def fn(d):
        d["settings"]["enabled"] = msg["enabled"]

    await _change(hass, connection, msg, "flag_set", fn, lambda r: f"enabled={msg['enabled']}")
    if (runner := hass.data[DOMAIN].get("runner")) is not None:
        runner.async_reload()  # extended scenarios are armed or released at once


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/scenarios_save", vol.Required("scenarios"): list,
                                  vol.Optional("replaces", default=[]): [str]})
@_tech
@websocket_api.async_response
async def ws_scenarios_save(hass, connection, msg) -> None:
    """Save the extended scenarios; ``replaces`` lists ordinary scenarios that move here (removed in the same request, after the new
    copy is validated, so a refused save never loses the original)."""
    st = _ready(hass, connection, msg)
    if st is None:
        return
    if not st.enabled:
        connection.send_error(msg["id"], "disabled", "turn the feature on first")
        return
    mgr = _manager(hass)
    replaces = set(msg["replaces"])
    config_ids = {s["id"] for s in mgr.data.get("scenarios", [])} - replaces
    openings = hass.data[DOMAIN].get("openings")

    def change(d):
        old = list(d["scenarios"])
        result = ext.op_scenarios_save(d, msg["scenarios"], config_ids)
        if openings is not None and (names := openings.fresh(d["scenarios"], old)):
            raise ext.ExtError("opening_blocked", ", ".join(names))
        return result

    try:
        await st.async_mutate(change)
    except ext.ExtError as err:
        _note(hass, connection, "scenario_ext/scenarios_save", err.code, ok=False)
        _fail(connection, msg, err)
        return
    if replaces:
        mgr.data["scenarios"] = [s for s in mgr.data.get("scenarios", []) if s["id"] not in replaces]
        await mgr.async_save()
    if (runner := hass.data[DOMAIN].get("runner")) is not None:
        runner.async_reload()
    _note(hass, connection, "scenario_ext/scenarios_save", f"n={len(msg['scenarios'])} moved={len(replaces)}")
    connection.send_result(msg["id"], _view(hass, connection, st))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/scenario_run", vol.Required("scenario_id"): _ID})
@_tech
@websocket_api.async_response
async def ws_scenario_run(hass, connection, msg) -> None:
    st, runner = _ready(hass, connection, msg), hass.data[DOMAIN].get("runner")
    if st is None:
        return
    if not st.enabled or runner is None or not any(s["id"] == msg["scenario_id"] for s in st.data["scenarios"]):
        connection.send_error(msg["id"], "not_found", "no such extended scenario (or the feature is off)")
        return
    _note(hass, connection, "scenario_ext/scenario_run", msg["scenario_id"])
    res = await runner.async_run(msg["scenario_id"], reason=f"manual:{connection.user.name}", force=True)
    connection.send_result(msg["id"], {"last_run": res})


def _plan_for(hass, connection, st, msg):
    try:
        g = ext.find_group(st.data, msg["group_id"])
    except ext.ExtError as err:
        _fail(connection, msg, err)
        return None
    members = list(g["members"])
    plan = ext.plan_group(st.states(members), members, ext.excluded_ids(st.data), msg["action"])
    return g, plan, ext.confirm_reasons(g, plan, _room_of(hass))


_GROUP_CMD = {vol.Required("group_id"): _ID, vol.Required("action"): vol.In(ext.OPS)}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/group_preview", **_GROUP_CMD})
@callback
def ws_group_preview(hass, connection, msg) -> None:
    """What pressing would do right now (for the confirmation text): counts, resolved action, skipped members, why a confirmation is needed."""
    st = _ready(hass, connection, msg)
    if st is None:
        return
    if not st.enabled:
        connection.send_error(msg["id"], "disabled", "the feature is off")
        return
    got = _plan_for(hass, connection, st, msg)
    if got is None:
        return
    g, plan, why = got
    connection.send_result(msg["id"], {"group_id": g["id"], "name": g["name"], "resolved": plan["resolved"], "on": plan["on"], "total": plan["total"],
                                       "available": plan["available"], "targets": len(plan["targets"]), "skipped": plan["skipped"],
                                       "partial": plan["partial"], "nothing": plan["nothing"], "confirm": why})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/group_run", **_GROUP_CMD, vol.Optional("confirm", default=False): bool})
@websocket_api.async_response
async def ws_group_run(hass, connection, msg) -> None:
    st = _ready(hass, connection, msg)
    if st is None:
        return
    if not st.enabled:
        connection.send_error(msg["id"], "disabled", "the feature is off")
        return
    got = _plan_for(hass, connection, st, msg)
    if got is None:
        return
    g, plan, why = got
    if why and not msg["confirm"]:  # enforced here, whatever the screen did
        connection.send_error(msg["id"], "confirm_required", ",".join(why))
        return
    user = connection.user
    ctx = Context(user_id=user.id)
    try:
        op = await st.run_group(g["id"], msg["action"], who=user.name, context=ctx, allowed=lambda e: user.permissions.check_entity(e, "control"))
    except ext.ExtError as err:
        _note(hass, connection, "scenario_ext/group_run", f"{g['name']}: {err.code}", ok=False)
        _fail(connection, msg, err)
        return
    _note(hass, connection, "scenario_ext/group_run", f"{g['name']} {msg['action']}->{op['resolved']} {op['result']} {op['counts']} op={op['operation_id']}", ok=op["result"] in ("ok", "skipped"))
    connection.send_result(msg["id"], {"operation": {k: op[k] for k in ("operation_id", "result", "resolved", "counts", "members")}})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/toggle_entity", vol.Required("entity_id"): str})
@websocket_api.async_response
async def ws_toggle_entity(hass, connection, msg) -> None:
    """Toggle one entity (any signed-in user who may control it)."""
    st = _ready(hass, connection, msg)
    if st is None:
        return
    if not st.enabled:
        connection.send_error(msg["id"], "disabled", "the feature is off")
        return
    eid = str(msg["entity_id"]).lower()
    if not connection.user.permissions.check_entity(eid, "control"):
        raise Unauthorized()
    key = f"entity:{eid}"
    if key in st._busy:
        connection.send_error(msg["id"], "busy", "already running")
        return
    st._busy.add(key)
    try:
        res = await st.toggle_entity(eid, Context(user_id=connection.user.id))
    finally:
        st._busy.discard(key)
    _note(hass, connection, "scenario_ext/toggle_entity", f"{eid} {res.get('requested')} ok={res['ok']}", ok=res["ok"])
    connection.send_result(msg["id"], res)


# ------------------------------------------------------------------ downgrade tool
def _downgrade_checks(hass, st) -> dict:
    from .validation import ConfigError, validate_scenarios

    try:
        validate_scenarios(_manager(hass).data.get("scenarios", []))
        old_ok = True
    except ConfigError:
        old_ok = False
    return {**ext.downgrade_report(st.data), "config_scenarios_valid_for_older_versions": old_ok, "enabled": st.enabled}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/downgrade_preview"})
@_tech
@callback
def ws_downgrade_preview(hass, connection, msg) -> None:
    if (st := _ready(hass, connection, msg)) is None:
        return
    connection.send_result(msg["id"], _downgrade_checks(hass, st))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenario_ext/downgrade_prepare", vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
async def ws_downgrade_prepare(hass, connection, msg) -> None:
    """Full backup of both stores to a file (and in the answer, for download), the feature switched off, an audit entry.  Nothing is
    deleted or converted: extended scenarios already live in their own store, which older versions simply do not read."""
    st = _ready(hass, connection, msg)
    if st is None:
        return
    report = _downgrade_checks(hass, st)
    payload = {"exported_at": ext.now(), "scenario_ext": st.data, "config_scenarios": _manager(hass).data.get("scenarios", []), "report": report}
    text = json.dumps(payload, ensure_ascii=False, indent=1)
    stamp = re.sub(r"[^0-9]", "", ext.now())[:14]
    name = f"infinitix_scenarios_before_downgrade_{stamp}.json"
    path = hass.config.path("infinitix_backups", name)

    def write() -> None:
        import os

        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)

    await hass.async_add_executor_job(write)

    def fn(d):
        d["settings"]["enabled"] = False
        d["downgrade"]["last_backup"] = {"at": ext.now(), "file": name, "scenarios": len(d["scenarios"]), "groups": len(d["groups"])}

    await st.async_mutate(fn)
    if (runner := hass.data[DOMAIN].get("runner")) is not None:
        runner.async_reload()
    _note(hass, connection, "scenario_ext/downgrade_prepare", f"{name}: {len(report['scenarios'])} scenarios, {len(report['groups'])} groups")
    connection.send_result(msg["id"], {"file": name, "content": text, "report": report})


@callback
def async_register(hass: HomeAssistant) -> None:
    for cmd in (ws_state, ws_group_save, ws_group_delete, ws_excluded_set, ws_flag_set, ws_scenarios_save, ws_scenario_run, ws_group_preview,
                ws_group_run, ws_toggle_entity, ws_downgrade_preview, ws_downgrade_prepare):
        websocket_api.async_register_command(hass, cmd)
