"""Dashboards WebSocket API (0.39.0 stage A: reading; 0.40.0 stage B: create, rename, default, delete, drafts, publish).

* ``resolve`` is for every signed-in user and returns ONE dashboard (no history, no other dashboards).
* everything else is for an administrator with the technician login open, checked on the server.
Drafts and versions are fetched only when asked for, never with the app's first load."""

from __future__ import annotations

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import Unauthorized

from . import dashboards as dash
from .const import DOMAIN

_ID = vol.All(str, vol.Length(min=1, max=64))


def _store(hass: HomeAssistant) -> dash.DashboardStore | None:
    return hass.data.get(DOMAIN, {}).get("dashboards")


def _config(hass: HomeAssistant) -> dict:
    m = hass.data.get(DOMAIN, {}).get("manager")
    return m.data if m is not None else {}


def _tech(func):
    """Administrator, and the technician login when one is set (the same rule as every other management command)."""
    from . import permissions, technician

    def wrapper(hass, connection, msg):
        # administrator + technician login open + the "design" permission (administrators have it; a restriction would apply here)
        if (not connection.user.is_admin or not technician.allowed(hass, _config(hass), connection.user.id)
                or not permissions.allowed(_config(hass), connection.user, "design")):
            raise Unauthorized()
        return func(hass, connection, msg)

    wrapper.__name__ = func.__name__
    return wrapper


def _data(hass: HomeAssistant, connection, msg):
    st = _store(hass)
    if st is None or st.data is None:
        connection.send_error(msg["id"], "dashboards_unavailable", f"dashboards store is {st.state if st else 'not loaded'}")
        return None
    return st.data


_FALLBACK_LOGGED: dict[tuple[str, str], float] = {}


def _kiosk_allowed_user(hass, connection) -> bool:
    """An administrator whose technician login is open is never held by a kiosk lock (management and recovery stay possible)."""
    from . import technician

    return connection.user.is_admin and technician.allowed(hass, _config(hass), connection.user.id, refresh=False)


@websocket_api.websocket_command({
    vol.Required("type"): "infinitix/dashboards/resolve",
    vol.Optional("browser_id"): vol.All(str, vol.Length(max=64)),
    vol.Optional("traits"): dict,
    vol.Optional("preview"): _ID,
    vol.Optional("preview_version"): _ID,
})
@websocket_api.async_response
async def ws_resolve(hass, connection, msg) -> None:
    """The one dashboard this person gets on this device.  Only published content is ever returned, and only when the server
    feature flag ``runtime_enabled`` is on (or an administrator with the technician login previews one dashboard)."""
    import time

    st = _store(hass)
    user = connection.user
    exempt = _kiosk_allowed_user(hass, connection)
    bid = msg.get("browser_id")
    try:
        bid = dash.valid_browser_id(bid) if bid else None
    except dash.DashboardError:
        bid = None
    data = st.data if st and st.state != "degraded" else None
    if bid and data is not None and dash.device_due(data, bid):
        try:
            await st.async_mutate(lambda d: dash.touch_device(d, bid, msg.get("traits")))  # no audit entry: it is bookkeeping
        except Exception:  # noqa: BLE001 - registering a device must never stop the app from loading
            pass
        data = st.data
    flag = bool(data and (data.get("settings") or {}).get("runtime_enabled"))
    pver = msg.get("preview_version") if exempt else None
    preview = msg.get("preview") if exempt else None
    base = {"runtime_enabled": flag, "preview": bool(preview), "preview_denied": bool(msg.get("preview")) and not exempt, "applied": False,
            "source": "disabled", "dashboard_id": None, "published_version_id": None, "reason": "runtime_disabled", "fallback_used": False,
            "kiosk_mode": False, "kiosk_exempt": False, "permissions": {"can_exit_kiosk": exempt}, "schema_version": None,
            "name": None, "content": None, "assignment": None, "suggestion": None}
    if not flag and not preview and not pver:
        connection.send_result(msg["id"], base)
        return
    if pver:  # an old version, shown read-only to the technician (never applied for anybody else, never stored)
        base["preview"] = True
        res = dash.resolve_version_preview(data, _config(hass), pver, user.id, user.is_admin)
    else:
        res = dash.resolve(data, _config(hass), user_id=user.id, is_admin=user.is_admin, browser_id=bid, traits=msg.get("traits"), only=preview)
    d = res["dashboard"] or {}
    applied = res["source"] in ("device", "user", "role", "property_default", "preview")
    a = res["assignment"] or {}
    kiosk = bool(a.get("kiosk_mode")) and applied and res["source"] == "device"
    out = {**base, "applied": applied, "source": res["source"], "reason": res["reason"], "fallback_used": res["fallback_used"], "suggestion": res["suggestion"],
           "assignment": res["assignment"], "kiosk_mode": kiosk and not exempt, "kiosk_exempt": kiosk and exempt}
    out["permissions"] = {"can_exit_kiosk": exempt, "can_change_dashboard": not a.get("locked")}
    if applied:
        out.update(dashboard_id=d.get("id"), published_version_id=d.get("current_version_id"), schema_version=(d.get("content") or {}).get("schema_version"),
                   name=d.get("name"), content=d.get("content"))
    if res["fallback_used"] and res["source"] != "preview":
        key, now = (user.id, res["reason"]), time.monotonic()
        if now - _FALLBACK_LOGGED.get(key, -4000) > 3600:  # once an hour per person and reason: enough to see it, not enough to flood
            _FALLBACK_LOGGED[key] = now
            import logging

            logging.getLogger(__name__).warning("dashboard fallback for user %s: %s", user.id, res["reason"])
            log = hass.data.get(DOMAIN, {}).get("audit")
            if log is not None:
                log.record("config", "dashboards/fallback", user_id=user.id, user_name=user.name, detail=res["reason"], ok=False)
    if not user.is_admin and out["fallback_used"]:
        out["reason"] = "fallback"  # a normal user never learns why (dashboard names, damage, assignments stay with the technician)
    connection.send_result(msg["id"], out)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/status"})
@callback
def ws_status(hass, connection, msg) -> None:
    from . import technician

    if not connection.user.is_admin or not technician.allowed(hass, _config(hass), connection.user.id):
        raise Unauthorized()
    st = _store(hass)
    connection.send_result(msg["id"], st.status() if st else {"state": "not_loaded"})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/list"})
@_tech
@callback
def ws_list(hass, connection, msg) -> None:
    if (data := _data(hass, connection, msg)) is not None:
        connection.send_result(msg["id"], {"property": data["property"], "settings": data.get("settings"),
                                           "dashboards": [dash.summary(d, data) for d in data["dashboards"]]})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/get", vol.Required("dashboard_id"): _ID, vol.Optional("with_draft", default=False): bool})
@_tech
@callback
def ws_get(hass, connection, msg) -> None:
    if (data := _data(hass, connection, msg)) is None:
        return
    d = next((x for x in data["dashboards"] if x["id"] == msg["dashboard_id"]), None)
    if d is None:
        connection.send_error(msg["id"], "not_found", "no such dashboard")
        return
    out = {**dash.summary(d, data), "content": d["content"]}
    if msg["with_draft"]:
        out["draft"] = data["drafts"].get(d["id"])
    connection.send_result(msg["id"], out)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/versions", vol.Required("dashboard_id"): _ID})
@_tech
@callback
def ws_versions(hass, connection, msg) -> None:
    if (data := _data(hass, connection, msg)) is None:
        return
    vs = sorted((v for v in data["versions"] if v["dashboard_id"] == msg["dashboard_id"]), key=lambda v: v.get("version_number", 0), reverse=True)
    connection.send_result(msg["id"], {"versions": [dash.version_summary(v) for v in vs], "settings": data.get("settings")})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/assignments"})
@_tech
@callback
def ws_assignments(hass, connection, msg) -> None:
    if (data := _data(hass, connection, msg)) is None:
        return
    names = {d["id"]: d["name"] for d in data["dashboards"]}
    rows = [{**a, "dashboard_name": names.get(a["dashboard_id"]), "status": dash.assignment_status(data, a)} for a in data["assignments"]]
    connection.send_result(msg["id"], {"assignments": rows, "runtime_enabled": bool((data.get("settings") or {}).get("runtime_enabled"))})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/devices"})
@_tech
@callback
def ws_devices(hass, connection, msg) -> None:
    """Registered devices with their assignment (the full browser id is only for the commands; screens show it shortened)."""
    if (data := _data(hass, connection, msg)) is None:
        return
    names = {d["id"]: d["name"] for d in data["dashboards"]}
    out = []
    for dev in data["devices"]:
        a = next((x for x in data["assignments"] if x.get("browser_id") == dev["browser_id"]), None)
        out.append({**dev, "short_id": dash.short_id(dev["browser_id"]),
                    "assignment": None if a is None else {**dash._public_assignment(a), "dashboard_id": a["dashboard_id"], "dashboard_name": names.get(a["dashboard_id"]),
                                                          "status": dash.assignment_status(data, a)}})
    connection.send_result(msg["id"], {"devices": out, "runtime_enabled": bool((data.get("settings") or {}).get("runtime_enabled"))})


# ---------------------------------------------------------------- stage B: changes (administrator + technician login, checked here)

def _audit_note(hass, connection, action: str, d: dict | None, ok: bool = True, extra: str = "") -> None:
    log = hass.data.get(DOMAIN, {}).get("audit")
    if log is not None:
        detail = f"{d['name']} ({d['id'][:8]})" if d else ""
        log.record("config", f"dashboards/{action}", user_id=connection.user.id, user_name=connection.user.name, detail=(detail + " " + extra).strip(), ok=ok)


def _write(action: str, audit: bool = True):
    """Decorator for a change command: ``fn(data, msg, user_id)`` runs on a copy, is written, then the result is sent."""
    def deco(fn):
        async def handler(hass, connection, msg):
            st = _store(hass)
            if st is None or st.data is None or st.state == "degraded":
                connection.send_error(msg["id"], "dashboards_unavailable", f"dashboards store is {st.state if st else 'not loaded'}")
                return
            try:
                out = await st.async_mutate(lambda data: fn(hass, data, msg, connection.user.id))
            except dash.DashboardError as err:
                _audit_note(hass, connection, action, None, ok=False, extra=err.code)
                connection.send_error(msg["id"], err.code, str(err))
                return
            except Exception as err:  # noqa: BLE001 - a failed write must be reported, not crash the connection
                connection.send_error(msg["id"], "save_failed", str(err))
                return
            if audit:
                _audit_note(hass, connection, action, out.get("_dashboard"))
            out.pop("_dashboard", None)
            connection.send_result(msg["id"], out)

        handler.__name__ = fn.__name__
        return handler
    return deco


def _sum(data, d):
    return {"_dashboard": d, "dashboard": dash.summary(d, data), "default_id": next((x["id"] for x in data["dashboards"] if x.get("is_default")), None)}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/create", vol.Required("name"): str, vol.Optional("description", default=""): str,
                                  vol.Optional("base_dashboard_id"): _ID})
@_tech
@websocket_api.async_response
@_write("create")
def ws_create(hass, data, msg, uid):
    return _sum(data, dash.op_create(data, msg["name"], msg["description"], msg.get("base_dashboard_id"), uid))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/update"
                                  , vol.Required("dashboard_id"): _ID, vol.Optional("name"): str, vol.Optional("description"): str})
@_tech
@websocket_api.async_response
@_write("update")
def ws_update(hass, data, msg, uid):
    return _sum(data, dash.op_update_meta(data, msg["dashboard_id"], msg.get("name"), msg.get("description")))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/set_default", vol.Required("dashboard_id"): _ID, vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("set_default")
def ws_set_default(hass, data, msg, uid):
    return _sum(data, dash.op_set_default(data, msg["dashboard_id"]))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/delete", vol.Required("dashboard_id"): _ID, vol.Required("confirm"): True,
                                  vol.Required("confirm_name"): str})
@_tech
@websocket_api.async_response
@_write("delete")
def ws_delete(hass, data, msg, uid):
    d = dash.op_delete(data, msg["dashboard_id"], msg["confirm_name"], uid)
    return {"_dashboard": d, "deleted": d["id"]}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/draft_save", vol.Required("dashboard_id"): _ID, vol.Required("content"): dict})
@_tech
@websocket_api.async_response
@_write("draft_save", audit=False)
def ws_draft_save(hass, data, msg, uid):
    draft = dash.op_draft_save(data, msg["dashboard_id"], msg["content"], uid)
    return {"draft": draft}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/draft_discard", vol.Required("dashboard_id"): _ID, vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("draft_discard")
def ws_draft_discard(hass, data, msg, uid):
    dash.op_draft_discard(data, msg["dashboard_id"])
    return {"_dashboard": dash.find(data, msg["dashboard_id"]), "draft": None}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/publish", vol.Required("dashboard_id"): _ID, vol.Required("confirm"): True,
                                  vol.Required("request_id"): vol.All(str, vol.Length(min=8, max=64)),
                                  vol.Optional("name", default=""): str, vol.Optional("comment", default=""): str})
@_tech
@websocket_api.async_response
async def ws_publish(hass, connection, msg):
    """Idempotent: the same ``request_id`` answers with the first result and never creates a second version."""
    st = _store(hass)
    if st is None or st.data is None or st.state == "degraded":
        connection.send_error(msg["id"], "dashboards_unavailable", f"dashboards store is {st.state if st else 'not loaded'}")
        return
    rid = msg["request_id"]
    if rid in st.requests:
        connection.send_result(msg["id"], {**st.requests[rid], "repeated": True})
        return
    from .dashboards import assets_from_config

    def run(data):
        ver, pruned = dash.op_publish(data, msg["dashboard_id"], msg["name"], msg["comment"], connection.user.id, assets_from_config(_config(hass)))
        d = dash.find(data, msg["dashboard_id"])
        return {**_sum(data, d), "version": dash.version_summary(ver), "pruned": pruned}

    try:
        out = await st.async_mutate(run)
    except dash.DashboardError as err:
        _audit_note(hass, connection, "publish", None, ok=False, extra=err.code)
        connection.send_error(msg["id"], err.code, str(err))
        return
    except Exception as err:  # noqa: BLE001
        connection.send_error(msg["id"], "save_failed", str(err))
        return
    _audit_note(hass, connection, "publish", out.pop("_dashboard"), extra=f"v{out['version']['version_number']}")
    st.requests[rid] = out
    for old in list(st.requests)[:-50]:
        del st.requests[old]
    connection.send_result(msg["id"], out)


# ---------------------------------------------------------------- stage D: versions

@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/version_get", vol.Required("dashboard_id"): _ID, vol.Required("version_id"): _ID})
@_tech
@callback
def ws_version_get(hass, connection, msg) -> None:
    if (data := _data(hass, connection, msg)) is None:
        return
    try:
        v = dash.find_version(data, msg["version_id"], msg["dashboard_id"])
    except dash.DashboardError as err:
        connection.send_error(msg["id"], err.code, str(err))
        return
    d = dash.find(data, msg["dashboard_id"])
    cur = dash.assets_from_config(_config(hass))
    connection.send_result(msg["id"], {"version": dash.version_summary(v), "content": v["content"], "live_content": d["content"], "is_live": v["version_id"] == d.get("current_version_id"),
                                       "changes_vs_live": dash.count_changes(d["content"], v["content"]), "images_not_restored": dash.assets_changed(v, cur)})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/save_as", vol.Required("dashboard_id"): _ID, vol.Required("name"): str,
                                  vol.Optional("comment", default=""): str})
@_tech
@websocket_api.async_response
@_write("save_as")
def ws_save_as(hass, data, msg, uid):
    ver, pruned = dash.op_save_as(data, msg["dashboard_id"], msg["name"], msg["comment"], uid, dash.assets_from_config(_config(hass)))
    return {**_sum(data, dash.find(data, msg["dashboard_id"])), "version": dash.version_summary(ver), "pruned": pruned}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/version_update", vol.Required("dashboard_id"): _ID, vol.Required("version_id"): _ID,
                                  vol.Optional("name"): str, vol.Optional("comment"): str})
@_tech
@websocket_api.async_response
@_write("version_update")
def ws_version_update(hass, data, msg, uid):
    v = dash.op_version_update(data, msg["dashboard_id"], msg["version_id"], msg.get("name"), msg.get("comment"))
    return {"_dashboard": dash.find(data, msg["dashboard_id"]), "version": dash.version_summary(v)}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/version_protect", vol.Required("dashboard_id"): _ID, vol.Required("version_id"): _ID,
                                  vol.Required("protected"): bool, vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("version_protect")
def ws_version_protect(hass, data, msg, uid):
    v = dash.op_protect(data, msg["dashboard_id"], msg["version_id"], msg["protected"])
    return {"_dashboard": dash.find(data, msg["dashboard_id"]), "version": dash.version_summary(v)}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/version_delete", vol.Required("dashboard_id"): _ID, vol.Required("version_id"): _ID,
                                  vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("version_delete")
def ws_version_delete(hass, data, msg, uid):
    v = dash.op_version_delete(data, msg["dashboard_id"], msg["version_id"])
    return {"_dashboard": dash.find(data, msg["dashboard_id"]), "deleted": v["version_id"]}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/version_restore", vol.Required("dashboard_id"): _ID, vol.Required("version_id"): _ID,
                                  vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("version_restore")
def ws_version_restore(hass, data, msg, uid):
    out = dash.op_restore(data, msg["dashboard_id"], msg["version_id"], uid, dash.assets_from_config(_config(hass)))
    return {"_dashboard": dash.find(data, msg["dashboard_id"]), **out}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/assign", vol.Required("target"): dict, vol.Required("dashboard_id"): _ID,
                                  vol.Optional("kiosk_mode"): bool, vol.Optional("locked"): bool, vol.Optional("orientation"): str, vol.Optional("device_profile"): str})
@_tech
@websocket_api.async_response
@_write("assign")
def ws_assign(hass, data, msg, uid):
    r = dash.op_assign(data, msg["target"], msg["dashboard_id"], uid, kiosk_mode=msg.get("kiosk_mode"), locked=msg.get("locked"),
                       orientation=msg.get("orientation"), device_profile=msg.get("device_profile"))
    r["_dashboard"] = dash.find(data, msg["dashboard_id"])
    return r


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/unassign", vol.Required("assignment_id"): _ID, vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("unassign")
def ws_unassign(hass, data, msg, uid):
    a = dash.op_unassign(data, msg["assignment_id"])
    return {"removed": a["assignment_id"], "_dashboard": dash.find(data, a["dashboard_id"])}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/device_update", vol.Required("browser_id"): _ID, vol.Optional("name"): str, vol.Optional("active"): bool})
@_tech
@websocket_api.async_response
@_write("device_update")
def ws_device_update(hass, data, msg, uid):
    dev = dash.op_device_update(data, msg["browser_id"], msg.get("name"), msg.get("active"))
    return {"device": {**dev, "short_id": dash.short_id(dev["browser_id"])}, "_dashboard": {"name": f"device {dev['name'] or dash.short_id(dev['browser_id'])}", "id": dev["browser_id"]}}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/device_delete", vol.Required("browser_id"): _ID, vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("device_delete")
def ws_device_delete(hass, data, msg, uid):
    dev, removed = dash.op_device_delete(data, msg["browser_id"])
    return {"deleted": dev["browser_id"], "removed_assignments": len(removed), "_dashboard": {"name": f"device {dev['name'] or dash.short_id(dev['browser_id'])}", "id": dev["browser_id"]}}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/device_transfer", vol.Required("from_browser_id"): _ID, vol.Required("to_browser_id"): _ID, vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("device_transfer")
def ws_device_transfer(hass, data, msg, uid):
    a = dash.op_transfer(data, msg["from_browser_id"], msg["to_browser_id"], uid)
    return {"assignment": a, "_dashboard": dash.find(data, a["dashboard_id"])}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/kiosk_reset", vol.Required("browser_id"): _ID,
                                  vol.Required("mode"): vol.In(["remove_assignment", "disable_kiosk", "default_dashboard"]), vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("kiosk_reset")
def ws_kiosk_reset(hass, data, msg, uid):
    a = dash.op_kiosk_reset(data, msg["browser_id"], msg["mode"], uid)
    return {"mode": msg["mode"], "_dashboard": dash.find(data, a["dashboard_id"])}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/runtime_set", vol.Required("enabled"): bool, vol.Required("confirm"): True})
@_tech
@websocket_api.async_response
@_write("runtime_set")
def ws_runtime_set(hass, data, msg, uid):
    on = dash.op_runtime(data, msg["enabled"])
    return {"runtime_enabled": on, "_dashboard": {"name": "runtime " + ("on" if on else "off"), "id": "runtime0"}}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/dashboards/kiosk_exit", vol.Optional("password", default=""): str})
@websocket_api.async_response
async def ws_kiosk_exit(hass, connection, msg) -> None:
    """Leave kiosk mode on this browser with the technician password (any signed-in user: a wall display is often a normal user).
    The server only checks the password; kiosk is a display mode, not a security boundary.  No password set: nothing to check."""
    from . import technician

    cfg, uid = _config(hass), connection.user.id
    if technician.has_password(cfg):
        wait = technician.lockout_left(hass, uid)
        if wait:
            connection.send_error(msg["id"], "locked_out", f"too many attempts, wait {wait} s")
            return
        if not technician.check_password(msg.get("password", ""), cfg["technician"]):
            technician.register_failure(hass, uid)
            log = hass.data.get(DOMAIN, {}).get("audit")
            if log is not None:
                log.record("denied", "dashboards/kiosk_exit", user_id=uid, user_name=connection.user.name, ok=False)
            connection.send_error(msg["id"], "wrong_password", "wrong password")
            return
    log = hass.data.get(DOMAIN, {}).get("audit")
    if log is not None:
        log.record("config", "dashboards/kiosk_exit", user_id=uid, user_name=connection.user.name)
    connection.send_result(msg["id"], {"ok": True})


@callback
def async_register(hass: HomeAssistant) -> None:
    for cmd in (ws_resolve, ws_status, ws_list, ws_get, ws_versions, ws_assignments, ws_create, ws_update, ws_set_default, ws_delete,
                ws_draft_save, ws_draft_discard, ws_publish, ws_version_get, ws_save_as, ws_version_update, ws_version_protect, ws_version_delete, ws_version_restore, ws_devices, ws_assign, ws_unassign, ws_device_update, ws_device_delete, ws_device_transfer,
                ws_kiosk_reset, ws_runtime_set, ws_kiosk_exit):
        websocket_api.async_register_command(hass, cmd)
