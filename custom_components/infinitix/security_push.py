"""Phone push notifications for security-type systems (alarm, cameras, smoke/gas, leaks, doors).

Home Assistant exposes each phone that has the HA companion app as a ``notify.mobile_app_<phone>``
service.  The admin picks which of those services receive pushes and which categories are active;
nothing is sent to anyone else and nothing leaves Home Assistant except through those services.

* alarm   - ``alarm_control_panel``: armed (home/away/night...), disarmed, triggered
* camera  - a ``binary_sensor`` with device class motion/occupancy/presence turning on; the push
            carries a snapshot of the camera that belongs to the same device (when there is one)
* smoke   - binary_sensor smoke / gas / carbon_monoxide turning on
* leak    - binary_sensor moisture turning on
* door    - binary_sensor door / window / garage_door / opening turning on (off by default: chatty)

Snapshot: the payload carries ``/api/camera_proxy/<camera>`` as ``image`` (Android) and as
``attachment.url`` (iOS), which is how the companion app documents notification images; the app
fetches it with its own login, so no public URL or token is created.  Not verified on a real phone.
Each sensor is rate-limited (cooldown) so a chattering motion sensor cannot flood a phone.
"""

from __future__ import annotations

from collections import deque
from collections.abc import Callable
import logging
import time
from typing import Any

from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from .user_notify import async_send, recipients

_LOGGER = logging.getLogger(__name__)

CATEGORIES = ("alarm", "camera", "smoke", "leak", "door")
DEFAULT_CATEGORIES = {"alarm": True, "camera": True, "smoke": True, "leak": True, "door": False}
BINARY_CLASSES = {
    "camera": ("motion", "occupancy", "presence"),
    "smoke": ("smoke", "gas", "carbon_monoxide"),
    "leak": ("moisture",),
    "door": ("door", "window", "garage_door", "opening"),
}
ARMED = ("armed_home", "armed_away", "armed_night", "armed_vacation", "armed_custom_bypass")
URGENT = ("alarm_triggered", "smoke", "leak")  # priority pushes
DEFAULT_COOLDOWN = 60

_T = {
    "he": {
        "alarm_armed": "{name}: דרוכה ({mode})", "alarm_disarmed": "{name}: מנוטרלת", "alarm_triggered": "{name}: האזעקה הופעלה!",
        "camera": "{name}: זוהתה תנועה", "smoke": "{name}: זוהה עשן או גז!", "leak": "{name}: זוהתה נזילה!", "door": "{name}: נפתח",
        "armed_home": "בית", "armed_away": "יציאה", "armed_night": "לילה", "armed_vacation": "חופשה", "armed_custom_bypass": "מותאם",
        "test": "הודעת בדיקה מ-INFINITIX. אם קיבלתם אותה, ההתראות עובדות.",
    },
    "en": {
        "alarm_armed": "{name}: armed ({mode})", "alarm_disarmed": "{name}: disarmed", "alarm_triggered": "{name}: alarm triggered!",
        "camera": "{name}: motion detected", "smoke": "{name}: smoke or gas detected!", "leak": "{name}: water leak detected!", "door": "{name}: opened",
        "armed_home": "home", "armed_away": "away", "armed_night": "night", "armed_vacation": "vacation", "armed_custom_bypass": "custom",
        "test": "INFINITIX test message. If you got it, notifications work.",
    },
    "ru": {
        "alarm_armed": "{name}: на охране ({mode})", "alarm_disarmed": "{name}: снята с охраны", "alarm_triggered": "{name}: сработала тревога!",
        "camera": "{name}: обнаружено движение", "smoke": "{name}: обнаружен дым или газ!", "leak": "{name}: обнаружена протечка!", "door": "{name}: открыто",
        "armed_home": "дома", "armed_away": "уход", "armed_night": "ночь", "armed_vacation": "отпуск", "armed_custom_bypass": "особый",
        "test": "Тестовое сообщение INFINITIX. Если вы его получили, уведомления работают.",
    },
}


def classify(domain: str, device_class: str | None, old: str | None, new: str | None) -> tuple[str, str] | None:
    """(category, message-key) for a state change that deserves a push, else None.  Pure."""
    bad = (None, "unknown", "unavailable", "")
    if new in bad or old in bad or old == new:
        return None
    if domain == "alarm_control_panel":
        if new in ARMED:
            return ("alarm", "alarm_armed")
        if new == "disarmed":
            return ("alarm", "alarm_disarmed")
        if new == "triggered":
            return ("alarm", "alarm_triggered")
        return None
    if domain == "binary_sensor" and new == "on" and old == "off":
        for cat, classes in BINARY_CLASSES.items():
            if device_class in classes:
                return (cat, cat)
    return None


def build_message(lang: str, key: str, name: str, state: str | None = None) -> str:
    texts = _T.get(lang, _T["en"])
    mode = texts.get(state or "", state or "")
    return texts[key].format(name=name, mode=mode)


class SecurityNotifier:
    def __init__(self, hass: HomeAssistant, manager) -> None:
        self.hass = hass
        self._manager = manager
        self._unsub: Callable[[], None] | None = None
        self._last: dict[str, float] = {}
        self.log: deque[dict[str, Any]] = deque(maxlen=20)

    @callback
    def async_start(self) -> None:
        self._unsub = self.hass.bus.async_listen("state_changed", self._on_state, event_filter=self._filter)

    @callback
    def async_stop(self) -> None:
        if self._unsub:
            self._unsub()
            self._unsub = None

    @callback
    def _filter(self, data: dict[str, Any]) -> bool:
        return str(data.get("entity_id", "")).split(".", 1)[0] in ("alarm_control_panel", "binary_sensor")

    @property
    def settings(self) -> dict[str, Any]:
        return self._manager.data.get("push") or {}

    def camera_for(self, entity_id: str) -> str | None:
        """Camera entity on the same device as a (motion) sensor, if any."""
        registry = er.async_get(self.hass)
        entry = registry.async_get(entity_id)
        if not entry or not entry.device_id:
            return None
        cams = sorted(e.entity_id for e in er.async_entries_for_device(registry, entry.device_id) if e.domain == "camera" and not e.disabled)
        return cams[0] if cams else None

    @callback
    def _on_state(self, event: Event) -> None:
        new, old = event.data.get("new_state"), event.data.get("old_state")
        if new is None or old is None:
            return
        eid = event.data["entity_id"]
        hit = classify(eid.split(".", 1)[0], new.attributes.get("device_class"), old.state, new.state)
        if hit is None:
            return
        cfg = self.settings
        urgent = hit[1] in URGENT or hit[0] in ("smoke", "leak")
        now = time.monotonic()
        if now - self._last.get(eid, -1e9) < cfg.get("cooldown", DEFAULT_COOLDOWN) and hit[1] != "alarm_triggered":
            return  # an alarm going off is never rate-limited
        # shared devices chosen by the admin (Settings) plus each person's own phones that opted in and whose rule allows it now
        shared = cfg.get("services", []) if cfg.get("categories", DEFAULT_CATEGORIES).get(hit[0], False) else []
        personal = recipients(self.hass, self._manager.data, hit[0], urgent=urgent)
        targets = sorted(set(shared) | set(personal))
        if not targets:
            return
        self._last[eid] = now
        self.hass.async_create_task(self._send(eid, hit, new, targets))

    async def _send(self, eid: str, hit: tuple[str, str], state, targets: list[str]) -> None:
        lang = self._manager.data.get("home", {}).get("language", "he")
        name = state.attributes.get("friendly_name") or eid
        text = build_message(lang, hit[1], name, state.state)
        camera = self.camera_for(eid) if hit[0] == "camera" else None
        urgent = hit[1] in URGENT or hit[0] in ("smoke", "leak")
        results = await self.push(text, camera=camera, tag=f"infinitix_{eid}", urgent=urgent, services=targets, kind=hit[0])
        self.log.appendleft({"at": dt_util.utcnow().isoformat(), "category": hit[0], "entity_id": eid, "text": text, "camera": camera, "results": results})

    async def push(self, text: str, camera: str | None = None, tag: str | None = None, urgent: bool = False, services: list[str] | None = None, kind: str = "") -> dict[str, str]:
        """Send to every selected notify service; returns {service: "ok" | error}."""
        data: dict[str, Any] = {}
        if camera:
            url = f"/api/camera_proxy/{camera}"
            data["image"] = url
            data["attachment"] = {"url": url, "content-type": "jpeg"}
        if tag:
            data["tag"] = tag
        if urgent:
            data["ttl"] = 0
            data["priority"] = "high"
        payload: dict[str, Any] = {"title": "INFINITIX", "message": text}
        if data:
            payload["data"] = data
        return await async_send(self.hass, self.settings.get("services", []) if services is None else services, payload, kind)
