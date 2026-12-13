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

import asyncio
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
VERSION_TYPES = ("draft", "manual_save", "published", "pre_upgrade_backup", "pre_publish_backup", "restore_point")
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
        "settings": {"versions_keep": SETTINGS_LIMITS["versions_keep"][2], "protected_max": SETTINGS_LIMITS["protected_max"][2], "runtime_enabled": False},
        "devices": [],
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


SUPPORTED_SCHEMA = 1
LAST_SEEN_EVERY = 900  # seconds: a device's last_seen is written at most this often
MAX_DEVICES = 200
BROWSER_ID_RE = __import__("re").compile(r"^[A-Za-z0-9_\-]{16,64}$")


def normalize(data: dict[str, Any]) -> dict[str, Any]:
    """Fill fields that later stages added (a file written by an older version loads unchanged otherwise)."""
    data.setdefault("devices", [])
    data.setdefault("deleted", [])
    st = data.setdefault("settings", {})
    st.setdefault("runtime_enabled", False)  # the server-side feature flag: off after every update until an administrator turns it on
    return data


def dashboard_health(data: dict[str, Any], d: dict[str, Any] | None, user_id: str, is_admin: bool) -> str | None:
    """Why this dashboard must NOT be applied now, or None when it may.  Drafts are never applied: only the published content,
    which has to match its published version."""
    if d is None:
        return "missing"
    if d.get("status") != "published" or not d.get("current_version_id"):
        return "no_published_version"
    ver = next((v for v in data["versions"] if v.get("version_id") == d["current_version_id"] and v.get("dashboard_id") == d["id"]), None)
    c = d.get("content")
    if ver is None or not isinstance(c, dict) or ver.get("content_hash") != content_hash(c):
        return "corrupt"
    if c.get("schema_version") != SUPPORTED_SCHEMA:
        return "schema_unsupported"
    views = c.get("views")
    if not isinstance(views, list) or any(not isinstance(v, dict) or v.get("type") not in VIEW_TYPES for v in views):
        return "unknown_view_type"
    visible = [v for v in views if v.get("visible")]
    if not visible:
        return "no_visible_view"
    if not any(v.get("id") == c.get("default_view") for v in visible):
        return "default_view_invalid"
    if not may_view(d, user_id, is_admin):
        return "not_allowed"
    return None


def resolve(data: dict[str, Any] | None, config: dict[str, Any] | None, *, user_id: str, is_admin: bool,
            browser_id: str | None = None, traits: Any = None, only: str | None = None) -> dict[str, Any]:
    """Which dashboard this person gets on this device.

    Order: 1 device (browser_id) assignment, 2 user assignment, 3 role assignment, 4 the property's default dashboard, then the
    existing INFINITIX layout (``source`` "legacy_layout", nothing applied).  The screen-based profile is only a ``suggestion``.
    A dashboard that is missing, unpublished, damaged, of an unknown schema, without a usable view or not allowed for this person is
    skipped (``fallback_used`` and ``reason`` say why), so nobody is locked out.  ``only``: preview of one dashboard (published content)."""
    out = {"dashboard": None, "source": "legacy_layout", "reason": "no_dashboard", "fallback_used": True, "assignment": None, "suggestion": None,
           "degraded": True}
    if not isinstance(data, dict) or validate(data):
        out["reason"] = "store_unavailable"
        out["dashboard"] = safe_default(config)
        return out
    by_id = {d["id"]: d for d in data["dashboards"]}
    if only:
        d = by_id.get(only)
        why = dashboard_health(data, d, user_id, is_admin)
        if why:
            return {**out, "reason": f"preview_{why}", "dashboard": safe_default(config)}
        return {**out, "dashboard": d, "source": "preview", "reason": "preview", "fallback_used": False, "degraded": False}
    skipped: str | None = None

    def pick(pred: Callable[[dict[str, Any]], bool], source: str) -> dict[str, Any] | None:
        nonlocal skipped
        for a in data["assignments"]:
            if not pred(a):
                continue
            why = dashboard_health(data, by_id.get(a["dashboard_id"]), user_id, is_admin)
            if why is None:
                return {**out, "dashboard": by_id[a["dashboard_id"]], "source": source, "reason": f"assigned_{source}", "fallback_used": False,
                        "degraded": False, "assignment": _public_assignment(a)}
            skipped = skipped or why
        return None

    found = None
    if browser_id:
        found = pick(lambda a: a.get("browser_id") == browser_id and not a.get("user_id"), "device")
    found = found or pick(lambda a: bool(user_id) and a.get("user_id") == user_id and not a.get("browser_id"), "user")
    found = found or pick(lambda a: a.get("role") == ("admin" if is_admin else "user") and not a.get("user_id") and not a.get("browser_id"), "role")
    if not found:
        dflt = next((x for x in data["dashboards"] if x.get("is_default")), None)
        why = dashboard_health(data, dflt, user_id, is_admin)
        if why is None:
            found = {**out, "dashboard": dflt, "source": "property_default", "reason": "property_default", "fallback_used": skipped is not None,
                     "degraded": False}
            if skipped:
                found["reason"] = f"assignment_{skipped}"
        else:
            found = {**out, "dashboard": safe_default(config), "reason": f"default_{why}" if not skipped else f"assignment_{skipped}"}
    elif skipped:
        found["fallback_used"], found["reason"] = True, f"assignment_{skipped}"
    prof = profile_from_traits(traits)
    if prof and found["source"] in ("property_default", "legacy_layout"):
        match = next((d for d in data["dashboards"] if dashboard_health(data, d, user_id, is_admin) is None
                      and prof in ((d.get("content") or {}).get("device_profiles") or []) and d["id"] != (found["dashboard"] or {}).get("id")), None)
        found["suggestion"] = {"profile": prof, "dashboard_id": match["id"] if match else None, "dashboard_name": match["name"] if match else None}
    return found


def resolve_version_preview(data, config, vid, user_id, is_admin):
    """Read-only look at one stored version (technician preview).  The version must match its own hash, like a published one."""
    out = {"dashboard": None, "source": "legacy_layout", "reason": "no_dashboard", "fallback_used": True, "assignment": None, "suggestion": None, "degraded": True}
    if not isinstance(data, dict) or validate(data):
        return {**out, "reason": "store_unavailable", "dashboard": safe_default(config)}
    v = next((x for x in data["versions"] if x.get("version_id") == vid), None)
    d = next((x for x in data["dashboards"] if v and x["id"] == v.get("dashboard_id")), None)
    if v is None or d is None:
        return {**out, "reason": "preview_missing", "dashboard": safe_default(config)}
    if v.get("content_hash") != content_hash(v.get("content")):
        return {**out, "reason": "preview_corrupt", "dashboard": safe_default(config)}
    fake = {**d, "content": v["content"], "current_version_id": v["version_id"], "status": "published", "name": f"{d['name']} · v{v['version_number']}"}
    probe = {**data, "dashboards": [fake], "versions": data["versions"]}
    why = dashboard_health(probe, fake, user_id, is_admin)
    if why:
        return {**out, "reason": f"preview_{why}", "dashboard": safe_default(config)}
    return {**out, "dashboard": fake, "source": "preview", "reason": "preview", "fallback_used": False, "degraded": False}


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
        self._lock = asyncio.Lock()
        self.requests: dict[str, Any] = {}  # request_id -> answer of a publish already done (double click / retry)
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
            raw_stored = stored
            if isinstance(stored, dict):  # fill fields later stages added, on a copy: a damaged file is never touched
                stored = normalize(copy.deepcopy(stored))
            self.problems = validate(stored)
            if self.problems:
                _LOGGER.warning("infinitix.dashboards is damaged (%s); left untouched, safe default in use", "; ".join(self.problems[:3]))
                try:
                    await Store(self.hass, 1, DASHBOARDS_CORRUPT_KEY).async_save({"copied_at": now_iso(), "data": raw_stored})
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

    async def async_mutate(self, fn: Callable[[dict[str, Any]], Any]) -> Any:
        """Apply ``fn`` to a COPY of the data and keep the result only when it was written.  A refused change (DashboardError) or a
        failed write therefore leaves the live data exactly as it was."""
        if self.data is None or self.state == "degraded":
            raise DashboardError("unavailable", "dashboards store is not usable")
        async with self._lock:  # one change at a time: two clicks cannot interleave
            work = copy.deepcopy(self.data)
            result = fn(work)
            problems = validate(work)
            if problems:
                raise DashboardError("invalid", "the change would leave the dashboards inconsistent: " + problems[0])
            await self._store.async_save(work)  # atomic file write; if it raises, self.data is untouched
            self.data = work
            return result

    def status(self) -> dict[str, Any]:
        d = self.data or {}
        return {"state": self.state, "problems": self.problems[:5], "schema": d.get("schema"),
                "dashboards": len(d.get("dashboards", [])), "versions": len(d.get("versions", [])),
                "assignments": len(d.get("assignments", [])), "settings": d.get("settings"), "migration": d.get("migration")}


# ---------------------------------------------------------------- stage B: changing dashboards (pure functions on the data)

MAX_DASHBOARDS, MAX_NAME, MAX_DESC = 30, 60, 300
THEME_MODES = ("auto", "light", "dark")
LAYOUTS = ("mosaic", "rows", "rail", "stage")
ICON_RE = __import__("re").compile(r"^mdi:[a-z0-9\-]{1,60}$")
ACCENT_RE = __import__("re").compile(r"^#[0-9a-fA-F]{6}$")
VIEW_ID_RE = __import__("re").compile(r"^[A-Za-z0-9_\-]{1,40}$")
PERM_RE = __import__("re").compile(r"^(role:(admin|user)|user:[A-Za-z0-9_\-]{1,64})$")


class DashboardError(ValueError):
    """A refused change.  ``code`` is a short machine-readable reason; the message is safe to show."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def _text(v: Any, limit: int) -> str:
    return " ".join(v.split())[:limit] if isinstance(v, str) else ""


def clean_content(raw: Any, base: dict[str, Any]) -> dict[str, Any]:
    """A dashboard's content as a client may send it: only known fields, every value checked, nothing trusted.

    ``base`` supplies what the client may not change in this stage (assets, extensions, schema version, and any field that is
    left out).  Raises DashboardError."""
    from .prefs import TEMPLATES

    if not isinstance(raw, dict):
        raise DashboardError("invalid", "content must be an object")
    out = copy.deepcopy(base)
    if "views" in raw:
        views, seen, ids = [], set(), set()
        if not isinstance(raw["views"], list):
            raise DashboardError("invalid", "views must be a list")
        for i, v in enumerate(raw["views"]):
            if not isinstance(v, dict) or v.get("type") not in VIEW_TYPES:
                raise DashboardError("invalid", "unknown view type")
            t = v["type"]
            if t in seen:
                raise DashboardError("invalid", f"view {t} appears twice")
            seen.add(t)
            icon = v.get("icon")
            if not isinstance(icon, str) or not ICON_RE.match(icon):
                icon = DEFAULT_ICONS[t]  # an invalid icon falls back to the view's own icon
            vid = v.get("id") if isinstance(v.get("id"), str) and VIEW_ID_RE.match(v["id"]) else t
            if vid in ids:
                raise DashboardError("invalid", "two views have the same id")
            ids.add(vid)
            ref = v.get("image_ref")
            views.append({"id": vid, "type": t, "title": _text(v.get("title"), 40), "icon": icon, "visible": v.get("visible") is not False,
                          "order": i, "image_ref": ref if isinstance(ref, str) and len(ref) <= 80 else None,
                          "config": v["config"] if isinstance(v.get("config"), dict) and not v["config"] else {}})
        if seen != set(VIEW_TYPES):
            raise DashboardError("invalid", "all built-in views must be listed (hide the ones that are not wanted)")
        if not any(v["visible"] for v in views):
            raise DashboardError("invalid", "at least one view must stay visible")
        out["views"] = views
    visible = [v["id"] for v in out["views"] if v.get("visible")]
    dv = raw.get("default_view", out.get("default_view"))
    if dv not in {v["id"] for v in out["views"]}:
        dv = visible[0]  # a stale pointer (e.g. after the views were replaced) falls back to the first visible view
    if dv not in visible:
        raise DashboardError("default_hidden", "the default view is hidden: choose another default view first")
    out["default_view"] = dv
    if isinstance(raw.get("theme"), dict):
        th, cur = raw["theme"], out["theme"]
        out["theme"] = {"template": th.get("template") if th.get("template") in TEMPLATES else cur.get("template", "classic"),
                        "mode": th.get("mode") if th.get("mode") in THEME_MODES else cur.get("mode", "auto"),
                        "accent": th.get("accent") if isinstance(th.get("accent"), str) and ACCENT_RE.match(th["accent"]) else (None if "accent" in th and th["accent"] in (None, "") else cur.get("accent")),
                        "layout": th.get("layout") if th.get("layout") in LAYOUTS else cur.get("layout", "mosaic")}
    if isinstance(raw.get("kiosk"), dict):
        out["kiosk"] = {"enabled": raw["kiosk"].get("enabled") is True, "hide_nav": raw["kiosk"].get("hide_nav") is True}
    if isinstance(raw.get("permissions"), dict):
        lst = raw["permissions"].get("view")
        if not isinstance(lst, list) or not all(isinstance(x, str) and PERM_RE.match(x) for x in lst):
            raise DashboardError("invalid", "view permissions must be role:admin, role:user or user:<id>")
        out["permissions"] = {"view": list(dict.fromkeys(lst))[:50]}
    if "device_profiles" in raw:
        lst = raw["device_profiles"]
        if not isinstance(lst, list) or not all(x in PROFILES for x in lst):
            raise DashboardError("invalid", "unknown device profile")
        out["device_profiles"] = list(dict.fromkeys(lst))
    return out


def count_changes(a: Any, b: Any) -> int:
    """How many leaf values differ between two contents (0 = identical).  Used for the version's ``change_count``."""
    if isinstance(a, dict) and isinstance(b, dict):
        return sum(count_changes(a.get(k), b.get(k)) for k in set(a) | set(b))
    if isinstance(a, list) and isinstance(b, list):
        return sum(count_changes(x, y) for x, y in zip(a, b)) + abs(len(a) - len(b))
    return 0 if a == b else 1


def find(data: dict[str, Any], did: str) -> dict[str, Any]:
    d = next((x for x in data["dashboards"] if x["id"] == did), None)
    if d is None:
        raise DashboardError("not_found", "no such dashboard")
    return d


def _name(data: dict[str, Any], raw: Any, *, ignore: str | None = None) -> str:
    name = _text(raw, MAX_NAME)
    if not name:
        raise DashboardError("invalid", "a name is required")
    if any(x["name"].casefold() == name.casefold() and x["id"] != ignore for x in data["dashboards"]):
        raise DashboardError("duplicate_name", "a dashboard with this name already exists")
    return name


def _fresh_view_ids(content: dict[str, Any], make_id: Callable[[], str]) -> None:
    """A copy gets its own view ids (the default-view pointer follows)."""
    remap = {}
    for v in content["views"]:
        remap[v["id"]] = v["id"] = "v" + make_id()[:10]
    content["default_view"] = remap.get(content.get("default_view"), content["views"][0]["id"])


def op_create(data, name, description, base_id, user_id, *, now=None, make_id=new_id):
    """A new dashboard (always a draft until published): a copy of ``base_id`` (duplicate) or of the default dashboard."""
    now = now or now_iso()
    if len(data["dashboards"]) >= MAX_DASHBOARDS:
        raise DashboardError("limit", f"at most {MAX_DASHBOARDS} dashboards")
    name = _name(data, name)
    base = find(data, base_id) if base_id else next(x for x in data["dashboards"] if x.get("is_default"))
    d = {"id": make_id(), "property_id": data["property"]["id"], "name": name, "description": _text(description, MAX_DESC), "status": "draft",
         "is_default": False, "base_dashboard_id": base["id"], "current_version_id": None, "created_at": now, "updated_at": now,
         "created_by": user_id, "content": copy.deepcopy(base["content"])}
    d["content"]["permissions"] = {"view": []}  # a copy is not private just because its source was
    d["content"].pop("device_profiles", None)
    _fresh_view_ids(d["content"], make_id)
    data["dashboards"].append(d)
    return d


def op_update_meta(data, did, name, description, *, now=None):
    d = find(data, did)
    if name is not None:
        d["name"] = _name(data, name, ignore=did)
    if description is not None:
        d["description"] = _text(description, MAX_DESC)
    d["updated_at"] = now or now_iso()
    return d


def op_set_default(data, did, *, now=None):
    d = find(data, did)
    if d["status"] != "published":
        raise DashboardError("not_published", "only a published dashboard can be the default")
    if (d["content"].get("permissions") or {}).get("view"):
        raise DashboardError("restricted", "the default dashboard must be open to everybody")
    for x in data["dashboards"]:
        x["is_default"] = x["id"] == did
    d["updated_at"] = now or now_iso()
    return d


def op_delete(data, did, confirm_name, user_id, *, now=None):
    """Soft delete: the dashboard, its versions and its draft move to ``deleted`` (the 10 newest are kept) so nothing is lost at once."""
    d = find(data, did)
    if confirm_name != d["name"]:
        raise DashboardError("confirm_name", "type the dashboard's name to confirm")
    if len(data["dashboards"]) <= 1:
        raise DashboardError("last_dashboard", "the only dashboard of the home cannot be deleted")
    if d.get("is_default"):
        raise DashboardError("is_default", "the default dashboard cannot be deleted: choose another default first")
    if any(a.get("dashboard_id") == did for a in data["assignments"]):
        raise DashboardError("assigned", "this dashboard is assigned to: " + ", ".join(affected_by(data, did)) + ". Remove the assignments first")
    if any(v["dashboard_id"] == did and v.get("protected") for v in data["versions"]):
        raise DashboardError("protected", "this dashboard has a protected version: release the protection first")
    data.setdefault("deleted", []).append({"dashboard": d, "versions": [v for v in data["versions"] if v["dashboard_id"] == did],
                                           "draft": data["drafts"].get(did), "deleted_at": now or now_iso(), "deleted_by": user_id})
    del data["deleted"][:-10]
    data["dashboards"] = [x for x in data["dashboards"] if x["id"] != did]
    data["versions"] = [v for v in data["versions"] if v["dashboard_id"] != did]
    data["drafts"].pop(did, None)
    return d


def op_draft_save(data, did, raw_content, user_id, *, now=None):
    """Autosave.  Never creates a version.  A draft identical to the live content is dropped (nothing to publish)."""
    d = find(data, did)
    base = (data["drafts"].get(did) or {}).get("content") or d["content"]
    content = clean_content(raw_content, base)
    if content == d["content"] and d["status"] == "published":
        data["drafts"].pop(did, None)
        return None
    data["drafts"][did] = {"content": content, "saved_at": now or now_iso(), "saved_by": user_id}
    return data["drafts"][did]


def op_draft_discard(data, did):
    find(data, did)
    data["drafts"].pop(did, None)


def prune_versions(data, did):
    """Keep at most ``versions_keep`` regular versions of a dashboard: delete the oldest regular ones.  Never a protected version
    or the live one.  A child of a deleted version is re-linked to the deleted version's own parent."""
    keep = clamp_settings(data.get("settings"))["versions_keep"]
    d = find(data, did)
    regular = sorted((v for v in data["versions"] if v["dashboard_id"] == did and not v.get("protected")), key=lambda v: v["version_number"])
    drop = [v for v in regular if v["version_id"] != d.get("current_version_id")][: max(0, len(regular) - keep)]
    gone = {v["version_id"]: v.get("parent_version_id") for v in drop}
    data["versions"] = [v for v in data["versions"] if v["version_id"] not in gone]
    for v in data["versions"]:
        while v.get("parent_version_id") in gone:
            v["parent_version_id"] = gone[v["parent_version_id"]]
    return len(drop)


def op_publish(data, did, name, comment, user_id, assets, *, now=None, make_id=new_id):
    """Publish the draft: first a restore point of what is live (when something was live), then the new published version."""
    now = now or now_iso()
    d = find(data, did)
    draft = data["drafts"].get(did)
    if draft is None and d["status"] == "published":
        raise DashboardError("nothing_to_publish", "there is no draft to publish")
    new = copy.deepcopy(draft["content"]) if draft else copy.deepcopy(d["content"])
    nums = [v["version_number"] for v in data["versions"] if v["dashboard_id"] == did]
    n = max(nums, default=0)
    parent = d.get("current_version_id")
    if d["status"] == "published":
        n += 1
        rp = {"version_id": make_id(), "dashboard_id": did, "version_number": n, "version_type": "pre_publish_backup", "name": "גיבוי לפני פרסום", "comment": "",
              "protected": False, "created_by": user_id, "created_at": now, "change_count": 0, "schema_version": d["content"].get("schema_version", 1),
              "content_hash": content_hash(d["content"]), "parent_version_id": parent, "assets": copy.deepcopy(assets), "content": copy.deepcopy(d["content"])}
        data["versions"].append(rp)
        parent = rp["version_id"]
    n += 1
    ver = {"version_id": make_id(), "dashboard_id": did, "version_number": n, "version_type": "published", "name": _text(name, 80), "comment": _text(comment, 300),
           "protected": False, "created_by": user_id, "created_at": now, "change_count": count_changes(d["content"], new) if d["status"] == "published" else 0,
           "schema_version": new.get("schema_version", 1), "content_hash": content_hash(new), "parent_version_id": parent,
           "assets": copy.deepcopy(assets), "content": copy.deepcopy(new)}
    data["versions"].append(ver)
    d.update(content=new, status="published", current_version_id=ver["version_id"], updated_at=now)
    data["drafts"].pop(did, None)
    pruned = prune_versions(data, did)
    return ver, pruned


# ---------------------------------------------------------------- stage D: versions (save as, protect, restore)

def find_version(data, vid, did=None):
    v = next((x for x in data["versions"] if x.get("version_id") == vid and (did is None or x.get("dashboard_id") == did)), None)
    if v is None:
        raise DashboardError("not_found", "no such version")
    return v


def _new_version(data, d, vtype, name, comment, content, assets, user_id, now, make_id):
    n = max((v["version_number"] for v in data["versions"] if v["dashboard_id"] == d["id"]), default=0) + 1
    ver = {"version_id": make_id(), "dashboard_id": d["id"], "version_number": n, "version_type": vtype, "name": _text(name, 80), "comment": _text(comment, 300),
           "protected": False, "created_by": user_id, "created_at": now, "change_count": count_changes(d["content"], content),
           "schema_version": content.get("schema_version", 1), "content_hash": content_hash(content), "parent_version_id": d.get("current_version_id"),
           "assets": copy.deepcopy(assets), "content": copy.deepcopy(content)}
    data["versions"].append(ver)
    return ver


def protected_count(data, did) -> int:
    return sum(1 for v in data["versions"] if v["dashboard_id"] == did and v.get("protected"))


def op_save_as(data, did, name, comment, user_id, assets, *, now=None, make_id=new_id):
    """A named snapshot of the draft (or, with no draft, of the live content).  Does not publish and does not touch the draft."""
    d = find(data, did)
    name = _text(name, 80)
    if not name:
        raise DashboardError("name_required", "a saved version needs a name")
    draft = data["drafts"].get(did)
    ver = _new_version(data, d, "manual_save", name, comment, (draft or {}).get("content") or d["content"], assets, user_id, now or now_iso(), make_id)
    return ver, prune_versions(data, did)


def op_version_update(data, did, vid, name, comment):
    v = find_version(data, vid, did)
    if name is not None:
        if not _text(name, 80):
            raise DashboardError("name_required", "a version needs a name")
        v["name"] = _text(name, 80)
    if comment is not None:
        v["comment"] = _text(comment, 300)
    return v


def op_protect(data, did, vid, protected: bool):
    """Protect (kept by clean-up, cannot be deleted) or release.  At most ``protected_max`` protected versions per dashboard."""
    v = find_version(data, vid, did)
    if bool(v.get("protected")) == bool(protected):
        return v
    if protected and protected_count(data, did) >= clamp_settings(data.get("settings"))["protected_max"]:
        raise DashboardError("protected_limit", "the protected limit is reached: release a protected version first")
    v["protected"] = bool(protected)
    return v


def op_version_delete(data, did, vid):
    d = find(data, did)
    v = find_version(data, vid, did)
    if v.get("protected"):
        raise DashboardError("protected", "this version is protected: release the protection first")
    if v["version_id"] == d.get("current_version_id"):
        raise DashboardError("version_live", "the live version cannot be deleted")
    data["versions"] = [x for x in data["versions"] if x["version_id"] != vid]
    for x in data["versions"]:
        if x.get("parent_version_id") == vid:
            x["parent_version_id"] = v.get("parent_version_id")
    return v


def assets_changed(v, current_assets) -> list[str]:
    """Image keys whose image was replaced (or removed) since the version was saved: a restore cannot bring those back."""
    now = {a["key"]: a for a in current_assets}
    out = []
    for a in v.get("assets") or []:
        c = now.get(a["key"])
        if c is None or c.get("v") != a.get("v") or c.get("image_ref") != a.get("image_ref"):
            out.append(a["key"])
    return out


def op_restore(data, did, vid, user_id, current_assets, *, now=None, make_id=new_id):
    """Restore = a draft.  First a restore point of what is live (skipped when the newest version already is exactly that), plus a
    restore point of an existing draft that would be overwritten.  Nothing is published: the person previews and publishes separately."""
    now = now or now_iso()
    d = find(data, did)
    target = find_version(data, vid, did)
    if d["status"] != "published":
        raise DashboardError("nothing_live", "publish the dashboard once before restoring a version")
    made = []
    newest = max((v for v in data["versions"] if v["dashboard_id"] == did), key=lambda v: v["version_number"])
    if not (newest["version_type"] == "restore_point" and newest["content_hash"] == content_hash(d["content"])) and target["version_id"] != d.get("current_version_id"):
        made.append(_new_version(data, d, "restore_point", "נקודת שחזור לפני שחזור", "", d["content"], current_assets, user_id, now, make_id))
    draft = data["drafts"].get(did)
    stored = {v["content_hash"] for v in data["versions"] if v["dashboard_id"] == did}
    if draft and draft["content"] != d["content"] and content_hash(draft["content"]) not in stored:  # a draft that equals a stored version loses nothing
        made.append(_new_version(data, d, "restore_point", "טיוטה לפני שחזור", "", draft["content"], current_assets, user_id, now, make_id))
    content = clean_content(copy.deepcopy(target["content"]), d["content"])
    if content == d["content"]:
        data["drafts"].pop(did, None)
        draft_out = None
    else:
        draft_out = data["drafts"][did] = {"content": content, "saved_at": now, "saved_by": user_id, "restored_from": vid}
    pruned = prune_versions(data, did)
    return {"draft": draft_out, "backups": [version_summary(v) for v in made], "pruned": pruned, "images_not_restored": assets_changed(target, current_assets),
            "same_as_live": draft_out is None}


# ---------------------------------------------------------------- stage C: devices, assignments, kiosk recovery, runtime flag

ORIENTATIONS = ("auto", "portrait", "landscape")
TARGETS = ("device", "user", "role")


def valid_browser_id(v: Any) -> str:
    if not isinstance(v, str) or not BROWSER_ID_RE.match(v):
        raise DashboardError("invalid", "browser id must be 16-64 letters, digits, _ or -")
    return v


def short_id(browser_id: str) -> str:
    """Only the first characters are ever shown (and sent to the management screen)."""
    return browser_id[:6] + "…" if browser_id else ""


def _device(data, browser_id):
    return next((x for x in data["devices"] if x["browser_id"] == browser_id), None)


def device_due(data, browser_id: str, *, now: str | None = None) -> bool:
    """Would ``touch_device`` write anything?  (A cheap check so a normal resolve does not copy and save the whole file.)"""
    dev = _device(data, browser_id)
    if dev is None:
        return len(data["devices"]) < MAX_DEVICES
    try:
        gap = (dt_util.parse_datetime(now or now_iso()) - dt_util.parse_datetime(dev.get("last_seen") or dev["registered_at"])).total_seconds()
    except (TypeError, ValueError):
        return True
    return gap >= LAST_SEEN_EVERY


def touch_device(data, browser_id: str, traits: Any, *, now: str | None = None) -> bool:
    """Register a device the first time it is seen and refresh ``last_seen`` at most every LAST_SEEN_EVERY seconds.
    Returns True when something changed (only then the caller writes).  Never matches by name or any hardware trait."""
    now = now or now_iso()
    dev = _device(data, browser_id)
    prof = profile_from_traits(traits)
    if dev is None:
        if len(data["devices"]) >= MAX_DEVICES:
            return False
        data["devices"].append({"browser_id": browser_id, "name": "", "registered_at": now, "last_seen": now, "suggested_profile": prof, "active": True})
        return True
    try:
        gap = (dt_util.parse_datetime(now) - dt_util.parse_datetime(dev.get("last_seen") or dev["registered_at"])).total_seconds()
    except (TypeError, ValueError):
        gap = LAST_SEEN_EVERY + 1
    if gap < LAST_SEEN_EVERY:
        return False
    dev["last_seen"] = now
    dev["suggested_profile"] = prof or dev.get("suggested_profile")
    dev["active"] = True
    return True


def op_device_update(data, browser_id, name, active):
    dev = _device(data, valid_browser_id(browser_id))
    if dev is None:
        raise DashboardError("not_found", "no such device")
    if name is not None:
        dev["name"] = _text(name, 60)
    if active is not None:
        dev["active"] = bool(active)
    for a in data["assignments"]:
        if a.get("browser_id") == browser_id and name is not None:
            a["device_name"] = dev["name"]
    return dev


def op_device_delete(data, browser_id):
    dev = _device(data, valid_browser_id(browser_id))
    if dev is None:
        raise DashboardError("not_found", "no such device")
    removed = [a for a in data["assignments"] if a.get("browser_id") == browser_id]
    data["devices"] = [x for x in data["devices"] if x["browser_id"] != browser_id]
    data["assignments"] = [a for a in data["assignments"] if a.get("browser_id") != browser_id]
    return dev, removed


def op_assign(data, target: dict[str, Any], dashboard_id, user_id, *, kiosk_mode=None, locked=None, orientation=None, device_profile=None,
              now=None, make_id=new_id):
    """Create or update the one assignment of a target (a device, a Home Assistant user, or a role).  A dashboard that has no
    published version may be assigned (the app then keeps its fallback) and the result says so in ``warning``."""
    now = now or now_iso()
    if not isinstance(target, dict) or target.get("type") not in TARGETS or not isinstance(target.get("id"), str):
        raise DashboardError("invalid", "unknown assignment target")
    t, tid = target["type"], target["id"]
    d = find(data, dashboard_id)
    if t == "device":
        valid_browser_id(tid)
        if _device(data, tid) is None:
            raise DashboardError("not_found", "this device is not registered yet")
    elif t == "role" and tid not in ROLES:
        raise DashboardError("invalid", "role must be admin or user")
    elif t == "user" and not tid.strip():
        raise DashboardError("invalid", "user id is required")
    if kiosk_mode and t != "device":
        raise DashboardError("invalid", "kiosk mode belongs to a device")
    if orientation is not None and orientation not in ORIENTATIONS:
        raise DashboardError("invalid", "unknown orientation")
    if device_profile is not None and device_profile not in PROFILES:
        raise DashboardError("invalid", "unknown device profile")
    key = {"device": "browser_id", "user": "user_id", "role": "role"}[t]
    a = next((x for x in data["assignments"] if x.get(key) == tid and all(not x.get(k) for k in ("browser_id", "user_id", "role") if k != key)), None)
    new = a is None
    if new:
        a = {"assignment_id": make_id(), "property_id": data["property"]["id"], "dashboard_id": dashboard_id, "user_id": None, "browser_id": None, "role": None,
             "device_name": "", "device_profile": "tablet", "kiosk_mode": False, "orientation_preference": "auto", "assignment_source": "manual",
             "locked": False, "assigned_by": user_id, "last_seen": None, "created_at": now, "updated_at": now}
        a[key] = tid
        data["assignments"].append(a)
    a.update(dashboard_id=dashboard_id, assigned_by=user_id, updated_at=now, assignment_source="manual")
    if t == "device":
        a["device_name"] = (_device(data, tid) or {}).get("name", "")
        if device_profile is not None:
            a["device_profile"] = device_profile
        if kiosk_mode is not None:
            a["kiosk_mode"] = bool(kiosk_mode)
        if locked is not None:
            a["locked"] = bool(locked)
        if orientation is not None:
            a["orientation_preference"] = orientation
    out = {"assignment": a, "created": new}
    if d.get("status") != "published" or not d.get("current_version_id"):
        out["warning"] = "no_published_version"
    return out


def op_unassign(data, assignment_id):
    a = next((x for x in data["assignments"] if x.get("assignment_id") == assignment_id), None)
    if a is None:
        raise DashboardError("not_found", "no such assignment")
    data["assignments"] = [x for x in data["assignments"] if x is not a]
    return a


def op_transfer(data, from_id, to_id, user_id, *, now=None):
    """Move a device's assignment to another (new) device.  Chosen by a person; never matched by name."""
    valid_browser_id(from_id), valid_browser_id(to_id)
    if from_id == to_id:
        raise DashboardError("invalid", "pick a different device")
    if _device(data, to_id) is None:
        raise DashboardError("not_found", "the new device is not registered yet")
    a = next((x for x in data["assignments"] if x.get("browser_id") == from_id), None)
    if a is None:
        raise DashboardError("not_found", "the old device has no assignment")
    if any(x.get("browser_id") == to_id for x in data["assignments"]):
        raise DashboardError("conflict", "the new device already has an assignment: remove it first")
    a.update(browser_id=to_id, device_name=(_device(data, to_id) or {}).get("name", ""), assigned_by=user_id, updated_at=now or now_iso())
    return a


def op_kiosk_reset(data, browser_id, mode, user_id, *, now=None):
    """Recovery of a locked wall device, from the administrator's side: remove its assignment, switch kiosk off, or put it back on
    the property's default dashboard (that is: the assignment is removed and the device follows the default)."""
    valid_browser_id(browser_id)
    a = next((x for x in data["assignments"] if x.get("browser_id") == browser_id), None)
    if a is None:
        raise DashboardError("not_found", "this device has no assignment")
    if mode == "disable_kiosk":
        a.update(kiosk_mode=False, locked=False, updated_at=now or now_iso(), assigned_by=user_id)
    elif mode in ("remove_assignment", "default_dashboard"):
        data["assignments"] = [x for x in data["assignments"] if x is not a]
    else:
        raise DashboardError("invalid", "unknown recovery mode")
    return a


def op_runtime(data, enabled: bool):
    if enabled:
        dflt = next((x for x in data["dashboards"] if x.get("is_default")), None)
        why = dashboard_health(data, dflt, "", True)
        if why:
            raise DashboardError("not_ready", f"the default dashboard cannot be applied ({why}); fix it before turning the runtime on")
    data["settings"]["runtime_enabled"] = bool(enabled)
    return data["settings"]["runtime_enabled"]


def assignment_status(data, a) -> str:
    """For the management screen: ok, or the reason the assigned dashboard is not applied (the app then uses its fallback)."""
    d = next((x for x in data["dashboards"] if x["id"] == a.get("dashboard_id")), None)
    return dashboard_health(data, d, a.get("user_id") or "", a.get("role") == "admin") or "ok"


def affected_by(data, did) -> list[str]:
    """Readable list of devices and users that use a dashboard (for refusal messages)."""
    out = []
    for a in data["assignments"]:
        if a.get("dashboard_id") != did:
            continue
        if a.get("browser_id"):
            dev = _device(data, a["browser_id"]) or {}
            out.append(f"device {dev.get('name') or short_id(a['browser_id'])}")
        elif a.get("user_id"):
            out.append(f"user {a['user_id'][:8]}")
        else:
            out.append(f"role {a.get('role')}")
    return out
