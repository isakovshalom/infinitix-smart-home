"""Per-user phone notifications.

Home Assistant's companion app registers each phone under the person who signed in on it
(the ``mobile_app`` config entry stores that user's id), and exposes it as the service
``notify.mobile_app_<device name>``.  INFINITIX uses exactly that link:

* every person sees and manages only their own phones, and chooses which notifications they get;
* an admin can see and change everyone's choices (for example for a child's phone);
* nothing is sent to a phone whose owner has not switched that notification on.

Categories: alarm, camera, smoke, leak, door (see security_push.py) and ``shopping``
(changes other people make to a shopping list) and ``energy`` (a light left on, see energy_guard.py).  Stored as ``user_notify`` in the INFINITIX
config: ``{user_id: {"categories": {...}}}``.  Not verified on real phones.
"""

from __future__ import annotations

import time
from datetime import datetime
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from homeassistant.util import slugify

CATEGORIES = ("alarm", "camera", "smoke", "leak", "door", "shopping", "energy", "car", "nvr")
DEFAULT_CATEGORIES = {"alarm": False, "camera": False, "smoke": False, "leak": False, "door": False, "shopping": False, "energy": False, "car": False, "nvr": False}


def phones_of(hass: HomeAssistant, user_id: str) -> list[dict[str, str]]:
    """Notify services of the phones this user registered (only services that currently exist)."""
    out: list[dict[str, str]] = []
    seen: set[str] = set()
    for entry in hass.config_entries.async_entries("mobile_app"):
        if entry.data.get("user_id") != user_id:
            continue
        name = entry.data.get("device_name") or entry.title
        service = f"mobile_app_{slugify(str(name))}"
        if service not in seen and hass.services.has_service("notify", service):
            seen.add(service)
            out.append({"service": f"notify.{service}", "name": str(name)})
    return sorted(out, key=lambda p: p["service"])


RULE_MODES = ("always", "schedule", "armed", "away")
COOLDOWNS = (0, 1, 5, 15, 30, 60, 180)  # minutes between two alerts of one type for one person
DEFAULT_RULE = {"mode": "always", "from": "22:00", "to": "07:00", "days": [0, 1, 2, 3, 4, 5, 6], "cooldown": 0}


# cameras (camera/alerts.py): what to tell about, from which cameras (None: all that the person may see), and whether with a picture
CAMERA_KINDS = ("unknown", "known", "car", "pet", "off", "norec", "disk")
DEFAULT_CAMERAS: dict[str, Any] = {"kinds": ["unknown", "off", "norec", "disk"], "cameras": None, "picture": True, "people": None}  # people: None, everybody whom the cameras know


def default_rule(category: str) -> dict[str, Any]:
    return {**DEFAULT_RULE, "cooldown": 5} if category == "nvr" else dict(DEFAULT_RULE)


def camera_choice(conf: dict[str, Any] | None) -> dict[str, Any]:
    """`each`: what differs for one camera.  It lies beside the rest, so that an older version still reads the file."""
    return {**DEFAULT_CAMERAS, **((conf or {}).get("nvr") or {}), "each": (conf or {}).get("nvr_each") or {}}


def for_camera(choice: dict[str, Any], cam: str) -> tuple[list[str], list[str]]:
    """What this person wants to hear about one camera, and from which areas of its picture ([]: all of it)."""
    if not cam:
        return choice["kinds"], []
    if choice["cameras"] is not None and cam not in choice["cameras"]:
        return [], []
    own = choice["each"].get(cam) or {}
    return choice["kinds"] if own.get("kinds") is None else own["kinds"], own.get("zones") or []


def prefs_of(data: dict[str, Any], user_id: str) -> dict[str, bool]:
    saved = (data.get("user_notify") or {}).get(user_id, {}).get("categories", {})
    return {c: bool(saved.get(c, DEFAULT_CATEGORIES[c])) for c in CATEGORIES}


def rules_of(data: dict[str, Any], user_id: str) -> dict[str, dict[str, Any]]:
    saved = (data.get("user_notify") or {}).get(user_id, {}).get("rules", {})
    return {c: {**default_rule(c), **(saved.get(c) or {})} for c in CATEGORIES}


def _minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def rule_allows(hass: HomeAssistant, rule: dict[str, Any], now: datetime) -> bool:
    """Does this person's own rule let an alert through right now?"""
    mode = rule.get("mode", "always")
    if mode == "always":
        return True
    if mode == "armed":
        return any(s.state.startswith("armed") for s in hass.states.async_all("alarm_control_panel"))
    if mode == "away":  # nobody is home: every person entity that exists is away
        people = hass.states.async_all("person")
        return bool(people) and all(p.state != "home" for p in people)
    if mode == "schedule":
        start, end, cur = _minutes(rule["from"]), _minutes(rule["to"]), now.hour * 60 + now.minute
        today = (now.weekday() + 1) % 7  # 0 = Sunday
        days = set(rule.get("days", range(7)))
        if start <= end:  # same-day window
            return today in days and start <= cur < end
        if cur >= start:  # evening part of an overnight window belongs to today
            return today in days
        return cur < end and (today - 1) % 7 in days  # morning part belongs to yesterday's window
    return True


def recipients(
    hass: HomeAssistant,
    data: dict[str, Any],
    category: str,
    exclude_user: str | None = None,
    urgent: bool = False,
    only: set[str] | None = None,
    scope: str = "",
) -> list[str]:
    """notify.<service> names of every phone whose owner switched ``category`` on and whose own rule allows it now.

    ``only``: nobody but these people.  ``scope``: the pause between alerts counts for each of these by itself (a camera).  ``urgent`` alerts (alarm going off, smoke, leak) ignore schedules, conditions and pauses.
    """
    out: list[str] = []
    now = dt_util.now()
    last = hass.data.setdefault("infinitix_notify_last", {})
    for user_id, conf in (data.get("user_notify") or {}).items():
        if user_id == exclude_user or (only is not None and user_id not in only) or not conf.get("categories", {}).get(category):
            continue
        if not urgent:
            rule = {**default_rule(category), **((conf.get("rules") or {}).get(category) or {})}
            if not rule_allows(hass, rule, now):
                continue
            key, gap = (user_id, f"{category}:{scope}" if scope else category), int(rule.get("cooldown", 0)) * 60
            if gap and time.monotonic() - last.get(key, -1e9) < gap:
                continue
            last[key] = time.monotonic()
        out.extend(p["service"] for p in phones_of(hass, user_id))
    return sorted(set(out))


async def async_send(hass: HomeAssistant, services: list[str], payload: dict[str, Any], kind: str = "") -> dict[str, str]:
    """Send ``payload`` through each ``notify.<service>``; returns {service: "ok" | reason}."""
    import logging

    log = logging.getLogger(__name__)
    out: dict[str, str] = {}
    for name in services:
        domain, _, service = name.partition(".")
        if domain != "notify" or not hass.services.has_service("notify", service):
            out[name] = "service not available"
            continue
        try:
            await hass.services.async_call("notify", service, payload, blocking=True)
            out[name] = "ok"
        except Exception as err:  # noqa: BLE001
            out[name] = str(err)[:120]
            log.warning("Push via %s failed: %s", name, err)
    if kind and out:  # the event log (0.46.0): which kind, to which phones, accepted or not
        from .const import DOMAIN

        events = hass.data.get(DOMAIN, {}).get("audit")
        if events is not None:
            events.record_push(kind, str(payload.get("message") or ""), out)
    return out
