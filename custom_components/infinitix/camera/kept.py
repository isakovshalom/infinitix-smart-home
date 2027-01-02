"""Locked recordings and what each person has already watched.

Marking an event as "retained" in Frigate keeps its entry and its picture, but the video still goes when its days are over.  So a recording is
locked by letting Frigate make a file of it ("export"): a copy without loss that nothing deletes by itself, neither Frigate's days nor our recycling.
"""

from __future__ import annotations

import logging
import re
import time
from typing import Any

from homeassistant.helpers.storage import Store

from . import model
from .client import FrigateError

_LOGGER = logging.getLogger(__name__)

SEEN_KEY = "infinitix.camera_seen"
LONGEST = 1800
STUCK = 1800  # a file that is not ready after this time never will be
_VIDEO = re.compile(r"^/exports/[\w.-]+\.mp4$")
_THUMB = re.compile(r"^/clips/export/[\w.-]+\.(webp|jpg)$")
_ID = re.compile(r"^[\w.-]{1,40}$")


def valid(raw: Any) -> dict[str, dict[str, Any]]:
    """export id -> what we know of it; Frigate itself only keeps a name and the time it starts."""
    out = {}
    for k, v in raw.items() if isinstance(raw, dict) else []:
        if isinstance(k, str) and _ID.match(k) and isinstance(v, dict) and isinstance(v.get("start"), (int, float)) and isinstance(v.get("end"), (int, float)):
            out[k] = {"camera": str(v.get("camera") or ""), "start": float(v["start"]), "end": float(v["end"]), "at": float(v.get("at") or 0), **{f: str(v.get(f) or "")[:80] for f in ("event", "label", "name", "by")}}
    return out


def _path(full: Any, allowed: re.Pattern[str]) -> str:
    text = str(full or "").removeprefix("/media/frigate")
    return text if allowed.match(text) else ""


class Kept:
    def __init__(self, hub: Any) -> None:
        self._hub = hub

    async def _files(self) -> dict[str, dict[str, Any]]:
        rows = await self._hub.need().json("GET", "/api/exports")
        return {str(r["id"]): r for r in rows if isinstance(r, dict) and _ID.match(str(r.get("id") or ""))} if isinstance(rows, list) else {}

    async def lock(self, user: Any, cam: str, start: float, end: float, eid: str = "") -> dict[str, Any]:
        hub = self._hub
        if not hub.may_keep(user, cam) or not 0 < end - start <= LONGEST:
            raise ValueError("no such recording")
        client, event = hub.need(), None
        if eid:
            event = await hub.event(user, eid)
            if event["camera"] != cam:
                raise ValueError("no such event")
            if (old := next((k for k, v in hub.data["kept"].items() if v["event"] == eid), None)) and old in await self._files():
                return {"id": old, "again": True}
        if not (await hub.play(user, cam, start, end))["pieces"]:
            raise ValueError("nothing was recorded then")
        title = f"{(event or {}).get('name') or (event or {}).get('label') or 'INFINITIX'} {hub.cams[cam]['name']}"[:100]
        got = await client.json("POST", f"/api/export/{cam}/start/{start}/end/{end}", json={"source": "recordings", "name": title})
        key = str(got.get("export_id") or "")
        if not got.get("success") or not _ID.match(key):
            raise FrigateError("refused", str(got.get("message") or "")[:200])
        hub.data["kept"][key] = {"camera": cam, "start": start, "end": end, "at": time.time(), "event": eid, "label": (event or {}).get("label", ""), "name": (event or {}).get("name", ""), "by": user.name or ""}
        await hub.save()
        if eid:  # its entry and its picture stay as well
            try:
                await client.json("POST", f"/api/events/{eid}/retain")
            except FrigateError as err:
                _LOGGER.debug("The event could not be marked: %s", err)
        return {"id": key, "again": False}

    async def rows(self, user: Any) -> list[dict[str, Any]]:
        """Everything that is locked, the newest recording first; also what was exported in Frigate itself."""
        hub, files, now, gone = self._hub, await self._files(), time.time(), []
        out = []
        for key, mine in hub.data["kept"].items():
            if key in files:
                continue
            if now - mine["at"] > 20:
                try:
                    job = await hub.need().json("GET", f"/api/jobs/export/{key}")
                    state = str(job.get("status") or "")
                except FrigateError:
                    state = ""
                if state not in ("pending", "queued", "running", "failed"):  # deleted in Frigate, or Frigate started again in the middle
                    gone.append(key)
                    continue
                failed = state == "failed"
            else:
                failed = False
            if hub.may_rewind(user, mine["camera"]):
                out.append({"id": key, **mine, "state": "failed" if failed else "busy"})
        for key, f in files.items():
            mine, cam = hub.data["kept"].get(key), str(f.get("camera") or "")
            if not hub.may_rewind(user, cam):
                continue
            busy, start = bool(f.get("in_progress")), float(f.get("date") or 0)
            row = mine or {"camera": cam, "start": start, "end": None, "at": None, "event": "", "label": "", "name": str(f.get("name") or "")[:100], "by": ""}
            out.append({"id": key, **row, "state": ("failed" if now - (row["at"] or now) > STUCK else "busy") if busy else "ready" if _path(f.get("video_path"), _VIDEO) else "failed"})
        if gone:
            for key in gone:
                hub.data["kept"].pop(key, None)
            await hub.save()
        return sorted(out, key=lambda r: -r["start"])

    async def open(self, user: Any, key: str, download: bool) -> dict[str, Any]:
        f = (await self._files()).get(key)
        cam, path = str((f or {}).get("camera") or ""), _path((f or {}).get("video_path"), _VIDEO)
        if not f or f.get("in_progress") or not path or not (self._hub.may_download if download else self._hub.may_rewind)(user, cam):
            raise ValueError("no such recording")
        extra = {"file": path.rsplit("/", 1)[1]} if download else {}
        return {"url": f"/api/infinitix/nvr/play/{self._hub.ticket(user, cam, start=0, path=path, **extra)}/clip.mp4", "camera": cam}

    async def thumb(self, user: Any, key: str) -> str:
        f = (await self._files()).get(key)
        return _path(f.get("thumb_path"), _THUMB) if f and self._hub.may_rewind(user, str(f.get("camera") or "")) else ""

    async def delete(self, key: str) -> None:
        """For good.  Only a technician gets here."""
        hub = self._hub
        files = await self._files()
        if key not in files and key not in hub.data["kept"]:
            raise ValueError("no such recording")
        if key in files:
            await hub.need().json("POST", "/api/exports/delete", json={"ids": [key]})
        mine = hub.data["kept"].pop(key, None)
        await hub.save()
        if mine and mine["event"]:
            try:
                await hub.need().json("DELETE", f"/api/events/{mine['event']}/retain")
            except FrigateError as err:
                _LOGGER.debug("The mark of the event could not be taken back: %s", err)


class Seen:
    """Per person: everything up to a moment counts as watched, and single events after it."""

    MOST = 500

    def __init__(self, hass: Any) -> None:
        self._store: Store = Store(hass, 1, SEEN_KEY)
        self.data: dict[str, dict[str, Any]] = {}

    async def async_load(self) -> None:
        raw = await self._store.async_load()
        for uid, v in raw.items() if isinstance(raw, dict) else []:
            if isinstance(v, dict) and isinstance(v.get("until"), (int, float)) and isinstance(v.get("ids"), dict):
                self.data[str(uid)] = {"until": float(v["until"]), "ids": {str(k): float(t) for k, t in v["ids"].items() if isinstance(t, (int, float))}}

    async def async_remove(self) -> None:
        await self._store.async_remove()

    def of(self, uid: str) -> dict[str, Any]:
        """Somebody who looks for the first time has one day to catch up with, not a year."""
        if uid not in self.data:
            self.data[uid] = {"until": time.time() - model.DAY, "ids": {}}
            self._save()
        return self.data[uid]

    def has(self, uid: str, e: dict[str, Any]) -> bool:
        me = self.of(uid)
        return e["start"] <= me["until"] or e["id"] in me["ids"]

    def mark(self, uid: str, events: list[dict[str, Any]]) -> None:
        me = self.of(uid)
        me["ids"] |= {e["id"]: e["start"] for e in events if e["start"] > me["until"]}
        if len(me["ids"]) > self.MOST:  # the oldest ones are folded into the moment
            order = sorted(me["ids"].items(), key=lambda x: x[1])
            me["until"] = order[len(order) - self.MOST - 1][1]
            me["ids"] = dict(order[-self.MOST :])
        self._save()

    def all(self, uid: str) -> None:
        self.data[uid] = {"until": time.time(), "ids": {}}
        self._save()

    def _save(self) -> None:
        self._store.async_delay_save(lambda: self.data, 2)
