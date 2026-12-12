"""Energy guard (0.33.0): a light that has been on for a long time in an empty room.

Flow: the light has been on for ``after_min`` minutes and the room shows no presence -> every open INFINITIX screen gets a pop-up
("turn off / keep on for an hour") with a countdown; if nobody answers within ``grace_sec`` seconds the light is turned off.
Presence means a motion / occupancy / presence sensor of the same room that is on now or changed within ``after_min`` minutes.
A room without such a sensor has no presence information, so only the time the light has been on counts.
Only lights are ever switched off, and only lights that INFINITIX shows (not hidden, not on the exclude list).  The feature
is off until an administrator turns it on.  ``evaluate`` is a pure function so the rules can be tested without Home Assistant.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from datetime import timedelta
from typing import Any

from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_interval

from .user_notify import async_send, recipients

_LOGGER = logging.getLogger(__name__)
PRESENCE_CLASSES = ("motion", "occupancy", "presence")


def default_settings() -> dict[str, Any]:
    return {"enabled": False, "after_min": 120, "grace_sec": 120, "keep_min": 60, "push": True, "exclude": []}


def _int(v: Any, lo: int, hi: int, default: int) -> int:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return default
    return max(lo, min(hi, int(v)))


def valid(raw: Any) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    d = default_settings()
    ex = raw.get("exclude")
    exclude = sorted({e for e in ex if isinstance(e, str) and e.startswith("light.") and len(e) < 120})[:200] if isinstance(ex, list) else []
    return {
        "enabled": raw.get("enabled") is True,
        "after_min": _int(raw.get("after_min"), 10, 1440, d["after_min"]),
        "grace_sec": _int(raw.get("grace_sec"), 30, 600, d["grace_sec"]),
        "keep_min": _int(raw.get("keep_min"), 10, 720, d["keep_min"]),
        "push": raw.get("push", True) is not False,
        "exclude": exclude,
    }


def evaluate(
    now: float,
    lights: dict[str, dict[str, Any]],
    sensor_rooms: set[str],
    presence_ts: dict[str, float],
    settings: dict[str, Any],
    snooze: dict[str, float],
    pending: dict[str, float],
) -> dict[str, list[str]]:
    """Decide what to do.  ``lights``: eid -> {"on_since": ts or None, "room": id}.  ``presence_ts``: room -> time of the latest
    presence (now while a sensor is on).  Returns eids to ``warn`` (new pop-up), ``off`` (grace over), ``clear`` (no longer needed)."""
    after, grace = settings["after_min"] * 60, settings["grace_sec"]
    warn: list[str] = []
    off: list[str] = []
    clear: list[str] = []
    excluded = set(settings.get("exclude") or [])

    def empty_room(room: str) -> bool:
        if room not in sensor_rooms:
            return True  # no presence information: time alone decides
        return now - presence_ts.get(room, 0.0) >= after

    for eid, info in lights.items():
        on_since, room = info.get("on_since"), info.get("room") or ""
        if eid in pending:
            if on_since is None or eid in excluded:
                clear.append(eid)  # switched off by someone, or excluded meanwhile
            elif room in sensor_rooms and now - presence_ts.get(room, 0.0) < 60:
                clear.append(eid)  # somebody came back
            elif now >= pending[eid]:
                off.append(eid)
            continue
        if on_since is None or eid in excluded or snooze.get(eid, 0.0) > now:
            continue
        if now - on_since >= after and empty_room(room):
            warn.append(eid)
    for eid in pending:
        if eid not in lights:
            clear.append(eid)
    _ = grace
    return {"warn": warn, "off": off, "clear": clear}


class EnergyGuard:
    def __init__(self, hass: HomeAssistant, manager) -> None:
        self.hass = hass
        self._manager = manager
        self._unsub: CALLBACK_TYPE | None = None
        self.pending: dict[str, float] = {}  # eid -> deadline (epoch seconds)
        self.snooze: dict[str, float] = {}
        self._subs: set[Callable[[dict[str, Any]], None]] = set()
        self._unsub_action: CALLBACK_TYPE | None = None
        self._pushed: dict[str, list[str]] = {}  # eid -> notify services that got the question

    @property
    def settings(self) -> dict[str, Any]:
        return valid(self._manager.data.get("energy_guard"))

    @callback
    def async_start(self) -> None:
        self._unsub = async_track_time_interval(self.hass, self._tick, timedelta(seconds=20))
        self._unsub_action = self.hass.bus.async_listen("mobile_app_notification_action", self._on_action)

    @callback
    def async_stop(self) -> None:
        if self._unsub:
            self._unsub()
            self._unsub = None
        if self._unsub_action:
            self._unsub_action()
            self._unsub_action = None

    @callback
    def subscribe(self, cb: Callable[[dict[str, Any]], None]) -> CALLBACK_TYPE:
        self._subs.add(cb)
        cb(self.snapshot())

        @callback
        def _unsub() -> None:
            self._subs.discard(cb)

        return _unsub

    def snapshot(self) -> dict[str, Any]:
        now = time.time()
        cfg = self._manager.data
        rooms = {r.get("id"): r.get("name") or r.get("id") for r in cfg.get("rooms", [])}
        items = []
        for eid, deadline in self.pending.items():
            st = self.hass.states.get(eid)
            pref = (cfg.get("entities") or {}).get(eid) or {}
            items.append({
                "eid": eid,
                "name": pref.get("name") or (st.attributes.get("friendly_name") if st else eid) or eid,
                "room": rooms.get(pref.get("room"), ""),
                "left": max(0, int(deadline - now)),
            })
        return {"pending": items}

    def _broadcast(self) -> None:
        snap = self.snapshot()
        for cb in list(self._subs):
            cb(snap)

    def _inputs(self, now: float):
        cfg = self._manager.data
        prefs = cfg.get("entities") or {}
        lights: dict[str, dict[str, Any]] = {}
        sensor_rooms: set[str] = set()
        presence: dict[str, float] = {}
        for st in self.hass.states.async_all():
            eid = st.entity_id
            dom = eid.split(".", 1)[0]
            pref = prefs.get(eid) or {}
            if dom == "light" and not pref.get("hidden"):
                lights[eid] = {"on_since": st.last_changed.timestamp() if st.state == "on" else None, "room": pref.get("room") or ""}
            elif dom == "binary_sensor" and st.attributes.get("device_class") in PRESENCE_CLASSES and pref.get("room") and not pref.get("hidden"):
                room = pref["room"]
                sensor_rooms.add(room)
                ts = now if st.state == "on" else (st.last_changed.timestamp() if st.state == "off" else 0.0)
                presence[room] = max(presence.get(room, 0.0), ts)
        return lights, sensor_rooms, presence

    async def _tick(self, _now: Any = None) -> None:
        settings = self.settings
        if not settings["enabled"]:
            if self.pending:
                self.pending.clear()
                self._broadcast()
            return
        now = time.time()
        lights, sensor_rooms, presence = self._inputs(now)
        res = evaluate(now, lights, sensor_rooms, presence, settings, self.snooze, self.pending)
        changed = False
        for eid in res["clear"]:
            changed |= self.pending.pop(eid, None) is not None
            await self._clear_push(eid)
        for eid in res["warn"]:
            self.pending[eid] = now + settings["grace_sec"]
            changed = True
            if settings["push"]:
                await self._push(eid, settings)
        for eid in res["off"]:
            self.pending.pop(eid, None)
            changed = True
            await self._turn_off(eid, "auto")
            await self._clear_push(eid)
        self.snooze = {k: v for k, v in self.snooze.items() if v > now}
        if changed:
            self._broadcast()

    async def _turn_off(self, eid: str, how: str, user: Any = None) -> None:
        try:
            await self.hass.services.async_call("light", "turn_off", {"entity_id": eid}, blocking=False)
        except Exception:  # noqa: BLE001 - a failing light must not stop the guard
            _LOGGER.warning("energy guard could not turn off %s", eid, exc_info=True)
            return
        log = self.hass.data.get("infinitix", {}).get("audit")
        if log is not None:
            log.record("energy", "light_off_" + how, user_id=getattr(user, "id", None), user_name=getattr(user, "name", None), detail=eid)

    async def async_respond(self, eid: str, action: str, user: Any) -> bool:
        if eid not in self.pending:
            return False
        self.pending.pop(eid, None)
        if action == "off":
            await self._turn_off(eid, "user", user)
        else:
            self.snooze[eid] = time.time() + self.settings["keep_min"] * 60
        await self._clear_push(eid)
        self._broadcast()
        return True

    # ---- phone push (companion app notification with two action buttons; not verified on a real phone)
    async def _push(self, eid: str, settings: dict[str, Any]) -> None:
        services = recipients(self.hass, self._manager.data, "energy")
        if not services:
            return
        item = next((i for i in self.snapshot()["pending"] if i["eid"] == eid), None)
        name = item["name"] if item else eid
        room = f" ({item['room']})" if item and item["room"] else ""
        payload = {
            "title": "INFINITIX",
            "message": f"{name}{room}: light on for a long time, turning it off in {settings['grace_sec']} s",
            "data": {
                "tag": f"ix_guard_{eid}",
                "actions": [
                    {"action": f"IX_GUARD_OFF|{eid}", "title": "Turn off"},
                    {"action": f"IX_GUARD_KEEP|{eid}", "title": "Keep on"},
                ],
            },
        }
        result = await async_send(self.hass, services, payload)
        self._pushed[eid] = [s for s, r in result.items() if r == "ok"]

    async def _clear_push(self, eid: str) -> None:
        services = self._pushed.pop(eid, [])
        if services:
            await async_send(self.hass, services, {"message": "clear_notification", "data": {"tag": f"ix_guard_{eid}"}})

    async def _on_action(self, event: Event) -> None:
        action = str(event.data.get("action") or "")
        if not action.startswith(("IX_GUARD_OFF|", "IX_GUARD_KEEP|")):
            return
        kind, _, eid = action.partition("|")
        await self.async_respond(eid, "off" if kind == "IX_GUARD_OFF" else "keep", None)
