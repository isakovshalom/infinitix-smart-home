"""Recycling: when the disk of the recordings runs low, the oldest ones make room before it is full.

Frigate does this by itself only when about one hour of space is left.  On a disk that it shares with the home that is late, so the
technician sets how many gigabytes always stay free.  Recordings of events that were marked to be kept are left alone, and so is
everything of the last hours: if the disk is filled by something else, deleting recordings does not help.
"""

from __future__ import annotations

import asyncio
import datetime as dt
import logging
import time
from typing import Any

from . import model
from .client import FrigateError

_LOGGER = logging.getLogger(__name__)

EVERY = 300
NEWEST = 3 * 3600  # never deleted
HOURS = 400  # hours looked at in one round
AROUND = 65  # seconds before and after a kept event that belong to it
DEFAULT = {"on": False, "gb": 10}


def valid(raw: Any) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    gb = raw.get("gb")
    return {"on": bool(raw.get("on")), "gb": gb if isinstance(gb, int) and not isinstance(gb, bool) and 2 <= gb <= 2000 else DEFAULT["gb"]}


class Recycler:
    def __init__(self, hub: Any) -> None:
        self._hub = hub
        self.state = ""  # "" | ok | stuck
        self.until: float | None = None  # everything before this moment made room
        self.freed = 0.0
        self._changed = False  # something was deleted since the last measurement
        self._seen: Any = None  # Frigate measures the disk now and then: an old measurement would delete twice

    async def run(self) -> None:
        while True:
            done = True
            if self._hub.data["recycle"]["on"] and self._hub.online:
                try:
                    done = await self.round()
                except FrigateError as err:
                    _LOGGER.debug("Recycling: %s %s", err.code, err)
                except Exception:  # noqa: BLE001 - tried again next time
                    _LOGGER.exception("Recycling the recordings failed")
            await asyncio.sleep(EVERY if done else 30)

    async def round(self) -> bool:
        """Frees what is missing.  False: look again soon."""
        hub = self._hub
        client, disk = hub.need(), await hub.disk()
        limit = hub.data["recycle"]["gb"] * 1024
        if disk is None:
            return True
        if limit > disk["total"] / 2:  # the disk was changed for a smaller one: do not empty it
            self.state = "stuck"
            return True
        if self._changed:
            self._seen, self._changed = disk["at"], False
            return False
        if self._seen is not None and disk["at"] == self._seen:
            return False
        self._seen = None
        if disk["free"] >= limit:
            self.state = "ok"
            return True
        want, freed = limit - disk["free"] + max(1024, limit / 20), 0.0  # a little more, so this does not happen every five minutes
        kept = [(e["start_time"] - AROUND, (e.get("end_time") or time.time()) + AROUND) for e in await client.json("GET", "/api/events", params={"favorites": "1", "limit": "5000", "include_thumbnails": "0"})]
        hours: dict[float, list[str]] = {}
        for cam in list(hub.cams):
            for day in await client.json("GET", f"/api/{cam}/recordings/summary", params={"timezone": "utc"}):
                for h in day["hours"]:
                    at = dt.datetime.fromisoformat(f"{day['day']}T{int(h['hour']):02}:00:00+00:00").timestamp()
                    hours.setdefault(at, []).append(cam)
        newest, looked, last = time.time() - NEWEST, 0, None
        for at in sorted(hours):
            if at + 3600 > newest or freed >= want or (freed and looked >= HOURS) or not hub.data["recycle"]["on"]:
                break
            looked += 1
            for cam in hours[at]:
                rows = await client.json("GET", f"/api/{cam}/recordings", params={"after": str(at - 60), "before": str(at + 3660)})
                for start, end, mb in model.runs(rows, kept, at, at + 3600):
                    self._changed = True
                    got = await client.json("DELETE", f"/api/recordings/start/{start}/end/{end}", params={"cameras": cam})
                    if not got.get("success"):
                        raise FrigateError("refused", str(got.get("message") or "")[:200])
                    freed, last = freed + mb, at + 3600
        if last:
            self.until, self.freed = last, freed
            _LOGGER.info("Recycling: %.1f GB of recordings made room, up to %s", freed / 1024, dt.datetime.fromtimestamp(last).isoformat(timespec="minutes"))
            hub.note("nvr/recycle", f"{freed / 1024:.1f} GB")
        unfinished = freed < want and looked >= HOURS
        self.state = "ok" if freed >= want or unfinished else "stuck"
        return not unfinished
