"""Areas in the picture of a camera: "the path to the door".  Frigate keeps them and decides, by the feet, who came in.

An area only narrows messages and camera scenarios of whoever chose it.  What is recorded, and what the timeline shows, stays as it is.
"""

from __future__ import annotations

import secrets
from typing import Any

from ..const import DOMAIN
from .client import FrigateError

MOST, CORNERS = 8, (3, 20)
SMALLEST = 0.002  # of the picture


def points(raw: Any) -> list[list[float]] | None:
    """Frigate writes "x,y,x,y" or a list of "x,y", as parts of the picture.  None: written in a way that cannot be drawn here."""
    try:
        flat = [float(x) for x in (",".join(raw) if isinstance(raw, list) else str(raw)).split(",")]
    except (TypeError, ValueError):
        return None
    if len(flat) % 2 or len(flat) < 6 or any(not 0 <= x <= 1 for x in flat):
        return None
    return [[flat[i], flat[i + 1]] for i in range(0, len(flat), 2)]


def written(corners: Any) -> str:
    """For Frigate; raises ValueError.  Never "1.0": Frigate compares the text and would take it for an old address in pixels."""
    if not isinstance(corners, list) or not CORNERS[0] <= len(corners) <= CORNERS[1]:
        raise ValueError("an area has 3 to 20 corners")
    clean = []
    for p in corners:
        if not isinstance(p, list) or len(p) != 2 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 1 for x in p):
            raise ValueError("a corner lies outside the picture")
        clean.append([round(float(x), 3) for x in p])
    size = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(clean, clean[1:] + clean[:1], strict=True))) / 2
    if size < SMALLEST:
        raise ValueError("the area is too small")
    return ",".join(f"{x:g}" for p in clean for x in p)


def _needed(part: Any, zone: str) -> bool:
    """Does one of Frigate's own settings of this camera name the area?"""
    if not isinstance(part, dict):
        return False
    return any(zone in (v or ()) if k in ("required_zones", "zones") else _needed(v, zone) for k, v in part.items())  # "zones": a profile changes it


def listed(config: dict[str, Any], cam: str) -> list[dict[str, Any]]:
    c = (config.get("cameras") or {}).get(cam) or {}
    out = []
    for zid, z in (c.get("zones") or {}).items():
        z = z or {}
        out.append({"id": str(zid), "name": str(z.get("friendly_name") or str(zid).replace("_", " "))[:60], "points": points(z.get("coordinates")), "on": z.get("enabled") is not False, "needed": _needed({k: v for k, v in c.items() if k != "zones"}, str(zid))})
    return out


def inside(chosen: list[str] | None, known: Any, entered: Any) -> bool:
    """Did it enter one of the chosen areas?  Areas that are gone do not count; when none is left the whole picture counts again."""
    left = [z for z in chosen or () if z in known]
    return not left or any(z in entered for z in left)


class Zones:
    def __init__(self, hub: Any) -> None:
        self._hub = hub

    def _scenes(self, cam: str, zone: str) -> list[str]:
        runner = self._hub.hass.data.get(DOMAIN, {}).get("runner")
        return [str(s.get("name") or "")[:60] for s in (runner.all() if runner else []) if zone in ((s.get("camera_zones") or {}).get(cam) or ())]

    async def _config(self, cam: str) -> dict[str, Any]:
        hub = self._hub
        if cam not in hub.cams:
            raise ValueError("unknown camera")
        return await hub.need().json("GET", "/api/config")

    def _learn(self, config: dict[str, Any], cam: str) -> dict[str, Any]:
        rows = listed(config, cam)
        self._hub.cams[cam]["zones"] = {z["id"]: z["name"] for z in rows}
        self._hub.changed()
        return {"camera": cam, "most": MOST, "zones": [{**z, "scenes": self._scenes(cam, z["id"])} for z in rows]}

    async def view(self, cam: str) -> dict[str, Any]:
        return self._learn(await self._config(cam), cam)

    async def _write(self, cam: str, zid: str, value: dict[str, Any] | None) -> dict[str, Any]:
        await self._hub.keep()
        # the same way Frigate's own page does it: it holds at once, without a restart
        await self._hub.apply({"config_data": {"cameras": {cam: {"zones": {zid: value}}}}, "requires_restart": 0, "update_topic": f"config/cameras/{cam}/zones"})
        return await self.view(cam)

    async def save(self, cam: str, zid: str | None, name: str, corners: Any) -> dict[str, Any]:
        name, text, config = " ".join(name.split()), written(corners), await self._config(cam)
        have = {z["id"]: z for z in listed(config, cam)}
        if not name:
            raise ValueError("an area needs a name")
        if any(z["name"].casefold() == name.casefold() for k, z in have.items() if k != zid):
            raise FrigateError("zone_name")
        if zid is None:
            if len(have) >= MOST:
                raise ValueError("there are enough areas")
            zid = f"area_{secrets.token_hex(4)}"
        elif zid not in have:
            raise ValueError("this area is gone")
        return await self._write(cam, zid, {"friendly_name": name, "coordinates": text})

    async def drop(self, cam: str, zid: str) -> dict[str, Any]:
        row = next((z for z in listed(await self._config(cam), cam) if z["id"] == zid), None)
        if row is None:
            raise ValueError("this area is gone")
        if row["needed"]:
            raise FrigateError("zone_needed")
        if self._scenes(cam, zid):
            raise FrigateError("zone_scene")
        return await self._write(cam, zid, None)
