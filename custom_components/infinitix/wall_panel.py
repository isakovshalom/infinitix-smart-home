"""Bridge between Home Assistant and INFINITIX wall panels, over the home's MQTT broker.

Publishes (retained) what a panel needs from the customer's own system:
* ``infinitix/site``    home location, time zone, today's weather, candle lighting and havdalah
* ``infinitix/covers``  the shutters a panel may show

plus ``infinitix/time`` once a minute (not retained), a clock for panels that cannot reach a time server,

and accepts one command, ``infinitix/panel/<id>/cover``: open / close / stop of a shutter from that list.
Without MQTT nothing happens. No password or token is ever published.
"""

from __future__ import annotations

import json
import logging
from datetime import timedelta
from typing import Any, Callable

from homeassistant.const import EVENT_STATE_CHANGED, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import TemperatureConverter

_LOGGER = logging.getLogger(__name__)

TOPIC_SITE = "infinitix/site"
TOPIC_COVERS = "infinitix/covers"
TOPIC_TIME = "infinitix/time"
TOPIC_COMMAND = "infinitix/panel/+/cover"
REFRESH = timedelta(minutes=10)
RESEND = timedelta(hours=1)
MAX_COVERS = 24
ACTIONS = {"open": "open_cover", "close": "close_cover", "stop": "stop_cover"}
_BAD = (STATE_UNAVAILABLE, STATE_UNKNOWN)


class WallPanelBridge:
    def __init__(self, hass: HomeAssistant, jewish_entity: Callable[[str, str], str | None]) -> None:
        self.hass = hass
        self._jewish_entity = jewish_entity
        self._unsubs: list[Callable[[], None]] = []
        self._pending: Callable[[], None] | None = None
        self._last: dict[str, str] = {}
        self._site_at = 0.0  # when the site was last sent

    async def async_start(self) -> None:
        if "mqtt" not in self.hass.config.components:
            return
        from homeassistant.components import mqtt

        if not await mqtt.async_wait_for_mqtt_client(self.hass):
            return
        self._unsubs.append(await mqtt.async_subscribe(self.hass, TOPIC_COMMAND, self._command, qos=1))
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, REFRESH))
        self._unsubs.append(async_track_time_interval(self.hass, self._time, timedelta(minutes=1)))
        self._unsubs.append(self.hass.bus.async_listen(EVENT_STATE_CHANGED, self._changed))
        await self._tick()
        await self._time()

    @callback
    def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        if self._pending:
            self._pending()
            self._pending = None

    # -- data
    def covers(self) -> list[dict[str, Any]]:
        registry = er.async_get(self.hass)
        out = []
        for state in sorted(self.hass.states.async_all("cover"), key=lambda s: s.entity_id):
            entry = registry.async_get(state.entity_id)
            if entry and (entry.hidden_by or str(entry.unique_id).startswith("infx_")):
                continue  # hidden, or a shutter wired to a panel (it already shows it itself)
            if len(state.entity_id) > 63:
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
            "lat": round(self.hass.config.latitude, 3),  # about 100 m: enough for sunset, not an address
            "lon": round(self.hass.config.longitude, 3),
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
        if self._last.get(topic) == payload:
            return
        try:
            await mqtt.async_publish(self.hass, topic, payload, qos=1, retain=True)
        except HomeAssistantError:
            return  # the broker is away: the next refresh tries again
        self._last[topic] = payload

    async def _time(self, _now: Any = None) -> None:
        from homeassistant.components import mqtt

        try:
            await mqtt.async_publish(self.hass, TOPIC_TIME, str(int(dt_util.utcnow().timestamp())), qos=0, retain=False)
        except HomeAssistantError:
            return  # the broker is away: the next minute tries again

    async def _tick(self, _now: Any = None) -> None:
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
        if self._pending or not relevant:
            return

        async def _run(_now: Any) -> None:
            self._pending = None
            await self._tick()

        self._pending = async_call_later(self.hass, 1, _run)

    # -- commands
    async def _command(self, msg: Any) -> None:
        if msg.retain:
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
