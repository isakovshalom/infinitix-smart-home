"""Scenarios that start from what a camera recognised: a person the cameras know, somebody unknown, a car or a pet.  Never movement alone.

There is one engine for scenarios (scenarios.py).  This only decides when it runs one: days, Shabbat, the extra condition and what a
scenario may not open are checked there, like for every other scenario.  In the stored scenario the choice lies beside the trigger, which
stays "manual": an older version of INFINITIX then shows a scenario with a button instead of refusing the whole list.
"""

from __future__ import annotations

from collections import deque
from collections.abc import Callable
import logging
import re
import time
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.sun import is_up
from homeassistant.util import dt as dt_util

from ..const import DOMAIN
from .alerts import FACE_TIME, KIND_OF
from .client import FrigateError
from .model import DAY, NAME

_LOGGER = logging.getLogger(__name__)

WHAT = ("known", "unknown", "person", "car", "pet")
PAUSES = (0, 1, 5, 15, 30, 60, 180)  # minutes before the same scenario runs again
BACK = (0, 1, 2, 5, 10, 15, 30, 60)  # minutes until what it switched on is switched off again; 0: it stays
LIT = ("light", "switch", "fan", "input_boolean")
HIDES = ("scene", "script")  # nobody can see from outside what is in these: a lock, the alarm, a gate
_HHMM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def valid(raw: Any) -> dict[str, Any] | None:
    """The choice of a scenario; raises ValueError."""
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise ValueError("camera must be an object")
    new = {"what": "unknown", "people": None, "cameras": None, "match": 90, "when": "any", "from": "22:00", "to": "06:00", "pause": 5, "back": 0, **raw}

    def names(v: Any, ok: Callable[[str], bool]) -> list[str] | None:
        if v is None:
            return None  # all of them; an empty list is nobody
        if not isinstance(v, list) or len(v) > 200 or not all(isinstance(x, str) and ok(x) for x in v):
            raise ValueError("camera: a list of names is wrong")
        return sorted(set(v))

    whole = lambda v, allowed: isinstance(v, int) and not isinstance(v, bool) and v in allowed  # noqa: E731
    if (
        set(new) != {"what", "people", "cameras", "match", "when", "from", "to", "pause", "back"} or new["what"] not in WHAT or new["when"] not in ("any", "dark", "hours")
        or not whole(new["match"], range(50, 100)) or not whole(new["pause"], PAUSES) or not whole(new["back"], BACK)
        or any(not isinstance(new[k], str) or not _HHMM.match(new[k]) for k in ("from", "to"))
    ):
        raise ValueError("camera: a value is wrong")
    return {**new, "people": names(new["people"], lambda x: 0 < len(x) <= 60) if new["what"] == "known" else None, "cameras": names(new["cameras"], lambda x: bool(re.match(NAME, x)))}


def safe(actions: list[dict[str, Any]]) -> bool:
    return not any(str(a.get("entity_id") or "").partition(".")[0] in HIDES for a in actions)


def fits(spec: dict[str, Any], camera: str, what: str, name: str, match: float | None, strange: bool, areas: list[str] | None = None, entered: Any = ()) -> bool:
    """Is this what the scenario waits for?  `strange`: a person who had time to be recognised and was not.
    `areas`: of the picture of this camera; an area that is gone is never entered, so nothing runs by mistake."""
    if spec["cameras"] is not None and camera not in spec["cameras"]:
        return False
    if areas and not any(z in entered for z in areas):
        return False
    want = spec["what"]
    if want in ("car", "pet"):
        return what == want
    if what != "person":
        return False
    if want == "person":
        return True
    if want == "unknown":
        return strange and not name
    return bool(name) and match is not None and round(match * 100) >= spec["match"] and (spec["people"] is None or name in spec["people"])


def hour_fits(spec: dict[str, Any], hhmm: str, dark: bool) -> bool:
    if spec["when"] == "any":
        return True
    if spec["when"] == "dark":
        return dark
    a, b = spec["from"], spec["to"]
    return a <= hhmm < b if a <= b else hhmm >= a or hhmm < b


class Scenes:
    def __init__(self, hass: HomeAssistant, hub: Any) -> None:
        self.hass, self._hub = hass, hub
        self._done: deque[tuple[str, str]] = deque(maxlen=1000)  # (scenario, event): once for every visit
        self._last: dict[str, float] = {}  # scenario -> when it ran
        self._lit: dict[str, dict[str, Any]] = {}  # scenario -> what it switched on and when that goes off

    def _all(self) -> list[dict[str, Any]]:
        runner = self.hass.data.get(DOMAIN, {}).get("runner")
        return [s for s in (runner.all() if runner else []) if s.get("camera") and s.get("enabled")]

    @callback
    def look(self, e: dict[str, Any] | None) -> None:
        """Something the cameras see, as camera/alerts.py knows it, after every change and every two seconds."""
        if e is None or e["old"] or not e["moved"] or not e["real"] or e["camera"] not in self._hub.cams:
            return
        now = time.monotonic()
        # without the recognition of faces everybody would be "unknown", also the people who live here
        strange = self._hub.faces and (e.get("ended", False) or now - e["since"] >= FACE_TIME)
        for s in self._all():
            spec, key = s["camera"], (s["id"], e["id"])
            if key in self._done or not fits(spec, e["camera"], e["what"], e["name"], e.get("match"), strange, (s.get("camera_zones") or {}).get(e["camera"]), e["zones"]):
                continue
            local = dt_util.now()
            if not hour_fits(spec, local.strftime("%H:%M"), spec["when"] == "dark" and not is_up(self.hass)):
                continue
            self._done.append(key)
            if s["id"] in self._lit:  # still on from before: it stays on for this one too
                self._lit[s["id"]]["events"].add(e["id"])
                self._later(s["id"], max(1, spec["back"]) * 60)
            if now - self._last.get(s["id"], -1e9) < spec["pause"] * 60:
                continue
            self._last[s["id"]] = now
            self.hass.async_create_task(self._run(s, e["id"], self._hub.cams[e["camera"]]["name"]))

    async def _run(self, s: dict[str, Any], event: str, where: str) -> None:
        sid, back = s["id"], s["camera"]["back"]
        off = [a["entity_id"] for a in s["actions"] if back and a.get("op") == "on" and str(a.get("entity_id")).partition(".")[0] in LIT and (st := self.hass.states.get(a["entity_id"])) and st.state == "off"]
        try:
            entry = await self.hass.data[DOMAIN]["runner"].async_run(sid, reason="camera", extra={"reason": f"camera: {where}"[:40]})
        except Exception:  # noqa: BLE001 - the cameras go on
            _LOGGER.exception("A scenario of a camera failed")
            return
        if not entry.get("ran"):  # a day, Shabbat or the condition: the next visit may try at once
            self._last.pop(sid, None)
            return
        if off:
            mine = self._lit.setdefault(sid, {"ids": set(), "events": set(), "cancel": None})
            mine["ids"].update(off)
            mine["events"].add(event)
            self._later(sid, back * 60)

    @callback
    def _later(self, sid: str, seconds: float) -> None:
        mine = self._lit[sid]
        if mine["cancel"]:
            mine["cancel"]()

        async def over(_now: Any) -> None:
            if any(e in self._hub.alerts.watch.open for e in mine["events"]) and self._hub.online:  # somebody is still there
                mine["cancel"] = None
                self._later(sid, 60)
                return
            self._lit.pop(sid, None)
            for eid in sorted(mine["ids"]):
                if (st := self.hass.states.get(eid)) and st.state == "on":
                    try:
                        await self.hass.services.async_call("homeassistant", "turn_off", {"entity_id": eid}, blocking=True)
                    except Exception as err:  # noqa: BLE001 - the others still go off
                        _LOGGER.warning("%s could not be switched off after a camera scenario: %s", eid, err)

        mine["cancel"] = async_call_later(self.hass, seconds, over)

    @callback
    def tick(self) -> None:
        for e in list(self._hub.alerts.watch.open.values()):
            self.look(e)

    # -- for the builder
    async def info(self, user: Any, spec: dict[str, Any] | None, areas: dict[str, list[str]] | None = None) -> dict[str, Any]:
        """What can be chosen; with a choice also when it would have run in the last day.  Nothing is switched."""
        hub = self._hub
        out: dict[str, Any] = {"cameras": [{"id": c, "name": v["name"], "zones": v["zones"]} for c, v in hub.cams.items()], "people": hub.library.names, "faces": hub.faces, "need": hub.need_match}
        if spec is None:
            return out
        if hub.client is None:
            raise FrigateError("network")
        now = time.time()
        got = await hub.events(user, {"after": now - DAY, "limit": 500})
        hits, last = [], 0.0
        for e in reversed(got["events"]):  # the oldest first
            what = KIND_OF.get(e["label"])
            if what is None or not fits(spec, e["camera"], what, e["name"], e["match"] / 100 if e["match"] else None, hub.faces, (areas or {}).get(e["camera"]), e["zones"]):
                continue
            at = dt_util.utc_from_timestamp(e["start"])
            if not hour_fits(spec, dt_util.as_local(at).strftime("%H:%M"), spec["when"] == "dark" and not is_up(self.hass, at)) or e["start"] - last < spec["pause"] * 60:
                continue
            last = e["start"]
            hits.append({"id": e["id"], "camera": e["camera"], "label": e["label"], "name": e["name"], "match": e["match"], "start": e["start"]})
        return {**out, "hits": hits[::-1][:30], "count": len(hits), "more": got["more"]}

    async def person(self, name: str, to: str | None) -> None:
        """Somebody got another name or was deleted.  A list that becomes empty stays a list: nobody, not everybody."""
        def change(rows: list[dict[str, Any]]) -> bool:
            hit = False
            for s in rows:
                chosen = (s.get("camera") or {}).get("people")
                if chosen and name in chosen:
                    s["camera"]["people"] = sorted({to if x == name else x for x in chosen} - {None})
                    hit = True
            return hit

        runner = self.hass.data.get(DOMAIN, {}).get("runner")
        if runner is None:
            return
        await runner.async_change(change)
