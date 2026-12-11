"""Property map (0.31.0): where each device sits on the map of a floor.

Stored by floor id and entity id, so a rename never loses a position.  Two coordinate sets exist per floor because the map can
be the automatic drawing (``plan``: units of the drawing) or the owner's own picture (``img``: percent of the picture).
Only an administrator with the technician login may change it (see websocket_api.py); everybody signed in may read it,
because it carries only floor ids, entity ids and numbers.
"""

from __future__ import annotations

import re
from typing import Any

FLOOR_RE = re.compile(r"^[A-Za-z0-9_.\-]{1,64}$")
EID_RE = re.compile(r"^[a-z0-9_]+\.[a-z0-9_]+$")
MAX_FLOORS, MAX_ITEMS = 30, 300
SETS = ("plan", "img")
# what may be put on the map; anything else (locks aside) stays off it
DOMAINS = ("light", "cover", "camera", "climate", "lock", "switch", "fan", "alarm_control_panel", "binary_sensor", "sensor")


def _num(v: Any, lo: float, hi: float) -> float | None:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    return round(max(lo, min(hi, float(v))), 2)


def valid_items(raw: Any, lo: float, hi: float) -> dict[str, dict[str, float]]:
    out: dict[str, dict[str, float]] = {}
    if not isinstance(raw, dict):
        return out
    for eid, p in raw.items():
        if len(out) >= MAX_ITEMS:
            break
        if not isinstance(eid, str) or not EID_RE.match(eid) or eid.split(".")[0] not in DOMAINS or not isinstance(p, dict):
            continue
        x, y = _num(p.get("x"), lo, hi), _num(p.get("y"), lo, hi)
        if x is None or y is None:
            continue
        item = {"x": x, "y": y}
        ang = _num(p.get("ang"), 0, 359)
        if ang is not None:
            item["ang"] = ang
        out[eid] = item
    return out


def valid_floor(raw: Any) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    return {"plan": valid_items(raw.get("plan"), 0, 100), "img": valid_items(raw.get("img"), 0, 100)}


def valid(raw: Any) -> dict[str, dict[str, Any]]:
    """Clean copy of the whole map; unknown keys and malformed rows are dropped."""
    out: dict[str, dict[str, Any]] = {}
    for fid, rec in (raw.items() if isinstance(raw, dict) else []):
        if len(out) >= MAX_FLOORS:
            break
        if isinstance(fid, str) and FLOOR_RE.match(fid):
            out[fid] = valid_floor(rec)
    return out
