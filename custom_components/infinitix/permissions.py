"""App-level permissions for Home Assistant users (0.11.0).

Home Assistant already decides what a user may *control* (entity permissions); this layer decides which INFINITIX
features a signed-in user sees: scanning receipts/photos, money information, voice commands.  Administrators always
have everything.  The settings live in INFINITIX's own storage and are enforced on the server."""

from __future__ import annotations

from typing import Any

KEYS = ("scan", "finance", "voice", "design", "layout", "rooms", "scenes")
DEFAULTS = {"scan": True, "finance": False, "voice": True, "design": False, "layout": True, "rooms": False, "scenes": False}  # a normal user may scan and talk, but does not see prices / budget / spending
MAX_USERS = 200


def valid(raw: Any) -> dict[str, Any]:
    """Validate the stored structure {defaults: {key: bool}, users: {user_id: {key: bool}}}; raises ValueError."""
    if raw is None:
        return {"defaults": dict(DEFAULTS), "users": {}}
    if not isinstance(raw, dict):
        raise ValueError("permissions must be an object")

    def flags(d: Any, what: str) -> dict[str, bool]:
        if not isinstance(d, dict) or any(k not in KEYS or not isinstance(v, bool) for k, v in d.items()):
            raise ValueError(f"{what}: only {', '.join(KEYS)} with true/false values")
        return dict(d)

    defaults = {**DEFAULTS, **flags(raw.get("defaults", {}), "permissions.defaults")}
    users_raw = raw.get("users", {})
    if not isinstance(users_raw, dict) or len(users_raw) > MAX_USERS or any(not isinstance(u, str) or not 0 < len(u) <= 64 for u in users_raw):
        raise ValueError("permissions.users must map user ids to permission objects")
    return {"defaults": defaults, "users": {u: flags(v, "permissions.users") for u, v in users_raw.items() if v}}


def effective(data: dict[str, Any], user) -> dict[str, bool]:
    """What this HA user may use.  Administrators: everything."""
    if getattr(user, "is_admin", False):
        return {k: True for k in KEYS}
    cfg = data.get("permissions") or {}
    base = {**DEFAULTS, **(cfg.get("defaults") or {})}
    base.update((cfg.get("users") or {}).get(user.id, {}))
    return {k: bool(base[k]) for k in KEYS}


def allowed(data: dict[str, Any], user, key: str) -> bool:
    return effective(data, user).get(key, False)
