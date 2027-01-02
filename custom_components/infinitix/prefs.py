"""Personal settings of one Home Assistant user (0.15.0): template, animation, order / size / hidden / names of cards and rooms, and
personal rooms.  Stored on the server by user id, so they follow the person to every device, and never change the home for others."""

from __future__ import annotations

import re
from typing import Any

TEMPLATES = ("classic", "night", "hotel", "signature", "edge", "soft", "glass", "obsidian", "pro")
CARD_SIZES = ("xs", "s", "m", "l")
DENSITIES = ("dense", "auto", "roomy")
ANIMS = ("full", "reduced", "off")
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


def _int(v: Any, lo: int, hi: int, default: int | None) -> int | None:
    """An integer clamped to lo..hi (booleans and non-numbers give the default)."""
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return default
    return max(lo, min(hi, int(v)))


def _cams(raw: Any) -> dict[str, Any]:
    """The camera card on the home screen: which cameras (at most four), one large or several, its width and its place."""
    raw = raw if isinstance(raw, dict) else {}
    ids = [c for c in _ids(raw.get("ids")) if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", c)]
    return {"on": raw.get("on") is True, "ids": ids[:4], "shape": "one" if raw.get("shape") == "one" else "grid", "size": raw.get("size") if raw.get("size") in SIZES else "m", "pos": _int(raw.get("pos"), 0, 2, 0)}


def _systems(raw: Any) -> dict[str, Any]:
    """The system pages as this person arranged them: {system id: order, hidden, sizes and names of its cards}; "all" is the page of systems."""
    out: dict[str, Any] = {}
    for sid, p in list(raw.items())[:40] if isinstance(raw, dict) else []:
        if not isinstance(sid, str) or not re.fullmatch(r"[a-z0-9_\-]{1,40}", sid) or not isinstance(p, dict):
            continue
        sizes, names = p.get("size") if isinstance(p.get("size"), dict) else {}, p.get("names") if isinstance(p.get("names"), dict) else {}
        one: dict[str, Any] = {
            "order": _ids(p.get("order")), "hidden": _ids(p.get("hidden")), "flat": p.get("flat") is True,
            "size": dict([(k, v) for k, v in sizes.items() if isinstance(k, str) and ID_RE.match(k) and v in SIZES][:MAX_LIST]),
            "names": dict([(k, _text(v)) for k, v in names.items() if isinstance(k, str) and ID_RE.match(k) and _text(v)][:MAX_LIST]),
        }
        if sid == "security":
            c = p.get("cams") if isinstance(p.get("cams"), dict) else {}
            one["cams"] = {"on": c.get("on") is not False, "news": c.get("news") is not False, "end": c.get("end") is True, "ids": [x for x in _ids(c.get("ids")) if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", x)][:16]}
        out[sid] = one
    return out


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
        "anim": raw.get("anim") if raw.get("anim") in ANIMS else "full",
        "compact": raw.get("compact") is True,
        # 0.30.0 personal appearance; every value is clamped, anything else falls back to the default
        "csize": raw.get("csize") if raw.get("csize") in CARD_SIZES else "m",
        "dens": raw.get("dens") if raw.get("dens") in DENSITIES else "auto",
        "radius": _int(raw.get("radius"), 4, 28, None),
        "shadow": _int(raw.get("shadow"), 0, 3, None),
        "fs": _int(raw.get("fs"), 85, 140, 100),
        "hc": raw.get("hc") is True,
        "big": raw.get("big") is True,
        "name": _text(raw.get("name"), 30),
        "layout": {"order": _ids(layout.get("order")), "hidden": _ids(layout.get("hidden")), "size": dict(list(sizes.items())[:MAX_LIST]), "names": dict(list(names.items())[:MAX_LIST])},
        "cams": _cams(raw.get("cams")),
        "sys": _systems(raw.get("sys")),
        "rooms": rooms[:MAX_ROOMS],
        "scenes": scenes[:MAX_SCENES],
    }
