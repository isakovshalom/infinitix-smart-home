"""INFINITIX CAMERA: live pictures, events and recordings of a Frigate server, with INFINITIX's own screens and permissions.

Off until a technician connects a server.  Frigate records and detects; this side shows, decides who may see which camera, and changes
the detection settings.  Everything a browser gets goes through here (see views.py), so a person without permission gets nothing,
also when the address is known.

Compatible with Frigate; not made or endorsed by Frigate, Inc.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
import json
import logging
import secrets
import time
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_create_clientsession
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .. import permissions
from ..const import DOMAIN
from . import alerts, disks, faces, kept, model, recycle, scenes, storage, zones
from .client import FrigateClient, FrigateError, clean_url, fingerprint
from .vault import Vault, VaultLocked

_LOGGER = logging.getLogger(__name__)

STORE_KEY = "infinitix.camera"
BACKUP_KEY = "infinitix.camera_backup"  # Frigate's own configuration holds camera passwords: it stays on the server
BACKUPS = 5
TICKET_LIVE, TICKET_PLAY, TICKET_ALERT = 60, 6 * 3600, 900
MAX_TICKETS = 2000


def valid(raw: Any) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    server = raw.get("server") if isinstance(raw.get("server"), dict) else None
    viewers = raw.get("viewers") if isinstance(raw.get("viewers"), dict) else {}
    walls = raw.get("walls") if isinstance(raw.get("walls"), dict) else {}
    return {
        "enabled": bool(raw.get("enabled")) and server is not None,
        "server": {k: str(server.get(k) or "") for k in ("url", "user", "password", "pin")} if server else None,
        "viewers": {str(k): [str(u) for u in v] for k, v in viewers.items() if isinstance(v, list)},  # a camera that is missing here: everybody with the permission
        "recycle": recycle.valid(raw.get("recycle")),
        "net": raw.get("net") is True,  # the recordings went to a network drive
        "disks": disks.valid(raw.get("disks")),
        "kept": kept.valid(raw.get("kept")),
        "people": faces.valid(raw.get("people")),
        "walls": {str(u): w for u, w in walls.items() if isinstance(w, dict)},
    }


class CameraHub:
    def __init__(self, hass: HomeAssistant, manager: Any) -> None:
        self.hass, self._manager = hass, manager
        self.data = valid(None)
        self._store: Store = Store(hass, 1, STORE_KEY, private=True)
        self._backup: Store = Store(hass, 1, BACKUP_KEY, private=True)
        self._vault = Vault(hass)
        self.client: FrigateClient | None = None
        self.cams: dict[str, dict[str, Any]] = {}
        self.version, self.error, self.online, self.restart = "", "", False, False
        self.lights = model.Lights()
        self._task: asyncio.Task | None = None
        self._cleaner: asyncio.Task | None = None
        self.recycler = recycle.Recycler(self)
        self.alerts, self.faces = alerts.Alerts(self, manager), False
        self._watcher: asyncio.Task | None = None
        self.kept, self.seen = kept.Kept(self), kept.Seen(hass)
        self.storage, self.zones = storage.Storage(self), zones.Zones(self)
        self.disks = disks.Disks(self)
        self.scenes = scenes.Scenes(hass, self)
        self.library, self.need_match = faces.Faces(self, manager), 90
        self._listeners: set[Callable[[], None]] = set()
        self._soon: Callable[[], None] | None = None
        self._tickets: dict[str, dict[str, Any]] = {}
        self._owner: dict[str, str] = {}  # event -> camera, so a picture of an event is checked without asking twice

    # -- life
    async def async_load(self) -> None:
        try:
            await self.seen.async_load()
            raw = await self._store.async_load()
            await self._vault.async_open()
            server = raw.get("server") if isinstance(raw, dict) else None
            old = isinstance(server, dict) and isinstance(server.get("password"), str)  # written by 0.68.0, in readable form
            if isinstance(server, dict):
                try:
                    server = {**server, "password": self._vault.unseal(server.get("password"), "password")}
                except VaultLocked:
                    server = {**server, "password": ""}
                    self.error = "key"
                raw = {**raw, "server": server}
            self.data = valid(raw)
            if old:
                await self.save()
            kept = await self._backup.async_load()
            if kept and any(isinstance(b["text"], str) for b in kept):
                await self._vault.async_open(make=True)
                await self._backup.async_save([{**b, "text": self._vault.seal(b["text"], "backup")} if isinstance(b["text"], str) else b for b in kept])
        except Exception:  # noqa: BLE001 - a damaged file means no cameras; it never stops the integration
            _LOGGER.warning("The camera settings could not be read; INFINITIX CAMERA stays off", exc_info=True)

    async def async_remove(self) -> None:
        await self._store.async_remove()
        await self.seen.async_remove()
        await self._backup.async_remove()
        await self._vault.async_remove()

    async def save(self) -> None:
        """Everything but the password is ordinary; the password is never written in readable form."""
        s = self.data["server"]
        await self._vault.async_open(make=bool(s and s["password"]))
        if s and not s["password"]:  # its key is gone: what lies on the disk stays as it is
            old = ((await self._store.async_load()) or {}).get("server") or {}
            sealed = old.get("password", "")
        else:
            sealed = self._vault.seal(s["password"], "password") if s else ""
        await self._store.async_save({**self.data, "server": {**s, "password": sealed} if s else None})

    async def _backups(self) -> list[dict[str, str]]:
        """The kept configurations that can be read with the key of this server."""
        if not (kept := await self._backup.async_load()):
            return []
        await self._vault.async_open()
        out = []
        for b in kept:
            try:
                out.append({"at": b["at"], "text": self._vault.unseal(b["text"], "backup")})
            except VaultLocked:
                continue
        return out

    @callback
    def async_start(self) -> None:
        if self.data["enabled"] and self.data["server"]["password"] and self._task is None:
            s = self.data["server"]
            self.client = FrigateClient(async_create_clientsession(self.hass), s["url"], s["user"], s["password"], s["pin"])
            self._task = self.hass.async_create_background_task(self._run(), "infinitix_camera")
            self._cleaner = self.hass.async_create_background_task(self.recycler.run(), "infinitix_camera_recycle")
            self._watcher = self.hass.async_create_background_task(self._watch(), "infinitix_camera_alerts")

    async def async_stop(self) -> None:
        await self.disks.close()
        tasks = [x for x in (self._task, self._cleaner, self._watcher) if x]
        self._task, self._cleaner, self._watcher, self.client = None, None, None, None
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        if self._soon:
            self._soon()
            self._soon = None
        self._tickets.clear()
        self.online, self.lights = False, model.Lights()

    async def _watch(self) -> None:
        while True:
            await asyncio.sleep(2)
            try:
                await self.alerts.tick()
                if self.online:
                    self.scenes.tick()
                await self.storage.tick()
                await self.disks.tick()
            except Exception:  # noqa: BLE001 - a message that fails does not stop the next one
                _LOGGER.exception("A camera alert failed")

    async def _run(self) -> None:
        """Stays connected to Frigate's feed; comes back by itself."""
        wait = 2
        while True:
            try:
                client = self.client
                self.version = await client.version()
                if not model.version_tuple(self.version):
                    raise FrigateError("answer", "this is not a Frigate server")
                config = await client.json("GET", "/api/config")
                self.cams, self.faces = model.cameras(config), bool((config.get("face_recognition") or {}).get("enabled"))
                self.need_match = round(float((config.get("face_recognition") or {}).get("recognition_threshold") or 0.9) * 100)
                await self.library.refresh()
                ws = await client.socket("/ws")
                try:
                    self.lights, self.online, self.error, wait = model.Lights(), True, "", 2  # nothing from before the break is believed
                    self.alerts.fresh()
                    self._tell()
                    async for msg in ws:
                        try:
                            m = json.loads(msg.data)
                            payload = m.get("payload")
                            if isinstance(payload, str) and payload[:1] == "{":
                                payload = json.loads(payload)
                        except (TypeError, ValueError, AttributeError):
                            continue
                        if self.lights.take(str(m.get("topic") or ""), payload, time.monotonic()):
                            self._tell()
                        self.alerts.status(str(m.get("topic") or ""), payload)
                        if m.get("topic") == "events":
                            try:
                                await self.alerts.feed(payload)
                                self.scenes.look(self.alerts.watch.last)
                            except Exception:  # noqa: BLE001 - the cameras go on, whatever went wrong with a message
                                _LOGGER.exception("A camera alert failed")
                finally:
                    await ws.close()
                self.error = "network"
            except FrigateError as err:
                self.error = err.code
                _LOGGER.debug("Frigate: %s %s", err.code, err)
            except Exception:  # noqa: BLE001 - whatever it was, the cameras come back
                self.error = "answer"
                _LOGGER.exception("INFINITIX CAMERA lost the camera server")
            self.online, self.lights = False, model.Lights()
            self._tell()
            await asyncio.sleep(wait if self.error == "network" else max(wait, 30))  # a refused password is not hammered
            wait = min(wait * 2, 60)

    # -- who sees what
    def may(self, user: Any, cam: str) -> bool:
        if cam not in self.cams or user is None or not permissions.allowed(self._manager.data, user, "cameras"):
            return False
        return bool(user.is_admin) or (only := self.data["viewers"].get(cam)) is None or user.id in only

    def may_rewind(self, user: Any, cam: str) -> bool:
        return self.may(user, cam) and permissions.allowed(self._manager.data, user, "recordings")

    def may_download(self, user: Any, cam: str) -> bool:
        return self.may_rewind(user, cam) and permissions.allowed(self._manager.data, user, "camera_download")

    def may_keep(self, user: Any, cam: str) -> bool:
        return self.may_rewind(user, cam) and permissions.allowed(self._manager.data, user, "camera_keep")

    def may_faces(self, user: Any) -> bool:
        return permissions.may_manage_faces(self._manager.data, user)

    def public(self, user: Any) -> dict[str, Any]:
        mine = [c for c in self.cams if self.may(user, c)]
        now = time.monotonic()
        return {
            "enabled": self.data["enabled"], "online": self.online, "error": self.error if user.is_admin else ("network" if self.error else ""),
            "rewind": permissions.allowed(self._manager.data, user, "recordings"), "download": permissions.allowed(self._manager.data, user, "camera_download"), "keep": permissions.allowed(self._manager.data, user, "camera_keep"), "faces": self.may_faces(user),
            "cameras": [{"id": c, "name": self.cams[c]["name"], "live": bool(self.cams[c]["main"]), "zones": self.cams[c]["zones"], "away": now - self.lights.away.get(c, now) > 60, "light": self.lights.of(c)} for c in mine],
            "alerts": self.alerts.mine(user),
            "wall": self.data["walls"].get(user.id) or {"n": 4, "order": []},
        }

    @callback
    def listen(self, func: Callable[[], None]) -> Callable[[], None]:
        self._listeners.add(func)
        return lambda: self._listeners.discard(func)

    @callback
    def changed(self) -> None:
        self._tell()

    @callback
    def _tell(self) -> None:
        if self._soon is None:  # one person crossing the yard is many messages
            self._soon = async_call_later(self.hass, 0.15, self._told)

    @callback
    def _told(self, _now: Any) -> None:
        self._soon = None
        for func in list(self._listeners):
            func()

    # -- tickets: a player cannot send a sign-in, so it gets a random address of its own
    def ticket(self, user: Any, cam: str, **what: Any) -> str:
        now = time.monotonic()
        if len(self._tickets) > MAX_TICKETS:
            self._tickets = {k: v for k, v in self._tickets.items() if v["until"] > now}
        key = secrets.token_urlsafe(32)
        self._tickets[key] = {"user": user.id, "camera": cam, "until": now + (TICKET_PLAY if "start" in what else TICKET_ALERT if "event" in what else TICKET_LIVE), **what}
        return key

    async def redeem(self, key: str, once: bool = False) -> dict[str, Any] | None:
        """The ticket, if it still holds: in time, and its owner may still see this camera."""
        t = self._tickets.pop(key, None) if once else self._tickets.get(key)
        if t is None or t["until"] < time.monotonic() or self.client is None:
            return None
        user = await self.hass.auth.async_get_user(t["user"])
        if user is None or not user.is_active:
            return None
        return t if (self.may_download if t.get("file") else self.may_rewind if "start" in t or "event" in t else self.may)(user, t["camera"]) else None

    def live(self, user: Any, cam: str, quality: str) -> str | None:
        stream = self.cams[cam]["main" if quality == "main" else "sub"]
        return self.ticket(user, cam, stream=stream) if stream else None

    # -- events
    async def events(self, user: Any, q: dict[str, Any]) -> dict[str, Any]:
        mine = [c for c in self.cams if self.may_rewind(user, c)]
        cams = [c for c in q.get("cameras") or mine if c in mine]
        if not cams or self.client is None:
            return {"events": [], "more": False}
        limit = q.get("limit", 50)
        params = {"cameras": ",".join(cams), "limit": str(limit + 1), "include_thumbnails": "0"}
        for ours, theirs in (("label", "labels"), ("name", "sub_labels"), ("before", "before"), ("after", "after")):
            if q.get(ours) is not None:
                params[theirs] = str(q[ours])
        if q.get("unseen"):  # some of these are watched already, so more are asked for
            params["after"], params["limit"] = str(max(self.seen.of(user.id)["until"], q.get("after") or 0)), "600"
        rows = [e for e in map(model.event, await self.client.json("GET", "/api/events", params=params)) if e and e["camera"] in cams]
        locked = {v["event"] for v in self.data["kept"].values() if v["event"]}
        for e in rows:
            self._remember(e["id"], e["camera"])
            e["seen"], e["locked"] = self.seen.has(user.id, e), e["id"] in locked
        if q.get("unseen"):
            rows = [e for e in rows if not e["seen"]]
        return {"events": rows[:limit], "more": len(rows) > limit}

    async def days(self, user: Any, cam: str, zone: str) -> list[str]:
        """The days, in that time zone, of which this camera has a recording."""
        if not self.may_rewind(user, cam):
            raise ValueError("no such camera")
        got = await self.need().json("GET", "/api/recordings/summary", params={"cameras": cam, "timezone": zone})
        return [str(k) for k, v in got.items() if v] if isinstance(got, dict) else []

    async def day(self, user: Any, cam: str, start: float, end: float) -> dict[str, Any]:
        """Everything the timeline of one camera and the log of all cameras show for one day."""
        if not self.may_rewind(user, cam) or not 0 < end - start <= model.DAY:
            raise ValueError("no such day")
        client, now = self.need(), time.time()
        till = min(end, now)
        if till <= start:
            return {"gaps": [], "motion": [], "events": [], "more": False}
        span = {"cameras": cam, "after": str(start), "before": str(till)}
        holes, moves, log = await asyncio.gather(
            client.json("GET", "/api/recordings/unavailable", params={**span, "scale": "30"}),
            client.json("GET", "/api/review/activity/motion", params={**span, "scale": str(model.MOTION_STEP)}),
            self.events(user, {"after": start, "before": till, "limit": 500}),
        )
        return {"gaps": model.gaps(holes, start, till), "motion": model.movement(moves), **log}

    async def scene(self, user: Any, cams: list[str], start: float, end: float) -> dict[str, Any]:
        """What the timeline under the live pictures needs: for each camera its times without a recording and its small previews."""
        if not 0 < end - start <= model.DAY or not all(self.may_rewind(user, c) for c in cams):
            raise ValueError("no such day")
        client, now = self.need(), time.time()
        till = min(end, now)
        if till <= start or not cams:
            return {"cameras": {}, "events": [], "more": False}

        async def nothing_is_fine(path: str) -> Any:
            try:
                return await client.json("GET", path)
            except FrigateError as err:
                if err.code != "refused":  # "No previews found" is an error 404 there
                    raise
                return []

        async def one(cam: str) -> dict[str, Any]:
            holes, clips, names = await asyncio.gather(
                client.json("GET", "/api/recordings/unavailable", params={"cameras": cam, "after": str(start), "before": str(till), "scale": "30"}),
                nothing_is_fine(f"/api/preview/{cam}/start/{start}/end/{till}"),
                nothing_is_fine(f"/api/preview/{cam}/start/{max(start, now - 7200)}/end/{till}/frames") if till > now - 7200 else asyncio.sleep(0, []),
            )
            videos, small = model.previews(clips, cam), model.frames(names, cam)
            key = self.ticket(user, cam, start=start, previews=[v[2] for v in videos], frames=[f[1] for f in small])
            return {"gaps": model.gaps(holes, start, till), "base": f"/api/infinitix/nvr/play/{key}", "previews": [[a, b] for a, b, _ in videos], "frames": [t for t, _ in small]}

        rows, log = await asyncio.gather(asyncio.gather(*map(one, cams)), self.events(user, {"cameras": cams, "after": start, "before": till, "limit": 500}))
        return {"cameras": dict(zip(cams, rows, strict=True)), **log}

    async def play(self, user: Any, cam: str, start: float, end: float) -> dict[str, Any]:
        rows = await self.need().json("GET", f"/api/{cam}/recordings", params={"after": str(start), "before": str(end)})
        got = model.pieces(rows, start, end)
        if not got:
            return {"pieces": []}
        base = f"/api/infinitix/nvr/play/{self.ticket(user, cam, start=start, end=end)}"
        return {"pieces": got, "hls": f"{base}/master.m3u8", "mp4": f"{base}/clip.mp4"}

    def owner(self, eid: str) -> str | None:
        return self._owner.get(eid)

    def remember(self, eid: str, cam: str) -> None:
        self._remember(eid, cam)

    def _remember(self, eid: str, cam: str) -> None:
        self._owner[eid] = cam
        while len(self._owner) > 5000:
            self._owner.pop(next(iter(self._owner)))

    async def event(self, user: Any, eid: str) -> dict[str, Any]:
        """One event, for a person who tapped on a message about it."""
        try:
            e = model.event(await self.need().json("GET", f"/api/events/{eid}"))
        except FrigateError as err:
            if err.code != "refused":
                raise
            e = None
        if not e:  # it may still be going on: then Frigate has not written it yet, but the alert knows it
            a = next((r for r in self.alerts.recent if r["id"] == eid and r["camera"]), None)
            e = {"id": eid, "camera": a["camera"], "label": a["label"], "name": a["name"], "start": a["start"], "match": None, "score": None, "end": None, "zones": [], "clip": False, "kept": False} if a else None
        if not e or not self.may_rewind(user, e["camera"]):
            raise ValueError("no such event")
        self._remember(eid, e["camera"])
        return e

    async def event_camera(self, eid: str) -> str | None:
        if eid not in self._owner and self.client:
            try:
                e = model.event(await self.client.json("GET", f"/api/events/{eid}"))
            except FrigateError:
                e = None
            if e:
                self._remember(eid, e["camera"])
        return self._owner.get(eid)

    # -- the technician
    async def async_admin(self) -> dict[str, Any]:
        s = self.data["server"]
        users = [{"id": u.id, "name": u.name or "?"} for u in await self.hass.auth.async_get_users() if u.is_active and not u.system_generated and not u.is_admin]
        kept = await self._backups()
        return {
            "enabled": self.data["enabled"], "online": self.online, "error": self.error, "version": self.version, "restart": self.restart,
            "old": bool(self.version) and model.version_tuple(self.version) < model.OLDEST, "oldest": ".".join(map(str, model.OLDEST)),
            "server": {"url": s["url"], "user": s["user"], "pin": s["pin"]} if s else None,
            "cameras": [{"id": c, "name": v["name"], "live": bool(v["main"]), "record": v["record"], "viewers": self.data["viewers"].get(c)} for c, v in self.cams.items()],
            "recycle": {**self.data["recycle"], "state": self.recycler.state if self.data["recycle"]["on"] else "", "until": self.recycler.until, "disk": await self._disk_or_none()},
            "users": users, "backups": [b["at"] for b in kept],
        }

    async def async_connect(self, url: str, user: str, password: str | None, trust: bool) -> None:
        """Checks a server completely before anything is saved."""
        self._settled()
        url, old = clean_url(url), self.data["server"]
        if password is None:
            if not old or not old["password"] or old["url"] != url or old["user"] != user:
                raise FrigateError("login", "a password is needed")
            password = old["password"]
        pin = await fingerprint(url)
        if old and old["url"] == url and old["pin"] and old["pin"] != pin and not trust:
            raise FrigateError("certificate")
        client = FrigateClient(async_create_clientsession(self.hass), url, user, password, pin)
        version = await client.version()
        if not model.version_tuple(version):
            raise FrigateError("answer", "this is not a Frigate server")
        me = await client.json("GET", "/api/profile")
        if not isinstance(me, dict) or me.get("role") != "admin":
            raise FrigateError("role")
        cams = model.cameras(await client.json("GET", "/api/config"))
        await self.async_stop()
        self.data["server"], self.data["enabled"] = {"url": url, "user": user, "password": password, "pin": pin}, True
        self.version, self.cams, self.error = version, cams, ""
        await self.save()
        self.async_start()

    def _settled(self) -> None:
        if self.disks.busy or self.data["disks"]["job"]:
            raise FrigateError("disk_busy")  # Frigate is stopped and its folder laid aside: first that comes to an end

    async def async_switch(self, on: bool) -> None:
        self._settled()
        if on and not self.data["server"]:
            raise FrigateError("address")
        self.data["enabled"] = on
        await self.save()
        await self.async_stop()
        self.async_start()
        self._tell()

    async def async_forget(self) -> None:
        self._settled()
        await self.async_stop()
        self.data, self.cams, self.version, self.error = valid(None), {}, "", ""
        await self.async_remove()
        self._tell()

    async def async_viewers(self, cam: str, users: list[str] | None) -> None:
        if cam not in self.cams:
            raise ValueError("unknown camera")
        self.data["viewers"].pop(cam, None)
        if users is not None:
            self.data["viewers"][cam] = users
        await self.save()
        self._tell()

    async def async_wall(self, uid: str, n: int, order: list[str]) -> None:
        self.data["walls"][uid] = {"n": n, "order": list(dict.fromkeys(c for c in order if c in self.cams))}
        await self.save()

    async def disk(self) -> dict[str, Any] | None:
        """Megabytes of the disk of the recordings, as Frigate measures it."""
        got = await self.need().json("GET", "/api/stats")
        part = next((v for k, v in ((got.get("service") or {}).get("storage") or {}).items() if k.rstrip("/").endswith("/recordings")), None) if isinstance(got, dict) else None
        return {"free": float(part["free"]), "total": float(part["total"]), "type": str(part.get("mount_type") or ""), "at": (got["service"]).get("last_updated")} if part and part.get("total") else None

    async def _disk_or_none(self) -> dict[str, float] | None:
        if not self.online:
            return None
        try:
            return await self.disk()
        except FrigateError:
            return None

    async def async_recycle(self, on: bool, gb: int) -> None:
        if on and (disk := await self._disk_or_none()) and gb * 1024 > disk["total"] / 2:
            raise ValueError("more than half of the disk")
        self.data["recycle"] = {"on": on, "gb": gb}
        await self.save()

    def note(self, what: str, detail: str) -> None:
        if (log := self.hass.data.get(DOMAIN, {}).get("audit")) is not None:
            log.record("config", what, detail=detail)

    def need(self) -> FrigateClient:
        if self.client is None:
            raise FrigateError("network")
        return self.client

    async def async_detection(self, cam: str | None) -> dict[str, Any]:
        config = await self.need().json("GET", "/api/config")
        if cam is not None and cam not in self.cams:
            raise ValueError("unknown camera")
        return model.detection(config, cam)

    def _which(self, cam: str | None) -> list[str]:
        if cam is not None and cam not in self.cams:
            raise ValueError("unknown camera")
        return [cam] if cam else list(self.cams)

    async def async_recording(self, cam: str | None) -> dict[str, Any]:
        return model.recording(await self.need().json("GET", "/api/config"), self._which(cam))

    async def async_set_recording(self, cam: str | None, raw: dict[str, Any]) -> None:
        """Written for every camera by itself, so "all cameras" also reaches one that had settings of its own."""
        new, cams = model.recording_update(raw), self._which(cam)
        config = await self.need().json("GET", "/api/config")
        if not cams:
            raise ValueError("there are no cameras")
        switched = any(bool((config["cameras"][c].get("record") or {}).get("enabled")) != new["enabled"] for c in cams)  # starts or stops a part of Frigate's video process
        await self.keep()
        await self.apply({"config_data": {"cameras": {c: {"record": new} for c in cams}}, **({"requires_restart": 1} if switched else {"requires_restart": 0, "update_topic": f"config/cameras/{cam or '*'}/record"})})
        for c in cams:
            self.cams[c]["record"] = new["enabled"]

    async def apply(self, job: dict[str, Any]) -> None:
        r = await self.need().json("PUT", "/api/config/set", json=job)  # Frigate checks the result, and puts the old file back when it is wrong
        if not isinstance(r, dict) or not r.get("success"):
            raise FrigateError("refused", str((r or {}).get("message") or "")[:300])
        self.restart = self.restart or bool(job["requires_restart"])

    async def keep(self) -> None:
        """Frigate's configuration as it is now, before it is changed."""
        text = await self.need().json("GET", "/api/config/raw")
        if not isinstance(text, str) or not text.strip():
            raise FrigateError("answer", "the configuration could not be read")
        kept = await self._backups()
        if kept and kept[0]["text"] == text:
            return
        await self._vault.async_open(make=True)
        now = [{"at": dt_util.utcnow().isoformat(), "text": text}, *kept][:BACKUPS]
        await self._backup.async_save([{**b, "text": self._vault.seal(b["text"], "backup")} for b in now])

    async def async_set_detection(self, cam: str | None, face: dict[str, Any] | None, objects: dict[str, Any] | None) -> None:
        client = self.need()
        config = await client.json("GET", "/api/config")
        if cam is not None and cam not in self.cams:
            raise ValueError("unknown camera")
        jobs: list[dict[str, Any]] = []
        if face is not None:
            new, old = model.face_update(face), config.get("face_recognition") or {}
            big = new["enabled"] != bool(old.get("enabled")) or new["model_size"] != old.get("model_size")  # these load other models
            jobs.append({"config_data": {"face_recognition": new}, **({"requires_restart": 1} if big else {"requires_restart": 0, "update_topic": "config/face_recognition"})})
        if objects is not None:
            part = {"objects": model.objects_update(objects, config, cam)}
            jobs.append({"config_data": {"cameras": {cam: part}} if cam else part, "requires_restart": 1})
        if not jobs:
            return
        await self.keep()
        for job in jobs:
            await self.apply(job)
        if face is not None:
            self.need_match = round(new["recognition_threshold"] * 100)

    async def async_restore(self, at: str) -> None:
        text = next((b["text"] for b in await self._backups() if b["at"] == at), None)
        if text is None:
            raise ValueError("this copy is gone")
        await self.keep()
        await self.need().json("POST", "/api/config/save", params={"save_option": "saveonly"}, data=text.encode(), headers={"Content-Type": "text/plain"})
        self.restart = True

    async def async_restart_server(self) -> None:
        await self.need().json("POST", "/api/restart")
        self.restart = False
