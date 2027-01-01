"""The commands of the camera screens."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from ..const import DOMAIN
from .client import FrigateError
from .model import LAYOUTS, NAME, WINDOW

CAMERA = vol.Match(NAME)
WHEN = vol.All(vol.Coerce(float), vol.Range(min=0, max=4102444800))


def commands(require_perm, require_tech) -> list:
    """The handlers, wrapped by the permission checks of websocket_api.py (which imports this module)."""

    def hub_of(hass: HomeAssistant, connection, msg):
        if (hub := hass.data[DOMAIN].get("camera")) is None:
            connection.send_error(msg["id"], "unavailable", "INFINITIX CAMERA is not running")
        return hub

    def answering(func):
        """Runs a command and turns what went wrong into a code the screen can translate."""

        async def run(hass, connection, msg) -> None:
            if (hub := hub_of(hass, connection, msg)) is None:
                return
            try:
                connection.send_result(msg["id"], await func(hub, connection.user, msg))
            except FrigateError as err:
                connection.send_error(msg["id"], f"nvr_{err.code}", str(err))
            except ValueError as err:
                connection.send_error(msg["id"], "invalid", str(err))

        run.__name__, run.__doc__ = func.__name__, func.__doc__
        return websocket_api.async_response(run)

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/subscribe"})
    @require_perm("cameras")
    @callback
    def ws_nvr_subscribe(hass, connection, msg) -> None:
        """The cameras this person may see and what each of them sees now; asked again for every update."""
        if (hub := hub_of(hass, connection, msg)) is None:
            return

        @callback
        def forward() -> None:
            connection.send_message(websocket_api.event_message(msg["id"], hub.public(connection.user)))

        connection.subscriptions[msg["id"]] = hub.listen(forward)
        connection.send_result(msg["id"])
        forward()

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/live", vol.Required("camera"): CAMERA, vol.Optional("quality", default="sub"): vol.In(("main", "sub"))})
    @require_perm("cameras")
    @answering
    async def ws_nvr_live(hub, user, msg) -> Any:
        if not hub.may(user, msg["camera"]):
            raise ValueError("no such camera")
        key = hub.live(user, msg["camera"], msg["quality"])
        return {"url": f"/api/infinitix/nvr/live/{key}" if key else None}

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/wall", vol.Required("n"): vol.In(LAYOUTS), vol.Required("order"): vol.All([CAMERA], vol.Length(max=64))})
    @require_perm("cameras")
    @answering
    async def ws_nvr_wall(hub, user, msg) -> Any:
        await hub.async_wall(user.id, msg["n"], msg["order"])

    @websocket_api.websocket_command(
        {
            vol.Required("type"): "infinitix/nvr/events",
            vol.Optional("cameras"): vol.All([CAMERA], vol.Length(max=64)),
            vol.Optional("label"): vol.Match(r"^[a-z_]{1,40}$"),
            vol.Optional("name"): vol.All(str, vol.Length(min=1, max=60)),
            vol.Optional("before"): WHEN,
            vol.Optional("after"): WHEN,
            vol.Optional("limit", default=50): vol.All(int, vol.Range(min=1, max=100)),
        }
    )
    @require_perm("recordings")
    @answering
    async def ws_nvr_events(hub, user, msg) -> Any:
        return await hub.events(user, msg)

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/play", vol.Required("camera"): CAMERA, vol.Required("start"): WHEN, vol.Required("end"): WHEN})
    @require_perm("recordings")
    @answering
    async def ws_nvr_play(hub, user, msg) -> Any:
        start, end = round(msg["start"], 3), round(msg["end"], 3)
        if not hub.may_rewind(user, msg["camera"]) or not 0 < end - start <= WINDOW:
            raise ValueError("no such recording")
        base = f"/api/infinitix/nvr/play/{hub.ticket(user, msg['camera'], start=start, end=end)}"
        return {"hls": f"{base}/master.m3u8", "mp4": f"{base}/clip.mp4"}

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/admin"})
    @require_tech
    @answering
    async def ws_nvr_admin(hub, user, msg) -> Any:
        return await hub.async_admin()

    @websocket_api.websocket_command(
        {
            vol.Required("type"): "infinitix/nvr/connect",
            vol.Required("url"): vol.All(str, vol.Length(min=1, max=200)),
            vol.Required("user"): vol.All(str, vol.Length(min=1, max=100)),
            vol.Optional("password"): vol.All(str, vol.Length(min=1, max=200)),
            vol.Optional("trust", default=False): bool,
        }
    )
    @require_tech
    @answering
    async def ws_nvr_connect(hub, user, msg) -> Any:
        await hub.async_connect(msg["url"], msg["user"], msg.get("password"), msg["trust"])
        return await hub.async_admin()

    @websocket_api.websocket_command(
        {
            vol.Required("type"): "infinitix/nvr/set",
            vol.Exclusive("enabled", "what"): bool,
            vol.Exclusive("forget", "what"): True,
            vol.Exclusive("restart", "what"): True,
            vol.Exclusive("restore", "what"): vol.All(str, vol.Length(max=40)),
            vol.Exclusive("viewers", "what"): {vol.Required("camera"): CAMERA, vol.Required("users"): vol.Any(None, vol.All([vol.All(str, vol.Length(max=64))], vol.Length(max=200)))},
        }
    )
    @require_tech
    @answering
    async def ws_nvr_set(hub, user, msg) -> Any:
        if "enabled" in msg:
            await hub.async_switch(msg["enabled"])
        elif "forget" in msg:
            await hub.async_forget()
        elif "restart" in msg:
            await hub.async_restart_server()
        elif "restore" in msg:
            await hub.async_restore(msg["restore"])
        elif "viewers" in msg:
            await hub.async_viewers(msg["viewers"]["camera"], msg["viewers"]["users"])
        return await hub.async_admin()

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/detection", vol.Optional("camera"): CAMERA, vol.Optional("face"): dict, vol.Optional("objects"): dict})
    @require_tech
    @answering
    async def ws_nvr_detection(hub, user, msg) -> Any:
        """Without `face` and `objects` it only reads."""
        cam = msg.get("camera")
        if "face" in msg or "objects" in msg:
            await hub.async_set_detection(cam, msg.get("face"), msg.get("objects"))
        return {**await hub.async_detection(cam), "restart": hub.restart}

    return [ws_nvr_subscribe, ws_nvr_live, ws_nvr_wall, ws_nvr_events, ws_nvr_play, ws_nvr_admin, ws_nvr_connect, ws_nvr_set, ws_nvr_detection]
