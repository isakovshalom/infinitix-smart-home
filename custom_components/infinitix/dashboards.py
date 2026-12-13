"""Dashboards (0.39.0, stage A): the data model, the safe first-run migration and the resolve logic.

Stored in its own file, ``.storage/infinitix.dashboards``; ``infinitix.config`` is only ever READ here (never written, and its
schema version is not raised).  Everything that decides something is a pure function so it can be tested without Home Assistant;
``DashboardStore`` is the thin layer that loads, validates and (once) creates the file.

Layout (schema 1)::

    {"schema": 1,
     "property": {"id", "name"},
     "dashboards": [{"id", "property_id", "name", "description", "status": "published"|"draft", "is_default",
                     "base_dashboard_id", "current_version_id", "created_at", "updated_at", "created_by", "content"}],
     "drafts": {dashboard_id: {"content", "saved_at", "saved_by"}},
     "versions": [{"version_id", "dashboard_id", "version_number", "version_type", "name", "comment", "protected",
                   "created_by", "created_at", "change_count", "schema_version", "content_hash", "parent_version_id",
                   "assets": [{"key", "image_ref", "sha256", "v"}], "content"}],
     "assignments": [{"assignment_id", "property_id", "dashboard_id", "user_id", "browser_id", "role", "device_name",
                      "device_profile", "kiosk_mode", "orientation_preference", "assignment_source", "locked",
                      "assigned_by", "last_seen", "created_at", "updated_at"}],
     "settings": {"versions_keep": 10, "protected_max": 3},
     "migration": {"state": "done", "source_config_version": int, "created_at": str}}

``content`` is what a dashboard IS: built-in views (type, order, visibility, icon, title), the default view, the colour scheme,
kiosk options and who may use it.  ``views[].config`` and ``content.extensions`` stay empty for now; a free card editor will
use them later without another migration.  Pictures are never copied: versions keep only references (``assets``).
"""

from __future__ import annotations

import copy
import hashlib
import json
import logging
import uuid
from typing import Any, Callable

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DASHBOARDS_CORRUPT_KEY, DASHBOARDS_KEY, DASHBOARDS_PRE_INIT_KEY, DASHBOARDS_VERSION, STORAGE_VERSION

_LOGGER = logging.getLogger(__name__)

VIEW_TYPES = ("home", "floors", "rooms", "cameras", "security", "energy", "settings")
DEFAULT_ICONS = {"home": "mdi:home", "floors": "mdi:layers", "rooms": "mdi:door", "cameras": "mdi:cctv",
                 "security": "mdi:shield-home", "energy": "mdi:lightning-bolt", "settings": "mdi:cog"}
PROFILES = ("mobile", "tablet", "desktop", "wall_tablet_kiosk", "technician")
VERSION_TYPES = ("draft", "manual_save", "published", "pre_upgrade_backup", "restore_point")
SOURCES = ("manual", "automatic")
ROLES = ("admin", "user")
DEFAULT_NAME = "ברירת מחדל"
INITIAL_VERSION_NAME = "לפני שדרוג מערכת הדשבורדים"
SETTINGS_LIMITS = {"versions_keep": (5, 30, 10), "protected_max": (0, 3, 3)}


def now_iso() -> str:
    return dt_util.utcnow().isoformat()


def new_id() -> str:
    return uuid.uuid4().hex


def content_hash(content: Any) -> str:
    return hashlib.sha256(json.dumps(content, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


# ---------------------------------------------------------------- building

def default_views() -> list[dict[str, Any]]:
    return [{"id": t, "type": t, "title": "", "icon": DEFAULT_ICONS[t], "visible": True, "order": i, "image_ref": None, "config": {}}
            for i, t in enumerate(VIEW_TYPES)]


def content_from_config(config: dict[str, Any] | None) -> dict[str, Any]:
    """The dashboard that describes the home exactly as it looks today.  READS the main config, never changes it."""
    config = config if isinstance(config, dict) else {}
    theme = config.get("theme") if isinstance(config.get("theme"), dict) else {}
    tablet = config.get("tablet") if isinstance(config.get("tablet"), dict) else {}
    return {
        "schema_version": 1,
        "views": default_views(),
        "default_view": "home",
        "theme": {"template": config.get("template") if isinstance(config.get("template"), str) else "classic",
                  "mode": theme.get("mode", "auto"), "accent": theme.get("accent"), "layout": theme.get("layout", "mosaic")},
        "kiosk": {"enabled": False, "hide_nav": bool(tablet.get("hide_nav"))},
        "permissions": {"view": []},  # empty: everybody signed in; else ["role:admin", "role:user", "user:<id>"]
        "assets": [],
        "extensions": {},
    }


def assets_from_config(config: dict[str, Any] | None) -> list[dict[str, Any]]:
    """References to the pictures that exist now (room / scenario / home / floor-plan).  No file is copied; a hash comes with G1."""
    images = (config or {}).get("images") if isinstance((config or {}).get("images"), dict) else {}
    out = []
    for key in sorted(images):
        v = images[key]
        if isinstance(v, dict) and (v.get("file") or v.get("scene")):
            out.append({"key": key, "image_ref": v.get("file"), "sha256": None, "v": v.get("v", 1)})
    return out


def build_initial(config: dict[str, Any] | None, *, now: str | None = None, make_id: Callable[[], str] = new_id) -> dict[str, Any]:
    now = now or now_iso()
    prop_id, dash_id, ver_id = make_id(), make_id(), make_id()
    content = content_from_config(config)
    name = config.get("home", {}).get("name") if isinstance((config or {}).get("home"), dict) else ""
    return {
        "schema": DASHBOARDS_VERSION,
        "property": {"id": prop_id, "name": name if isinstance(name, str) else ""},
        "dashboards": [{"id": dash_id, "property_id": prop_id, "name": DEFAULT_NAME, "description": "", "status": "published",
                        "is_default": True, "base_dashboard_id": None, "current_version_id": ver_id, "created_at": now,
                        "updated_at": now, "created_by": None, "content": content}],
        "drafts": {},
        "versions": [{"version_id": ver_id, "dashboard_id": dash_id, "version_number": 1, "version_type": "pre_upgrade_backup",
                      "name": INITIAL_VERSION_NAME, "comment": "", "protected": True, "created_by": None, "created_at": now,
                      "change_count": 0, "schema_version": content["schema_version"], "content_hash": content_hash(content),
                      "parent_version_id": None, "assets": assets_from_config(config), "content": copy.deepcopy(content)}],
        "assignments": [],
        "settings": {"versions_keep": SETTINGS_LIMITS["versions_keep"][2], "protected_max": SETTINGS_LIMITS["protected_max"][2]},
        "migration": {"state": "done", "source_config_version": STORAGE_VERSION, "created_at": now},
    }


# ---------------------------------------------------------------- validation

def validate(data: Any) -> list[str]:
    """Problems found in a loaded file (empty list: usable).  Strict about structure the resolve logic depends on."""
    if not isinstance(data, dict):
        return ["not an object"]
    errs: list[str] = []
    if data.get("schema") != DASHBOARDS_VERSION:
        errs.append(f"schema {data.get('schema')!r} is not {DASHBOARDS_VERSION}")
    prop = data.get("property")
    if not isinstance(prop, dict) or not isinstance(prop.get("id"), str) or not prop["id"]:
        errs.append("property.id missing")
    for key in ("dashboards", "versions", "assignments"):
        if not isinstance(data.get(key), list):
            errs.append(f"{key} is not a list")
    if not isinstance(data.get("drafts"), dict):
        errs.append("drafts is not an object")
    if errs:
        return errs
    ids = set()
    for d in data["dashboards"]:
        if not isinstance(d, dict) or not isinstance(d.get("id"), str) or not isinstance(d.get("content"), dict) or not isinstance(d["content"].get("views"), list):
            errs.append("a dashboard is malformed")
            continue
        if d["id"] in ids:
            errs.append(f"duplicate dashboard id {d['id']}")
        ids.add(d["id"])
    if not any(isinstance(d, dict) and d.get("is_default") for d in data["dashboards"]):
        errs.append("no default dashboard")
    vids = set()
    for v in data["versions"]:
        if not isinstance(v, dict) or not isinstance(v.get("version_id"), str) or v.get("dashboard_id") not in ids:
            errs.append("a version is malformed or orphaned")
            continue
        if v["version_id"] in vids:
            errs.append(f"duplicate version id {v['version_id']}")
        vids.add(v["version_id"])
    for a in data["assignments"]:
        if not isinstance(a, dict) or a.get("dashboard_id") not in ids:
            errs.append("an assignment points at a missing dashboard")
    return errs


def clamp_settings(raw: Any) -> dict[str, int]:
    raw = raw if isinstance(raw, dict) else {}
    out = {}
    for k, (lo, hi, default) in SETTINGS_LIMITS.items():
        v = raw.get(k)
        out[k] = default if isinstance(v, bool) or not isinstance(v, int) else max(lo, min(hi, v))
    return out


# ---------------------------------------------------------------- resolve

def profile_from_traits(traits: Any) -> str | None:
    """A SUGGESTION only (never applied by itself).  Screen traits, not the browser's name.  None when the traits are unusable.

    phone <= 600 px wide, tablet 601-1024, desktop above (a touch-only screen up to 1366 px counts as a tablet).  Rotation or a
    resized window can change the answer, which is why the answer is never applied by itself.  A wall tablet (kiosk) and the
    technician profile are chosen by a person, never guessed."""
    if not isinstance(traits, dict):
        return None
    w = traits.get("width")
    if isinstance(w, bool) or not isinstance(w, (int, float)) or w <= 0:
        return None
    coarse_no_hover = traits.get("pointer") == "coarse" and traits.get("hover") is False
    if w <= 600:
        return "mobile"
    if w <= 1024 or (coarse_no_hover and w <= 1366):  # a large tablet in landscape is still a tablet
        return "tablet"
    return "desktop"


def may_view(dashboard: dict[str, Any], user_id: str, is_admin: bool) -> bool:
    allowed = ((dashboard.get("content") or {}).get("permissions") or {}).get("view") or []
    if not allowed:
        return True
    return f"user:{user_id}" in allowed or ("role:admin" if is_admin else "role:user") in allowed


def safe_default(config: dict[str, Any] | None) -> dict[str, Any]:
    """What is shown when nothing stored can be used: today's home, built in memory from the main config."""
    return {"id": None, "name": DEFAULT_NAME, "content": content_from_config(config), "is_default": True}


def resolve(data: dict[str, Any] | None, config: dict[str, Any] | None, *, user_id: str, is_admin: bool,
            browser_id: str | None = None, traits: Any = None) -> dict[str, Any]:
    """Which dashboard this person gets on this device.

    Order: 1 device (browser_id) assignment, 2 user assignment, 3 role assignment, 4 the property's default, 5 safe default.
    The screen-based profile is returned as ``suggestion`` and never changes ``dashboard`` by itself.  A dashboard that is
    missing, a draft or not allowed for this person is skipped, so nobody (an administrator included) is locked out."""
    if not isinstance(data, dict) or validate(data):
        return {"dashboard": safe_default(config), "source": "safe_default", "degraded": True, "suggestion": None, "assignment": None}
    by_id = {d["id"]: d for d in data["dashboards"]}

    def usable(did: str | None) -> dict[str, Any] | None:
        d = by_id.get(did)
        if d and d.get("status") == "published" and may_view(d, user_id, is_admin):
            return d
        return None

    def pick(pred: Callable[[dict[str, Any]], bool], source: str) -> dict[str, Any] | None:
        for a in data["assignments"]:
            if pred(a) and (d := usable(a["dashboard_id"])):
                return {"dashboard": d, "source": source, "degraded": False, "assignment": _public_assignment(a)}
        return None

    found = None
    if browser_id:
        found = pick(lambda a: a.get("browser_id") == browser_id and not a.get("user_id"), "device")
    found = found or pick(lambda a: bool(user_id) and a.get("user_id") == user_id and not a.get("browser_id"), "user")
    found = found or pick(lambda a: a.get("role") == ("admin" if is_admin else "user") and not a.get("user_id") and not a.get("browser_id"), "role")
    if not found:
        d = usable(next((x["id"] for x in data["dashboards"] if x.get("is_default")), None))
        found = {"dashboard": d, "source": "property_default", "degraded": False, "assignment": None} if d else \
                {"dashboard": safe_default(config), "source": "safe_default", "degraded": True, "assignment": None}
    suggestion = None
    prof = profile_from_traits(traits)
    if prof and found["source"] in ("property_default", "safe_default"):
        match = next((d for d in data["dashboards"] if d.get("status") == "published" and may_view(d, user_id, is_admin)
                      and prof in ((d.get("content") or {}).get("device_profiles") or []) and d["id"] != (found["dashboard"] or {}).get("id")), None)
        suggestion = {"profile": prof, "dashboard_id": match["id"] if match else None, "dashboard_name": match["name"] if match else None}
    found["suggestion"] = suggestion
    return found


def _public_assignment(a: dict[str, Any]) -> dict[str, Any]:
    return {k: a.get(k) for k in ("assignment_id", "device_name", "device_profile", "kiosk_mode", "orientation_preference", "locked")}


def summary(d: dict[str, Any], data: dict[str, Any]) -> dict[str, Any]:
    """A dashboard without its content (for lists)."""
    out = {k: d.get(k) for k in ("id", "property_id", "name", "description", "status", "is_default", "base_dashboard_id", "current_version_id", "created_at", "updated_at", "created_by")}
    out["has_draft"] = d["id"] in data.get("drafts", {})
    out["versions"] = sum(1 for v in data.get("versions", []) if v.get("dashboard_id") == d["id"])
    return out


def version_summary(v: dict[str, Any]) -> dict[str, Any]:
    """A version without its content or asset list: history screens must stay light."""
    out = {k: v.get(k) for k in ("version_id", "dashboard_id", "version_number", "version_type", "name", "comment", "protected", "created_by", "created_at", "change_count", "schema_version", "content_hash", "parent_version_id")}
    out["asset_count"] = len(v.get("assets") or [])
    return out


# ---------------------------------------------------------------- the store

class DashboardStore:
    """Loads ``infinitix.dashboards``, creates it once, and never lets a failure reach the rest of the integration.

    state: "ok" (usable), "created" (made now), "recovered" (made now because the old file was unreadable; the old one is kept
    aside), "degraded" (unreadable or not creatable: the old structure keeps working and
    ``resolve`` answers with the safe default).  A damaged file is copied to ``infinitix.dashboards.corrupt`` and is not overwritten."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, DASHBOARDS_VERSION, DASHBOARDS_KEY)
        self.data: dict[str, Any] | None = None
        self.state = "new"
        self.problems: list[str] = []

    async def async_load(self, config: dict[str, Any]) -> None:
        try:
            stored = await self._store.async_load()
        except Exception as err:  # noqa: BLE001 - a damaged or unreadable file must never stop the integration
            _LOGGER.warning("infinitix.dashboards could not be read (%s); the previous structure keeps working", err)
            self.state, self.problems = "degraded", [f"unreadable: {err}"]
            return
        if stored is not None:
            self.problems = validate(stored)
            if self.problems:
                _LOGGER.warning("infinitix.dashboards is damaged (%s); left untouched, safe default in use", "; ".join(self.problems[:3]))
                try:
                    await Store(self.hass, 1, DASHBOARDS_CORRUPT_KEY).async_save({"copied_at": now_iso(), "data": stored})
                except Exception:  # noqa: BLE001
                    _LOGGER.exception("could not keep a copy of the damaged dashboards file")
                self.state = "degraded"
                return
            self.data, self.state = stored, "ok"
            return
        await self._create(config)
        # Home Assistant's own Store sets a file with broken JSON aside as ``<key>.corrupt.<time>`` and then reports "no file".
        # Say so (in ``status``) instead of letting a silent fresh start look like a normal first run.
        try:
            aside = await self.hass.async_add_executor_job(self._set_aside)
        except Exception:  # noqa: BLE001
            aside = []
        if aside and self.state == "created":
            self.problems = [f"the previous file was unreadable and was set aside as {aside[-1]}; a new default was created"]
            self.state = "recovered"

    def _set_aside(self) -> list[str]:
        from pathlib import Path

        folder = Path(self.hass.config.path(".storage"))
        return sorted(p.name for p in folder.glob(f"{DASHBOARDS_KEY}.corrupt.*"))

    async def _create(self, config: dict[str, Any]) -> None:
        """First run only.  Backup first, then one atomic write (HA's Store writes a temp file and renames it)."""
        try:
            data = build_initial(config)
            backup = Store(self.hass, 1, DASHBOARDS_PRE_INIT_KEY)
            if await backup.async_load() is None:
                await backup.async_save({"saved_at": now_iso(), "config_version": STORAGE_VERSION,
                                         "theme": copy.deepcopy(config.get("theme")), "template": config.get("template"),
                                         "tablet": copy.deepcopy(config.get("tablet")), "home": copy.deepcopy(config.get("home")),
                                         "images": copy.deepcopy(config.get("images"))})
            await self._store.async_save(data)
        except Exception as err:  # noqa: BLE001
            _LOGGER.exception("could not create infinitix.dashboards (%s); the previous structure keeps working", err)
            self.state, self.problems, self.data = "degraded", [f"not created: {err}"], None
            return
        self.data, self.state = data, "created"

    def status(self) -> dict[str, Any]:
        d = self.data or {}
        return {"state": self.state, "problems": self.problems[:5], "schema": d.get("schema"),
                "dashboards": len(d.get("dashboards", [])), "versions": len(d.get("versions", [])),
                "assignments": len(d.get("assignments", [])), "settings": d.get("settings"), "migration": d.get("migration")}
