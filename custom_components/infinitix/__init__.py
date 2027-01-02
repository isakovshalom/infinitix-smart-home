"""INFINITIX Smart Home: a self-building dashboard for Home Assistant."""

from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, EVENT_HOMEASSISTANT_STOP
from homeassistant.core import CoreState, Event, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er

from .const import (
    CONF_SHOW_IN_SIDEBAR,
    CONF_SIDEBAR_TITLE,
    DEFAULT_SIDEBAR_TITLE,
    DOMAIN,
    FRONTEND_VERSION,
    PANEL_MODULE,
    PANEL_URL_PATH,
    PANEL_WEBCOMPONENT,
    STATIC_URL,
)
from .scenarios import JEWISH_DOMAIN, ScenarioRunner
from .energy_guard import EnergyGuard
from .security_push import SecurityNotifier
from .shopping_notify import ShoppingWatcher
from .wall_panel import WallPanelBridge
from .knobs import KnobHub, KnobView
from .vehicles import VehicleHub
from .openings import Openings
from .camera import CameraHub
from .camera.views import VIEWS as CAMERA_VIEWS
from .storage import ConfigManager
from .validation import ConfigError, validate_access
from .scenario_ext import ExtStore
from . import access, technician
from . import permissions
from .auditlog import AuditLog
from .secretary import Secretary
from .images import ImageFileView, ImageUploadView
from .login_brand import LoginBrand
from .receipt_view import ReceiptScanView
from .websocket_api import async_register_commands

_LOGGER = logging.getLogger(__name__)

FRONTEND_DIR = Path(__file__).parent / "frontend"
VERSIONED_URL = f"{STATIC_URL}/v{FRONTEND_VERSION}"


def _options(entry: ConfigEntry) -> dict:
    return {
        CONF_SHOW_IN_SIDEBAR: entry.options.get(CONF_SHOW_IN_SIDEBAR, True),
        CONF_SIDEBAR_TITLE: entry.options.get(CONF_SIDEBAR_TITLE, DEFAULT_SIDEBAR_TITLE),
    }


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Register things that must exist once per HA run (not per entry)."""
    domain_data = hass.data.setdefault(DOMAIN, {})
    if not domain_data.get("static_registered"):
        # Local, packaged frontend: works with no internet and no Node.js.
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(STATIC_URL, str(FRONTEND_DIR), cache_headers=False),
                # The panel is loaded from an address that changes with every version. The modules import each other by
                # relative path, so all of them follow it and a browser can never mix them with files it kept earlier.
                StaticPathConfig(VERSIONED_URL, str(FRONTEND_DIR), cache_headers=False),
            ]
        )
        async_register_commands(hass)
        hass.http.register_view(ReceiptScanView())
        hass.http.register_view(ImageUploadView())
        hass.http.register_view(ImageFileView())
        hass.http.register_view(KnobView())
        for view in CAMERA_VIEWS:
            hass.http.register_view(view())
        domain_data["static_registered"] = True
    if "login_brand" not in domain_data:
        # Branding of the sign-in page and the home-screen manifest. It can never stop startup and falls back to Home Assistant's own page.
        try:
            brand = LoginBrand(hass)
            await brand.async_load()
            brand.install_hook()
            brand.apply_manifest()
            domain_data["login_brand"] = brand
        except Exception:  # noqa: BLE001
            _LOGGER.warning("INFINITIX login branding could not start; Home Assistant's own pages are unchanged", exc_info=True)
    return True


async def _async_seed_super_code(entry: ConfigEntry, manager: ConfigManager) -> None:
    """Copy the super code chosen during installation (a salted hash) into the configuration store, once."""
    seed = (entry.data or {}).get("super")
    if not seed or access.has_super(manager.data):
        return
    try:
        rec = validate_access({"super": seed, "roles": (manager.data.get("access") or {}).get("roles")})
    except ConfigError:
        return  # a damaged seed is ignored: the integration still loads, without a super code
    manager.data["access"] = rec
    await manager.async_save()


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    domain_data = hass.data.setdefault(DOMAIN, {})
    manager = ConfigManager(hass)
    await manager.async_load()  # raises (entry fails to load) on a newer-than-known schema
    domain_data["manager"] = manager
    await _async_seed_super_code(entry, manager)
    xstore = ExtStore(hass)  # toggle + groups + extended scenarios, in their own file (older versions never read it)
    await xstore.async_load()
    domain_data["scenario_ext"] = xstore
    await technician.async_load_lockouts(hass)
    audit = AuditLog(hass)
    await audit.async_load()
    domain_data["audit"] = audit
    sec = Secretary(hass)
    await sec.async_load()
    domain_data["secretary"] = sec
    await audit.async_start()
    entry.async_on_unload(audit.async_stop)

    async def _user_removed(event: Event) -> None:  # forget a deleted Home Assistant user's permissions and personal settings
        if permissions.forget_user(manager.data, event.data.get("user_id") or ""):
            await manager.async_save()

    entry.async_on_unload(hass.bus.async_listen("user_removed", _user_removed))
    domain_data["options"] = _options(entry)

    await _async_register_panel(hass, entry)
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    _async_start_scenarios(hass, entry, manager)
    watcher = ShoppingWatcher(hass, manager)
    domain_data["shopping"] = watcher
    entry.async_on_unload(watcher.async_stop)
    guard = EnergyGuard(hass, manager)
    domain_data["energy_guard"] = guard
    entry.async_on_unload(guard.async_stop)
    notifier = SecurityNotifier(hass, manager)
    domain_data["push"] = notifier
    entry.async_on_unload(notifier.async_stop)
    panels = WallPanelBridge(hass, domain_data["runner"].jewish_entity)
    await panels.async_load()
    domain_data["wall_panel"] = panels
    entry.async_on_unload(panels.async_stop)
    openings = Openings(hass, manager, lambda: set(panels.settings["covers"]))
    await openings.async_load()
    domain_data["openings"] = openings
    knobs = KnobHub(hass, manager, lambda: set(panels.settings["covers"]))
    await knobs.async_load()
    domain_data["knobs"] = knobs
    cars = VehicleHub(hass, manager)
    await cars.async_load()
    domain_data["car"] = cars
    entry.async_on_unload(cars.async_stop)
    nvr = CameraHub(hass, manager)
    await nvr.async_load()
    domain_data["camera"] = nvr
    nvr.async_start()

    async def _stop_knobs(_event: Event) -> None:
        await knobs.async_stop()
        await nvr.async_stop()

    entry.async_on_unload(hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, _stop_knobs))
    if hass.state is CoreState.running:
        watcher.async_start()
        notifier.async_start()
        guard.async_start()
        entry.async_create_background_task(hass, panels.async_start(), "infinitix_wall_panels")
    else:
        async def _shop_started(_event: Event) -> None:
            watcher.async_start()
            notifier.async_start()
            guard.async_start()
            entry.async_create_background_task(hass, panels.async_start(), "infinitix_wall_panels")

        entry.async_on_unload(hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _shop_started))
    return True


@callback
def _async_start_scenarios(hass: HomeAssistant, entry: ConfigEntry, manager: ConfigManager) -> None:
    """Arm scenarios once HA is fully started (time sources load late), and re-arm
    when the Jewish Calendar integration adds its entities."""
    runner = ScenarioRunner(hass, manager)
    runner.ext = hass.data[DOMAIN].get("scenario_ext")
    hass.data[DOMAIN]["runner"] = runner

    @callback
    def _registry_changed(event: Event) -> None:
        if event.data.get("action") != "create":
            return
        reg_entry = er.async_get(hass).async_get(event.data["entity_id"])
        if reg_entry and reg_entry.platform == JEWISH_DOMAIN:
            runner.async_reload()

    entry.async_on_unload(hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, _registry_changed))
    entry.async_on_unload(runner.async_stop)

    if hass.state is CoreState.running:
        runner.async_reload()  # integration reload / first install: nothing was missed, no catch-up
    else:
        async def _started(_event: Event) -> None:
            runner.async_reload()
            await runner.async_recover()  # Home Assistant just started: run scenarios missed during the restart

        entry.async_on_unload(hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _started))


async def _async_register_panel(hass: HomeAssistant, entry: ConfigEntry) -> None:
    opts = _options(entry)
    hass.data[DOMAIN]["options"] = opts
    # Panels are additive; remove first so option changes re-register cleanly.
    frontend.async_remove_panel(hass, PANEL_URL_PATH, warn_if_unknown=False)
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=PANEL_WEBCOMPONENT,
        frontend_url_path=PANEL_URL_PATH,
        module_url=f"{VERSIONED_URL}/{PANEL_MODULE}",
        sidebar_title=opts[CONF_SIDEBAR_TITLE] if opts[CONF_SHOW_IN_SIDEBAR] else None,
        sidebar_icon="mdi:home-automation" if opts[CONF_SHOW_IN_SIDEBAR] else None,
        require_admin=False,  # regular users use the dashboard; admin APIs are protected server side
        config={"domain": DOMAIN, "version": FRONTEND_VERSION},
        embed_iframe=False,
    )


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await _async_register_panel(hass, entry)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    frontend.async_remove_panel(hass, PANEL_URL_PATH, warn_if_unknown=False)
    hass.data[DOMAIN].pop("runner", None)
    hass.data[DOMAIN].pop("shopping", None)
    hass.data[DOMAIN].pop("push", None)
    hass.data[DOMAIN].pop("wall_panel", None)
    hass.data[DOMAIN].pop("car", None)
    hass.data[DOMAIN].pop("openings", None)
    if nvr := hass.data[DOMAIN].pop("camera", None):
        await nvr.async_stop()
    if knobs := hass.data[DOMAIN].pop("knobs", None):
        await knobs.async_stop()
    hass.data[DOMAIN].pop("energy_guard", None)
    hass.data[DOMAIN].pop("manager", None)
    hass.data[DOMAIN].pop("audit", None)
    hass.data[DOMAIN].pop("secretary", None)
    hass.data[DOMAIN].pop("options", None)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Removing the integration deletes the stored configuration."""
    await ConfigManager(hass).async_remove()
    await WallPanelBridge(hass, lambda _domain, _key: None).async_remove()
    await KnobHub(hass, None).async_remove()
    await Openings(hass, None, set).async_remove()
    await VehicleHub(hass, None).async_remove()
    await CameraHub(hass, None).async_remove()
