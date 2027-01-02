"""Audit log: who did what in INFINITIX and in the household's user accounts (0.22.0).

What is recorded (and what is not)
* access     - a person opened INFINITIX (at most once every 6 h per person), a new device signed in to Home
               Assistant, a session ended.  Home Assistant itself fires no event for a successful login, so a new
               sign-in is detected by a new refresh token (checked once a minute).  A *failed* sign-in is not
               visible to an integration; Home Assistant's own log and notification cover that.
* technician - technician login (ok / wrong password / locked out), lock, password set / changed / removed.
* users      - a Home Assistant user was created, removed, renamed, made administrator / ordinary, activated /
               deactivated.  Home Assistant does not say who did it, so the actor is shown as unknown.
* security   - a long-lived access token was created / deleted; an alarm was armed / disarmed and a lock was
               locked / unlocked by a signed-in person (who, which entity - never the alarm code).
* config     - an administrator command that changes something (command name and a harmless target such as an
               entity id), look of the house, pictures, a dashboard scenario pressed.
* denied     - a non-administrator tried an administrator command.
* systems    - (0.46.0) what the house did: alarm armed / disarmed / triggered, lock locked / unlocked / jammed, door or
               window opened / closed, smoke and leak, and a device of the app that stopped answering / answered again.
               When a person caused it through Home Assistant, their name is stored; a sensor or schedule has none.
* cameras    - motion in front of a camera sensor, a camera stopped answering / answered again.
* notifications - every phone push INFINITIX sent: which kind, to which phone service and which person owns it, and
               whether Home Assistant accepted it.  "Accepted" is all that can be known: whether the phone received or the
               person read it is not visible.  The text is stored only for security and energy pushes, never for lists.

Never recorded: passwords, codes, tokens, message bodies, voice, images.  The log is append-only from the
user's point of view: there is no command to edit or clear it; the oldest entries rotate out after MAX_ENTRIES.
It lives in its own file (.storage/infinitix.audit) so a config import / reset never touches it.
"""

from __future__ import annotations

import logging
import time
from datetime import timedelta
from typing import Any

from homeassistant.auth import EVENT_USER_ADDED, EVENT_USER_REMOVED, EVENT_USER_UPDATED
from homeassistant.auth.models import TOKEN_TYPE_LONG_LIVED_ACCESS_TOKEN, TOKEN_TYPE_NORMAL
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.storage import Store

from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .security_push import classify

_LOGGER = logging.getLogger(__name__)

STORAGE_KEY = "infinitix.audit"
STORAGE_VERSION = 1
MAX_ENTRIES = 2000  # administrative entries (access, technician, users, security, config, denied)
MAX_EVENTS = 5000  # house events (systems, cameras, notifications): their own budget so noise never pushes out who-did-what
SAVE_DELAY = 10  # seconds; writes are batched
SESSION_GAP = 6 * 3600
POLL = timedelta(seconds=60)
CATEGORIES = ("access", "technician", "users", "security", "config", "denied", "systems", "cameras", "notifications")
EVENT_CATS = ("systems", "cameras", "notifications")
STARTUP_QUIET = 90  # seconds after start in which devices flapping while Home Assistant boots are not reported
DEDUP = 30  # seconds: the same event of the same entity is one line
TEXT_KINDS = ("alarm", "camera", "smoke", "leak", "door", "energy", "car", "nvr")  # pushes whose text is stored (never list / shopping text)
DOOR_CLASSES = ("door", "window", "garage_door", "opening")
SECURITY_DOMAINS = ("alarm_control_panel", "lock")
# msg keys that are safe to show as "what it was about"; everything else in a message is never stored
TARGET_KEYS = ("entity_id", "key", "scenario_id", "user_id", "brand", "template", "flow_id", "scene")
DETAIL_MAX = 160


def _clip(value: Any) -> str:
    text = str(value if value is not None else "").replace("\n", " ").strip()
    return text[:DETAIL_MAX]


def target_of(msg: dict[str, Any]) -> str:
    """A short harmless description of what a message was about (never the payload)."""
    parts = []
    for k in TARGET_KEYS:
        v = msg.get(k)
        if isinstance(v, str) and v:
            parts.append(f"{k}={_clip(v)[:64]}")
    return ", ".join(parts)


class AuditLog:
    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.entries: list[dict[str, Any]] = []
        self._seq = 0
        self._users: dict[str, dict[str, Any]] = {}
        self._tokens: dict[str, tuple[str, str, str]] = {}  # token id -> (user id, type, client)
        self._seen: dict[str, float] = {}
        self._unsub: list[Any] = []
        self._started = 0.0
        self._recent: dict[tuple[str, str], float] = {}

    # ---- persistence ---------------------------------------------------------------------------------------
    async def async_load(self) -> None:
        try:
            stored = await self._store.async_load()
        except Exception:  # a damaged audit file must never stop the integration
            _LOGGER.exception("INFINITIX audit log could not be read; starting a new one")
            stored = None
        if isinstance(stored, dict) and isinstance(stored.get("entries"), list):
            self.entries = [e for e in stored["entries"] if isinstance(e, dict)][-(MAX_ENTRIES + MAX_EVENTS):]
            self._seq = int(stored.get("seq") or (self.entries[-1]["id"] if self.entries else 0))

    @callback
    def _data(self) -> dict[str, Any]:
        return {"seq": self._seq, "entries": self.entries}

    @callback
    def _save(self) -> None:
        self._store.async_delay_save(self._data, SAVE_DELAY)

    # ---- writing -------------------------------------------------------------------------------------------
    @callback
    def record(self, cat: str, action: str, *, user_id: str | None = None, user_name: str | None = None, detail: str = "", ok: bool = True, targets: list[dict[str, str]] | None = None) -> None:
        if user_id and not user_name:
            user_name = (self._users.get(user_id) or {}).get("name")
        if cat == "config" and self.entries:
            last = self.entries[-1]
            if (last["cat"], last["action"], last["user_id"], last["detail"]) == (cat, action, user_id, _clip(detail)) and (dt_util.utcnow() - dt_util.parse_datetime(last["ts"])).total_seconds() < 60:
                last["n"] = int(last.get("n", 1)) + 1  # the same change repeated within a minute is one line
                last["ts"] = dt_util.utcnow().isoformat(timespec="seconds")
                self._save()
                return
        self._seq += 1
        self.entries.append({
            "id": self._seq,
            "ts": dt_util.utcnow().isoformat(timespec="seconds"),
            "cat": cat,
            "action": action,
            "user_id": user_id,
            "user": _clip(user_name) if user_name else None,
            "detail": _clip(detail),
            "ok": bool(ok),
            **({"targets": targets} if targets else {}),
        })
        self._trim(cat in EVENT_CATS)
        self._save()

    def _trim(self, events: bool) -> None:
        """Each group keeps its own newest entries (house events 5000, administrative 2000)."""
        limit = MAX_EVENTS if events else MAX_ENTRIES
        group = [i for i, e in enumerate(self.entries) if (e["cat"] in EVENT_CATS) == events]
        if len(group) > limit:
            drop = set(group[: len(group) - limit])
            self.entries = [e for i, e in enumerate(self.entries) if i not in drop]

    @callback
    def record_session(self, user: Any) -> None:
        """A person opened INFINITIX (at most once every SESSION_GAP seconds)."""
        now = time.monotonic()
        if now - self._seen.get(user.id, -SESSION_GAP) < SESSION_GAP:
            return
        self._seen[user.id] = now
        self.record("access", "panel_open", user_id=user.id, user_name=user.name, detail="admin" if user.is_admin else "")

    @callback
    def record_command(self, user: Any, command: str, msg: dict[str, Any]) -> None:
        self.record("config", command, user_id=user.id, user_name=user.name, detail=target_of(msg))

    # ---- reading -------------------------------------------------------------------------------------------
    def list(self, cat: str | None = None, before: int | None = None, limit: int = 100) -> dict[str, Any]:
        rows = [e for e in self.entries if (not cat or e["cat"] == cat) and (before is None or e["id"] < before)]
        page = rows[-limit:][::-1]  # newest first
        return {"entries": page, "more": len(rows) > len(page), "total": len(self.entries), "max": MAX_EVENTS if cat in EVENT_CATS else MAX_ENTRIES}

    # ---- Home Assistant events -----------------------------------------------------------------------------
    async def async_start(self) -> None:
        await self._snapshot()
        self._started = time.monotonic()
        bus = self.hass.bus
        self._unsub += [
            bus.async_listen(EVENT_USER_ADDED, self._on_user_event),
            bus.async_listen(EVENT_USER_UPDATED, self._on_user_event),
            bus.async_listen(EVENT_USER_REMOVED, self._on_user_removed),
            bus.async_listen("call_service", self._on_service),
            bus.async_listen("state_changed", self._on_state),
            async_track_time_interval(self.hass, self._poll_tokens, POLL),
        ]

    @callback
    def async_stop(self) -> None:
        for off in self._unsub:
            off()
        self._unsub.clear()

    async def _snapshot(self) -> None:
        users = [u for u in await self.hass.auth.async_get_users() if not u.system_generated]
        self._users = {u.id: {"name": u.name, "admin": u.is_admin, "active": u.is_active} for u in users}
        self._tokens = {t.id: (u.id, t.token_type, t.client_name or t.client_id or "") for u in users for t in u.refresh_tokens.values()}

    async def _on_user_event(self, event: Event) -> None:
        uid = event.data.get("user_id")
        user = await self.hass.auth.async_get_user(uid) if uid else None
        if user is None or user.system_generated:
            return
        new = {"name": user.name, "admin": user.is_admin, "active": user.is_active}
        old = self._users.get(uid)
        self._users[uid] = new
        if old is None:
            self.record("users", "user_created", user_id=uid, user_name=user.name, detail="admin" if user.is_admin else "")
            return
        for field, label in (("name", "name"), ("admin", "admin"), ("active", "active")):
            if old[field] != new[field]:
                self.record("users", f"user_{label}_changed", user_id=uid, user_name=new["name"], detail=f"{old[field]} -> {new[field]}")

    async def _on_user_removed(self, event: Event) -> None:
        uid = event.data.get("user_id")
        old = self._users.pop(uid, None)
        if old is not None:
            self.record("users", "user_removed", user_id=uid, user_name=old["name"], detail="admin" if old["admin"] else "")

    @callback
    def _on_service(self, event: Event) -> None:
        data = event.data
        if data.get("domain") not in SECURITY_DOMAINS or not event.context.user_id:
            return
        sd = data.get("service_data") or {}
        ent = sd.get("entity_id")
        names = ent if isinstance(ent, list) else [ent] if ent else []
        # the alarm code / lock code is deliberately not read
        self.record("security", f"{data['domain']}.{data.get('service')}", user_id=event.context.user_id, detail=", ".join(str(n) for n in names[:3]))

    # ---- house events ----------------------------------------------------------------------------------------
    def _tracked(self) -> dict[str, Any]:
        mgr = self.hass.data.get(DOMAIN, {}).get("manager")
        return (getattr(mgr, "data", None) or {}).get("entities") or {}

    def _event(self, cat: str, action: str, eid: str, name: str, user_id: str | None) -> None:
        now = time.monotonic()
        if now - self._recent.get((action, eid), -1e9) < DEDUP:
            return
        self._recent[(action, eid)] = now
        if len(self._recent) > 500:
            self._recent = {k: v for k, v in self._recent.items() if now - v < DEDUP}
        self.record(cat, action, user_id=user_id, detail=name)

    @callback
    def _on_state(self, event: Event) -> None:
        data = event.data
        new, old = data.get("new_state"), data.get("old_state")
        eid = data.get("entity_id", "")
        if new is None or old is None or new.state == old.state:
            return
        domain = eid.split(".", 1)[0]
        name = new.attributes.get("friendly_name") or eid
        uid = event.context.user_id
        quiet = time.monotonic() - self._started < STARTUP_QUIET
        # a device of the app stopped answering / answers again (only devices the house actually uses; not while Home Assistant boots)
        if "unavailable" in (new.state, old.state):
            if quiet or eid not in self._tracked() or "unknown" in (new.state, old.state):
                return
            self._event("cameras" if domain == "camera" else "systems", "device_offline" if new.state == "unavailable" else "device_online", eid, name, None)
            return
        if old.state in ("unknown", None) or new.state == "unknown":
            return
        if domain == "alarm_control_panel":
            if new.state in ("triggered", "disarmed") or new.state.startswith("armed"):
                self._event("systems", f"alarm_{new.state}", eid, name, uid)
        elif domain == "lock":
            if new.state in ("locked", "unlocked", "jammed"):
                self._event("systems", f"lock_{new.state}", eid, name, uid)
        elif domain == "binary_sensor":
            dc = new.attributes.get("device_class")
            hit = classify(domain, dc, old.state, new.state)
            if hit:
                cat, _ = hit
                self._event("cameras" if cat == "camera" else "systems", "motion" if cat == "camera" else "door_open" if cat == "door" else cat, eid, name, None)
            elif dc in DOOR_CLASSES and (old.state, new.state) == ("on", "off"):
                self._event("systems", "door_closed", eid, name, None)

    def record_push(self, kind: str, message: str, results: dict[str, str]) -> None:
        """One line per push: which kind, to whom (phone service and owner) and whether Home Assistant accepted it."""
        owners: dict[str, str] = {}
        try:
            from .user_notify import phones_of

            for uid, u in self._users.items():
                for ph in phones_of(self.hass, uid):
                    owners[ph["service"]] = u["name"]
        except Exception:  # noqa: BLE001 - the log must never break a notification
            pass
        targets = [{"service": svc, "user": owners.get(svc, ""), "result": _clip(res)} for svc, res in sorted(results.items())]
        ok = bool(targets) and all(t["result"] == "ok" for t in targets)
        self.record("notifications", f"push_{kind or 'other'}", detail=message if kind in TEXT_KINDS else "", ok=ok, targets=targets[:12])

    async def _poll_tokens(self, _now: Any = None) -> None:
        """New refresh token = a new sign-in (or a new long-lived token); a vanished one = sign-out / revoked."""
        users = [u for u in await self.hass.auth.async_get_users() if not u.system_generated]
        current: dict[str, tuple[str, str, str]] = {}
        for u in users:
            for t in u.refresh_tokens.values():
                current[t.id] = (u.id, t.token_type, t.client_name or t.client_id or "")
        for tid, (uid, ttype, client) in current.items():
            if tid in self._tokens:
                continue
            if ttype == TOKEN_TYPE_LONG_LIVED_ACCESS_TOKEN:
                self.record("security", "token_created", user_id=uid, detail=client)
            elif ttype == TOKEN_TYPE_NORMAL:
                self.record("access", "login_new_device", user_id=uid, detail=client)
        for tid, (uid, ttype, client) in self._tokens.items():
            if tid in current:
                continue
            if ttype == TOKEN_TYPE_LONG_LIVED_ACCESS_TOKEN:
                self.record("security", "token_removed", user_id=uid, detail=client)
            elif ttype == TOKEN_TYPE_NORMAL and uid in self._users:
                self.record("access", "session_ended", user_id=uid, detail=client)
        self._tokens = current
