"""Which disk of this computer the recordings go to.

Frigate always writes to /media/frigate.  Since October 2026 the system itself can put another disk of the computer at a folder of /media, so
choosing a disk means: stop Frigate, lay the old folder aside, have the system connect the disk under the name "frigate", copy the files,
and start Frigate again.  Until Frigate starts on the new disk nothing old is touched, and whatever fails before that is put back, also
after a power cut in the middle.  A disk is never formatted and nothing on it is deleted.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
import logging
import os
from pathlib import Path
import shutil
import threading
import time
from typing import Any
from urllib.parse import urlsplit

from homeassistant.core import HomeAssistant
from homeassistant.helpers.hassio import is_hassio

from .client import FrigateError

_LOGGER = logging.getLogger(__name__)

NAME = "frigate"
LONG = 120  # seconds: a disk that slept, or Frigate finishing its last recordings
CHECK = 300
PRECIOUS = (("clips", "faces"), ("exports",))  # the faces that were learned and the locked recordings: they come along on the way back too
WEAK = ("vfat",)  # small files only, and damaged easily
SPARE = 1024**3


class Failed(Exception):
    """A step did not work; the code is translated on the screen."""

    def __init__(self, code: str, detail: str = "") -> None:
        super().__init__(detail or code)
        self.code, self.detail = code, detail


class Host:
    """The system's own interface for its disks and add-ons, the one its storage page uses."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._hass = hass

    def here(self) -> bool:
        return is_hassio(self._hass)

    async def __call__(self, path: str, method: str = "get", payload: dict[str, Any] | None = None, seconds: int = 20) -> dict[str, Any]:
        try:
            from homeassistant.components.hassio.handler import get_supervisor_passthrough_client as get
        except ImportError:  # an older version of the system
            api = self._hass.data.get("hassio")
        else:
            api = get(self._hass)
        if api is None or not hasattr(api, "send_command"):
            raise Failed("host")
        try:
            got = await api.send_command(path, method=method, payload=payload, timeout=seconds)
        except RuntimeError as err:  # HassioAPIError
            raise Failed("host", str(err)[:200]) from err
        return got.get("data") or {} if isinstance(got, dict) else {}


def valid(raw: Any) -> dict[str, Any]:
    """What must survive a restart: a change that was not finished, and the folder that was laid aside."""
    raw = raw if isinstance(raw, dict) else {}
    job = raw.get("job") if isinstance(raw.get("job"), dict) and isinstance(raw["job"].get("app"), str) else None
    old = raw.get("old")
    return {"job": job, "old": old if isinstance(old, str) and old.startswith(f"{NAME}_old") and "/" not in old else ""}


def copy_tree(src: Path, dst: Path, count: Callable[[int], None], stop: threading.Event) -> None:
    """Without owners and rights, which a disk from Windows does not know.  Checks the size of every file."""
    for folder, _dirs, files in os.walk(src):
        to = dst / Path(folder).relative_to(src)
        to.mkdir(parents=True, exist_ok=True)
        for name in files:
            if stop.is_set():
                raise OSError("stopped")
            a, b = Path(folder) / name, to / name
            if a.is_symlink() or not a.is_file():
                continue
            size, when = a.stat().st_size, a.stat().st_mtime
            if not (b.is_file() and b.stat().st_size == size):
                shutil.copyfile(a, b)
                if b.stat().st_size != size:
                    raise OSError(f"{name} is not complete")
            try:
                os.utime(b, (when, when))
            except OSError:
                pass
            count(size)


def weight(path: Path) -> int:
    return sum((Path(f) / n).lstat().st_size for f, _d, names in os.walk(path) for n in names)


def room(path: Path) -> tuple[int, int]:
    """Total and free bytes."""
    s = os.statvfs(path)
    return s.f_blocks * s.f_frsize, s.f_bavail * s.f_frsize


class Disks:
    def __init__(self, hub: Any) -> None:
        self._hub, self.host, self.media = hub, Host(hub.hass), Path("/media")
        self._task: asyncio.Task | None = None
        self._stop = threading.Event()
        self.step, self.total, self.done = "", 0, 0
        self.result: dict[str, Any] | None = None
        self._next, self._bad, self._told = 0.0, 0, False
        self.patience, self.calm = 240.0, 30  # seconds that Frigate gets to come back, and to go

    # -- small helpers
    @property
    def busy(self) -> bool:
        return self._task is not None and not self._task.done()

    @property
    def _folder(self) -> Path:
        return self.media / NAME

    def connected(self, path: Path) -> bool:
        """Is this folder another disk?  (Not a plain folder of the main disk.)"""
        return path.is_dir() and os.path.ismount(path)

    async def _do(self, func: Callable[..., Any], *args: Any) -> Any:
        return await self._hub.hass.async_add_executor_job(func, *args)

    async def _mounts(self) -> list[dict[str, Any]]:
        return [m for m in (await self.host("/mounts")).get("mounts") or [] if isinstance(m, dict)]

    async def _app(self) -> dict[str, Any] | None:
        """The add-on that Frigate runs in, when it runs on this computer."""
        server = self._hub.data["server"]
        where = (urlsplit(server["url"]).hostname or "") if server else ""
        apps = [a for a in (await self.host("/addons")).get("addons") or [] if "frigate" in str(a.get("slug"))]
        named = [a for a in apps if str(a["slug"]).replace("_", "-") == where]
        running = [a for a in apps if a.get("state") == "started"]
        return named[0] if named else running[0] if len(running) == 1 else None

    async def _same_disk(self) -> bool:
        """Does the connected Frigate really write into the folder that we see?"""
        disk = await self._hub.disk()
        try:
            total, _free = await self._do(room, self._folder)
        except OSError:
            return False
        return bool(disk) and abs(disk["total"] * 1024**2 - total) < total * 0.03

    # -- what the screen shows
    async def view(self) -> dict[str, Any]:
        out: dict[str, Any] = {"why": "", "disks": [], "now": None, "old": "", "busy": self.busy, "step": self.step, "share": round(self.done / self.total * 100) if self.total else 0, "result": self.result}
        if self.busy:
            return out
        if not self.host.here():
            return {**out, "why": "far"}
        try:
            mounts, found, app = await self._mounts(), (await self.host("/host/disks")).get("disks"), await self._app()
        except Failed as err:
            return {**out, "why": "system", "detail": err.detail}
        if app is None:
            return {**out, "why": "far"}

        def size(path: Path) -> tuple[int, int] | None:
            try:
                return room(path)
            except OSError:
                return None

        now = next((m for m in mounts if m.get("name") == NAME), None)
        main = await self._do(size, self.media)
        out["main"] = {"total": main[0], "free": main[1]} if main else None
        if now:
            space = await self._do(size, self._folder)
            out["now"] = {"type": now.get("type"), "ok": now.get("state") == "active", "fs": now.get("filesystem") or "", "total": space[0] if space else None, "free": space[1] if space else None}
        for m in mounts:
            if m.get("type") == "disk" and m is not now:
                space = await self._do(size, self.media / str(m["name"])) if m.get("usage") == "media" else None
                out["disks"].append({"uuid": m.get("uuid"), "name": m["name"], "fs": m.get("filesystem") or "", "total": space[0] if space else None, "free": space[1] if space else None, "used_as": m.get("usage"), "can": m.get("usage") == "media" and m.get("state") == "active"})
        for d in found if isinstance(found, list) else []:
            for p in d.get("partitions") or []:
                out["disks"].append({"uuid": p.get("uuid"), "name": p.get("label") or d.get("name") or d.get("model") or p.get("device"), "fs": p.get("filesystem") or "", "total": p.get("size"), "free": None, "used_as": "", "can": bool(p.get("mountable") and p.get("uuid") and not p.get("read_only"))})
        for d in out["disks"]:
            d["can"] = d["can"] and d["fs"] not in WEAK
        if (name := self._hub.data["disks"]["old"]) and await self._do((self.media / name).is_dir):
            out["old"] = name
        return out

    # -- starting a change
    def _begin(self, work: Any) -> None:
        self.result, self.step, self.total, self.done = None, "stop", 0, 0
        self._stop.clear()
        self._task = self._hub.hass.async_create_background_task(work, "infinitix_camera_disk")

    async def _ready(self) -> dict[str, Any]:
        if self.busy:
            raise FrigateError("disk_busy")
        if not self.host.here() or (app := await self._app()) is None:
            raise FrigateError("disk_far")
        return app

    async def move(self, uuid: str) -> None:
        try:
            app, mounts = await self._ready(), await self._mounts()
        except Failed as err:
            raise FrigateError("disk_host", err.detail) from err
        if any(m.get("name") == NAME for m in mounts):
            raise FrigateError("disk_already")
        row = next((d for d in (await self.view())["disks"] if d["uuid"] == uuid and d["can"]), None)
        if row is None:
            raise ValueError("this disk cannot be used")
        if not self._hub.online or not await self._same_disk():
            raise FrigateError("disk_folder")
        before = next(({k: m[k] for k in ("name", "type", "usage", "uuid", "read_only") if k in m} for m in mounts if m.get("uuid") == uuid), None)
        taken = {p.name for p in await self._do(lambda: list(self.media.iterdir()))}
        old = next(n for n in (f"{NAME}_old", *(f"{NAME}_old{i}" for i in range(2, 100))) if n not in taken)
        self._next = time.monotonic() + 600  # the check every few minutes leaves it alone
        await self._remember({"kind": "move", "app": app["slug"], "uuid": uuid, "old": old, "before": before})
        self._begin(self._guard(self._move()))

    async def back(self) -> None:
        try:
            app, mounts = await self._ready(), await self._mounts()
        except Failed as err:
            raise FrigateError("disk_host", err.detail) from err
        if not any(m.get("name") == NAME and m.get("type") == "disk" for m in mounts):
            raise ValueError("the recordings are on the main disk")
        self._next = time.monotonic() + 600
        await self._remember({"kind": "back", "app": app["slug"], "uuid": "", "old": self._hub.data["disks"]["old"] or f"{NAME}_old", "before": None})
        self._begin(self._guard(self._back()))

    async def drop_old(self) -> None:
        """The copy on the main disk, after the recordings moved."""
        if self.busy:
            raise FrigateError("disk_busy")
        name = self._hub.data["disks"]["old"]
        if not name or not await self._do(self.connected, self._folder):
            raise ValueError("there is no copy to delete")
        try:
            await self._do(shutil.rmtree, self.media / name)
        except OSError as err:
            raise FrigateError("disk_old", str(err)[:200]) from err
        self._hub.data["disks"]["old"] = ""
        await self._hub.save()

    async def _remember(self, job: dict[str, Any] | None) -> None:
        self._hub.data["disks"]["job"] = job
        await self._hub.save()

    async def close(self) -> None:
        """The system stops: a change in the middle is put back after the next start."""
        self._stop.set()
        if self.busy:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
        self._task = None

    # -- the steps
    async def _guard(self, work: Any) -> None:
        job = self._hub.data["disks"]["job"]
        try:
            self.result = await work
        except (Failed, OSError, FrigateError) as err:
            code = getattr(err, "code", "") or "copy"
            _LOGGER.warning("The disk of the recordings was not changed (%s, %s): %s", job["kind"], self.step, err)
            try:
                await self._undo()
                self.result = {"ok": False, "code": code, "safe": True}
            except (Failed, OSError) as worse:
                _LOGGER.error("The folder of the recordings could not be put back: %s", worse)
                self.result = {"ok": False, "code": code, "safe": False, "detail": str(worse)[:200]}
        finally:
            self.step = ""
        self._hub.note("nvr/disks_end", f"{job['kind']}: {'ok' if self.result['ok'] else self.result['code']}")
        self._next = time.monotonic() + 60
        self._hub.changed()

    async def _halt(self, slug: str) -> None:
        self.step = "stop"
        await self.host(f"/addons/{slug}/stop", "post", seconds=LONG)
        for _ in range(self.calm):
            if not self._hub.online:
                return
            await asyncio.sleep(1)

    async def _put(self, mount: dict[str, Any]) -> None:
        await self.host("/mounts", "post", mount, LONG)

    async def _copy(self, src: Path, dst: Path) -> None:
        """Adds to the progress; `total` is set before."""
        def count(n: int) -> None:
            self.done += n

        await self._do(copy_tree, src, dst, count, self._stop)

    async def _start(self, slug: str) -> dict[str, Any]:
        """Frigate runs again: from here nothing is put back by itself."""
        self.step = "start"
        await self._remember(None)
        try:
            await self.host(f"/addons/{slug}/start", "post", seconds=LONG)
        except Failed as err:
            _LOGGER.warning("Frigate was not started: %s", err)
            return {"ok": True, "code": "start"}
        self.step = "check"
        until = time.monotonic() + self.patience
        while time.monotonic() < until:
            if self._hub.online:
                try:
                    return {"ok": True, "code": "" if await self._same_disk() else "elsewhere"}
                except FrigateError:
                    pass
            await asyncio.sleep(2)
        return {"ok": True, "code": "slow"}

    async def _move(self) -> dict[str, Any]:
        job = self._hub.data["disks"]["job"]
        old = self.media / job["old"]
        await self._halt(job["app"])
        self.step = "aside"
        await self._do(os.rename, self._folder, old)
        self.step = "disk"
        if job["before"]:
            await self.host(f"/mounts/{job['before']['name']}", "delete", seconds=LONG)
        await self._put({"name": NAME, "type": "disk", "usage": "media", "uuid": job["uuid"]})

        def writable() -> bool:
            if not self.connected(self._folder):
                return False
            probe = self._folder / ".infinitix"
            probe.write_bytes(b"1")
            probe.unlink()
            return True

        for _ in range(30):
            try:
                if await self._do(writable):
                    break
            except OSError as err:
                raise Failed("readonly", str(err)) from err
            await asyncio.sleep(1)
        else:
            raise Failed("disk")
        self.step = "copy"
        self.total = await self._do(weight, old)
        if (await self._do(room, self._folder))[1] < self.total + SPARE:
            raise Failed("small")
        await self._copy(old, self._folder)
        self._hub.data["disks"]["old"], self._hub.data["net"] = job["old"], False
        return await self._start(job["app"])

    async def _back(self) -> dict[str, Any]:
        job = self._hub.data["disks"]["job"]
        old = self.media / job["old"]
        await self._halt(job["app"])
        self.step = "copy"
        parts = [p for p in PRECIOUS if await self._do(self._folder.joinpath(*p).is_dir)]
        self.total = sum([await self._do(weight, self._folder.joinpath(*p)) for p in parts])
        if (await self._do(room, self.media))[1] < self.total + SPARE:
            raise Failed("small")
        await self._do(lambda: old.mkdir(exist_ok=True))
        for p in parts:
            await self._copy(self._folder.joinpath(*p), old.joinpath(*p))
        self.step = "disk"
        await self.host(f"/mounts/{NAME}", "delete", seconds=LONG)
        await self._swap(old)
        self._hub.data["disks"]["old"] = ""
        return await self._start(job["app"])

    async def _swap(self, old: Path) -> None:
        """The folder that was laid aside is "frigate" again."""
        for _ in range(20):
            if not await self._do(self.connected, self._folder):
                break
            await asyncio.sleep(1)
        else:
            raise Failed("disk")

        def put() -> None:
            if not old.is_dir():
                return
            if self._folder.exists():
                for folder, _dirs, files in os.walk(self._folder):  # Frigate ran for a while after a power cut: what it recorded comes along
                    to = old / Path(folder).relative_to(self._folder)
                    to.mkdir(parents=True, exist_ok=True)
                    for name in files:
                        if not (to / name).exists():
                            os.rename(Path(folder) / name, to / name)
                shutil.rmtree(self._folder)
            os.rename(old, self._folder)

        await self._do(put)

    async def _undo(self) -> None:
        """Everything as it was.  May run twice, and after a restart."""
        job = self._hub.data["disks"]["job"]
        if job is None:
            return
        self.step = "undo"
        mounts = await self._mounts()
        mine = next((m for m in mounts if m.get("name") == NAME and m.get("type") == "disk"), None)
        await self.host(f"/addons/{job['app']}/stop", "post", seconds=LONG)
        if job["kind"] == "move":
            if mine and mine.get("uuid") == job["uuid"]:
                await self.host(f"/mounts/{NAME}", "delete", seconds=LONG)
            await self._swap(self.media / job["old"])
            if (before := job["before"]) and not any(m.get("name") == before["name"] for m in mounts):
                try:
                    await self._put(before)
                except Failed as err:  # the recordings matter more than the former connection
                    _LOGGER.warning("%s was not connected again: %s", before["name"], err)
        elif mine is None:  # on the way back, after the disk was let go: go on to the end
            await self._swap(self.media / job["old"])
            self._hub.data["disks"]["old"] = ""
        await self.host(f"/addons/{job['app']}/start", "post", seconds=LONG)
        await self._remember(None)

    # -- every few minutes
    async def tick(self) -> None:
        if self.busy or time.monotonic() < self._next:
            return
        self._next = time.monotonic() + CHECK
        if not self.host.here():
            return
        try:
            if self._hub.data["disks"]["job"]:  # the power went out in the middle
                kind = self._hub.data["disks"]["job"]["kind"]
                await self._undo()
                self.step, self.result = "", {"ok": False, "code": "power", "safe": True}
                self._hub.note("nvr/disks_end", f"{kind}: power")
                return
            row = next((m for m in await self._mounts() if m.get("name") == NAME and m.get("type") == "disk"), None)
        except (Failed, OSError) as err:
            self.step = ""
            _LOGGER.debug("The disks were not checked: %s", err)
            return
        self._bad = self._bad + 1 if row and row.get("state") not in ("active", "activating", "reloading") else 0
        if self._bad >= 2 and not self._told:
            self._told = True
            await self._hub.alerts.trouble("gone")
        elif not self._bad:
            self._told = False
