"""WebSocket API used by the INFINITIX panel.

Authorization is enforced here, on the server:
* read commands require an authenticated user and only return entities that the
  user may read (HA entity permissions);
* every command that changes configuration, scans the whole system or touches
  import/export is decorated with ``require_admin``.
Hiding buttons in the frontend is only a convenience, never the protection.

Device control does not go through this API at all: the panel calls the normal
Home Assistant services, which HA authorizes per user and per entity.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import asyncio
import re

import voluptuous as vol

from homeassistant.components import websocket_api
from functools import wraps

from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import Unauthorized
from homeassistant.util import dt as dt_util
from homeassistant.helpers import (
    area_registry as ar,
    config_validation as cv,
    device_registry as dr,
    entity_registry as er,
    floor_registry as fr,
)

from .camera_brands import async_add_brand, catalogue, detect_brand
from .cameras import CameraError, async_add_camera, async_discover
from . import scenario_ext_ws
from .login_brand import clean_support_url
from . import images, permissions, prefs, receipts, voice_assistant
from .camera.ws import commands as camera_commands
from .const import DOMAIN, PANEL_URL_PATH
from .discovery import (
    collect_inventory,
    find_missing_entities,
    find_new_entities,
    propose_config,
)
from .portability import apply_import, export_config, plan_import, validate_export
from . import access, alarms, lists, media, music, energy_guard, pairing, propmap, secretary, technician, user_notify
from .auditlog import CATEGORIES as AUDIT_CATEGORIES
from .validation import MAX_ALIASES, ConfigError, validate_aliases, validate_config, validate_scenarios, validate_user_notify


def _manager(hass: HomeAssistant):
    return hass.data[DOMAIN]["manager"]


def _is_manager(hass: HomeAssistant, connection) -> bool:
    """Administrator who may use the management screens now (technician login passed, or none is required)."""
    return connection.user.is_admin and technician.allowed(hass, _manager(hass).data, connection.user.id)


def _audit(hass: HomeAssistant):
    """The audit log (None while the integration is not loaded)."""
    return hass.data.get(DOMAIN, {}).get("audit")


def _note(hass: HomeAssistant, connection, cat: str, action: str, detail: str = "", ok: bool = True) -> None:
    log = _audit(hass)
    if log is not None:
        log.record(cat, action, user_id=connection.user.id, user_name=connection.user.name, detail=detail, ok=ok)


def _note_download(hass: HomeAssistant, user, detail: str, what: str) -> None:
    if (log := _audit(hass)) is not None:
        log.record("config", what, user_id=user.id, user_name=user.name, detail=detail)


# administrator commands that only read: they are not written to the audit log (it would drown the real changes)
_AUDIT_SKIP = frozenset({
    "scan", "subscribe_registry", "camera/discover", "camera/brands", "scenarios/list", "pairing/status", "media/list",
    "shopping/notify_services", "push/log", "alarm/status", "voice/discover", "voice/entities", "voice/diag", "audit/list", "image/library", "energy_guard/get", "energy/get", "wall_panel/get", "knobs/get", "car/admin", "car/preview", "nvr/admin", "nvr/storage", "nvr/scene_test", "nvr/zones", "nvr/disks",
})


def _require_tech(func):
    """Like websocket_api.require_admin, and additionally the technician login when one is set."""

    @wraps(func)
    def wrapper(hass, connection, msg):
        kind = str(msg.get("type", "")).removeprefix("infinitix/")
        if not connection.user.is_admin:
            _note(hass, connection, "denied", kind, ok=False)
            raise Unauthorized()
        if not technician.allowed(hass, _manager(hass).data, connection.user.id):
            connection.send_error(msg["id"], "technician_locked", "technician login required")
            return None
        if kind not in _AUDIT_SKIP and (log := _audit(hass)) is not None:
            log.record_command(connection.user, kind, msg)
        return func(hass, connection, msg)

    return wrapper


def _require_perm(key: str):
    """Allow administrators and any signed-in user who has the INFINITIX permission `key` (set in System Settings)."""

    def deco(func):
        @wraps(func)
        def wrapper(hass, connection, msg):
            if not permissions.allowed(_manager(hass).data, connection.user, key):
                _note(hass, connection, "denied", str(msg.get("type", "")).removeprefix("infinitix/"), f"needs {key}", ok=False)
                raise Unauthorized()
            return func(hass, connection, msg)

        return wrapper

    return deco


def _require_faces(func):
    """Administrators and extended members: the people that the cameras recognise."""

    @wraps(func)
    def wrapper(hass, connection, msg):
        if not permissions.may_manage_faces(_manager(hass).data, connection.user):
            _note(hass, connection, "denied", str(msg.get("type", "")).removeprefix("infinitix/"), "needs faces", ok=False)
            raise Unauthorized()
        return func(hass, connection, msg)

    return wrapper


def _scn_full(hass: HomeAssistant, connection) -> bool:
    """The technician (administrator with the technician login open) manages every scenario; everybody else only their own."""
    return connection.user.is_admin and technician.allowed(hass, _manager(hass).data, connection.user.id)


def _scn_access(func):
    """Scenario commands for ANY signed-in user (0.28.1).  The technician keeps full control; a normal user, or an administrator
    whose technician lock is closed, sees every scenario but can only change, run or delete the ones they created."""

    @wraps(func)
    def wrapper(hass, connection, msg):
        kind = str(msg.get("type", "")).removeprefix("infinitix/")
        if _scn_full(hass, connection):
            if kind not in _AUDIT_SKIP and (log := _audit(hass)) is not None:
                log.record_command(connection.user, kind, msg)
        elif kind not in _AUDIT_SKIP:
            _note(hass, connection, "config", kind, "limited")
        return func(hass, connection, msg)

    return wrapper


def _scn_limit(connection, sc: dict[str, Any]) -> dict[str, Any] | None:
    """What a non-technician may keep of a scenario: only devices Home Assistant lets THEM control, never a lock.  None: nothing left."""
    user = connection.user
    sc.pop("camera", None)  # what the cameras see is for the technician to connect
    sc["actions"] = [a for a in sc["actions"] if not a["entity_id"].startswith("lock.") and user.permissions.check_entity(a["entity_id"], "control")]
    return None if sc["behavior"] == "run" and not sc["actions"] else sc


def _can(hass: HomeAssistant, connection, key: str) -> bool:
    return permissions.allowed(_manager(hass).data, connection.user, key)


@callback
def async_register_commands(hass: HomeAssistant) -> None:
    for command in (
        ws_get_config,
        ws_login_brand_get,
        ws_login_brand_set,
        ws_get_inventory,
        ws_scan,
        ws_save_config,
        ws_save_wizard,
        ws_dismiss_new,
        ws_export,
        ws_import_plan,
        ws_import_apply,
        ws_subscribe_registry,
        ws_camera_discover,
        ws_camera_add,
        ws_camera_brands,
        ws_camera_brand_add,
        ws_push_test,
        ws_alarm_status,
        ws_alarm_start,
        ws_alarm_continue,
        ws_alarm_abort,
        ws_music_status,
        ws_music_mass_start,
        ws_music_mass_continue,
        ws_music_mass_abort,
        ws_music_my_player,
        ws_push_log,
        ws_user_notify_get,
        ws_lists_get,
        ws_permissions_get,
        ws_permissions_set,
        ws_template_set,
        ws_image_set_scene,
        ws_image_library,
        ws_image_params,
        ws_image_use_file,
        ws_image_clear,
        ws_image_subscribe,
        ws_prefs_get,
        ws_prefs_set,
        ws_voice_get,
        ws_voice_set,
        ws_voice_discover,
        ws_voice_entities,
        ws_voice_expose,
        ws_voice_command,
        ws_voice_claim,
        ws_voice_diag,
        ws_voice_diag_report,
        ws_voice_assign,
        ws_voice_test_entity,
        ws_lists_connect,
        ws_lists_disconnect,
        ws_lists_set_default,
        ws_lists_create,
        ws_lists_rename,
        ws_lists_reconnect,
        ws_shopping_learn,
        ws_shopping_forget,
        ws_tech_status,
        ws_audit_list,
        ws_tech_login,
        ws_tech_lock,
        ws_tech_set,
        ws_default_panel_get,
        ws_default_panel_set,
        ws_wall_panel_get,
        ws_wall_panel_set,
        ws_knobs_get,
        ws_knobs_set,
        ws_car_get,
        ws_car_subscribe,
        ws_car_admin,
        ws_car_preview,
        ws_car_save,
        ws_car_set,
        *camera_commands(_require_perm, _require_tech, _note_download, _require_faces),
        ws_access_super_login,
        ws_access_super_lock,
        ws_access_set_super,
        ws_access_roles,
        ws_access_set_role,
        ws_user_notify_set,
        ws_user_notify_test,
        ws_pairing_status,
        ws_pairing_permit,
        ws_pairing_update_device,
        ws_media_list,
        ws_media_start,
        ws_media_continue,
        ws_media_abort,
        ws_scenarios_list,
        ws_scenarios_quick_list,
        ws_scenarios_quick_run,
        ws_alerts_list,
        ws_shopping_subscribe,
        ws_prices_list,
        ws_prices_set,
        ws_prices_set_many,
        ws_purchases_list,
        ws_purchases_delete,
        ws_receipt_status,
        ws_receipt_scan,
        ws_shopping_notify_services,
        ws_alerts_dismiss,
        ws_scenarios_save,
        ws_scenarios_opening,
        ws_scenarios_ids,
        ws_scenarios_add,
        ws_scenarios_run,
        ws_floors,
        ws_propmap_set,
        ws_guard_subscribe,
        ws_guard_respond,
        ws_guard_get,
        ws_guard_set,
        ws_energy_get,
        ws_tariff_set,
        ws_learn_reset,
        ws_secretary_list,
        ws_secretary_save,
        ws_secretary_delete,
        ws_secretary_done,
        ws_secretary_member_save,
        ws_secretary_member_delete,
        ws_secretary_import,
        ws_secretary_assign,
        ws_chat_list,
        ws_chat_post,
        ws_chat_delete_post,
        ws_chat_config,
    ):
        websocket_api.async_register_command(hass, command)
    scenario_ext_ws.async_register(hass)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/get_config"})
@callback
def ws_get_config(hass, connection, msg) -> None:
    """Return the stored configuration (readable by every logged-in user)."""
    data = _manager(hass).data
    mgr = _is_manager(hass, connection)
    if (log := _audit(hass)) is not None:
        log.record_session(connection.user)
    if not mgr:  # members and a locked technician never see other people's music choices or phone service names
        data = {k: v for k, v in data.items() if k not in ("music_accounts", "push", "user_notify", "purchases", "energy_guard", "energy_learn", "energy_tariff")}
    data = {k: v for k, v in data.items() if k not in ("technician", "access")}  # the hashes never leave the server
    data["images"] = images.public(data.get("images", {}))
    data.pop("user_prefs", None)  # personal; each user reads only their own through infinitix/prefs/get
    perms = permissions.effective(_manager(hass).data, connection.user)
    if not perms["finance"]:  # money information is not sent to users who may not see it
        data = {k: v for k, v in data.items() if k not in ("prices", "purchases")}
        data["shopping"] = {**(data.get("shopping") or {}), "budget": None}
    if not mgr:
        data = {k: v for k, v in data.items() if k != "permissions"}
    connection.send_result(
        msg["id"],
        {
            "config": data,
            "is_admin": mgr,
            "perms": perms,
            "tech": {"admin": connection.user.is_admin, "has_password": technician.has_password(_manager(hass).data), "unlocked": mgr},
            "access": access.public(hass, _manager(hass).data, connection.user.id, connection.user.is_admin),
            "options": hass.data[DOMAIN]["options"],
            "car": bool(perms["car"] and (cars := hass.data[DOMAIN].get("car")) and cars.data["enabled"]),
            "nvr": bool(perms["cameras"] and (nvr := hass.data[DOMAIN].get("camera")) and nvr.data["enabled"]),
        },
    )


@websocket_api.websocket_command({vol.Required("type"): "infinitix/get_inventory"})
@callback
def ws_get_inventory(hass, connection, msg) -> None:
    """Classified entity list, limited to what this user may read."""
    inventory = collect_inventory(hass, connection.user)
    connection.send_result(msg["id"], inventory)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scan"})
@_require_tech
@callback
def ws_scan(hass, connection, msg) -> None:
    """Read areas/devices/entities/states.  Read-only: never calls a service."""
    config = _manager(hass).data
    inventory = collect_inventory(hass, connection.user)
    connection.send_result(
        msg["id"],
        {
            "inventory": inventory,
            "proposal": propose_config(inventory),
            "new_entities": [e["entity_id"] for e in find_new_entities(config, inventory)],
            "missing_entities": find_missing_entities(config, inventory),
        },
    )


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/save_config", vol.Required("config"): dict}
)
@_require_tech
@websocket_api.async_response
async def ws_save_config(hass, connection, msg) -> None:
    try:
        clean = validate_config(msg["config"])
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    # Scenarios are edited only through infinitix/scenarios/* (they carry server-owned
    # run history), so a general config save never overwrites them.
    clean["scenarios"] = _manager(hass).data.get("scenarios", [])
    clean["music_accounts"] = _manager(hass).data.get("music_accounts", {})  # each user sets theirs via infinitix/music/my_player
    clean["user_notify"] = _manager(hass).data.get("user_notify", {})  # edited via infinitix/user_notify/set
    clean["shopping_lists"] = _manager(hass).data.get("shopping_lists", {"connected": [], "default": None})  # edited only via infinitix/lists/*
    clean["permissions"] = _manager(hass).data.get("permissions", permissions.valid(None))  # edited only via infinitix/permissions/*
    clean["user_prefs"] = _manager(hass).data.get("user_prefs", {})
    clean["images"] = _manager(hass).data.get("images", {})  # edited only via infinitix/image/* and the upload view
    clean["energy_guard"] = _manager(hass).data.get("energy_guard") or energy_guard.valid(None)  # edited only via infinitix/energy_guard/set
    clean["energy_tariff"] = _manager(hass).data.get("energy_tariff") or energy_guard.default_tariff()  # edited only via infinitix/energy/*
    clean["energy_learn"] = _manager(hass).data.get("energy_learn") or {}
    clean["property_map"] = _manager(hass).data.get("property_map", {})  # edited only via infinitix/propmap/set
    clean["template"] = _manager(hass).data.get("template", "classic")  # edited only via infinitix/template/set
    clean["voice_assistant"] = _manager(hass).data.get("voice_assistant", voice_assistant.default_voice())  # edited only via infinitix/voice/*
    clean["shopping_aliases"] = _manager(hass).data.get("shopping_aliases", [])  # edited only via infinitix/shopping/learn|forget
    clean["technician"] = _manager(hass).data.get("technician", {})  # edited only via infinitix/technician/*
    clean["access"] = _manager(hass).data.get("access", {})  # edited only via infinitix/access/*
    clean["purchases"] = _manager(hass).data.get("purchases", [])  # appended by infinitix/prices/set_many
    clean["prices"] = _manager(hass).data.get("prices", {})  # edited by any user via infinitix/prices/*
    await _manager(hass).async_replace(clean)
    connection.send_result(msg["id"], {"config": _manager(hass).data})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/save_wizard",
        vol.Required("step"): vol.All(int, vol.Range(min=0, max=20)),
        vol.Required("draft"): dict,
    }
)
@_require_tech
@websocket_api.async_response
async def ws_save_wizard(hass, connection, msg) -> None:
    """Persist wizard progress only (does not touch the live dashboard)."""
    manager = _manager(hass)
    candidate = {**manager.data, "wizard": {**manager.data["wizard"], "step": msg["step"], "draft": msg["draft"]}}
    try:
        manager.data = validate_config(candidate)
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    await manager.async_save()
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/dismiss_new",
        vol.Required("entity_ids"): [str],
    }
)
@_require_tech
@websocket_api.async_response
async def ws_dismiss_new(hass, connection, msg) -> None:
    """Remember that these entities were offered, so they are not suggested again."""
    manager = _manager(hass)
    seen = set(manager.data["seen_entities"]) | set(msg["entity_ids"])
    manager.data["seen_entities"] = sorted(seen)
    await manager.async_save()
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/export",
        vol.Optional("include_structure", default=True): bool,
    }
)
@_require_tech
@callback
def ws_export(hass, connection, msg) -> None:
    inventory = collect_inventory(hass, connection.user)
    connection.send_result(
        msg["id"],
        export_config(
            _manager(hass).data, inventory, include_structure=msg["include_structure"]
        ),
    )


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/import_plan", vol.Required("document"): dict}
)
@_require_tech
@callback
def ws_import_plan(hass, connection, msg) -> None:
    error = validate_export(msg["document"])
    if error:
        connection.send_error(msg["id"], error, error)
        return
    inventory = collect_inventory(hass, connection.user)
    connection.send_result(
        msg["id"],
        {
            "plan": plan_import(msg["document"], inventory),
            "areas": inventory["areas"],
            "entities": [
                {k: e[k] for k in ("entity_id", "name", "domain", "area_id")}
                for e in inventory["entities"]
                if not e["default_hidden"] or e["is_weather"]
            ],
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/import_apply",
        vol.Required("document"): dict,
        vol.Required("room_map"): dict,
        vol.Required("entity_map"): dict,
        vol.Optional("import_structure", default=True): bool,
    }
)
@_require_tech
@websocket_api.async_response
async def ws_import_apply(hass, connection, msg) -> None:
    error = validate_export(msg["document"])
    if error:
        connection.send_error(msg["id"], error, error)
        return
    manager = _manager(hass)
    try:
        merged = apply_import(
            manager.data,
            msg["document"],
            msg["room_map"],
            msg["entity_map"],
            import_structure=msg["import_structure"],
        )
        clean = validate_config(merged)
    except (ConfigError, KeyError, TypeError) as err:
        connection.send_error(msg["id"], "invalid_import", str(err))
        return
    await manager.async_replace(clean)
    connection.send_result(msg["id"], {"config": manager.data})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/subscribe_registry"})
@_require_tech
@callback
def ws_subscribe_registry(hass, connection, msg) -> None:
    """Notify the panel when areas/devices/entities change (no payload data)."""

    @callback
    def _forward(event) -> None:
        connection.send_message(
            websocket_api.event_message(msg["id"], {"event": event.event_type})
        )

    unsubs = [
        hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, _forward),
        hass.bus.async_listen(dr.EVENT_DEVICE_REGISTRY_UPDATED, _forward),
        hass.bus.async_listen(ar.EVENT_AREA_REGISTRY_UPDATED, _forward),
    ]

    @callback
    def _unsub() -> None:
        for unsub in unsubs:
            unsub()

    connection.subscriptions[msg["id"]] = _unsub
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "infinitix/camera/discover"})
@_require_tech
@websocket_api.async_response
async def ws_camera_discover(hass, connection, msg) -> None:
    """Find ONVIF cameras on the network (read-only WS-Discovery)."""
    try:
        devices = await async_discover(hass)
    except CameraError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)
        return
    for d in devices:
        d["brand"] = detect_brand(d.get("name"), d.get("hardware"))  # a hint from the device's own description
    connection.send_result(msg["id"], {"devices": devices})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/camera/add",
        vol.Required("host"): str,
        vol.Optional("port", default=80): int,
        vol.Optional("name", default=""): str,
        vol.Optional("username", default=""): str,
        vol.Optional("password", default=""): str,
    }
)
@_require_tech
@websocket_api.async_response
async def ws_camera_add(hass, connection, msg) -> None:
    """Add an ONVIF camera via Home Assistant's own ONVIF config flow.

    The password is handed straight to HA's flow and is never stored or logged here.
    """
    try:
        result = await async_add_camera(
            hass,
            {k: msg.get(k) for k in ("host", "port", "name", "username", "password")},
        )
    except CameraError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)
        return
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/camera/brands"})
@_require_tech
@callback
def ws_camera_brands(hass, connection, msg) -> None:
    connection.send_result(msg["id"], {"brands": catalogue(hass)})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/camera/brand_add",
        vol.Required("brand"): str,
        vol.Required("method"): vol.In(("native", "onvif", "rtsp")),
        vol.Required("host"): str,
        vol.Optional("port"): vol.All(int, vol.Range(min=1, max=65535)),
        vol.Optional("name", default=""): str,
        vol.Optional("username", default=""): str,
        vol.Optional("password", default=""): str,
        vol.Optional("channel", default=1): vol.All(int, vol.Range(min=1, max=128)),
        vol.Optional("camera_id", default=""): str,
    }
)
@_require_tech
@websocket_api.async_response
async def ws_camera_brand_add(hass, connection, msg) -> None:
    """Add a camera by brand; the password is handed to HA's own flow and never kept here."""
    try:
        result = await async_add_brand(hass, {k: v for k, v in msg.items() if k not in ("id", "type")})
    except CameraError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)
        return
    connection.send_result(msg["id"], result)


def _runner(hass: HomeAssistant):
    return hass.data[DOMAIN].get("runner")


def _scn_shown(hass: HomeAssistant, connection, sc: dict[str, Any]) -> dict[str, Any]:
    """When a camera scenario ran tells who came home: only for people who may see the recordings."""
    if sc.get("camera") and connection is not None and not permissions.allowed(_manager(hass).data, connection.user, "recordings"):
        return {k: v for k, v in sc.items() if k not in ("camera", "camera_zones")} | {"last_run": None, "alert": None, "hidden": True}
    return sc


def _scenario_view(hass: HomeAssistant, connection=None) -> dict[str, Any]:
    runner = _runner(hass)
    items = []
    full = connection is None or _scn_full(hass, connection)
    for sc in _manager(hass).data.get("scenarios", []):
        mine = full or (connection is not None and sc.get("owner") == connection.user.id)
        items.append({**_scn_shown(hass, connection, sc), "next_run": runner.next_run(sc) if runner and sc.get("enabled") else None, "editable": mine})
    out = {"scenarios": items, "sources": runner.sources() if runner else {}, "full": full}
    if (openings := hass.data[DOMAIN].get("openings")) is not None:
        out["openings"] = openings.table()
        if full:
            every = [*_manager(hass).data.get("scenarios", []), *(runner.ext.data["scenarios"] if runner and runner.ext else [])]
            out |= {"refused": openings.report(every), "allowed": [{"entity_id": e, "name": openings.name(e)} for e in sorted(openings.ok)]}
    return out


def _refuse_openings(hass, connection, msg, new: list[dict[str, Any]], old: list[dict[str, Any]]) -> bool:
    """True, and an error was sent, when a scenario would be able to open the house."""
    openings = hass.data[DOMAIN].get("openings")
    if openings is None or not (names := openings.fresh(new, old)):
        return False
    _note(hass, connection, "denied", "scenarios/save", "opening: " + ", ".join(names), ok=False)
    connection.send_error(msg["id"], "opening_blocked", ", ".join(names))
    return True


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenarios/opening", vol.Required("entity_id"): cv.entity_id, vol.Required("ok"): bool})
@_require_tech
@websocket_api.async_response
async def ws_scenarios_opening(hass, connection, msg) -> None:
    """The technician says that a device is not a gate or a door, or takes that back."""
    if (openings := hass.data[DOMAIN].get("openings")) is None:
        connection.send_error(msg["id"], "not_ready", "not running")
        return
    await openings.async_allow(msg["entity_id"], msg["ok"])
    connection.send_result(msg["id"], _scenario_view(hass, connection))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenarios/list"})
@_scn_access
@callback
def ws_scenarios_list(hass, connection, msg) -> None:
    """Scenarios with their next trigger time and which HA time sources exist (every signed-in user; `editable` says which are theirs)."""
    connection.send_result(msg["id"], _scenario_view(hass, connection))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenarios/ids"})
@callback
def ws_scenarios_ids(hass, connection, msg) -> None:
    """Ids and names of the home's scenarios, for any user who may add scenarios (so "add automatic scenarios" can skip duplicates)."""
    connection.send_result(msg["id"], {"scenarios": [{"id": s["id"], "name": s["name"]} for s in _manager(hass).data.get("scenarios", [])]})


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/scenarios/add", vol.Required("scenarios"): vol.All(list, vol.Length(max=20))}
)
@websocket_api.async_response
async def ws_scenarios_add(hass, connection, msg) -> None:
    """Add scenarios WITHOUT the technician login (0.27.3).  Add only: nobody but the technician edits or deletes the existing ones.
    A user who is not an administrator may only use devices Home Assistant lets THEM control, never a lock, and a scenario with
    nothing left to do is dropped.  Checked once, when it is added (a scenario runs on the server with the home's rights)."""
    manager = _manager(hass)
    user = connection.user
    try:
        fresh = validate_scenarios(msg["scenarios"])
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_scenarios", str(err))
        return
    existing = list(manager.data.get("scenarios", []))
    if _refuse_openings(hass, connection, msg, fresh, existing):
        return
    ids, names = {s["id"] for s in existing}, {s["name"] for s in existing}
    added: list[dict[str, Any]] = []
    skipped = 0
    for sc in fresh:
        if not user.is_admin:
            sc["actions"] = [a for a in sc["actions"] if not a["entity_id"].startswith("lock.") and user.permissions.check_entity(a["entity_id"], "control")]
            if sc["behavior"] == "run" and not sc["actions"]:
                skipped += 1
                continue
        if sc["id"] in ids or sc["name"] in names:
            skipped += 1
            continue
        if not _scn_full(hass, connection):
            sc.pop("camera", None)  # what the cameras see is for the technician to connect
        sc["last_run"], sc["alert"], sc["owner"] = None, None, ("" if _scn_full(hass, connection) else user.id)  # owned by the server
        ids.add(sc["id"])
        names.add(sc["name"])
        added.append(sc)
    if added:
        try:
            manager.data["scenarios"] = validate_scenarios(existing + added)
        except ConfigError as err:  # e.g. too many scenarios in total
            connection.send_error(msg["id"], "invalid_scenarios", str(err))
            return
        await manager.async_save()
        if _runner(hass):
            _runner(hass).async_reload()
        _note(hass, connection, "config", "scenarios/add", f"n={len(added)}")
    connection.send_result(msg["id"], {"added": len(added), "skipped": skipped})


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/scenarios/save", vol.Required("scenarios"): list}
)
@_scn_access
@websocket_api.async_response
async def ws_scenarios_save(hass, connection, msg) -> None:
    manager = _manager(hass)
    try:
        clean = validate_scenarios(msg["scenarios"])
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_scenarios", str(err))
        return
    old_list = list(manager.data.get("scenarios", []))
    if _refuse_openings(hass, connection, msg, clean, old_list):
        return
    old = {s["id"]: s for s in old_list}
    uid = connection.user.id
    if _scn_full(hass, connection):
        # last_run, alert and owner belong to the server: keep ours, ignore the client's.
        for sc in clean:
            sc["last_run"] = (old.get(sc["id"]) or {}).get("last_run")
            sc["alert"] = (old.get(sc["id"]) or {}).get("alert")
            sc["owner"] = (old.get(sc["id"]) or {}).get("owner", "")
        result = clean
    else:
        incoming = {sc["id"]: sc for sc in clean}
        result = []
        for s in old_list:  # everyone else's scenarios stay exactly as they are, in their place
            if s.get("owner") != uid:
                result.append(s)
            elif s["id"] in incoming and (mine := _scn_limit(connection, incoming[s["id"]])) is not None:
                mine["last_run"], mine["alert"], mine["owner"] = s.get("last_run"), s.get("alert"), uid
                if s.get("camera"):  # the technician connected it to a camera: that part is not theirs to change
                    mine["camera"], mine["trigger"] = s["camera"], s["trigger"]
                result.append(mine)
        for sc in clean:
            if sc["id"] not in old and (mine := _scn_limit(connection, sc)) is not None:
                mine["last_run"], mine["alert"], mine["owner"] = None, None, uid
                result.append(mine)
    try:
        manager.data["scenarios"] = validate_scenarios(result)
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_scenarios", str(err))
        return
    await manager.async_save()
    if _runner(hass):
        _runner(hass).async_reload()
    connection.send_result(msg["id"], _scenario_view(hass, connection))


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/scenarios/run", vol.Required("scenario_id"): str}
)
@_scn_access
@websocket_api.async_response
async def ws_scenarios_run(hass, connection, msg) -> None:
    """Run a scenario's actions now (ignores day/Shabbat conditions).  The technician runs any; everyone else only their own."""
    runner = _runner(hass)
    if runner is None:
        connection.send_error(msg["id"], "not_ready", "scenario runner is not running")
        return
    if not _scn_full(hass, connection) and next((s.get("owner") for s in _manager(hass).data.get("scenarios", []) if s["id"] == msg["scenario_id"]), None) != connection.user.id:
        _note(hass, connection, "denied", "scenarios/run", ok=False)
        connection.send_error(msg["id"], "unauthorized", "only the scenario's creator may run it")
        return
    result = await runner.async_run(msg["scenario_id"], reason="manual", force=True)
    if result.get("note") == "not_found":
        connection.send_error(msg["id"], "not_found", "no such scenario")
        return
    connection.send_result(msg["id"], {"last_run": result})


# ------------------------------------------------------------------ pairing (Matter / Zigbee)
@websocket_api.websocket_command({vol.Required("type"): "infinitix/pairing/status"})
@_require_tech
@callback
def ws_pairing_status(hass, connection, msg) -> None:
    connection.send_result(msg["id"], pairing.async_status(hass))


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/pairing/permit",
        vol.Required("protocol"): vol.In(["zha", "z2m"]),
        vol.Optional("duration", default=120): int,
        vol.Optional("base_topic", default="zigbee2mqtt"): str,
    }
)
@_require_tech
@websocket_api.async_response
async def ws_pairing_permit(hass, connection, msg) -> None:
    try:
        await pairing.async_permit(hass, msg["protocol"], msg["duration"], msg["base_topic"])
    except pairing.PairingError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)
        return
    except Exception as err:  # noqa: BLE001 - HA service errors
        connection.send_error(msg["id"], "permit_failed", str(err))
        return
    connection.send_result(msg["id"], {"duration": msg["duration"]})


# ------------------------------------------------------------------ media players
def _media_call(fn):
    async def run(hass, connection, msg):
        try:
            connection.send_result(msg["id"], await fn(hass, msg))
        except media.MediaError as err:
            connection.send_error(msg["id"], err.code, err.detail or err.code)
    return run


@websocket_api.websocket_command({vol.Required("type"): "infinitix/media/list"})
@_require_tech
@callback
def ws_media_list(hass, connection, msg) -> None:
    connection.send_result(msg["id"], media.async_list(hass))


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/media/start", vol.Required("domain"): str, vol.Optional("host", default=""): str}
)
@_require_tech
@websocket_api.async_response
async def ws_media_start(hass, connection, msg) -> None:
    async def go(h, m):
        return await media.async_start(h, m["domain"], m["host"])
    await _media_call(go)(hass, connection, msg)


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/media/continue", vol.Required("flow_id"): str, vol.Optional("data", default=dict): dict}
)
@_require_tech
@websocket_api.async_response
async def ws_media_continue(hass, connection, msg) -> None:
    async def go(h, m):
        return await media.async_continue(h, m["flow_id"], m["data"])
    await _media_call(go)(hass, connection, msg)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/media/abort", vol.Required("flow_id"): str})
@_require_tech
@callback
def ws_media_abort(hass, connection, msg) -> None:
    try:
        media.async_abort(hass, msg["flow_id"])
    except media.MediaError as err:
        connection.send_error(msg["id"], err.code, err.code)
        return
    connection.send_result(msg["id"], {})


# ------------------------------------------------------------------ dashboard buttons (any user)
@websocket_api.websocket_command({vol.Required("type"): "infinitix/scenarios/quick_list"})
@callback
def ws_scenarios_quick_list(hass, connection, msg) -> None:
    """Scenarios an admin chose to show on the dashboard (name and last result only)."""
    items = [
        {"id": s["id"], "name": s["name"], "icon": s.get("icon", ""), "last_run": _scn_shown(hass, connection, s).get("last_run")}
        for s in [*_manager(hass).data.get("scenarios", []), *((_runner(hass).ext.active_scenarios()) if _runner(hass) and _runner(hass).ext else [])]
        if s.get("dashboard")
    ]
    connection.send_result(msg["id"], {"scenarios": items})


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/scenarios/quick_run", vol.Required("scenario_id"): str}
)
@websocket_api.async_response
async def ws_scenarios_quick_run(hass, connection, msg) -> None:
    """Run a dashboard scenario from its button.  Allowed for any signed-in user, but only for
    scenarios an admin marked for the dashboard; an explicit press ignores day/Shabbat conditions."""
    runner = _runner(hass)
    scenario = next((s for s in (runner._all() if runner else []) if s["id"] == msg["scenario_id"]), None)
    if runner is None or scenario is None or not scenario.get("dashboard"):
        connection.send_error(msg["id"], "not_found", "no such dashboard scenario")
        return
    _note(hass, connection, "config", "scenarios/quick_run", f"scenario_id={scenario['id']}")
    result = await runner.async_run(scenario["id"], reason=f"button:{connection.user.name}", force=True)
    connection.send_result(msg["id"], {"last_run": result})


# ------------------------------------------------------------------ dashboard alerts (any user)
@websocket_api.websocket_command({vol.Required("type"): "infinitix/alerts/list"})
@callback
def ws_alerts_list(hass, connection, msg) -> None:
    """Active alerts raised by alert-only scenarios (name, icon, message, time)."""
    items = [
        {"id": s["id"], "name": s["name"], "icon": s.get("icon", ""), **s["alert"]}
        for s in _manager(hass).data.get("scenarios", [])
        if s.get("alert")
    ]
    connection.send_result(msg["id"], {"alerts": items})


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/alerts/dismiss", vol.Required("scenario_id"): str}
)
@websocket_api.async_response
async def ws_alerts_dismiss(hass, connection, msg) -> None:
    runner = _runner(hass)
    _note(hass, connection, "config", "alerts/dismiss", f"scenario_id={msg['scenario_id']}")
    ok = bool(runner and await runner.async_dismiss(msg["scenario_id"]))
    if not ok:
        connection.send_error(msg["id"], "not_found", "no such active alert")
        return
    connection.send_result(msg["id"], {"dismissed": True})


# ------------------------------------------------------------------ shopping-list updates
@websocket_api.websocket_command({vol.Required("type"): "infinitix/shopping/subscribe"})
@callback
def ws_shopping_subscribe(hass, connection, msg) -> None:
    """Live feed of shopping-list changes (any signed-in user; the panel hides its own changes)."""
    watcher = hass.data[DOMAIN].get("shopping")
    if watcher is None:
        connection.send_error(msg["id"], "not_ready", "shopping watcher is not running")
        return

    @callback
    def _forward(event: dict[str, Any]) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], event))

    connection.subscriptions[msg["id"]] = watcher.subscribe(_forward)
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "infinitix/shopping/notify_services"})
@_require_tech
@callback
def ws_shopping_notify_services(hass, connection, msg) -> None:
    """`notify.*` services that exist now (phones appear here as notify.mobile_app_<device>)."""
    names = sorted(
        f"notify.{n}" for n in hass.services.async_services_for_domain("notify") if n not in ("send_message", "persistent_notification")
    )
    connection.send_result(msg["id"], {"services": names})


# ------------------------------------------------------------------ last paid prices + receipt scan
@websocket_api.websocket_command({vol.Required("type"): "infinitix/prices/list"})
@callback
def ws_prices_list(hass, connection, msg) -> None:
    prices = _manager(hass).data.get("prices", {}) if _can(hass, connection, "finance") else {}  # users without the money permission get none
    connection.send_result(msg["id"], {"prices": prices, "hidden": not _can(hass, connection, "finance")})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/prices/set",
        vol.Required("name"): vol.All(str, vol.Length(min=1, max=100)),
        vol.Required("price"): vol.Any(None, vol.All(vol.Coerce(float), vol.Range(min=0.01, max=99999.99))),
        vol.Optional("store", default=""): vol.All(str, vol.Length(max=60)),
    }
)
@websocket_api.async_response
async def ws_prices_set(hass, connection, msg) -> None:
    """Set (or clear, with null) the last paid price of a product.  Users with the money permission."""
    if not _can(hass, connection, "finance"):
        raise Unauthorized()
    manager = _manager(hass)
    receipts.set_price(manager.data.setdefault("prices", {}), msg["name"], msg["price"], dt_util.utcnow().isoformat(), msg["store"])
    await manager.async_save()
    connection.send_result(msg["id"], {"prices": manager.data["prices"]})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/prices/set_many",
        vol.Required("items"): vol.All(list, vol.Length(max=receipts.MAX_ITEMS)),
        vol.Optional("store", default=""): vol.All(str, vol.Length(max=60)),
    }
)
@_require_perm("scan")
@websocket_api.async_response
async def ws_prices_set_many(hass, connection, msg) -> None:
    """Save the reviewed receipt lines."""
    manager, at = _manager(hass), dt_util.utcnow().isoformat()
    items = receipts.clean_items(msg["items"])
    for item in items:
        receipts.set_price(manager.data.setdefault("prices", {}), item["name"], item["price"], at, msg["store"])
    purchase = receipts.add_purchase(manager.data.setdefault("purchases", []), items, msg["store"], at, connection.user.name or "") if items else None
    await manager.async_save()
    show = _can(hass, connection, "finance")  # a user who may scan but not see money gets no prices / totals back
    connection.send_result(msg["id"], {"prices": manager.data["prices"] if show else {}, "purchase": purchase if show else None, "saved": len(items)})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/purchases/list"})
@callback
def ws_purchases_list(hass, connection, msg) -> None:
    """Receipt history, newest first (users with the money permission)."""
    show = _can(hass, connection, "finance")
    connection.send_result(msg["id"], {"purchases": list(reversed(_manager(hass).data.get("purchases", []))) if show else [], "hidden": not show})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/purchases/delete", vol.Required("purchase_id"): str})
@_require_tech
@websocket_api.async_response
async def ws_purchases_delete(hass, connection, msg) -> None:
    manager = _manager(hass)
    before = manager.data.get("purchases", [])
    manager.data["purchases"] = [p for p in before if p.get("id") != msg["purchase_id"]]
    if len(manager.data["purchases"]) == len(before):
        connection.send_error(msg["id"], "not_found", "no such receipt")
        return
    await manager.async_save()
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/receipt/status"})
@_require_perm("scan")
@callback
def ws_receipt_status(hass, connection, msg) -> None:
    """Can this user scan photos now?  Needs the `scan` permission, an AI Task entity and a media folder."""
    ai = receipts.ai_entities(hass)
    connection.send_result(
        msg["id"],
        {
            "available": bool(ai) and bool(hass.config.media_dirs),
            "has_ai": bool(ai),
            "has_media_dir": bool(hass.config.media_dirs),
            "ai_entities": ai if connection.user.is_admin else [],
            "currency": hass.config.currency,
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/receipt/scan",
        vol.Required("media_content_id"): str,
        vol.Optional("entity_id"): str,
        vol.Optional("smart", default=False): bool,  # True: classify the image (receipt / list / ...) and read quantities, units and confidence
    }
)
@_require_tech
@websocket_api.async_response
async def ws_receipt_scan(hass, connection, msg) -> None:
    try:
        result = await receipts.scan(hass, msg["media_content_id"], msg.get("entity_id"), msg["smart"])
    except ValueError as err:
        connection.send_error(msg["id"], "scan_failed", str(err))
        return
    connection.send_result(msg["id"], result)


# ------------------------------------------------------------------ security push notifications
@websocket_api.websocket_command({vol.Required("type"): "infinitix/push/test"})
@_require_tech
@websocket_api.async_response
async def ws_push_test(hass, connection, msg) -> None:
    """Send a test message to the selected notify services (an explicit admin action)."""
    from .security_push import _T

    notifier = hass.data[DOMAIN].get("push")
    if notifier is None:
        connection.send_error(msg["id"], "not_ready", "push notifier is not running")
        return
    lang = _manager(hass).data.get("home", {}).get("language", "he")
    results = await notifier.push(_T.get(lang, _T["en"])["test"], tag="infinitix_test")
    connection.send_result(msg["id"], {"results": results})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/push/log"})
@_require_tech
@callback
def ws_push_log(hass, connection, msg) -> None:
    notifier = hass.data[DOMAIN].get("push")
    connection.send_result(msg["id"], {"log": list(notifier.log) if notifier else []})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/pairing/update_device",
        vol.Required("device_id"): str,
        vol.Optional("name"): str,
        vol.Optional("area_id"): vol.Any(str, None),
    }
)
@_require_tech
@callback
def ws_pairing_update_device(hass, connection, msg) -> None:
    """Name a newly paired device and assign its room (area)."""
    try:
        pairing.async_update_device(hass, msg["device_id"], msg.get("name"), msg.get("area_id"), "area_id" in msg)
    except pairing.PairingError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)
        return
    connection.send_result(msg["id"], {})


# ------------------------------------------------------------------ alarm systems (Risco / PIMA / Paradox), admin only
@websocket_api.websocket_command({vol.Required("type"): "infinitix/alarm/status"})
@_require_tech
@websocket_api.async_response
async def ws_alarm_status(hass, connection, msg) -> None:
    connection.send_result(msg["id"], await alarms.async_status(hass))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/alarm/start", vol.Required("brand"): str})
@_require_tech
@websocket_api.async_response
async def ws_alarm_start(hass, connection, msg) -> None:
    try:
        connection.send_result(msg["id"], await alarms.async_start(hass, msg["brand"]))
    except alarms.AlarmError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/alarm/continue", vol.Required("flow_id"): str, vol.Optional("data", default=dict): dict}
)
@_require_tech
@websocket_api.async_response
async def ws_alarm_continue(hass, connection, msg) -> None:
    try:
        connection.send_result(msg["id"], await alarms.async_continue(hass, msg["flow_id"], msg["data"]))
    except alarms.AlarmError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/alarm/abort", vol.Required("flow_id"): str})
@_require_tech
@callback
def ws_alarm_abort(hass, connection, msg) -> None:
    try:
        alarms.async_abort(hass, msg["flow_id"])
    except alarms.AlarmError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)
        return
    connection.send_result(msg["id"], {})


# ------------------------------------------------------------------ music (Spotify / Music Assistant)
@websocket_api.websocket_command({vol.Required("type"): "infinitix/music/status"})
@websocket_api.async_response
async def ws_music_status(hass, connection, msg) -> None:
    """Admin: full status.  Anyone else: only the media players they may read and their own choice."""
    mine = _manager(hass).data.get("music_accounts", {}).get(connection.user.id)
    if _is_manager(hass, connection):
        status = await music.async_status(hass)
        status["players"] = [p["entity_id"] for p in music._players(hass)]
    else:
        perms = connection.user.permissions
        status = {"players": [p["entity_id"] for p in music._players(hass) if perms.check_entity(p["entity_id"], "read")]}
    status["mine"] = mine
    connection.send_result(msg["id"], status)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/music/mass/start"})
@_require_tech
@websocket_api.async_response
async def ws_music_mass_start(hass, connection, msg) -> None:
    try:
        connection.send_result(msg["id"], await music.async_start_mass(hass))
    except music.MusicError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/music/mass/continue", vol.Required("flow_id"): str, vol.Optional("data", default=dict): dict}
)
@_require_tech
@websocket_api.async_response
async def ws_music_mass_continue(hass, connection, msg) -> None:
    try:
        connection.send_result(msg["id"], await music.async_continue_mass(hass, msg["flow_id"], msg["data"]))
    except music.MusicError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/music/mass/abort", vol.Required("flow_id"): str})
@_require_tech
@callback
def ws_music_mass_abort(hass, connection, msg) -> None:
    try:
        music.async_abort_mass(hass, msg["flow_id"])
    except music.MusicError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)
        return
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/music/my_player", vol.Required("entity_id"): vol.Any(str, None)})
@websocket_api.async_response
async def ws_music_my_player(hass, connection, msg) -> None:
    """Each signed-in person chooses (or clears) their own "my music" player."""
    try:
        eid = music.validate_my_player(hass, connection.user, msg["entity_id"])
    except music.MusicError as err:
        connection.send_error(msg["id"], err.code, err.detail or err.code)
        return
    manager = _manager(hass)
    players = manager.data.setdefault("music_accounts", {})
    if eid:
        players[connection.user.id] = eid
    else:
        players.pop(connection.user.id, None)
    await manager.async_save()
    connection.send_result(msg["id"], {"mine": eid})


# ---- per-user phone notifications (each person manages their own phones; an admin manages everyone) ----

def _notify_target(hass, connection, msg) -> str | None:
    """The user being managed: oneself, or (admin only) someone else. None when not allowed."""
    uid = msg.get("user_id") or connection.user.id
    if uid != connection.user.id and not _is_manager(hass, connection):
        return None
    return uid


async def _notify_row(hass, manager, user) -> dict[str, Any]:
    return {
        "user_id": user.id,
        "name": user.name or "?",
        "phones": user_notify.phones_of(hass, user.id),
        "categories": user_notify.prefs_of(manager.data, user.id),
        "rules": user_notify.rules_of(manager.data, user.id),
        **_notify_cameras(hass, manager, user),
    }


def _notify_cameras(hass, manager, user) -> dict[str, Any]:
    """The cameras this person can be told about, and their choice.  Nothing while the camera module is off."""
    hub = hass.data[DOMAIN].get("camera")
    if hub is None or not hub.data["enabled"]:
        return {}
    conf = (manager.data.get("user_notify") or {}).get(user.id)
    return {"nvr": user_notify.camera_choice(conf), "nvr_cameras": [{"id": c, "name": v["name"], "zones": v["zones"]} for c, v in hub.cams.items() if hub.may_rewind(user, c)], "nvr_faces": hub.faces, "nvr_people": hub.library.names if permissions.allowed(manager.data, user, "recordings") else [], "admin": user.is_admin}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/user_notify/get"})
@websocket_api.async_response
async def ws_user_notify_get(hass, connection, msg) -> None:
    """Me: my phones and choices. Admin: additionally every person's (so a child's phone can be set up)."""
    manager = _manager(hass)
    me = await _notify_row(hass, manager, connection.user)
    users = []
    if _is_manager(hass, connection):
        for user in await hass.auth.async_get_users():
            if user.is_active and not user.system_generated and user.id != connection.user.id:
                users.append(await _notify_row(hass, manager, user))
        users.sort(key=lambda r: r["name"].lower())
    connection.send_result(msg["id"], {"me": me, "users": users, "categories": list(user_notify.CATEGORIES)})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/user_notify/set",
        vol.Optional("user_id"): str,
        vol.Optional("categories", default=dict): {vol.In(user_notify.CATEGORIES): bool},
        vol.Optional("rules"): {vol.In(user_notify.CATEGORIES): dict},
        vol.Optional("nvr"): dict,
    }
)
@websocket_api.async_response
async def ws_user_notify_set(hass, connection, msg) -> None:
    uid = _notify_target(hass, connection, msg)
    if uid is None:
        connection.send_error(msg["id"], "unauthorized", "only an administrator can change another person's notifications")
        return
    if await hass.auth.async_get_user(uid) is None:
        connection.send_error(msg["id"], "not_found", "unknown user")
        return
    manager = _manager(hass)
    saved = manager.data.setdefault("user_notify", {})
    cats = {**user_notify.prefs_of(manager.data, uid), **msg["categories"]}
    rules = {**(saved.get(uid, {}).get("rules") or {}), **msg.get("rules", {})}
    nvr = {**(saved.get(uid, {}).get("nvr") or {}), **msg.get("nvr", {})}
    each = nvr.pop("each", saved.get(uid, {}).get("nvr_each"))
    try:
        clean = validate_user_notify({uid: {"categories": cats, "rules": rules, **({"nvr": nvr} if nvr else {}), **({"nvr_each": each} if each else {})}})[uid]
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_format", str(err))
        return
    saved[uid] = clean
    await manager.async_save()
    connection.send_result(msg["id"], {"categories": clean["categories"], "rules": user_notify.rules_of(manager.data, uid), "nvr": user_notify.camera_choice(clean)})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/user_notify/test", vol.Optional("user_id"): str})
@websocket_api.async_response
async def ws_user_notify_test(hass, connection, msg) -> None:
    """Send a test message to the phones of one person (oneself, or anyone for an admin)."""
    uid = _notify_target(hass, connection, msg)
    if uid is None:
        connection.send_error(msg["id"], "unauthorized", "only an administrator can test another person's phones")
        return
    from .security_push import _T

    phones = [p["service"] for p in user_notify.phones_of(hass, uid)]
    if not phones:
        connection.send_error(msg["id"], "no_phone", "no phone with the INFINITIX app is registered for this user")
        return
    lang = _manager(hass).data.get("home", {}).get("language", "he")
    results = await user_notify.async_send(hass, phones, {"title": "INFINITIX", "message": _T.get(lang, _T["en"])["test"]}, "test")
    connection.send_result(msg["id"], {"results": results})


# ---- audit log ------------------------------------------------------------------------------------------------
@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/audit/list",
        vol.Optional("cat"): vol.In(AUDIT_CATEGORIES),
        vol.Optional("before"): vol.All(int, vol.Range(min=1)),
        vol.Optional("limit", default=100): vol.All(int, vol.Range(min=1, max=500)),
    }
)
@_require_tech
@callback
def ws_audit_list(hass, connection, msg) -> None:
    """Who did what (administrators with the technician login only).  There is deliberately no command to edit or clear it."""
    log = _audit(hass)
    if log is None:
        connection.send_error(msg["id"], "not_loaded", "audit log is not loaded")
        return
    connection.send_result(msg["id"], log.list(msg.get("cat"), msg.get("before"), msg["limit"]))


# ---- technician login ----------------------------------------------------------------------------------------

@websocket_api.websocket_command({vol.Required("type"): "infinitix/technician/status"})
@callback
def ws_tech_status(hass, connection, msg) -> None:
    data = _manager(hass).data
    connection.send_result(msg["id"], {
        "admin": connection.user.is_admin,
        "has_password": technician.has_password(data),
        "unlocked": connection.user.is_admin and technician.allowed(hass, data, connection.user.id, refresh=False),
    })


@websocket_api.websocket_command({vol.Required("type"): "infinitix/technician/login", vol.Required("password"): vol.All(str, vol.Length(max=technician.MAX_LEN))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_tech_login(hass, connection, msg) -> None:
    data, uid = _manager(hass).data, connection.user.id
    if not technician.has_password(data):
        connection.send_result(msg["id"], {"unlocked": True})
        return
    left = technician.lockout_left(hass, uid)
    if left:
        _note(hass, connection, "technician", "login_blocked", f"locked out, {left}s left", ok=False)
        connection.send_error(msg["id"], "locked_out", str(left))
        return
    ok = await hass.async_add_executor_job(technician.check_password, msg["password"], data["technician"])
    if not ok:
        lock_for = technician.register_failure(hass, uid)
        _note(hass, connection, "technician", "login_locked_out" if lock_for else "login_failed", ok=False)
        connection.send_error(msg["id"], "locked_out" if lock_for else "wrong_password", str(lock_for or ""))
        return
    technician.unlock(hass, uid)
    _note(hass, connection, "technician", "login")
    connection.send_result(msg["id"], {"unlocked": True, "minutes": technician.UNLOCK_SECONDS // 60})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/technician/lock"})
@callback
def ws_tech_lock(hass, connection, msg) -> None:
    technician.lock(hass, connection.user.id)
    _note(hass, connection, "technician", "lock")
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/technician/set",
        vol.Optional("password"): vol.All(str, vol.Length(max=technician.MAX_LEN)),  # omitted = remove the password
        vol.Optional("current_password"): vol.All(str, vol.Length(max=technician.MAX_LEN)),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_tech_set(hass, connection, msg) -> None:
    """Set, change or remove the technician password (administrators only; changing needs the current one)."""
    manager, uid = _manager(hass), connection.user.id
    new = msg.get("password")
    if new is not None and len(new) < technician.MIN_LEN:
        connection.send_error(msg["id"], "too_short", str(technician.MIN_LEN))
        return
    sup = access.is_super(hass, uid)
    if access.has_super(manager.data) and not sup:  # once a super code exists, the technician password is managed by a super user
        _note(hass, connection, "technician", "password_change_refused", "super code required", ok=False)
        connection.send_error(msg["id"], "super_required", "super user required")
        return
    if technician.has_password(manager.data) and not sup:  # a super user may reset it without knowing the old one
        left = technician.lockout_left(hass, uid)
        if left:
            connection.send_error(msg["id"], "locked_out", str(left))
            return
        ok = "current_password" in msg and await hass.async_add_executor_job(technician.check_password, msg["current_password"], manager.data["technician"])
        if not ok:
            lock_for = technician.register_failure(hass, uid)
            _note(hass, connection, "technician", "password_change_refused", ok=False)
            connection.send_error(msg["id"], "locked_out" if lock_for else "wrong_password", str(lock_for or ""))
            return
    changed = technician.has_password(manager.data)
    _note(hass, connection, "technician", "password_removed" if new is None else "password_changed" if changed else "password_set")
    if new is None:
        manager.data["technician"] = {}
        technician.lock(hass, uid)
    else:
        record = await hass.async_add_executor_job(technician.hash_password, new)
        manager.data["technician"] = {**record, "set_at": dt_util.utcnow().isoformat()}
        technician.unlock(hass, uid)
    await manager.async_save()
    connection.send_result(msg["id"], {"has_password": new is not None})


# ---- the page Home Assistant opens first -------------------------------------------------------------------------

async def _system_store(hass):
    """Home Assistant's own server-side store for the default dashboard (2025.12 and later), or None on an older version."""
    try:
        from homeassistant.components.frontend.storage import async_system_store
    except ImportError:
        return None
    return await async_system_store(hass)


def _default_panel_state(store) -> dict[str, Any]:
    core = (store.data.get("core") or {}) if store is not None else {}
    current = core.get("default_panel") if isinstance(core, dict) else None
    return {"supported": store is not None, "enabled": current == PANEL_URL_PATH, "current": current if isinstance(current, str) else None}


@websocket_api.websocket_command({vol.Required("type"): "infinitix/default_panel/get"})
@_require_tech
@websocket_api.async_response
async def ws_default_panel_get(hass, connection, msg) -> None:
    connection.send_result(msg["id"], _default_panel_state(await _system_store(hass)))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/default_panel/set", vol.Required("enabled"): bool})
@_require_tech
@websocket_api.async_response
async def ws_default_panel_set(hass, connection, msg) -> None:
    """Open INFINITIX first for everyone (Home Assistant's system-wide default dashboard).  A person's own choice in their profile still wins.
    Turning it off removes the setting only when it points at INFINITIX, so a different default chosen by someone else is never touched."""
    store = await _system_store(hass)
    if store is None:
        connection.send_error(msg["id"], "unsupported", "this Home Assistant has no system-wide default dashboard")
        return
    core = dict(store.data.get("core") or {})
    if msg["enabled"]:
        core["default_panel"] = PANEL_URL_PATH
    elif core.get("default_panel") == PANEL_URL_PATH:
        core.pop("default_panel", None)
    await store.async_set_item("core", core)
    _note(hass, connection, "config", "default_panel/set", f"enabled={msg['enabled']}")
    connection.send_result(msg["id"], _default_panel_state(store))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/wall_panel/get"})
@_require_tech
@callback
def ws_wall_panel_get(hass, connection, msg) -> None:
    """The bridge to the INFINITIX wall panels: the switch and the covers that need a decision."""
    bridge = hass.data[DOMAIN].get("wall_panel")
    if bridge is None:
        connection.send_error(msg["id"], "unavailable", "the wall panel bridge is not running")
        return
    connection.send_result(msg["id"], bridge.status())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/wall_panel/set",
        vol.Optional("enabled"): bool,
        vol.Optional("covers"): vol.All([vol.All(str, vol.Length(max=255))], vol.Length(max=200)),
    }
)
@_require_tech
@websocket_api.async_response
async def ws_wall_panel_set(hass, connection, msg) -> None:
    bridge = hass.data[DOMAIN].get("wall_panel")
    if bridge is None:
        connection.send_error(msg["id"], "unavailable", "the wall panel bridge is not running")
        return
    await bridge.async_set(msg.get("enabled"), msg.get("covers"))
    _note(hass, connection, "config", "wall_panel/set", f"enabled={bridge.settings['enabled']} chosen={len(bridge.settings['covers'])}")
    connection.send_result(msg["id"], bridge.status())


@websocket_api.websocket_command({vol.Required("type"): "infinitix/knobs/get"})
@_require_tech
@callback
def ws_knobs_get(hass, connection, msg) -> None:
    """The INFINITIX knobs: the switch, the one that waits for approval and the approved ones."""
    if (hub := hass.data[DOMAIN].get("knobs")) is None:
        connection.send_error(msg["id"], "unavailable", "the knobs are not running")
        return
    connection.send_result(msg["id"], hub.status())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/knobs/set",
        vol.Exclusive("enabled", "what"): bool,
        vol.Exclusive("approve", "what"): vol.All(str, vol.Length(max=6)),
        vol.Exclusive("refuse", "what"): vol.All(str, vol.Length(max=6)),
        vol.Exclusive("forget", "what"): vol.All(str, vol.Length(max=12)),
        vol.Exclusive("unlock", "what"): vol.All(str, vol.Length(max=12)),
    }
)
@_require_tech
@websocket_api.async_response
async def ws_knobs_set(hass, connection, msg) -> None:
    if (hub := hass.data[DOMAIN].get("knobs")) is None:
        connection.send_error(msg["id"], "unavailable", "the knobs are not running")
        return
    ok = True
    if "enabled" in msg:
        await hub.async_enable(msg["enabled"])
    elif "approve" in msg or "refuse" in msg:
        ok = hub.async_answer(msg.get("approve", msg.get("refuse")), "approve" in msg)
    elif "forget" in msg:
        ok = await hub.async_forget(msg["forget"])
    elif "unlock" in msg:
        ok = await hub.async_unlock(msg["unlock"])
    what = next((k for k in ("enabled", "approve", "refuse", "forget", "unlock") if k in msg), "")
    _note(hass, connection, "config", "knobs/set", f"{what}={msg.get(what) if what in ('enabled', 'forget', 'unlock') else ''}", ok=ok)
    if not ok:
        connection.send_error(msg["id"], "gone", "this request is no longer open")
        return
    connection.send_result(msg["id"], hub.status())


# ---- INFINITIX CAR (vehicles.py) ---------------------------------------------------------------------------------
def _cars(hass, connection, msg):
    if (hub := hass.data[DOMAIN].get("car")) is None:
        connection.send_error(msg["id"], "unavailable", "INFINITIX CAR is not running")
    return hub


def _car_public(hass, connection, hub) -> dict[str, Any]:
    """Asked again for every update, so taking a permission away works at once."""
    data = _manager(hass).data
    if not permissions.allowed(data, connection.user, "car"):
        return {"enabled": False, "demo": False, "vehicles": []}
    out = hub.public(permissions.allowed(data, connection.user, "car_location"), None if _is_manager(hass, connection) or connection.user.is_admin else connection.user.id)
    if permissions.allowed(data, connection.user, "finance"):  # what a charge costs is money information
        tariff = energy_guard.valid_tariff(data.get("energy_tariff"))
        out["price"] = {"kwh": tariff["price"], "currency": tariff["currency"]}
    return out


@websocket_api.websocket_command({vol.Required("type"): "infinitix/car/get"})
@_require_perm("car")
@callback
def ws_car_get(hass, connection, msg) -> None:
    """The cars as this person may see them (without the location when that permission is missing)."""
    if hub := _cars(hass, connection, msg):
        connection.send_result(msg["id"], _car_public(hass, connection, hub))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/car/subscribe"})
@_require_perm("car")
@callback
def ws_car_subscribe(hass, connection, msg) -> None:
    if (hub := _cars(hass, connection, msg)) is None:
        return

    @callback
    def _forward() -> None:
        connection.send_message(websocket_api.event_message(msg["id"], _car_public(hass, connection, hub)))

    connection.subscriptions[msg["id"]] = hub.listen(_forward)
    connection.send_result(msg["id"])
    _forward()


@websocket_api.websocket_command({vol.Required("type"): "infinitix/car/admin"})
@_require_tech
@websocket_api.async_response
async def ws_car_admin(hass, connection, msg) -> None:
    """Everything the car settings need: the switch, the cars, and what other integrations offer."""
    if hub := _cars(hass, connection, msg):
        connection.send_result(msg["id"], await hub.async_admin())


@websocket_api.websocket_command({vol.Required("type"): "infinitix/car/preview", vol.Required("car"): dict})
@_require_tech
@callback
def ws_car_preview(hass, connection, msg) -> None:
    """What this car would show, before it is saved."""
    if hub := _cars(hass, connection, msg):
        try:
            connection.send_result(msg["id"], hub.preview(msg["car"]))
        except ValueError as err:
            connection.send_error(msg["id"], "invalid", str(err))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/car/save", vol.Required("car"): dict})
@_require_tech
@websocket_api.async_response
async def ws_car_save(hass, connection, msg) -> None:
    if (hub := _cars(hass, connection, msg)) is None:
        return
    try:
        vid = await hub.async_save(msg["car"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    connection.send_result(msg["id"], {"id": vid, **await hub.async_admin()})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/car/set",
        vol.Exclusive("enabled", "what"): bool,
        vol.Exclusive("demo", "what"): bool,
        vol.Exclusive("forget", "what"): vol.All(str, vol.Length(max=8)),
        vol.Exclusive("clear_trips", "what"): vol.All(str, vol.Length(max=8)),
        vol.Exclusive("order", "what"): vol.All([vol.All(str, vol.Length(max=8))], vol.Length(max=8)),
    }
)
@_require_tech
@websocket_api.async_response
async def ws_car_set(hass, connection, msg) -> None:
    if (hub := _cars(hass, connection, msg)) is None:
        return
    for name in ("enabled", "demo"):
        if name in msg:
            await hub.async_switch(name, msg[name])
    if "forget" in msg and not await hub.async_forget(msg["forget"]):
        connection.send_error(msg["id"], "gone", "this car was already removed")
        return
    if "clear_trips" in msg:
        await hub.async_clear_trips(msg["clear_trips"])
    if "order" in msg:
        await hub.async_order(msg["order"])
    connection.send_result(msg["id"], await hub.async_admin())


# ---- access levels: super code and roles -----------------------------------------------------------------------

def _need_super(hass, connection, msg, action: str) -> bool:
    """True when the caller is in super mode; otherwise answers with an error and logs the refusal."""
    if access.is_super(hass, connection.user.id):
        return True
    _note(hass, connection, "denied", f"access/{action}", ok=False)
    connection.send_error(msg["id"], "super_required", "super user required")
    return False


@websocket_api.websocket_command({vol.Required("type"): "infinitix/access/super_login", vol.Required("code"): vol.All(str, vol.Length(max=access.MAX_LEN))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_access_super_login(hass, connection, msg) -> None:
    """Enter the super code: the administrator is in super mode for 30 minutes of activity."""
    data, uid = _manager(hass).data, connection.user.id
    if not access.has_super(data):
        connection.send_error(msg["id"], "no_super_code", "no super code is set")
        return
    left = access.lockout_left(hass, uid)
    if left:
        _note(hass, connection, "technician", "super_login_blocked", f"locked out, {left}s left", ok=False)
        connection.send_error(msg["id"], "locked_out", str(left))
        return
    if not await hass.async_add_executor_job(access.check_code, msg["code"], data):
        lock_for = access.register_failure(hass, uid)
        _note(hass, connection, "technician", "super_login_locked_out" if lock_for else "super_login_failed", ok=False)
        connection.send_error(msg["id"], "locked_out" if lock_for else "wrong_password", str(lock_for or ""))
        return
    access.elevate(hass, uid)
    _note(hass, connection, "technician", "super_login")
    connection.send_result(msg["id"], {"super": True, "minutes": access.UNLOCK_SECONDS // 60})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/access/super_lock"})
@callback
def ws_access_super_lock(hass, connection, msg) -> None:
    access.drop(hass, connection.user.id)
    _note(hass, connection, "technician", "super_lock")
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/access/set_super",
        vol.Optional("code"): vol.All(str, vol.Length(max=access.MAX_LEN)),  # omitted = remove the super code
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_access_set_super(hass, connection, msg) -> None:
    """Set the super code when none exists yet (installation of an older version); afterwards only a super user may change or remove it."""
    manager, uid = _manager(hass), connection.user.id
    new = msg.get("code")
    if new is not None and len(new) < access.MIN_LEN:
        connection.send_error(msg["id"], "too_short", str(access.MIN_LEN))
        return
    existed = access.has_super(manager.data)
    if existed and not _need_super(hass, connection, msg, "set_super"):
        return
    if not existed and new is None:
        connection.send_result(msg["id"], {"has_super": False})
        return
    rec = dict(manager.data.get("access") or {})
    if new is None:
        rec.pop("super", None)
        access.drop_all(hass)
    else:
        record = await hass.async_add_executor_job(technician.hash_password, new)
        rec["super"] = {**record, "set_at": dt_util.utcnow().isoformat()}
        access.elevate(hass, uid)
    _note(hass, connection, "technician", "super_removed" if new is None else "super_changed" if existed else "super_set")
    manager.data["access"] = rec
    await manager.async_save()
    connection.send_result(msg["id"], {"has_super": new is not None})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/access/roles"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_access_roles(hass, connection, msg) -> None:
    """The administrators and their roles (super mode only)."""
    if not _need_super(hass, connection, msg, "roles"):
        return
    data = _manager(hass).data
    users = [
        {"id": u.id, "name": u.name or "", "role": access.role_of(data, u.id), "self": u.id == connection.user.id}
        for u in await hass.auth.async_get_users()
        if u.is_admin and u.is_active and not u.system_generated
    ]
    connection.send_result(msg["id"], {"users": users})


@websocket_api.websocket_command(
    {vol.Required("type"): "infinitix/access/set_role", vol.Required("user_id"): vol.All(str, vol.Length(max=64)), vol.Required("role"): vol.In(access.ROLES)}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_access_set_role(hass, connection, msg) -> None:
    """Set an administrator to manager or user (super mode only)."""
    if not _need_super(hass, connection, msg, "set_role"):
        return
    target = await hass.auth.async_get_user(msg["user_id"])
    if target is None or not target.is_admin or target.system_generated:
        connection.send_error(msg["id"], "not_found", "no such administrator")
        return
    manager = _manager(hass)
    rec = dict(manager.data.get("access") or {})
    rec["roles"] = {**(rec.get("roles") or {}), target.id: msg["role"]}
    manager.data["access"] = rec
    if msg["role"] == access.ROLE_USER:
        technician.lock(hass, target.id)
    _note(hass, connection, "users", "role_set", f"{target.name}: {msg['role']}")
    await manager.async_save()
    connection.send_result(msg["id"], {"role": msg["role"]})


# ---- what the household taught the shopping parser ------------------------------------------------------------
@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/shopping/learn",
        vol.Required("aliases"): vol.All(list, vol.Length(min=1, max=20)),  # [{alias: what was heard, name: the product it means}]
    }
)
@websocket_api.async_response
async def ws_shopping_learn(hass, connection, msg) -> None:
    """Remember corrections (any signed-in user): "קולה זירו" is one product.  Aliases are kept apart from the canonical name."""
    manager = _manager(hass)
    try:
        new = validate_aliases(msg["aliases"])
    except ConfigError as err:
        connection.send_error(msg["id"], "invalid_format", str(err))
        return
    have = {a["alias"]: a for a in manager.data.get("shopping_aliases", [])}
    for a in new:
        have[a["alias"]] = a
    manager.data["shopping_aliases"] = list(have.values())[-MAX_ALIASES:]
    await manager.async_save()
    connection.send_result(msg["id"], {"aliases": manager.data["shopping_aliases"]})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/shopping/forget", vol.Optional("alias"): str})
@_require_tech
@websocket_api.async_response
async def ws_shopping_forget(hass, connection, msg) -> None:
    """Delete one learned alias, or all of them (administrators)."""
    manager = _manager(hass)
    keep = [a for a in manager.data.get("shopping_aliases", []) if "alias" in msg and a["alias"] != msg["alias"]]
    manager.data["shopping_aliases"] = keep
    await manager.async_save()
    connection.send_result(msg["id"], {"aliases": keep})


# ---- shopping lists (Home Assistant to-do lists) ---------------------------------------------------------------
def _list_error(connection, msg, err: lists.ListError) -> None:
    connection.send_error(msg["id"], err.code, err.detail)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/lists/get"})
@callback
def ws_lists_get(hass, connection, msg) -> None:
    """Connected lists + default (any signed-in user); the administrator also gets every list HA offers."""
    data = _manager(hass).data
    out = lists.overview(hass, data)
    if _is_manager(hass, connection):
        out["available"] = lists.discover(hass, data)
    connection.send_result(msg["id"], out)


async def _lists_change(hass, connection, msg, action) -> None:
    manager = _manager(hass)
    try:
        extra = action(manager.data)
        if asyncio.iscoroutine(extra):
            extra = await extra
    except lists.ListError as err:
        _list_error(connection, msg, err)
        return
    await manager.async_save()
    out = lists.overview(hass, manager.data)
    out["available"] = lists.discover(hass, manager.data)
    out["result"] = extra if isinstance(extra, dict) else None
    connection.send_result(msg["id"], out)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/lists/connect", vol.Required("entity_id"): str, vol.Optional("make_default", default=False): bool})
@_require_tech
@websocket_api.async_response
async def ws_lists_connect(hass, connection, msg) -> None:
    await _lists_change(hass, connection, msg, lambda d: lists.connect(hass, d, msg["entity_id"], msg["make_default"]))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/lists/disconnect", vol.Required("key"): str})
@_require_tech
@websocket_api.async_response
async def ws_lists_disconnect(hass, connection, msg) -> None:
    """Remove from INFINITIX only; the list and its items stay in Home Assistant."""
    await _lists_change(hass, connection, msg, lambda d: lists.disconnect(hass, d, msg["key"]))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/lists/set_default", vol.Required("key"): str})
@_require_tech
@websocket_api.async_response
async def ws_lists_set_default(hass, connection, msg) -> None:
    await _lists_change(hass, connection, msg, lambda d: lists.set_default(hass, d, msg["key"]))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/lists/reconnect", vol.Required("key"): str, vol.Required("entity_id"): str})
@_require_tech
@websocket_api.async_response
async def ws_lists_reconnect(hass, connection, msg) -> None:
    await _lists_change(hass, connection, msg, lambda d: lists.reconnect(hass, d, msg["key"], msg["entity_id"]))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/lists/create", vol.Required("name"): str, vol.Optional("connect", default=True): bool, vol.Optional("make_default", default=False): bool})
@_require_tech
@websocket_api.async_response
async def ws_lists_create(hass, connection, msg) -> None:
    """Create a real Local To-do list through Home Assistant's own flow; connect it when asked."""
    async def action(data):
        made = await lists.async_create(hass, msg["name"])
        if msg["connect"]:
            lists.connect(hass, data, made["entity_id"], msg["make_default"])
        return made
    await _lists_change(hass, connection, msg, action)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/lists/rename", vol.Required("entity_id"): str, vol.Required("name"): str})
@_require_tech
@websocket_api.async_response
async def ws_lists_rename(hass, connection, msg) -> None:
    await _lists_change(hass, connection, msg, lambda d: lists.rename(hass, msg["entity_id"], msg["name"]))


# ------------------------------------------------------------------ app permissions for Home Assistant users (0.11.0)
@websocket_api.websocket_command({vol.Required("type"): "infinitix/permissions/get"})
@websocket_api.async_response
async def ws_permissions_get(hass, connection, msg) -> None:
    """Own permissions (any user); the manager also gets the user table."""
    data = _manager(hass).data
    out: dict[str, Any] = {"mine": permissions.effective(data, connection.user), "keys": list(permissions.KEYS), "levels": permissions.LEVELS}
    if _is_manager(hass, connection):
        cfg = data.get("permissions") or permissions.valid(None)
        out["defaults"] = {**permissions.DEFAULTS, **cfg.get("defaults", {})}
        out["users"] = [
            {"id": u.id, "name": u.name, "is_admin": u.is_admin, "active": u.is_active, "overrides": (cfg.get("users") or {}).get(u.id, {}),
             "effective": permissions.effective(data, u), "level": permissions.level_of(permissions.effective(data, u)),
             "me": u.id == connection.user.id, "owner": u.is_owner, "local_only": u.local_only}
            for u in sorted([x for x in await hass.auth.async_get_users() if not x.system_generated], key=lambda x: (x.name or "").casefold())
        ]
    connection.send_result(msg["id"], out)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/permissions/set",
        vol.Optional("defaults"): dict,
        vol.Optional("user_id"): vol.All(str, vol.Length(min=1, max=64)),
        vol.Optional("perms"): vol.Any(None, dict),  # None: back to the default
        vol.Optional("level"): vol.In(list(permissions.LEVELS)),  # a ready-made level instead of `perms`
    }
)
@_require_tech
@websocket_api.async_response
async def ws_permissions_set(hass, connection, msg) -> None:
    manager = _manager(hass)
    cfg = manager.data.setdefault("permissions", permissions.valid(None))
    try:
        if "defaults" in msg:
            cfg = permissions.valid({"defaults": {**cfg.get("defaults", {}), **msg["defaults"]}, "users": cfg.get("users", {})})
        if "user_id" in msg:
            if "level" in msg:
                msg = {**msg, "perms": dict(permissions.LEVELS[msg["level"]])}
            if "perms" not in msg:
                raise ValueError("perms or level is required with user_id")
            if await hass.auth.async_get_user(msg["user_id"]) is None:
                raise ValueError("no such user")
            users = dict(cfg.get("users", {}))
            if msg["perms"]:
                users[msg["user_id"]] = msg["perms"]
            else:
                users.pop(msg["user_id"], None)
            cfg = permissions.valid({"defaults": cfg.get("defaults", {}), "users": users})
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_permissions", str(err))
        return
    manager.data["permissions"] = cfg
    await manager.async_save()
    connection.send_result(msg["id"], {"defaults": cfg["defaults"], "users": cfg["users"]})


# ------------------------------------------------------------------ INFINITIX Voice (0.12.0)
def _voice(hass: HomeAssistant) -> voice_assistant.Voice:
    return hass.data[DOMAIN].setdefault("voice", voice_assistant.Voice())


def _vcfg(hass: HomeAssistant) -> dict[str, Any]:
    return _manager(hass).data.get("voice_assistant") or voice_assistant.default_voice()


@websocket_api.websocket_command({vol.Required("type"): "infinitix/voice/get"})
@callback
def ws_voice_get(hass, connection, msg) -> None:
    """Settings every signed-in user needs to show the assistant; the technician gets the full record."""
    cfg = _vcfg(hass)
    out = voice_assistant.public(cfg) | {"allowed": _can(hass, connection, "voice")}
    if _is_manager(hass, connection):
        out["config"] = cfg
    connection.send_result(msg["id"], out)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/voice/set", vol.Required("config"): dict})
@_require_tech
@websocket_api.async_response
async def ws_voice_set(hass, connection, msg) -> None:
    try:
        cfg = voice_assistant.validate_voice(msg["config"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    manager = _manager(hass)
    manager.data["voice_assistant"] = cfg
    await manager.async_save()
    connection.send_result(msg["id"], {"config": cfg, **voice_assistant.public(cfg), "allowed": True})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/voice/discover"})
@_require_tech
@websocket_api.async_response
async def ws_voice_discover(hass, connection, msg) -> None:
    connection.send_result(msg["id"], await voice_assistant.discover(hass))


@websocket_api.websocket_command({vol.Required("type"): "infinitix/voice/entities"})
@_require_tech
@callback
def ws_voice_entities(hass, connection, msg) -> None:
    connection.send_result(msg["id"], {"entities": voice_assistant.entity_rows(hass), "policy": _vcfg(hass)["confirm"]})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/voice/expose", vol.Required("changes"): dict})
@_require_tech
@callback
def ws_voice_expose(hass, connection, msg) -> None:
    try:
        n = voice_assistant.expose(hass, msg["changes"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_entity", str(err))
        return
    connection.send_result(msg["id"], {"changed": n, "entities": voice_assistant.entity_rows(hass)})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/voice/command",
        vol.Required("text"): vol.All(str, vol.Length(max=400)),
        vol.Optional("conversation_id"): vol.Any(None, str),
        vol.Optional("language"): vol.Any(None, str),
        vol.Optional("confirm_token"): vol.Any(None, str),
    }
)
@_require_perm("voice")
@websocket_api.async_response
async def ws_voice_command(hass, connection, msg) -> None:
    cfg = _vcfg(hass)
    if not cfg["enabled"]:
        connection.send_error(msg["id"], "voice_disabled", "the voice assistant is off")
        return
    result = await voice_assistant.command(hass, _voice(hass), cfg, connection.user, msg["text"], msg.get("conversation_id"), msg.get("language"), msg.get("confirm_token"))
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command({vol.Required("type"): "infinitix/voice/claim", vol.Required("key"): vol.All(str, vol.Length(min=8, max=64))})
@_require_perm("voice")
@callback
def ws_voice_claim(hass, connection, msg) -> None:
    """True the first time a request id is seen: a retried (timed-out) request must not repeat its side effects."""
    connection.send_result(msg["id"], {"first": _voice(hass).claim(f"{connection.user.id}:{msg['key']}")})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/voice/diag"})
@_require_tech
@callback
def ws_voice_diag(hass, connection, msg) -> None:
    connection.send_result(msg["id"], {"log": list(reversed(_voice(hass).diag))})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/voice/diag_report",
        vol.Required("stage"): vol.All(str, vol.Length(max=30)),
        vol.Required("ok"): bool,
        vol.Optional("ms"): vol.Any(None, vol.All(int, vol.Range(min=0, max=600000))),
        vol.Optional("error"): vol.Any(None, str),
    }
)
@_require_perm("voice")
@callback
def ws_voice_diag_report(hass, connection, msg) -> None:
    """The browser reports what it measured (stage, duration, sanitised error) – never audio or text."""
    voice_assistant.diag_add(_voice(hass).diag, msg["stage"], msg["ok"], msg.get("ms"), msg.get("error"))
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/voice/assign"})
@_require_tech
@websocket_api.async_response
async def ws_voice_assign(hass, connection, msg) -> None:
    cfg = _vcfg(hass)
    name = None
    if cfg["pipeline_id"] and "assist_pipeline" in hass.config.components:
        from homeassistant.components.assist_pipeline.pipeline import async_get_pipeline

        try:
            name = async_get_pipeline(hass, cfg["pipeline_id"]).name
        except Exception:  # noqa: BLE001
            name = None
    connection.send_result(msg["id"], {"results": await voice_assistant.assign_satellites(hass, cfg, name)})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/voice/test_entity"})
@_require_tech
@callback
def ws_voice_test_entity(hass, connection, msg) -> None:
    """Permission check for the harmless test entity: exists, available, exposed to the assistant (nothing is switched)."""
    eid = _vcfg(hass).get("test_entity")
    row = next((r for r in voice_assistant.entity_rows(hass) if r["entity_id"] == eid), None) if eid else None
    connection.send_result(msg["id"], {"entity_id": eid, "found": row is not None, "available": bool(row and row["available"]), "exposed": bool(row and row["exposed"])})


# ------------------------------------------------------------------ design template (0.13.0)
TEMPLATES = ("classic", "night", "hotel", "signature", "edge", "soft", "glass", "obsidian", "pro")


@websocket_api.websocket_command({vol.Required("type"): "infinitix/template/set", vol.Required("template"): vol.In(TEMPLATES)})
@websocket_api.async_response
async def ws_template_set(hass, connection, msg) -> None:
    """The look of the whole household. Any signed-in user may choose it (a product decision, kept in 0.22.0; every change is now in the
    audit log with who made it); the logo and brand colours are not part of a template."""
    manager = _manager(hass)
    _note(hass, connection, "config", "template/set", f"template={msg['template']}")
    manager.data["template"] = msg["template"]
    await manager.async_save()
    connection.send_result(msg["id"], {"template": msg["template"]})


# ------------------------------------------------------------------ pictures of rooms / scenarios (0.14.0)
@websocket_api.websocket_command({vol.Required("type"): "infinitix/image/set_scene", vol.Required("key"): str, vol.Required("scene"): dict, vol.Optional("params"): dict})
@_require_perm("design")
@websocket_api.async_response
async def ws_image_set_scene(hass, connection, msg) -> None:
    """Choose a gallery illustration for a room / scenario (no upload involved)."""
    try:
        key, scene, params = images.valid_key(msg["key"]), images.valid_scene(msg["scene"]), images.valid_params(msg.get("params"))
        await images.set_entry(hass, key, {"scene": scene, **params})
        _note(hass, connection, "config", "image/set_scene", f"key={key}")
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_image", str(err))
        return
    connection.send_result(msg["id"], {"key": key})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/image/use_file", vol.Required("key"): str, vol.Required("file"): str, vol.Optional("params"): dict})
@_require_perm("design")
@websocket_api.async_response
async def ws_image_use_file(hass, connection, msg) -> None:
    """Reuse a picture that was already uploaded for another room / scenario (no second upload; the file is shared)."""
    try:
        key, params = images.valid_key(msg["key"]), images.valid_params(msg.get("params"))
        name = msg["file"].removesuffix(".webp")
        if not re.fullmatch(r"[0-9a-f]{32}", name) or name not in {x["file"] for x in await hass.async_add_executor_job(images.library, images.folder(hass), 500)}:
            raise ValueError("this picture is not one of the uploaded pictures")
        await images.set_entry(hass, key, {"file": name, **params})
        _note(hass, connection, "config", "image/use_file", f"key={key}")
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_image", str(err))
        return
    connection.send_result(msg["id"], {"key": key})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/image/library"})
@_require_perm("design")
@websocket_api.async_response
async def ws_image_library(hass, connection, msg) -> None:
    """The pictures this home has uploaded (newest first), whichever room or scenario uses them now."""
    connection.send_result(msg["id"], {"files": await hass.async_add_executor_job(images.library, images.folder(hass))})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/image/params", vol.Required("key"): str, vol.Required("params"): dict})
@_require_perm("design")
@websocket_api.async_response
async def ws_image_params(hass, connection, msg) -> None:
    """Adjust zoom / position / brightness / overlay of the picture a key already has."""
    try:
        key = images.valid_key(msg["key"])
        cur = _manager(hass).data.get("images", {}).get(key)
        if not cur:
            raise ValueError("no picture is set for this item")
        await images.set_entry(hass, key, {**{k: v for k, v in cur.items() if k in ("file", "scene")}, **images.valid_params({**cur, **msg["params"]})})
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_image", str(err))
        return
    connection.send_result(msg["id"], {"key": key})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/image/clear", vol.Required("key"): str})
@_require_perm("design")
@websocket_api.async_response
async def ws_image_clear(hass, connection, msg) -> None:
    """Back to the default picture."""
    try:
        key = images.valid_key(msg["key"])
        _note(hass, connection, "config", "image/clear", f"key={key}")
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_image", str(err))
        return
    await images.set_entry(hass, key, None)
    connection.send_result(msg["id"], {"key": key})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/image/subscribe"})
@callback
def ws_image_subscribe(hass, connection, msg) -> None:
    """Tell every open panel (any signed-in user) that pictures changed, so devices stay in sync without a reload."""
    from homeassistant.helpers.dispatcher import async_dispatcher_connect

    @callback
    def _forward() -> None:
        connection.send_message(websocket_api.event_message(msg["id"], {"changed": True}))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, images.SIGNAL, _forward)
    connection.send_result(msg["id"])


# ------------------------------------------------------------------ personal settings (0.15.0)
@websocket_api.websocket_command({vol.Required("type"): "infinitix/prefs/get"})
@callback
def ws_prefs_get(hass, connection, msg) -> None:
    """The signed-in user's own settings (nobody can read another user's)."""
    connection.send_result(msg["id"], {"prefs": prefs.valid(_manager(hass).data.get("user_prefs", {}).get(connection.user.id))})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/prefs/set", vol.Required("prefs"): dict})
@websocket_api.async_response
async def ws_prefs_set(hass, connection, msg) -> None:
    """Save the caller's own settings.  Arrangement needs the `layout` permission, personal rooms need `rooms`; every device in a
    personal room must be one this user may already read in Home Assistant."""
    manager, user = _manager(hass), connection.user
    new = prefs.valid(msg["prefs"])
    old = prefs.valid(manager.data.get("user_prefs", {}).get(user.id))
    if (new["rooms"] != old["rooms"] and not permissions.allowed(manager.data, user, "rooms")) or (
        new["scenes"] != old["scenes"] and not permissions.allowed(manager.data, user, "scenes")
    ) or (
        {k: new[k] for k in ("template", "anim", "layout", "cams", "sys")} != {k: old[k] for k in ("template", "anim", "layout", "cams", "sys")} and not permissions.allowed(manager.data, user, "layout")
    ):
        raise Unauthorized()
    if not user.is_admin:
        for room in new["rooms"]:
            room["entities"] = [e for e in room["entities"] if user.permissions.check_entity(e, "read")]
        for sc in new["scenes"]:  # a scenario may only touch devices this user may control in Home Assistant
            sc["actions"] = [a for a in sc["actions"] if user.permissions.check_entity(a["entity_id"], "control")]
    manager.data.setdefault("user_prefs", {})[user.id] = new
    await manager.async_save()
    connection.send_result(msg["id"], {"prefs": new})


# ---- smart secretary (0.24.0) ----------------------------------------------------------------------------------
# Any signed-in user may use it; what a person sees is decided by each item's visibility (see secretary.py).  The audit log
# records that something changed and its kind/visibility, never the title or the note (a private item stays private).

def _sec(hass: HomeAssistant):
    return hass.data[DOMAIN]["secretary"]


@websocket_api.websocket_command({vol.Required("type"): "infinitix/secretary/list"})
@callback
def ws_secretary_list(hass, connection, msg) -> None:
    sec = _sec(hass)
    connection.send_result(msg["id"], {"items": sec.visible_items(connection.user.id), "members": sec.members, "me": connection.user.id, "admin": connection.user.is_admin})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/secretary/save", vol.Required("item"): dict})
@websocket_api.async_response
async def ws_secretary_save(hass, connection, msg) -> None:
    sec, user = _sec(hass), connection.user
    old = sec.get(msg["item"].get("id")) if isinstance(msg["item"].get("id"), str) else None
    if old is not None and (not secretary.can_see(old, user.id, sec.members) or not secretary.can_edit(old, user.id, user.is_admin)):
        _note(hass, connection, "denied", "secretary/save", ok=False)
        raise Unauthorized()
    item = secretary.clean_item(msg["item"], owner=old["owner"] if old else user.id, members=sec.members)
    if item is None:
        connection.send_error(msg["id"], "invalid_format", "title is required")
        return
    if old is None and len(sec.items) >= secretary.MAX_ITEMS:
        connection.send_error(msg["id"], "too_many", "too many items")
        return
    if old is not None:
        item["created"] = old["created"]
        sec.items[sec.items.index(old)] = item
    else:
        item["id"] = secretary.new_id() if sec.get(item["id"]) else item["id"]
        sec.items.append(item)
    await sec.async_save()
    _note(hass, connection, "config", "secretary/save", f"{item['kind']} · {item['scope']}")
    connection.send_result(msg["id"], {"item": item})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/secretary/delete", vol.Required("item_id"): vol.All(str, vol.Length(max=40))})
@websocket_api.async_response
async def ws_secretary_delete(hass, connection, msg) -> None:
    sec, user = _sec(hass), connection.user
    old = sec.get(msg["item_id"])
    if old is None or not secretary.can_see(old, user.id, sec.members):
        connection.send_error(msg["id"], "not_found", "no such item")
        return
    if not secretary.can_edit(old, user.id, user.is_admin):
        _note(hass, connection, "denied", "secretary/delete", ok=False)
        raise Unauthorized()
    sec.items.remove(old)
    await sec.async_save()
    _note(hass, connection, "config", "secretary/delete", f"{old['kind']} · {old['scope']}")
    connection.send_result(msg["id"], {"deleted": True})


@websocket_api.websocket_command({
    vol.Required("type"): "infinitix/secretary/done", vol.Required("item_id"): vol.All(str, vol.Length(max=40)),
    vol.Required("day"): vol.All(str, vol.Length(max=10)), vol.Required("value"): bool,
})
@websocket_api.async_response
async def ws_secretary_done(hass, connection, msg) -> None:
    """Tick an item (or one day of a repeating item) done.  Anyone who can see it may tick it."""
    sec, user = _sec(hass), connection.user
    item = sec.get(msg["item_id"])
    day = secretary._day(msg["day"])
    if item is None or not secretary.can_see(item, user.id, sec.members) or not day:
        connection.send_error(msg["id"], "not_found", "no such item")
        return
    if item["repeat"] == "none":
        item["status"] = "done" if msg["value"] else "open"
    else:
        done = set(item["completions"])
        (done.add if msg["value"] else done.discard)(day)
        item["completions"] = sorted(done)[-secretary.MAX_COMPLETIONS:]
    await sec.async_save()
    connection.send_result(msg["id"], {"item": item})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/secretary/member_save", vol.Required("member"): dict})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_secretary_member_save(hass, connection, msg) -> None:
    sec = _sec(hass)
    users = {u.id for u in await hass.auth.async_get_users() if u.is_active and not u.system_generated}
    member = secretary.clean_member(msg["member"], users)
    if member is None:
        connection.send_error(msg["id"], "invalid_format", "name is required")
        return
    old = next((m for m in sec.members if m["id"] == member["id"]), None)
    if old is None and len(sec.members) >= secretary.MAX_MEMBERS:
        connection.send_error(msg["id"], "too_many", "too many people")
        return
    if old is not None:
        sec.members[sec.members.index(old)] = member
    else:
        sec.members.append(member)
    await sec.async_save()
    _note(hass, connection, "config", "secretary/member_save", member["role"])
    connection.send_result(msg["id"], {"member": member})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/secretary/member_delete", vol.Required("item_id"): vol.All(str, vol.Length(max=40))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_secretary_member_delete(hass, connection, msg) -> None:
    sec = _sec(hass)
    sec.members = [m for m in sec.members if m["id"] != msg["item_id"]]
    for c in sec.chats.values():
        c["members"] = [m for m in c["members"] if m != msg["item_id"]]
    for item in sec.items:  # nobody stays referenced by an item after leaving the household
        item["audience"] = [a for a in item["audience"] if a != msg["item_id"]]
        if item["assignee"] == msg["item_id"]:
            item["assignee"] = ""
    await sec.async_save()
    _note(hass, connection, "config", "secretary/member_delete")
    connection.send_result(msg["id"], {"deleted": True})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/propmap/set", vol.Required("floor"): str, vol.Required("map"): dict})
@_require_tech
@websocket_api.async_response
async def ws_propmap_set(hass, connection, msg) -> None:
    """Save where the devices of one floor sit on the map (administrator with the technician login)."""
    if not propmap.FLOOR_RE.match(msg["floor"]):
        connection.send_error(msg["id"], "invalid_floor", "invalid floor id")
        return
    manager = _manager(hass)
    maps = manager.data.setdefault("property_map", {})
    if msg["floor"] not in maps and len(maps) >= propmap.MAX_FLOORS:
        connection.send_error(msg["id"], "too_many", "too many floors")
        return
    maps[msg["floor"]] = propmap.valid_floor(msg["map"])
    await manager.async_save()
    connection.send_result(msg["id"], {"map": maps[msg["floor"]]})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/energy_guard/subscribe"})
@callback
def ws_guard_subscribe(hass, connection, msg) -> None:
    """Live list of lights waiting to be switched off (every signed-in user sees the pop-up)."""
    guard = hass.data[DOMAIN].get("energy_guard")
    if guard is None:
        connection.send_error(msg["id"], "not_ready", "energy guard is not running")
        return

    @callback
    def _forward(event: dict[str, Any]) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], event))

    connection.subscriptions[msg["id"]] = guard.subscribe(_forward)
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "infinitix/energy_guard/respond", vol.Required("eid"): str, vol.Required("action"): vol.In(["off", "keep"])})
@websocket_api.async_response
async def ws_guard_respond(hass, connection, msg) -> None:
    """Answer the pop-up: turn the light off now, or keep it on for a while."""
    guard = hass.data[DOMAIN].get("energy_guard")
    ok = bool(guard) and await guard.async_respond(msg["eid"], msg["action"], connection.user)
    connection.send_result(msg["id"], {"ok": ok})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/energy_guard/get"})
@_require_tech
@callback
def ws_guard_get(hass, connection, msg) -> None:
    connection.send_result(msg["id"], {"settings": energy_guard.valid(_manager(hass).data.get("energy_guard"))})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/energy_guard/set", vol.Required("settings"): dict})
@_require_tech
@websocket_api.async_response
async def ws_guard_set(hass, connection, msg) -> None:
    manager = _manager(hass)
    manager.data["energy_guard"] = energy_guard.valid(msg["settings"])
    await manager.async_save()
    connection.send_result(msg["id"], {"settings": manager.data["energy_guard"]})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/energy/get"})
@_require_tech
@callback
def ws_energy_get(hass, connection, msg) -> None:
    """Everything the energy management page needs: guard settings, tariff and what was learned for each light."""
    data = _manager(hass).data
    learn = []
    for eid, rows in sorted((data.get("energy_learn") or {}).items()):
        mins = [r[1] for r in rows]
        learn.append({"eid": eid, "n": len(rows), "median": round(energy_guard.percentile(mins, 0.5)), "p90": round(energy_guard.percentile(mins, 0.9)), "threshold": energy_guard.learned_minutes(rows)})
    connection.send_result(msg["id"], {
        "settings": energy_guard.valid(data.get("energy_guard")),
        "tariff": energy_guard.valid_tariff(data.get("energy_tariff")),
        "learn": learn,
        "min_sessions": energy_guard.MIN_SESSIONS,
        "status": (hass.data[DOMAIN].get("energy_guard").status() if hass.data[DOMAIN].get("energy_guard") else None),
    })


@websocket_api.websocket_command({vol.Required("type"): "infinitix/energy/tariff_set", vol.Required("tariff"): dict})
@_require_tech
@websocket_api.async_response
async def ws_tariff_set(hass, connection, msg) -> None:
    manager = _manager(hass)
    manager.data["energy_tariff"] = energy_guard.valid_tariff(msg["tariff"])
    await manager.async_save()
    connection.send_result(msg["id"], {"tariff": manager.data["energy_tariff"]})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/energy/learn_reset", vol.Optional("eid"): str})
@_require_tech
@websocket_api.async_response
async def ws_learn_reset(hass, connection, msg) -> None:
    """Forget what was learned, for one light or for all of them."""
    manager = _manager(hass)
    store = manager.data.setdefault("energy_learn", {})
    if msg.get("eid"):
        store.pop(msg["eid"], None)
    else:
        store.clear()
    await manager.async_save()
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/floors"})
@callback
def ws_floors(hass, connection, msg) -> None:
    """Floors of the house and which floor each area is on (read-only; names of floors and ids only - no entities)."""
    floors = [{"id": f.floor_id, "name": f.name, "level": f.level, "icon": f.icon} for f in fr.async_get(hass).async_list_floors()]
    areas = {a.id: a.floor_id for a in ar.async_get(hass).async_list_areas() if a.floor_id}
    floors.sort(key=lambda f: (f["level"] is None, -(f["level"] or 0), f["name"].casefold()))
    connection.send_result(msg["id"], {"floors": floors, "areas": areas})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/secretary/import", vol.Required("items"): [dict], vol.Required("scope"): vol.In(secretary.SCOPES)})
@websocket_api.async_response
async def ws_secretary_import(hass, connection, msg) -> None:
    """Add many items at once (from a calendar file read in the browser).  They are the caller's own; nothing existing is changed."""
    sec, user = _sec(hass), connection.user
    if len(msg["items"]) > secretary.MAX_IMPORT:
        connection.send_error(msg["id"], "too_many", f"at most {secretary.MAX_IMPORT} items at a time")
        return
    added = 0
    for raw in msg["items"]:
        if len(sec.items) >= secretary.MAX_ITEMS:
            break
        item = secretary.clean_item({**raw, "id": None, "scope": msg["scope"], "audience": [], "completions": []}, owner=user.id, members=sec.members)
        if item is not None:
            sec.items.append(item)
            added += 1
    await sec.async_save()
    _note(hass, connection, "config", "secretary/import", f"{added} items · {msg['scope']}")
    connection.send_result(msg["id"], {"added": added, "skipped": len(msg["items"]) - added})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/secretary/assign", vol.Required("item_id"): vol.All(str, vol.Length(max=40)), vol.Required("assignee"): vol.All(str, vol.Length(max=40))})
@websocket_api.async_response
async def ws_secretary_assign(hass, connection, msg) -> None:
    """Hand over who is responsible (a ride, a task).  The owner, an administrator, or the person currently responsible may do it."""
    sec, user = _sec(hass), connection.user
    item = sec.get(msg["item_id"])
    if item is None or not secretary.can_see(item, user.id, sec.members):
        connection.send_error(msg["id"], "not_found", "no such item")
        return
    current = next((m for m in sec.members if m["id"] == item["assignee"]), None)
    if not (secretary.can_edit(item, user.id, user.is_admin) or (current and current.get("user_id") == user.id)):
        _note(hass, connection, "denied", "secretary/assign", ok=False)
        raise Unauthorized()
    if msg["assignee"] and not any(m["id"] == msg["assignee"] for m in sec.members):
        connection.send_error(msg["id"], "invalid_format", "unknown person")
        return
    item["assignee"] = msg["assignee"]
    await sec.async_save()
    _note(hass, connection, "config", "secretary/assign", item["kind"])
    connection.send_result(msg["id"], {"item": item})


# ---- family chat -----------------------------------------------------------------------------------------------

@websocket_api.websocket_command({vol.Required("type"): "infinitix/chat/list"})
@callback
def ws_chat_list(hass, connection, msg) -> None:
    """Both chats' settings for everyone; the messages only for the chats this person takes part in."""
    sec, uid = _sec(hass), connection.user.id
    out = {}
    for key, c in sec.chats.items():
        inside = secretary.in_chat(c, uid, sec.members)
        out[key] = {"members": c["members"], "joined": inside, "link": c["link"] if inside else "", "posts": c["posts"] if inside else []}
    connection.send_result(msg["id"], {"chats": out})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/chat/post", vol.Required("chat"): vol.In(secretary.CHATS), vol.Required("text"): vol.All(str, vol.Length(max=secretary.MAX_POST_LEN))})
@websocket_api.async_response
async def ws_chat_post(hass, connection, msg) -> None:
    sec, user = _sec(hass), connection.user
    chat, text = sec.chats[msg["chat"]], msg["text"].strip()
    if not secretary.in_chat(chat, user.id, sec.members):
        _note(hass, connection, "denied", "chat/post", ok=False)
        raise Unauthorized()
    if not text:
        connection.send_error(msg["id"], "invalid_format", "empty message")
        return
    me = next(m for m in sec.members if m.get("user_id") == user.id and m["id"] in chat["members"])
    post = {"id": secretary.new_id(), "author": user.id, "name": me["name"], "text": text, "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    chat["posts"] = [*chat["posts"], post][-secretary.MAX_POSTS:]
    await sec.async_save()
    connection.send_result(msg["id"], {"post": post})  # message text is never written to the audit log


@websocket_api.websocket_command({vol.Required("type"): "infinitix/chat/delete_post", vol.Required("chat"): vol.In(secretary.CHATS), vol.Required("post_id"): vol.All(str, vol.Length(max=40))})
@websocket_api.async_response
async def ws_chat_delete_post(hass, connection, msg) -> None:
    sec, user = _sec(hass), connection.user
    chat = sec.chats[msg["chat"]]
    post = next((p for p in chat["posts"] if p["id"] == msg["post_id"]), None)
    if post is None or not secretary.in_chat(chat, user.id, sec.members):
        connection.send_error(msg["id"], "not_found", "no such message")
        return
    if post["author"] != user.id and not user.is_admin:
        _note(hass, connection, "denied", "chat/delete_post", ok=False)
        raise Unauthorized()
    chat["posts"].remove(post)
    await sec.async_save()
    connection.send_result(msg["id"], {"deleted": True})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/chat/config", vol.Required("chat"): vol.In(secretary.CHATS), vol.Required("members"): [str], vol.Required("link"): vol.All(str, vol.Length(max=200))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_chat_config(hass, connection, msg) -> None:
    """Who takes part (household members) and the optional WhatsApp group link people use to talk between phones."""
    sec = _sec(hass)
    link = secretary.clean_link(msg["link"])
    if link is None:
        connection.send_error(msg["id"], "invalid_format", "not a WhatsApp group invite link")
        return
    ids = {m["id"] for m in sec.members}
    members = [m for m in dict.fromkeys(msg["members"]) if m in ids]
    if link and any(k != msg["chat"] and c["link"] == link for k, c in sec.chats.items()):
        connection.send_error(msg["id"], "invalid_format", "that link is already used by the other chat")
        return
    sec.chats[msg["chat"]].update(members=members, link=link)
    await sec.async_save()
    _note(hass, connection, "config", "chat/config", f"{msg['chat']} · {len(members)} people")
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command({vol.Required("type"): "infinitix/login_brand/get"})
@websocket_api.require_admin
@callback
def ws_login_brand_get(hass, connection, msg) -> None:
    """Sign-in page branding: the switch, the Help address and whether it is active (administrators only)."""
    brand = hass.data.get(DOMAIN, {}).get("login_brand")
    connection.send_result(msg["id"], brand.status() if brand else {"enabled": False, "support_url": "", "hook": False, "launch_hook": False, "layout_ok": None, "index_layout_ok": None, "launch_screen": False})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "infinitix/login_brand/set",
        vol.Optional("enabled"): bool,
        vol.Optional("support_url"): vol.All(str, vol.Length(max=300)),
        vol.Optional("launch_screen"): bool,
    }
)
@_require_tech
@websocket_api.async_response
async def ws_login_brand_set(hass, connection, msg) -> None:
    brand = hass.data.get(DOMAIN, {}).get("login_brand")
    if brand is None:
        connection.send_error(msg["id"], "unavailable", "login branding is not running")
        return
    try:
        await brand.async_update(msg.get("enabled"), msg.get("support_url"), msg.get("launch_screen"))
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_url", str(err))
        return
    _note(hass, connection, "config", "login_brand", f"enabled={brand.data['enabled']} launch_screen={brand.data['launch_screen']}")
    connection.send_result(msg["id"], brand.status())
