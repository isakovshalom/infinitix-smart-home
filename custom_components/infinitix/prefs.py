"""Personal settings of one Home Assistant user (0.15.0): template, animation, order / size / hidden / names of cards and rooms, and
personal rooms.  Stored on the server by user id, so they follow the person to every device, and never change the home for others."""

from __future__ import annotations

import re
from typing import Any

TEMPLATES = ("classic", "night", "hotel", "signature", "edge")
ID_RE = re.compile(r"^[A-Za-z0-9_.\-:]{1,64}$")
EID_RE = re.compile(r"^[a-z0-9_]+\.[a-z0-9_]+$")
SIZES = ("s", "m", "l")
MAX_LIST, MAX_ROOMS, MAX_ENTITIES, MAX_NAME = 120, 20, 200, 40
MAX_SCENES, MAX_ACTIONS = 30, 30
SCENE_ACTIONS = ("on", "off", "toggle", "open", "close")
# What a personal scenario may touch.  Locks, alarm panels, cameras and anything else security-related are deliberately not here.
SCENE_DOMAINS = ("light", "switch", "fan", "cover", "input_boolean", "scene", "script", "climate", "media_player", "humidifier")


def _ids(raw: Any) -> list[str]:
    out: list[str] = []
    for v in raw if isinstance(raw, list) else []:
        if isinstance(v, str) and ID_RE.match(v) and v not in out:
            out.append(v)
    return out[:MAX_LIST]


def _text(v: Any, limit: int = MAX_NAME) -> str:
    return " ".join(v.split())[:limit] if isinstance(v, str) else ""


def valid(raw: Any) -> dict[str, Any]:
    """Clean copy of what a client sent; anything unknown or malformed is dropped (never trusted)."""
    raw = raw if isinstance(raw, dict) else {}
    layout = raw.get("layout") if isinstance(raw.get("layout"), dict) else {}
    sizes = {k: v for k, v in (layout.get("size") or {}).items() if isinstance(k, str) and ID_RE.match(k) and v in SIZES} if isinstance(layout.get("size"), dict) else {}
    names = {k: _text(v) for k, v in (layout.get("names") or {}).items() if isinstance(k, str) and ID_RE.match(k) and _text(v)} if isinstance(layout.get("names"), dict) else {}
    rooms: list[dict[str, Any]] = []
    for r in raw.get("rooms") if isinstance(raw.get("rooms"), list) else []:
        if not isinstance(r, dict) or not isinstance(r.get("id"), str) or not re.fullmatch(r"u[A-Za-z0-9_\-]{1,40}", r["id"]) or not _text(r.get("name")):
            continue
        if any(x["id"] == r["id"] for x in rooms):
            continue
        ents = [e for e in dict.fromkeys(r.get("entities") if isinstance(r.get("entities"), list) else []) if isinstance(e, str) and EID_RE.match(e)]
        rooms.append({"id": r["id"], "name": _text(r["name"]), "icon": _text(r.get("icon"), 40), "entities": ents[:MAX_ENTITIES]})
    scenes: list[dict[str, Any]] = []
    for sc in raw.get("scenes") if isinstance(raw.get("scenes"), list) else []:
        if not isinstance(sc, dict) or not isinstance(sc.get("id"), str) or not re.fullmatch(r"s[A-Za-z0-9_\-]{1,40}", sc["id"]) or not _text(sc.get("name")):
            continue
        if any(x["id"] == sc["id"] for x in scenes):
            continue
        acts = [{"entity_id": a["entity_id"], "action": a["action"]} for a in (sc.get("actions") if isinstance(sc.get("actions"), list) else [])
                if isinstance(a, dict) and isinstance(a.get("entity_id"), str) and EID_RE.match(a["entity_id"]) and a["entity_id"].split(".")[0] in SCENE_DOMAINS and a.get("action") in SCENE_ACTIONS]
        scenes.append({"id": sc["id"], "name": _text(sc["name"]), "icon": _text(sc.get("icon"), 8), "actions": acts[:MAX_ACTIONS]})
    return {
        "template": raw.get("template") if raw.get("template") in TEMPLATES else None,
        "anim": "off" if raw.get("anim") == "off" else "full",
        "compact": raw.get("compact") is True,
        "name": _text(raw.get("name"), 30),
        "layout": {"order": _ids(layout.get("order")), "hidden": _ids(layout.get("hidden")), "size": dict(list(sizes.items())[:MAX_LIST]), "names": dict(list(names.items())[:MAX_LIST])},
        "rooms": rooms[:MAX_ROOMS],
        "scenes": scenes[:MAX_SCENES],
    }
