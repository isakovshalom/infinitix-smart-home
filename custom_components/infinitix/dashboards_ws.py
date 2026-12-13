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


@websocket_api.websocket_command({
    vol.Required("type"): "infinitix/dashboards/resolve",
    vol.Optional("browser_id"): vol.All(str, vol.Length(max=64)),
    vol.Optional("traits"): dict,
})
@callback
def ws_resolve(hass, connection, msg) -> None:
    st = _store(hass)
    res = dash.resolve(st.data if st else None, _config(hass), user_id=connection.user.id, is_admin=connection.user.is_admin,
                       browser_id=msg.get("browser_id"), traits=msg.get("traits"))
    d = res["dashboard"]
    connection.send_result(msg["id"], {
        "dashboard": {"id": d.get("id"), "name": d.get("name"), "content": d.get("content")},
        "source": res["source"], "degraded": res["degraded"], "assignment": res["assignment"], "suggestion": res["suggestion"],
    })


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
    if (data := _data(hass, connection, msg)) is not None:
        connection.send_result(msg["id"], {"assignments": data["assignments"]})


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


@callback
def async_register(hass: HomeAssistant) -> None:
    for cmd in (ws_resolve, ws_status, ws_list, ws_get, ws_versions, ws_assignments, ws_create, ws_update, ws_set_default, ws_delete,
                ws_draft_save, ws_draft_discard, ws_publish):
        websocket_api.async_register_command(hass, cmd)
