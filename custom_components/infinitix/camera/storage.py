"""The disk of the recordings: what is on it, what the recording settings will need, and a warning before it is a problem.

Frigate measures the disk, what every camera uses and how much an hour of its recording takes.  How much of a day has movement or objects is
taken from the recordings of the last day, by looking into every third hour.
"""

from __future__ import annotations

import logging
import time
from typing import Any

from homeassistant.helpers.hassio import is_hassio

from . import model
from .client import FrigateError

_LOGGER = logging.getLogger(__name__)

CHECK = 600
NETWORK = ("nfs", "cifs", "smb")
_SAMPLE = (2, 5, 8, 11, 14, 17, 20, 23)  # full hours ago


def network(kind: Any) -> bool:
    return str(kind or "").lower().startswith(NETWORK)


def shares(hours: list[list[dict[str, Any]]], settings: dict[str, Any]) -> dict[str, float | None]:
    """Which part of the time was recorded, had movement, and had an object.  None: cannot be known, because it was not kept."""
    seconds = {"all": 0.0, "motion": 0.0, "object": 0.0}
    for rows in hours:
        for r in rows:
            long = max(0.0, float(r["end_time"]) - float(r["start_time"]))
            seconds["all"] += long
            seconds["motion"] += long if (r.get("motion") or 0) > 0 else 0
            seconds["object"] += long if (r.get("objects") or 0) > 0 else 0
    part = {k: min(1.0, v / (3600 * len(hours))) if hours else 0.0 for k, v in seconds.items()}
    if settings["always"] >= 1:
        return {"recorded": part["all"], "motion": part["motion"], "object": part["object"]}
    if settings["motion"] >= 1:
        return {"recorded": part["all"], "motion": part["all"], "object": part["object"]}
    return {"recorded": part["all"], "motion": None, "object": part["all"] if settings["object"] >= 1 else None}


class Storage:
    def __init__(self, hub: Any) -> None:
        self._hub = hub
        self._next = 0.0
        self.low = False  # told already
        self._lost = False

    async def report(self) -> dict[str, Any]:
        hub, client = self._hub, self._hub.need()
        disk, usage, config = await hub.disk(), await client.json("GET", "/api/recordings/storage"), await client.json("GET", "/api/config")
        usage, now, cams = usage if isinstance(usage, dict) else {}, time.time() // 3600 * 3600, []
        for cam, known in hub.cams.items():
            settings = model.recording(config, [cam])
            used = usage.get(known["name"]) or usage.get(cam) or {}
            hours = []
            for ago in _SAMPLE:
                start = now - ago * 3600
                rows = await client.json("GET", f"/api/{cam}/recordings", params={"after": str(start), "before": str(start + 3590)})
                hours.append(rows if isinstance(rows, list) else [])
            cams.append({"id": cam, "used": float(used.get("usage") or 0), "hour": float(used.get("bandwidth") or 0), **shares(hours, settings), "days": {k: settings[k] for k in ("always", "motion", "object")}})
        keep = hub.data["recycle"]["gb"] * 1024 if hub.data["recycle"]["on"] else sum(c["hour"] for c in cams)
        return {"disk": disk, "network": network((disk or {}).get("type")), "was_network": hub.data["net"], "keep": keep, "cameras": cams, "here": is_hassio(hub.hass)}

    async def tick(self) -> None:
        """Every ten minutes: is there still room, and do the recordings still go where they went."""
        hub, now = self._hub, time.monotonic()
        if not hub.online or now < self._next:
            return
        self._next = now + CHECK
        try:
            disk = await hub.disk()
        except FrigateError as err:
            _LOGGER.debug("The disk was not measured: %s", err)
            return
        if disk is None:
            return
        if network(disk["type"]):
            self._lost = False
            if not hub.data["net"]:
                hub.data["net"] = True
                await hub.save()
        elif hub.data["net"] and not self._lost:
            self._lost = True
            await hub.alerts.trouble("lost")
        cycle = hub.data["recycle"]
        limit = cycle["gb"] * 1024
        # with recycling on, low is normal for a moment; it is a problem only when nothing is left to delete
        low = hub.recycler.state == "stuck" and disk["free"] < limit if cycle["on"] else disk["free"] < limit
        if low and not self.low:
            self.low = True
            await hub.alerts.trouble("full", round(disk["free"] / 1024, 1))
        elif disk["free"] > limit * 1.2:
            self.low = False

    async def local_is_fine(self) -> None:
        self._hub.data["net"], self._lost = False, False
        await self._hub.save()
