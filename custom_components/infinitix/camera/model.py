"""What INFINITIX makes of Frigate's answers.  Pure functions: no network, no Home Assistant."""

from __future__ import annotations

import re
from typing import Any

NAME = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
OLDEST = (0, 18, 4)  # older ones have known holes in their sign-in
WINDOW = 1800  # seconds of a recording in one go
DAY = 25 * 3600  # the longest day there is
MOTION_STEP = 120  # seconds per bar of movement in the timeline
LAYOUTS = (1, 4, 8, 16)
OBJECTS = ("person", "car", "dog", "cat", "truck", "motorcycle", "bicycle", "bus", "bird", "package")


def version_tuple(text: str) -> tuple[int, ...]:
    m = re.match(r"(\d+)\.(\d+)\.(\d+)", text or "")
    return tuple(int(x) for x in m.groups()) if m else ()


def cameras(config: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """{id: {name, main, sub, objects, zones, audio}} of the cameras that are switched on in the configuration.  main and sub are names of
    go2rtc streams; "" when there is none, and then only still pictures can be shown."""
    known = set(((config.get("go2rtc") or {}).get("streams") or {}))
    out = {}
    for cid, c in (config.get("cameras") or {}).items():
        if not NAME.match(cid) or not isinstance(c, dict) or c.get("enabled") is False:
            continue
        named = [(str(k), str(v)) for k, v in ((c.get("live") or {}).get("streams") or {}).items() if v in known]
        subs = [v for k, v in named if re.search(r"sub|low|משני", f"{k} {v}", re.IGNORECASE)]
        mains = [v for _k, v in named if v not in subs]
        main = (mains or [v for _k, v in named] or [""])[0]
        out[cid] = {
            "name": str(c.get("friendly_name") or cid.replace("_", " "))[:60],
            "main": main,
            "sub": (subs or mains[1:2] or [main])[0],
            "objects": [str(x) for x in (c.get("objects") or {}).get("track") or []][:60],
            "zones": {str(z): str((v or {}).get("friendly_name") or z).replace("_", " ")[:60] for z, v in (c.get("zones") or {}).items()},
            "record": bool((c.get("record") or {}).get("enabled")),
        }
    return out


def label_of(raw: Any) -> tuple[str, float | None]:
    """A sub label comes as a name, or as [name, score]."""
    if isinstance(raw, (list, tuple)) and raw:
        return str(raw[0] or ""), float(raw[1]) if len(raw) > 1 and isinstance(raw[1], (int, float)) else None
    return (str(raw), None) if raw else ("", None)


def _percent(v: Any) -> int | None:
    return round(v * 100) if isinstance(v, (int, float)) and not isinstance(v, bool) and 0 < v <= 1 else None  # 0 and nothing: not known


def event(e: dict[str, Any]) -> dict[str, Any] | None:
    """One event of /api/events for the browser."""
    eid, start = str(e.get("id") or ""), e.get("start_time")
    if not re.match(r"^[\w.-]{1,80}$", eid) or not isinstance(start, (int, float)):
        return None
    data = e.get("data") or {}
    name, score = label_of(e.get("sub_label"))
    return {
        "id": eid,
        "camera": str(e.get("camera") or ""),
        "label": str(e.get("label") or ""),
        "name": name[:60],
        "match": _percent(score if score is not None else data.get("sub_label_score")) if name else None,
        "score": _percent(data.get("top_score") or data.get("score")),
        "start": float(start),
        "end": float(e["end_time"]) if isinstance(e.get("end_time"), (int, float)) else None,
        "zones": [str(z) for z in e.get("zones") or []][:10],
        "clip": bool(e.get("has_clip")),
        "kept": bool(e.get("retain_indefinitely")),
    }


class Lights:
    """What every camera sees right now: this is the light around its picture.

    person before object before motion.  Something that stands still, like a parked car, gives no light."""

    def __init__(self) -> None:
        self.motion: set[str] = set()
        self.seen: dict[str, dict[str, tuple[str, str]]] = {}  # camera -> event -> (label, name)
        self.away: dict[str, float] = {}  # camera -> since when its picture is gone

    def take(self, topic: str, payload: Any, now: float) -> bool:
        """One message of Frigate's own feed.  True: something changed."""
        if topic == "events" and isinstance(payload, dict):
            after = payload.get("after") or {}
            cam, eid = str(after.get("camera") or ""), str(after.get("id") or "")
            here = self.seen.setdefault(cam, {})
            before = here.get(eid)
            if payload.get("type") == "end" or after.get("end_time") or after.get("stationary") or after.get("false_positive"):
                here.pop(eid, None)
            elif eid:
                here[eid] = (str(after.get("label") or ""), label_of(after.get("sub_label"))[0][:60])
            return here.get(eid) != before
        cam, _, what = topic.partition("/")
        if what == "motion":
            had = cam in self.motion
            (self.motion.add if payload == "ON" else self.motion.discard)(cam)
            return had != (cam in self.motion)
        if what == "status/detect":
            had = cam in self.away
            if payload == "offline":
                self.away.setdefault(cam, now)
            elif payload == "online":
                self.away.pop(cam, None)
            return had != (cam in self.away)
        return False

    def of(self, cam: str) -> dict[str, Any] | None:
        here = list(self.seen.get(cam, {}).values())
        people = [n for label, n in here if label in ("person", "face")]
        if people:
            return {"kind": "person", "label": "person", "name": next((n for n in people if n), "")}
        if here:
            return {"kind": "object", "label": here[-1][0], "name": here[-1][1]}
        return {"kind": "motion", "label": "", "name": ""} if cam in self.motion else None


def detection(config: dict[str, Any], camera: str | None = None) -> dict[str, Any]:
    """The detection settings as the technician sees them."""
    f = config.get("face_recognition") or {}
    o = ((config.get("cameras") or {}).get(camera) or {}).get("objects") if camera else config.get("objects")
    o = o or {}
    track, filters = o.get("track") or [], o.get("filters") or {}
    labels = list(dict.fromkeys([*OBJECTS, *track]))
    return {
        "face": {
            "enabled": bool(f.get("enabled")), "match": round(float(f.get("recognition_threshold") or 0.9) * 100), "unknown": round(float(f.get("unknown_score") or 0.8) * 100),
            "hits": int(f.get("min_faces") or 1), "area": int(f.get("min_area") or 750), "model": "large" if f.get("model_size") == "large" else "small",
        },
        "objects": {x: {"on": x in track, "score": round(float((filters.get(x) or {}).get("threshold") or 0.7) * 100)} for x in labels},
    }


def _whole(raw: Any, lo: int, hi: int, what: str) -> int:
    if isinstance(raw, bool) or not isinstance(raw, (int, float)) or not lo <= raw <= hi:
        raise ValueError(f"{what} must be {lo}-{hi}")
    return int(raw)


def face_update(raw: dict[str, Any]) -> dict[str, Any]:
    """Validated settings of the technician -> the part of Frigate's configuration they change."""
    match, unknown = _whole(raw.get("match"), 75, 99, "match"), _whole(raw.get("unknown"), 50, 98, "unknown")
    return {
        "enabled": bool(raw.get("enabled")), "recognition_threshold": match / 100,
        "unknown_score": min(unknown, match - 1) / 100,  # Frigate calls everything up to this score unknown: it has to stay below
        "min_faces": _whole(raw.get("hits"), 1, 6, "hits"), "min_area": _whole(raw.get("area"), 200, 20000, "area"),
        "model_size": "large" if raw.get("model") == "large" else "small",
    }


def objects_update(raw: dict[str, Any], config: dict[str, Any], camera: str | None) -> dict[str, Any]:
    now = detection(config, camera)["objects"]
    if not isinstance(raw, dict) or any(k not in now or not isinstance(v, dict) for k, v in raw.items()):
        raise ValueError("unknown object")
    o = ((config.get("cameras") or {}).get(camera) or {}).get("objects") if camera else config.get("objects")
    filters = (o or {}).get("filters") or {}
    track, out = [], {}
    for label, old in now.items():
        want = {**old, **raw.get(label, {})}
        if want["on"]:
            track.append(label)
        score = _whole(want["score"], 40, 95, label)
        if want["on"] and score != old["score"]:
            out[label] = {"threshold": score / 100}
            if score / 100 < float((filters.get(label) or {}).get("min_score") or 0.5):  # a single picture may not ask for more than the average
                out[label]["min_score"] = score / 100
    if not track:
        raise ValueError("at least one object is needed")
    return {"track": track, **({"filters": out} if out else {})}


# -- recordings
def gaps(rows: Any, start: float, end: float) -> list[list[float]]:
    """When nothing was recorded, inside the asked time."""
    out = []
    for r in rows if isinstance(rows, list) else []:
        a, b = max(float(r["start_time"]), start), min(float(r["end_time"]), end)
        if b > a:
            out.append([a, b])
    return out


def movement(rows: Any) -> list[list[float]]:
    """[time, 1-100] of the moments in which something moved.  Frigate measures it against the liveliest moment of the same hour."""
    return [[float(r["start_time"]), round(float(r["motion"]))] for r in (rows if isinstance(rows, list) else []) if isinstance(r.get("motion"), (int, float)) and r["motion"] >= 5]


def pieces(rows: Any, start: float, end: float) -> list[list[float]]:
    """What a player really gets between two times: [from, to, seconds of video].  A recording with holes is shorter than the clock, so the
    screen needs this to know what time it is showing."""
    out: list[list[float]] = []
    for r in sorted(rows if isinstance(rows, list) else [], key=lambda r: r["start_time"]):
        a, b = max(float(r["start_time"]), start), min(float(r["end_time"]), end)
        if b - a < 0.1:
            continue
        if out and a - out[-1][1] < 1:
            out[-1][1], out[-1][2] = b, out[-1][2] + b - a
        else:
            out.append([a, b, b - a])
    return [[round(x, 3) for x in p] for p in out]


def _days(part: Any) -> float:
    return float((part or {}).get("days") or 0)


def recording(config: dict[str, Any], cams: list[str]) -> dict[str, Any]:
    """How cameras record, in days per kind.  `mixed`: they do not all record alike; the first one is shown."""
    every = []
    for cam in cams:
        r = (config["cameras"][cam]).get("record") or {}
        alerts, other = r.get("alerts") or {}, r.get("detections") or {}
        on = bool(r.get("enabled"))
        every.append({
            "always": _days(r.get("continuous")) if on else 0, "motion": _days(r.get("motion")) if on else 0,
            "object": max(_days(alerts.get("retain")), _days(other.get("retain"))) if on else 0,
            "before": max(int(alerts.get("pre_capture", 5)), int(other.get("pre_capture", 5))), "after": max(int(alerts.get("post_capture", 5)), int(other.get("post_capture", 5))),
        })
    return {**(every[0] if every else {}), "mixed": any(x != every[0] for x in every)}


def recording_update(raw: dict[str, Any]) -> dict[str, Any]:
    days = {k: _whole(raw.get(k), 0, 365, k) for k in ("always", "motion", "object")}
    if not any(days.values()):
        return {"enabled": False}
    event = {"pre_capture": _whole(raw.get("before"), 0, 60, "before"), "post_capture": _whole(raw.get("after"), 0, 60, "after"), "retain": {"days": days["object"]}}
    return {"enabled": True, "continuous": {"days": days["always"]}, "motion": {"days": days["motion"]}, "alerts": event, "detections": event}


def runs(rows: Any, kept: list[tuple[float, float]], start: float, end: float) -> list[tuple[float, float, float]]:
    """What may go of the recordings that begin between two moments, as (from, to, megabytes).

    Frigate deletes every recording that a range touches, and recordings overlap by a few hundredths of a second (their start is a whole
    second, their length is not).  So a range ends before the next recording that stays begins, and starts after the one before it ended.
    """
    out: list[tuple[float, float, float]] = []
    low, run = 0.0, None
    for r in sorted(rows if isinstance(rows, list) else [], key=lambda r: r["start_time"]):
        a, b, mb = float(r["start_time"]), float(r["end_time"]), float(r.get("segment_size") or 0)
        if start <= a < end and not any(a < y and b > x for x, y in kept):
            run = [run[0], max(run[1], b), run[2] + mb] if run else [max(a, low), b, mb]
            continue
        if run:
            out.append((run[0], min(run[1], a), run[2]))
            run = None
        low = max(low, b)
    if run:
        out.append(tuple(run))
    return [(round(a + 0.01, 3), round(b - 0.01, 3), mb) for a, b, mb in out if b - a > 0.05]


_CLIP = re.compile(r"^/clips/previews/([A-Za-z0-9_-]+)/[\d.]+-[\d.]+\.mp4$")
_FRAME = re.compile(r"^preview_([A-Za-z0-9_-]+)-(\d+(?:\.\d+)?)\.webp$")


def previews(rows: Any, cam: str) -> list[tuple[float, float, str]]:
    """The small videos of whole hours that Frigate keeps: (from, to, path)."""
    found = []
    for r in rows if isinstance(rows, list) else []:
        m = _CLIP.match(str(r.get("src") or ""))
        if m and m[1] == cam and float(r["end"]) > float(r["start"]):
            found.append((float(r["start"]), float(r["end"]), m[0]))
    return sorted(found)


def frames(names: Any, cam: str) -> list[tuple[float, str]]:
    """The small pictures of the hour for which there is no video yet, one every two seconds at most."""
    out: list[tuple[float, str]] = []
    for n in names if isinstance(names, list) else []:
        m = _FRAME.match(str(n))
        if m and m[1] == cam and (not out or float(m[2]) - out[-1][0] >= 2):
            out.append((float(m[2]), m[0]))
    return out
