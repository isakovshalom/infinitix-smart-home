"""Three access levels on top of the technician login (0.57.0).

* regular user: a Home Assistant user who is not an administrator (sees the home, never a management screen);
* manager: a Home Assistant administrator.  Uses INFINITIX's technician screens (behind the technician password,
  when one is set).  An administrator can be set to "user" by a super user, which takes the management screens away;
* super user: someone who entered the *super code*.  The code is chosen when INFINITIX is installed and stored only
  as a salted PBKDF2 hash.  Entering it raises the current administrator for ``UNLOCK_SECONDS`` of activity.  A super
  user may open Home Assistant's own settings from the dashboard, set the roles of the other administrators, change
  the super code and reset the technician password without knowing it.

What this is NOT: it does not change Home Assistant's own permissions.  An administrator can still type /config in the
browser; the separation is inside the INFINITIX dashboard and app (which hide and lock every way into Home Assistant).
"""

from __future__ import annotations

import time
from typing import Any

from homeassistant.core import HomeAssistant

from . import technician

ROLE_USER = "user"
ROLE_MANAGER = "manager"
ROLES = (ROLE_USER, ROLE_MANAGER)
UNLOCK_SECONDS = technician.UNLOCK_SECONDS
MIN_LEN, MAX_LEN = technician.MIN_LEN, technician.MAX_LEN
_FAIL_PREFIX = "super:"  # wrong-code counters share the technician lockout store under their own key


def _record(data: dict[str, Any]) -> dict[str, Any]:
    return data.get("access") or {}


def has_super(data: dict[str, Any]) -> bool:
    s = _record(data).get("super") or {}
    return bool(s.get("hash") and s.get("salt"))


def role_of(data: dict[str, Any], user_id: str) -> str:
    """Role of an administrator (administrators are managers until a super user says otherwise)."""
    role = (_record(data).get("roles") or {}).get(user_id)
    return role if role in ROLES else ROLE_MANAGER


def roles(data: dict[str, Any]) -> dict[str, str]:
    return {uid: r for uid, r in (_record(data).get("roles") or {}).items() if r in ROLES}


def _unlocked(hass: HomeAssistant) -> dict[str, float]:
    return technician._state(hass).setdefault("super", {})


def is_super(hass: HomeAssistant, user_id: str, refresh: bool = True) -> bool:
    """Is this administrator in super mode right now (the super code was entered and the unlock is still running)?"""
    st = _unlocked(hass)
    if st.get(user_id, 0) <= time.monotonic():
        st.pop(user_id, None)
        return False
    if refresh:
        st[user_id] = time.monotonic() + UNLOCK_SECONDS
    return True


def elevate(hass: HomeAssistant, user_id: str) -> None:
    _unlocked(hass)[user_id] = time.monotonic() + UNLOCK_SECONDS
    technician.clear_failures(hass, _FAIL_PREFIX + user_id)


def drop(hass: HomeAssistant, user_id: str) -> None:
    _unlocked(hass).pop(user_id, None)


def drop_all(hass: HomeAssistant) -> None:
    _unlocked(hass).clear()


def lockout_left(hass: HomeAssistant, user_id: str) -> int:
    return technician.lockout_left(hass, _FAIL_PREFIX + user_id)


def register_failure(hass: HomeAssistant, user_id: str) -> int:
    return technician.register_failure(hass, _FAIL_PREFIX + user_id)


def check_code(code: str, data: dict[str, Any]) -> bool:
    return technician.check_password(code, _record(data).get("super") or {})


def may_open_ha(hass: HomeAssistant, data: dict[str, Any], user_id: str, refresh: bool = False) -> bool:
    """May this administrator open Home Assistant's own settings from the dashboard?  Always, until a super code exists."""
    return not has_super(data) or is_super(hass, user_id, refresh)


def public(hass: HomeAssistant, data: dict[str, Any], user_id: str, is_admin: bool) -> dict[str, Any]:
    """What the browser may know: whether a super code exists, whether this user is in super mode, and their own role."""
    return {
        "has_super": has_super(data),
        "super": bool(is_admin and is_super(hass, user_id, refresh=False)),
        "role": role_of(data, user_id) if is_admin else ROLE_USER,
        "may_open_ha": bool(is_admin and may_open_ha(hass, data, user_id)),
    }
