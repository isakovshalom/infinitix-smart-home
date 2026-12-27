"""Bridge between Home Assistant and INFINITIX wall panels, over the home's MQTT broker.

Publishes (retained) what a panel needs from the customer's own system:
* ``infinitix/site``    home location, time zone, today's weather, candle lighting and havdalah
* ``infinitix/covers``  the shutters a panel may show

plus ``infinitix/time`` once a minute (not retained), a clock for panels that cannot reach a time server,

and accepts one command, ``infinitix/panel/<id>/cover``: open / close / stop of a shutter from that list.
The bridge is off until the technician turns it on (technician settings). Turning it off empties the list on the panels, deletes the
stored home details from the broker and stops the clock and the commands. Without MQTT nothing happens. No password or token is ever
published. Gates, garage doors and doors are never listed and never moved; a cover without a device class may be one, so it is listed
only when the technician chose it.
"""

from __future__ import annotations

import asyncio
import json
import logging
from datetime import timedelta
from typing import Any, Callable

from homeassistant.const import EVENT_STATE_CHANGED, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Event, HomeAssistant, State, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import TemperatureConverter

_LOGGER = logging.getLogger(__name__)

TOPIC_SITE = "infinitix/site"
TOPIC_COVERS = "infinitix/covers"
TOPIC_TIME = "infinitix/time"
TOPIC_COMMAND = "infinitix/panel/+/cover"
REFRESH = timedelta(minutes=10)
RESEND = timedelta(hours=1)
RETRY = 60  # seconds, when the broker is away
MAX_COVERS = 24
MAX_CHOSEN = 200
STORE_KEY = "infinitix.wall_panel"
BLOCKED = frozenset({"gate", "garage", "door"})  # never on a panel, even when chosen
LISTED = frozenset({"awning", "blind", "curtain", "damper", "shade", "shutter", "window"})  # anything else has to be chosen
ACTIONS = {"open": "open_cover", "close": "close_cover", "stop": "stop_cover"}
_BAD = (STATE_UNAVAILABLE, STATE_UNKNOWN)


def valid(raw: Any) -> dict[str, Any]:
    """``clean``: nothing of ours is left on the broker. A home that ran 0.62.0 starts unclean, so its stored messages are removed."""
    raw = raw if isinstance(raw, dict) else {}
    covers = raw.get("covers")
    chosen = {e for e in covers if isinstance(e, str) and e.startswith("cover.") and len(e) <= 255} if isinstance(covers, list) else set()
    return {"enabled": raw.get("enabled") is True, "covers": sorted(chosen)[:MAX_CHOSEN], "clean": raw.get("clean") is True}


class WallPanelBridge:
    def __init__(self, hass: HomeAssistant, jewish_entity: Callable[[str, str], str | None]) -> None:
        self.hass = hass
        self.settings = valid(None)
        self._store: Store = Store(hass, 1, STORE_KEY)
        self._jewish_entity = jewish_entity
        self._stopped = False
        self._unsubs: list[Callable[[], None]] = []
        self._pending: Callable[[], None] | None = None
        self._retry: Callable[[], None] | None = None
        self._tasks: set[asyncio.Task] = set()
        self._apply_lock = asyncio.Lock()
        self._send_lock = asyncio.Lock()  # what was cleared is never followed by a message that was already on its way
        self._last: dict[str, str] = {}
        self._site_at = 0.0  # when the site was last sent

    @property
    def on(self) -> bool:
        return self.settings["enabled"] and not self._stopped

    # -- settings
    async def async_load(self) -> None:
        try:
            self.settings = valid(await self._store.async_load())
        except Exception:  # noqa: BLE001 - a damaged file means off; it never stops the integration
            _LOGGER.warning("Wall panel settings could not be read; the bridge stays off", exc_info=True)

    async def async_remove(self) -> None:
        await self._store.async_remove()

    async def async_set(self, enabled: bool | None = None, covers: list[str] | None = None) -> None:
        new = dict(self.settings)
        if enabled is not None:
            new["enabled"] = enabled
        if covers is not None:
            new["covers"] = covers
        if new["enabled"]:
            new["clean"] = False
        self.settings = valid(new)
        if not self.on:
            self._halt()  # commands and the clock stop now, not when the broker answers
        await self._store.async_save(self.settings)
        self._apply_soon()

    def status(self) -> dict[str, Any]:
        """For the technician settings: the switch, whether it works now, and the covers that need a decision."""
        chosen = set(self.settings["covers"])
        choices, blocked = [], []
        for state in self._candidates():
            kind = self._kind(state)
            if kind in BLOCKED:
                blocked.append(state.name)
            elif kind not in LISTED:
                choices.append({"entity_id": state.entity_id, "name": state.name, "chosen": state.entity_id in chosen})
        return {
            "enabled": self.settings["enabled"],
            "mqtt": "mqtt" in self.hass.config.components,
            "running": self.on and bool(self._unsubs),
            "listed": len(self.covers()),
            "choices": choices,
            "blocked": blocked,
        }

    # -- running
    @callback
    def _apply_soon(self, _now: Any = None) -> None:
        if self._retry:
            self._retry()
            self._retry = None
        if self._stopped:
            return
        task = self.hass.async_create_background_task(self.async_start(), "infinitix_wall_panels")
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def _retry_later(self) -> None:
        if not self._retry and not self._stopped:
            self._retry = async_call_later(self.hass, RETRY, self._apply_soon)

    async def async_start(self) -> None:
        """Make the running state match the switch."""
        async with self._apply_lock:
            if "mqtt" not in self.hass.config.components or self._stopped:
                return
            if not self.on and self.settings["clean"]:
                self._halt()
                return
            from homeassistant.components import mqtt

            if not await mqtt.async_wait_for_mqtt_client(self.hass):
                self._retry_later()
                return
            if not self.on:
                self._halt()
                await self._clear()
                return
            if not self._unsubs:
                self._unsubs.append(await mqtt.async_subscribe(self.hass, TOPIC_COMMAND, self._command, qos=1))
                self._unsubs.append(async_track_time_interval(self.hass, self._tick, REFRESH))
                self._unsubs.append(async_track_time_interval(self.hass, self._time, timedelta(minutes=1)))
                self._unsubs.append(self.hass.bus.async_listen(EVENT_STATE_CHANGED, self._changed))
            if not self.on:  # turned off while subscribing; for a switch the next run does the clearing
                self._halt()
                return
            await self._tick()
            await self._time()

    @callback
    def _halt(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        if self._pending:
            self._pending()
            self._pending = None

    @callback
    def async_stop(self) -> None:
        """Home Assistant stops or reloads the integration. The stored messages stay: the panels keep working through a restart."""
        self._stopped = True
        self._halt()
        if self._retry:
            self._retry()
            self._retry = None
        for task in list(self._tasks):
            task.cancel()

    async def _clear(self) -> None:
        """Remove what the broker stored. A panel ignores an empty message, so its list is emptied with ``[]``."""
        from homeassistant.components import mqtt

        async with self._send_lock:
            self._last.clear()
            self._site_at = 0.0
            try:
                await mqtt.async_publish(self.hass, TOPIC_COVERS, "[]", qos=1, retain=True)
                await mqtt.async_publish(self.hass, TOPIC_SITE, "", qos=1, retain=True)
            except HomeAssistantError:
                self._retry_later()  # and again after a restart, because ``clean`` is still false
                return
        if not self.settings["enabled"]:
            self.settings = {**self.settings, "clean": True}
            await self._store.async_save(self.settings)

    # -- data
    def _candidates(self) -> list[State]:
        """Every cover except hidden ones and shutters wired to a panel (it already shows those itself)."""
        registry = er.async_get(self.hass)
        out = []
        for state in sorted(self.hass.states.async_all("cover"), key=lambda s: s.entity_id):
            entry = registry.async_get(state.entity_id)
            if entry and (entry.hidden_by or str(entry.unique_id).startswith("infx_")):
                continue
            if len(state.entity_id) <= 63:
                out.append(state)
        return out

    def _kind(self, state: State, seen: frozenset[str] = frozenset()) -> str:
        """The device class ("" when unknown). A group that contains a gate or a door counts as one."""
        kind = state.attributes.get("device_class")
        if not kind and (entry := er.async_get(self.hass).async_get(state.entity_id)):
            kind = entry.device_class or entry.original_device_class
        kind = str(kind or "").lower()
        members = state.attributes.get("entity_id")
        if kind not in BLOCKED and isinstance(members, (list, tuple)):
            seen = seen | {state.entity_id}
            for member in members:
                other = self.hass.states.get(member) if isinstance(member, str) and member not in seen else None
                if other and (inner := self._kind(other, seen)) in BLOCKED:
                    return inner
        return kind

    def covers(self) -> list[dict[str, Any]]:
        """What a panel shows, and the only covers it may move."""
        chosen = set(self.settings["covers"])
        out = []
        for state in self._candidates():
            kind = self._kind(state)
            if kind in BLOCKED or (kind not in LISTED and state.entity_id not in chosen):
                continue
            pos = state.attributes.get("current_position")
            if not isinstance(pos, (int, float)):
                pos = {"open": 100, "closed": 0}.get(state.state, -1)
            out.append({"e": state.entity_id, "n": _clip(state.name, 39), "p": -1 if state.state in _BAD else int(pos)})
        return out[:MAX_COVERS]

    def _epoch(self, key: str) -> int:
        entity_id = self._jewish_entity("sensor", key)
        state = self.hass.states.get(entity_id) if entity_id else None
        when = dt_util.parse_datetime(state.state) if state and state.state not in _BAD else None
        return int(when.timestamp()) if when and when.tzinfo else 0

    async def _weather(self) -> dict[str, Any] | None:
        state = next((s for s in sorted(self.hass.states.async_all("weather"), key=lambda s: s.entity_id) if s.state not in _BAD), None)
        if state is None:
            return None
        unit = state.attributes.get("temperature_unit") or self.hass.config.units.temperature_unit

        def celsius(value: Any) -> float | None:
            return round(TemperatureConverter.convert(value, unit, "°C"), 1) if isinstance(value, (int, float)) else None

        temp = celsius(state.attributes.get("temperature"))
        if temp is None:
            return None
        out: dict[str, Any] = {"temp": temp, "condition": state.state}
        try:
            answer = await self.hass.services.async_call(
                "weather", "get_forecasts", {"entity_id": state.entity_id, "type": "daily"}, blocking=True, return_response=True
            )
            days = (answer or {}).get(state.entity_id, {}).get("forecast") or []
            today = dt_util.now().date()
            day = next((d for d in days if (w := dt_util.parse_datetime(str(d.get("datetime")))) and dt_util.as_local(w).date() == today), None)
            if day:
                out.update({k: v for k, v in (("high", celsius(day.get("temperature"))), ("low", celsius(day.get("templow")))) if v is not None})
        except (HomeAssistantError, ValueError, TypeError):
            _LOGGER.debug("No daily forecast from %s", state.entity_id)
        return out

    async def site(self) -> dict[str, Any]:
        offset = dt_util.now().utcoffset() or timedelta()
        return {
            "v": 1,
            "lat": round(self.hass.config.latitude, 2),  # about 1 km: enough for sunset, not an address
            "lon": round(self.hass.config.longitude, 2),
            "tz": self.hass.config.time_zone,
            "utc_offset": int(offset.total_seconds() // 60),
            "candles": self._epoch("upcoming_candle_lighting"),
            "havdalah": self._epoch("upcoming_havdalah"),
            "weather": await self._weather(),
        }

    # -- publishing
    async def _publish(self, topic: str, data: Any) -> None:
        from homeassistant.components import mqtt

        payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        async with self._send_lock:
            if not self.on or self._last.get(topic) == payload:
                return
            try:
                await mqtt.async_publish(self.hass, topic, payload, qos=1, retain=True)
            except HomeAssistantError:
                return  # the broker is away: the next refresh tries again
            self._last[topic] = payload

    async def _time(self, _now: Any = None) -> None:
        if not self.on:
            return
        from homeassistant.components import mqtt

        try:
            await mqtt.async_publish(self.hass, TOPIC_TIME, str(int(dt_util.utcnow().timestamp())), qos=0, retain=False)
        except HomeAssistantError:
            return  # the broker is away: the next minute tries again

    async def _tick(self, _now: Any = None) -> None:
        if not self.on:
            return
        now = self.hass.loop.time()
        if now - self._site_at >= RESEND.total_seconds():
            self._last.pop(TOPIC_SITE, None)  # a panel hides weather it has not heard about for 3 hours
        await self._publish(TOPIC_SITE, await self.site())
        if TOPIC_SITE in self._last and now - self._site_at >= RESEND.total_seconds():
            self._site_at = now
        await self._publish(TOPIC_COVERS, self.covers())

    @callback
    def _changed(self, event: Event) -> None:
        entity_id = event.data["entity_id"]
        if entity_id.startswith("weather."):  # only when a forecast source appears or comes back
            old, new = event.data.get("old_state"), event.data.get("new_state")
            relevant = new is not None and new.state not in _BAD and (old is None or old.state in _BAD)
        else:
            relevant = entity_id.startswith("cover.") or entity_id.endswith(("_candle_lighting", "_havdalah"))
        if self._pending or not relevant or not self.on:
            return

        async def _run(_now: Any) -> None:
            self._pending = None
            await self._tick()

        self._pending = async_call_later(self.hass, 1, _run)

    # -- commands
    async def _command(self, msg: Any) -> None:
        if msg.retain or not self.on:
            return
        try:
            data = json.loads(msg.payload)
            entity_id, service = data["entity_id"], ACTIONS[data["action"]]
        except (ValueError, KeyError, TypeError):
            return
        if not isinstance(entity_id, str) or entity_id not in {c["e"] for c in self.covers()}:
            _LOGGER.warning("A wall panel asked for a shutter that is not on the list")
            return
        try:
            await self.hass.services.async_call("cover", service, {"entity_id": entity_id}, blocking=False)
        except HomeAssistantError:
            _LOGGER.warning("Shutter command from a wall panel failed", exc_info=True)


def _clip(text: str, size: int) -> str:
    """Cut to a number of UTF-8 bytes without splitting a letter (the panel keeps fixed-size names)."""
    return text.encode()[:size].decode(errors="ignore")
