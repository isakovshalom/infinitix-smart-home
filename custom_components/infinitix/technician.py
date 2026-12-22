"""Technician login: a password in front of the dashboard's management screens.

What it is: INFINITIX's management pages (settings, entities, cameras, scenarios, alarm, music accounts ...) are
only for Home Assistant administrators.  When an administrator has set a technician password, those pages and
the dashboard's management API stay locked until it is entered; the unlock lasts 30 minutes of activity.

What it is NOT: it does not change Home Assistant's own permissions.  An administrator can still use Home
Assistant itself (its settings, API and long-lived tokens).  The password protects the INFINITIX dashboard against
accidental changes and against household members who are not technicians; it is not a security boundary against a
determined administrator.  The password is stored only as a salted PBKDF2-SHA256 hash, never returned to the
browser, never written to the wizard draft and never logged.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import time
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

MIN_LEN, MAX_LEN = 6, 128
ITERATIONS = 260_000
UNLOCK_SECONDS = 30 * 60
MAX_FAILS = 5
LOCKOUT_SECONDS = 5 * 60
LOCK_STORAGE_KEY = "infinitix.techlock"  # wrong-password counters survive a restart, so a restart is not a way around the lockout


def hash_password(password: str, salt: bytes | None = None) -> dict[str, str]:
    salt = salt or os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS)
    return {"salt": salt.hex(), "hash": digest.hex()}


def check_password(password: str, stored: dict[str, Any]) -> bool:
    try:
        salt = bytes.fromhex(stored["salt"])
        want = bytes.fromhex(stored["hash"])
    except (KeyError, ValueError, TypeError):
        return False
    return hmac.compare_digest(hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS), want)


def has_password(data: dict[str, Any]) -> bool:
    t = data.get("technician") or {}
    return bool(t.get("hash") and t.get("salt"))


def _state(hass: HomeAssistant) -> dict[str, dict]:
    return hass.data.setdefault("infinitix_technician", {"unlocked": {}, "fails": {}})


def _lock_store(hass: HomeAssistant) -> Store:
    st = _state(hass)
    if "store" not in st:
        st["store"] = Store(hass, 1, LOCK_STORAGE_KEY)
    return st["store"]


async def async_load_lockouts(hass: HomeAssistant) -> None:
    """Restore the wrong-password counters and running lockouts saved before a restart."""
    try:
        saved = await _lock_store(hass).async_load() or {}
    except Exception:  # a damaged file must not stop the integration; counters simply start from zero
        saved = {}
    now_wall, now_mono = time.time(), time.monotonic()
    fails = _state(hass)["fails"]
    for uid, rec in saved.items():
        try:
            count, until = int(rec["count"]), float(rec["until"])
        except (KeyError, TypeError, ValueError):
            continue
        left = until - now_wall
        fails[uid] = (count, now_mono + left if left > 0 else 0.0)


def _save_lockouts(hass: HomeAssistant) -> None:
    def data() -> dict[str, Any]:
        now_wall, now_mono = time.time(), time.monotonic()
        return {uid: {"count": c, "until": now_wall + max(0.0, u - now_mono)} for uid, (c, u) in _state(hass)["fails"].items() if c or u > now_mono}

    _lock_store(hass).async_delay_save(data, 1)


def is_unlocked(hass: HomeAssistant, user_id: str, refresh: bool = True) -> bool:
    st = _state(hass)
    until = st["unlocked"].get(user_id, 0)
    if until <= time.monotonic():
        st["unlocked"].pop(user_id, None)
        return False
    if refresh:
        st["unlocked"][user_id] = time.monotonic() + UNLOCK_SECONDS
    return True


def clear_failures(hass: HomeAssistant, key: str) -> None:
    """Forget the wrong-code counter of one key (a correct code was entered)."""
    if _state(hass)["fails"].pop(key, None) is not None:
        _save_lockouts(hass)


def allowed(hass: HomeAssistant, data: dict[str, Any], user_id: str, refresh: bool = True) -> bool:
    """May this (administrator) use the management screens right now?

    A super user (see access.py) always may.  An administrator whom a super user set to "user" never may.
    """
    from . import access  # imported here: access.py builds on this module

    if access.is_super(hass, user_id, refresh):
        return True
    if access.role_of(data, user_id) == access.ROLE_USER:
        return False
    return not has_password(data) or is_unlocked(hass, user_id, refresh)


def unlock(hass: HomeAssistant, user_id: str) -> None:
    st = _state(hass)
    st["unlocked"][user_id] = time.monotonic() + UNLOCK_SECONDS
    if st["fails"].pop(user_id, None) is not None:
        _save_lockouts(hass)


def lock(hass: HomeAssistant, user_id: str) -> None:
    _state(hass)["unlocked"].pop(user_id, None)


def lockout_left(hass: HomeAssistant, user_id: str) -> int:
    """Seconds still locked out after too many wrong passwords (0 = may try)."""
    left = _state(hass)["fails"].get(user_id, (0, 0.0))[1] - time.monotonic()
    return int(left) + 1 if left > 0 else 0


def register_failure(hass: HomeAssistant, user_id: str) -> int:
    fails = _state(hass)["fails"]
    count, until = fails.get(user_id, (0, 0.0))
    count += 1
    if count >= MAX_FAILS:
        fails[user_id] = (0, time.monotonic() + LOCKOUT_SECONDS)
        _save_lockouts(hass)
        return LOCKOUT_SECONDS
    fails[user_id] = (count, until)
    _save_lockouts(hass)
    return 0
