"""The commands of the camera screens."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.util import dt as dt_util

from ..const import DOMAIN
from .client import FrigateError
from .faces import GROUPS
from . import scenes
from .model import LAYOUTS, NAME, WINDOW

CAMERA = vol.Match(NAME)
WHEN = vol.All(vol.Coerce(float), vol.Range(min=0, max=4102444800))


def _zone(raw: Any) -> str:
    if not isinstance(raw, str) or len(raw) > 64 or dt_util.get_time_zone(raw) is None:
        raise vol.Invalid("unknown time zone")
    return raw


def commands(require_perm, require_tech, note, require_faces) -> list:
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
            vol.Optional("unseen", default=False): bool,
            vol.Optional("limit", default=50): vol.All(int, vol.Range(min=1, max=100)),
        }
    )
    @require_perm("recordings")
    @answering
    async def ws_nvr_events(hub, user, msg) -> Any:
        return await hub.events(user, msg)

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/event", vol.Required("event"): vol.Match(r"^[\w.-]{1,80}$")})
    @require_perm("recordings")
    @answering
    async def ws_nvr_event(hub, user, msg) -> Any:
        return await hub.event(user, msg["event"])

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/play", vol.Required("camera"): CAMERA, vol.Required("start"): WHEN, vol.Required("end"): WHEN})
    @require_perm("recordings")
    @answering
    async def ws_nvr_play(hub, user, msg) -> Any:
        start, end = round(msg["start"], 3), round(msg["end"], 3)
        if not hub.may_rewind(user, msg["camera"]) or not 0 < end - start <= WINDOW:
            raise ValueError("no such recording")
        return await hub.play(user, msg["camera"], start, end)

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/seen", vol.Exclusive("event", "what"): vol.Match(r"^[\w.-]{1,80}$"), vol.Exclusive("all", "what"): True})
    @require_perm("recordings")
    @answering
    async def ws_nvr_seen(hub, user, msg) -> Any:
        """This person watched an event, or wants all of them to count as watched.  Answers how many are left (100: a hundred or more)."""
        if msg.get("all"):
            hub.seen.all(user.id)
        elif "event" in msg:
            hub.seen.mark(user.id, [await hub.event(user, msg["event"])])
        return {"left": len((await hub.events(user, {"unseen": True, "limit": 100}))["events"])}

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/keep", vol.Required("camera"): CAMERA, vol.Required("start"): WHEN, vol.Required("end"): WHEN, vol.Optional("event", default=""): vol.Match(r"^[\w.-]{0,80}$")})
    @require_perm("camera_keep")
    @answering
    async def ws_nvr_keep(hub, user, msg) -> Any:
        cam, start, end = msg["camera"], round(msg["start"], 3), round(msg["end"], 3)
        got = await hub.kept.lock(user, cam, start, end, msg["event"])
        if not got["again"]:
            note(hub.hass, user, f"{cam} {dt_util.as_local(dt_util.utc_from_timestamp(start)).strftime('%Y-%m-%d %H:%M:%S')}, {round(end - start)} s", "nvr/keep")
        return got

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/kept", vol.Optional("open"): vol.Match(r"^[\w.-]{1,40}$"), vol.Optional("download", default=False): bool})
    @require_perm("recordings")
    @answering
    async def ws_nvr_kept(hub, user, msg) -> Any:
        """The locked recordings, or the address of one of them."""
        if "open" not in msg:
            return {"rows": await hub.kept.rows(user)}
        got = await hub.kept.open(user, msg["open"], msg["download"])
        if msg["download"]:
            note(hub.hass, user, f"{got['camera']} {msg['open']}", "nvr/download")
        return got

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/unkeep", vol.Required("key"): vol.Match(r"^[\w.-]{1,40}$")})
    @require_tech
    @answering
    async def ws_nvr_unkeep(hub, user, msg) -> Any:
        """Deletes a locked recording for good."""
        await hub.kept.delete(msg["key"])
        return {"rows": await hub.kept.rows(user)}

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/days", vol.Required("camera"): CAMERA, vol.Required("zone"): _zone})
    @require_perm("recordings")
    @answering
    async def ws_nvr_days(hub, user, msg) -> Any:
        return await hub.days(user, msg["camera"], msg["zone"])

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/day", vol.Required("camera"): CAMERA, vol.Required("start"): WHEN, vol.Required("end"): WHEN})
    @require_perm("recordings")
    @answering
    async def ws_nvr_day(hub, user, msg) -> Any:
        return await hub.day(user, msg["camera"], msg["start"], msg["end"])

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/scene", vol.Required("cameras"): vol.All([CAMERA], vol.Length(min=1, max=16), vol.Unique()), vol.Required("start"): WHEN, vol.Required("end"): WHEN})
    @require_perm("recordings")
    @answering
    async def ws_nvr_scene(hub, user, msg) -> Any:
        return await hub.scene(user, msg["cameras"], msg["start"], msg["end"])

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/download", vol.Required("camera"): CAMERA, vol.Required("start"): WHEN, vol.Required("end"): WHEN})
    @require_perm("camera_download")
    @answering
    async def ws_nvr_download(hub, user, msg) -> Any:
        """One file to keep.  Who took what is written in the log of the system."""
        cam, start, end = msg["camera"], round(msg["start"], 3), round(msg["end"], 3)
        if not hub.may_download(user, cam) or not 0 < end - start <= WINDOW:
            raise ValueError("no such recording")
        if not (await hub.play(user, cam, start, end))["pieces"]:
            raise ValueError("nothing was recorded then")
        when = dt_util.as_local(dt_util.utc_from_timestamp(start)).strftime("%Y-%m-%d_%H-%M-%S")
        note(hub.hass, user, f"{cam} {when}, {round(end - start)} s", "nvr/download")
        return {"url": f"/api/infinitix/nvr/play/{hub.ticket(user, cam, start=start, end=end, file=f'{cam}_{when}.mp4')}/clip.mp4"}

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/recording", vol.Optional("camera"): CAMERA, vol.Optional("set"): dict})
    @require_tech
    @answering
    async def ws_nvr_recording(hub, user, msg) -> Any:
        """Without `set` it only reads."""
        if "set" in msg:
            await hub.async_set_recording(msg.get("camera"), msg["set"])
        return {**await hub.async_recording(msg.get("camera")), "restart": hub.restart}

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/storage", vol.Optional("local"): True})
    @require_tech
    @answering
    async def ws_nvr_storage(hub, user, msg) -> Any:
        """What is on the disk and what an hour takes.  `local`: the technician knows that no network drive is used any more."""
        if msg.get("local"):
            await hub.storage.local_is_fine()
        return await hub.storage.report()

    @websocket_api.websocket_command(
        {
            vol.Required("type"): "infinitix/nvr/disks",
            vol.Exclusive("move", "what"): vol.All(str, vol.Length(min=1, max=100)),
            vol.Exclusive("back", "what"): True,
            vol.Exclusive("drop_old", "what"): True,
        }
    )
    @require_tech
    @answering
    async def ws_nvr_disks(hub, user, msg) -> Any:
        """The disks of this computer and where the recordings go.  A change runs in the background; the screen asks again."""
        if "move" in msg:
            await hub.disks.move(msg["move"])
            note(hub.hass, user, msg["move"], "nvr/disks_move")
        elif "back" in msg:
            await hub.disks.back()
            note(hub.hass, user, "", "nvr/disks_back")
        elif "drop_old" in msg:
            await hub.disks.drop_old()
            note(hub.hass, user, "", "nvr/disks_drop")
        return await hub.disks.view()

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
            vol.Exclusive("recycle", "what"): {vol.Required("on"): bool, vol.Required("gb"): vol.All(int, vol.Range(min=2, max=2000))},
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
        elif "recycle" in msg:
            await hub.async_recycle(**msg["recycle"])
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

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/faces"})
    @require_faces
    @answering
    async def ws_nvr_faces(hub, user, msg) -> Any:
        """The people that the cameras know, and the faces they saw lately."""
        return await hub.library.view(user)

    @websocket_api.websocket_command(
        {
            vol.Required("type"): "infinitix/nvr/faces_edit",
            vol.Required("do"): vol.In(("learn", "photo", "move", "drop", "forget", "rename", "group", "fix")),
            vol.Optional("name"): vol.All(str, vol.Length(max=60)),
            vol.Optional("to"): vol.All(str, vol.Length(max=60)),
            vol.Optional("files", default=list): vol.All([vol.All(str, vol.Length(max=220))], vol.Length(max=100), vol.Unique()),
            vol.Optional("image", default=""): vol.All(str, vol.Length(max=3_400_000)),
            vol.Optional("group"): vol.In(GROUPS),
            vol.Optional("agreed", default=False): bool,
            vol.Optional("event"): vol.Match(r"^[\w.-]{1,80}$"),
        }
    )
    @require_faces
    @answering
    async def ws_nvr_faces_edit(hub, user, msg) -> Any:
        """One change; answers with everything as it is afterwards.  Who changed what is written in the log of the system."""
        note(hub.hass, user, await hub.library.edit(user, msg), f"nvr/faces_{msg['do']}")
        return await hub.library.view(user)

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/face_test", vol.Required("image"): vol.All(str, vol.Length(max=3_400_000))})
    @require_faces
    @answering
    async def ws_nvr_face_test(hub, user, msg) -> Any:
        return await hub.library.test(msg["image"])

    @websocket_api.websocket_command({vol.Required("type"): "infinitix/nvr/scene_test", vol.Optional("camera"): dict})
    @require_tech
    @answering
    async def ws_nvr_scene_test(hub, user, msg) -> Any:
        """What a camera scenario can wait for and, with a choice, when it would have run since yesterday.  Nothing is switched."""
        spec = msg.get("camera")
        areas = (spec or {}).pop("zones", None) or {}
        if not isinstance(areas, dict) or any(not isinstance(z, list) for z in areas.values()):
            raise ValueError("camera: a list of areas is wrong")
        return await hub.scenes.info(user, scenes.valid(spec), areas)

    @websocket_api.websocket_command(
        {
            vol.Required("type"): "infinitix/nvr/zones",
            vol.Required("camera"): CAMERA,
            vol.Exclusive("save", "what"): {vol.Optional("zone"): vol.All(str, vol.Length(max=100)), vol.Required("name"): vol.All(str, vol.Length(min=1, max=40)), vol.Required("points"): list},
            vol.Exclusive("drop", "what"): vol.All(str, vol.Length(max=100)),
        }
    )
    @require_tech
    @answering
    async def ws_nvr_zones(hub, user, msg) -> Any:
        """The areas of one camera; with `save` or `drop` after that change."""
        if "save" in msg:
            s = msg["save"]
            out = await hub.zones.save(msg["camera"], s.get("zone"), s["name"], s["points"])
            note(hub.hass, user, f"{msg['camera']}: {s['name']}", "nvr/zones_save")
            return out
        if "drop" in msg:
            out = await hub.zones.drop(msg["camera"], msg["drop"])
            note(hub.hass, user, f"{msg['camera']}: {msg['drop']}", "nvr/zones_drop")
            return out
        return await hub.zones.view(msg["camera"])

    return [ws_nvr_disks, ws_nvr_zones, ws_nvr_scene_test, ws_nvr_faces, ws_nvr_faces_edit, ws_nvr_face_test, ws_nvr_subscribe, ws_nvr_live, ws_nvr_wall, ws_nvr_events, ws_nvr_event, ws_nvr_seen, ws_nvr_keep, ws_nvr_kept, ws_nvr_unkeep, ws_nvr_play, ws_nvr_days, ws_nvr_day, ws_nvr_scene, ws_nvr_download, ws_nvr_recording, ws_nvr_storage, ws_nvr_admin, ws_nvr_connect, ws_nvr_set, ws_nvr_detection]
