"""Per-user phone notifications.

Home Assistant's companion app registers each phone under the person who signed in on it
(the ``mobile_app`` config entry stores that user's id), and exposes it as the service
``notify.mobile_app_<device name>``.  INFINITIX uses exactly that link:

* every person sees and manages only their own phones, and chooses which notifications they get;
* an admin can see and change everyone's choices (for example for a child's phone);
* nothing is sent to a phone whose owner has not switched that notification on.

Categories: alarm, camera, smoke, leak, door (see security_push.py) and ``shopping``
(changes other people make to a shopping list).  Stored as ``user_notify`` in the INFINITIX
config: ``{user_id: {"categories": {...}}}``.  Not verified on real phones.
"""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import slugify

CATEGORIES = ("alarm", "camera", "smoke", "leak", "door", "shopping")
DEFAULT_CATEGORIES = {"alarm": False, "camera": False, "smoke": False, "leak": False, "door": False, "shopping": False}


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


def prefs_of(data: dict[str, Any], user_id: str) -> dict[str, bool]:
    saved = (data.get("user_notify") or {}).get(user_id, {}).get("categories", {})
    return {c: bool(saved.get(c, DEFAULT_CATEGORIES[c])) for c in CATEGORIES}


def recipients(hass: HomeAssistant, data: dict[str, Any], category: str, exclude_user: str | None = None) -> list[str]:
    """notify.<service> names of every phone whose owner switched ``category`` on."""
    out: list[str] = []
    for user_id, conf in (data.get("user_notify") or {}).items():
        if user_id == exclude_user or not conf.get("categories", {}).get(category):
            continue
        out.extend(p["service"] for p in phones_of(hass, user_id))
    return sorted(set(out))


async def async_send(hass: HomeAssistant, services: list[str], payload: dict[str, Any]) -> dict[str, str]:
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
    return out
