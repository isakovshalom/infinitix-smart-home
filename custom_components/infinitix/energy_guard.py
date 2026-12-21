"""Energy guard (0.33.0): a light that has been on for a long time in an empty room.

Flow: the light has been on for ``after_min`` minutes and the room shows no presence -> every open INFINITIX screen gets a pop-up
("turn off / keep on for an hour") with a countdown; if nobody answers within ``grace_sec`` seconds the light is turned off.
Presence means a motion / occupancy / presence sensor of the same room that is on now or changed within ``after_min`` minutes.
A room without such a sensor has no presence information, so only the time the light has been on counts.
Only lights are ever switched off, and only lights that INFINITIX shows (not hidden, not on the exclude list).  The feature
is off until an administrator turns it on.  ``evaluate`` is a pure function so the rules can be tested without Home Assistant.
"""

from __future__ import annotations

import re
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
LIGHT_DOMAINS = ("light", "switch")


def is_light(eid: str, pref: dict[str, Any] | None) -> bool:
    """A light for the guard and the habits: any light entity, and a switch the owner set up with a light card (LANBON panels,
    relays and similar expose their lights as switches)."""
    dom = eid.split(".", 1)[0]
    return dom == "light" or (dom == "switch" and (pref or {}).get("card") == "light")


def default_settings() -> dict[str, Any]:
    return {"enabled": False, "after_min": 120, "grace_sec": 120, "keep_min": 60, "push": True, "learn": True, "exclude": []}


def _int(v: Any, lo: int, hi: int, default: int) -> int:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return default
    return max(lo, min(hi, int(v)))


def valid(raw: Any) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    d = default_settings()
    ex = raw.get("exclude")
    exclude = sorted({e for e in ex if isinstance(e, str) and e.startswith(("light.", "switch.")) and len(e) < 120})[:200] if isinstance(ex, list) else []
    return {
        "enabled": raw.get("enabled") is True,
        "after_min": _int(raw.get("after_min"), 10, 1440, d["after_min"]),
        "grace_sec": _int(raw.get("grace_sec"), 30, 600, d["grace_sec"]),
        "keep_min": _int(raw.get("keep_min"), 10, 720, d["keep_min"]),
        "push": raw.get("push", True) is not False,
        "learn": raw.get("learn", True) is not False,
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
    thresholds: dict[str, float] | None = None,
) -> dict[str, list[str]]:
    """Decide what to do.  ``lights``: eid -> {"on_since": ts or None, "room": id}.  ``presence_ts``: room -> time of the latest
    presence (now while a sensor is on).  Returns eids to ``warn`` (new pop-up), ``off`` (grace over), ``clear`` (no longer needed)."""
    base_after, grace = settings["after_min"] * 60, settings["grace_sec"]
    thresholds = thresholds or {}
    warn: list[str] = []
    off: list[str] = []
    clear: list[str] = []
    excluded = set(settings.get("exclude") or [])

    def empty_room(room: str, after: float) -> bool:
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
        after = thresholds.get(eid, base_after)  # learned per light when there is enough history
        if now - on_since >= after and empty_room(room, after):
            warn.append(eid)
    for eid in pending:
        if eid not in lights:
            clear.append(eid)
    _ = grace
    return {"warn": warn, "off": off, "clear": clear}


MIN_SESSIONS, KEEP_SESSIONS, MAX_LIGHTS = 10, 60, 200


@callback
def _light_only(data: dict[str, Any]) -> bool:
    return str(data.get("entity_id", "")).startswith(LIGHT_DOMAINS)


def percentile(values: list[float], p: float) -> float:
    s = sorted(values)
    if not s:
        return 0.0
    k = (len(s) - 1) * p
    lo, hi = int(k), min(int(k) + 1, len(s) - 1)
    return s[lo] + (s[hi] - s[lo]) * (k - lo)


def learned_minutes(sessions: list[list[float]]) -> int | None:
    """Warn time learned for one light: 1.5 x the 90th percentile of how long it was usually on, kept between 15 minutes and a day.
    None while there are fewer than MIN_SESSIONS finished sessions."""
    if len(sessions) < MIN_SESSIONS:
        return None
    return int(max(15, min(1440, percentile([s[1] for s in sessions], 0.9) * 1.5)))


def record_session(store: dict[str, list[list[float]]], eid: str, hour: int, minutes: float) -> bool:
    """Remember one finished session [hour of day it started, minutes on].  Very short (under a minute) or over-a-day sessions are
    not habits and are ignored.  Returns True when something was stored."""
    if not 1 <= minutes <= 1440 or (eid not in store and len(store) >= MAX_LIGHTS):
        return False
    rows = store.setdefault(eid, [])
    rows.append([int(hour) % 24, round(float(minutes), 1)])
    del rows[:-KEEP_SESSIONS]
    return True


def valid_learn(raw: Any) -> dict[str, list[list[float]]]:
    out: dict[str, list[list[float]]] = {}
    for eid, rows in (raw.items() if isinstance(raw, dict) else []):
        if len(out) >= MAX_LIGHTS or not isinstance(eid, str) or not eid.startswith(("light.", "switch.")) or not isinstance(rows, list):
            continue
        clean = [[int(r[0]) % 24, round(float(r[1]), 1)] for r in rows if isinstance(r, (list, tuple)) and len(r) == 2 and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in r) and 1 <= r[1] <= 1440]
        if clean:
            out[eid] = clean[-KEEP_SESSIONS:]
    return out


def default_tariff() -> dict[str, Any]:
    return {"price": None, "currency": "₪", "watts": {}, "sources": {"grid": [], "power": [], "cats": {}}}


def valid_tariff(raw: Any) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    price = raw.get("price")
    price = round(float(price), 4) if isinstance(price, (int, float)) and not isinstance(price, bool) and 0 < price <= 100 else None
    cur = raw.get("currency")
    cur = cur.strip()[:4] if isinstance(cur, str) and cur.strip() else "₪"
    w = raw.get("watts")
    watts = {e: int(v) for e, v in list(w.items())[:300] if isinstance(w, dict) and isinstance(e, str) and e.startswith(("light.", "switch.")) and isinstance(v, (int, float)) and not isinstance(v, bool) and 1 <= v <= 5000} if isinstance(w, dict) else {}
    return {"price": price, "currency": cur, "watts": watts, "sources": valid_sources(raw.get("sources"))}


CATEGORIES = ("ac", "light", "boiler", "kitchen", "outlets", "ev", "other")
_STAT_RE = re.compile(r"^[a-z0-9_]+[.:][a-z0-9_]+$")


def valid_sources(raw: Any) -> dict[str, Any]:
    """Which sensors the energy page reads (picked by the technician): grid energy statistics, live power sensors and a
    category for each consumer.  Anything malformed is dropped; the page falls back to Home Assistant's own Energy dashboard."""
    raw = raw if isinstance(raw, dict) else {}

    def ids(v: Any, limit: int) -> list[str]:
        out: list[str] = []
        for x in v if isinstance(v, list) else []:
            if isinstance(x, str) and _STAT_RE.match(x) and len(x) <= 120 and x not in out:
                out.append(x)
        return out[:limit]

    cats = raw.get("cats")
    cats = {k: v for k, v in list(cats.items())[:200] if isinstance(k, str) and _STAT_RE.match(k) and v in CATEGORIES} if isinstance(cats, dict) else {}
    return {"grid": ids(raw.get("grid"), 20), "power": ids(raw.get("power"), 40), "cats": cats}


class EnergyGuard:
    def __init__(self, hass: HomeAssistant, manager) -> None:
        self.hass = hass
        self._manager = manager
        self._unsub: CALLBACK_TYPE | None = None
        self.pending: dict[str, float] = {}  # eid -> deadline (epoch seconds)
        self.snooze: dict[str, float] = {}
        self._subs: set[Callable[[dict[str, Any]], None]] = set()
        self._unsub_action: CALLBACK_TYPE | None = None
        self._unsub_state: CALLBACK_TYPE | None = None
        self._no_learn: set[str] = set()  # lights the guard itself switched off: that session was forgotten, not a habit
        self._dirty = False
        self._saved_at = 0.0
        self._pushed: dict[str, list[str]] = {}  # eid -> notify services that got the question

    @property
    def settings(self) -> dict[str, Any]:
        return valid(self._manager.data.get("energy_guard"))

    @callback
    def async_start(self) -> None:
        self._unsub = async_track_time_interval(self.hass, self._tick, timedelta(seconds=20))
        self._unsub_action = self.hass.bus.async_listen("mobile_app_notification_action", self._on_action)
        self._unsub_state = self.hass.bus.async_listen("state_changed", self._on_state, event_filter=_light_only)

    @callback
    def async_stop(self) -> None:
        if self._unsub:
            self._unsub()
            self._unsub = None
        if self._unsub_action:
            self._unsub_action()
            self._unsub_action = None
        if self._unsub_state:
            self._unsub_state()
            self._unsub_state = None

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
            if is_light(eid, pref) and not pref.get("hidden"):
                lights[eid] = {"on_since": st.last_changed.timestamp() if st.state == "on" else None, "room": pref.get("room") or ""}
            elif dom == "binary_sensor" and st.attributes.get("device_class") in PRESENCE_CLASSES and pref.get("room") and not pref.get("hidden"):
                room = pref["room"]
                sensor_rooms.add(room)
                ts = now if st.state == "on" else (st.last_changed.timestamp() if st.state == "off" else 0.0)
                presence[room] = max(presence.get(room, 0.0), ts)
        return lights, sensor_rooms, presence

    def status(self) -> dict[str, Any]:
        """What the guard sees right now, for the settings page: how many lights it watches, how many are on and the longest one."""
        now = time.time()
        lights, sensor_rooms, _presence = self._inputs(now)
        on = {e: i["on_since"] for e, i in lights.items() if i["on_since"] is not None}
        longest = max(on.items(), key=lambda kv: now - kv[1], default=None)
        return {
            "watched": len(lights),
            "on": len(on),
            "longest": {"eid": longest[0], "minutes": int((now - longest[1]) / 60)} if longest else None,
            "sensor_rooms": len(sensor_rooms),
            "pending": len(self.pending),
            "learned": len([1 for r in (self._manager.data.get("energy_learn") or {}).values() if learned_minutes(r) is not None]),
        }

    @callback
    def _on_state(self, event: Event) -> None:
        """Learn from every finished session of a light: how long it stayed on."""
        old, new = event.data.get("old_state"), event.data.get("new_state")
        if not old or not new or old.state != "on" or new.state != "off":
            return
        eid = new.entity_id
        if not is_light(eid, (self._manager.data.get("entities") or {}).get(eid)):
            return
        if eid in self._no_learn:
            self._no_learn.discard(eid)
            return
        minutes = (new.last_changed - old.last_changed).total_seconds() / 60
        store = self._manager.data.setdefault("energy_learn", {})
        if record_session(store, eid, old.last_changed.astimezone().hour, minutes):
            self._dirty = True

    def thresholds(self) -> dict[str, float]:
        if not self.settings["learn"]:
            return {}
        out: dict[str, float] = {}
        for eid, rows in (self._manager.data.get("energy_learn") or {}).items():
            m = learned_minutes(rows)
            if m is not None:
                out[eid] = m * 60.0
        return out

    async def _tick(self, _now: Any = None) -> None:
        if self._dirty and time.time() - self._saved_at > 300:
            self._dirty, self._saved_at = False, time.time()
            await self._manager.async_save()
        settings = self.settings
        if not settings["enabled"]:
            if self.pending:
                self.pending.clear()
                self._broadcast()
            return
        now = time.time()
        lights, sensor_rooms, presence = self._inputs(now)
        res = evaluate(now, lights, sensor_rooms, presence, settings, self.snooze, self.pending, self.thresholds())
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
            self._no_learn.add(eid)
            await self._turn_off(eid, "auto")
            await self._clear_push(eid)
        self.snooze = {k: v for k, v in self.snooze.items() if v > now}
        if changed:
            self._broadcast()

    async def _turn_off(self, eid: str, how: str, user: Any = None) -> None:
        try:
            await self.hass.services.async_call(eid.split(".", 1)[0], "turn_off", {"entity_id": eid}, blocking=False)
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
        result = await async_send(self.hass, services, payload, "energy")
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
