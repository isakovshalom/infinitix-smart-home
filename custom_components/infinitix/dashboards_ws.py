"""Dashboards WebSocket API (0.39.0, stage A): reading only.  Nothing here writes; management commands come in stage B.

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
    from . import technician

    def wrapper(hass, connection, msg):
        if not connection.user.is_admin or not technician.allowed(hass, _config(hass), connection.user.id):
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


@callback
def async_register(hass: HomeAssistant) -> None:
    for cmd in (ws_resolve, ws_status, ws_list, ws_get, ws_versions, ws_assignments):
        websocket_api.async_register_command(hass, cmd)
