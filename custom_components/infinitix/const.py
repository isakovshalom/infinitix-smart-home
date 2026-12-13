"""Constants for INFINITIX Smart Home."""

from __future__ import annotations

DOMAIN = "infinitix"
NAME = "INFINITIX Smart Home"

STORAGE_KEY = "infinitix.config"
STORAGE_VERSION = 11  # bump + add migration in storage.py when the schema changes
BACKUP_KEY_PREFIX = "infinitix.config.backup"

PANEL_URL_PATH = "infinitix"
PANEL_WEBCOMPONENT = "infinitix-panel"
STATIC_URL = "/infinitix_static"
PANEL_MODULE = "infinitix-panel.js"
# Appended to the module URL so browsers fetch a new bundle after an update.
FRONTEND_VERSION = "0.40.1"

CONF_SHOW_IN_SIDEBAR = "show_in_sidebar"
CONF_SIDEBAR_TITLE = "sidebar_title"
DEFAULT_SIDEBAR_TITLE = "INFINITIX"

EXPORT_FORMAT = "infinitix-config"
EXPORT_FORMAT_VERSION = 1

# Card types the dashboard understands.
CARD_TYPES = (
    "light",
    "switch",
    "outlet",
    "cover",
    "climate",
    "sensor",
    "binary_sensor",
    "scene",
    "script",
    "camera",
    "alarm",
    "lock",
    "media_player",
    "fan",
    "shopping",
    "generic",
)

UNASSIGNED_ROOM = "__unassigned__"

# Systems of the home (0.27.0): the built-in ones; an administrator may add more (config["systems"]) and assign devices to any of them.
BUILTIN_SYSTEMS = ("lighting", "shading", "climate", "energy", "security", "media", "sensors")
MAX_SYSTEMS = 20

# Dashboards (0.39.0, stage A): a separate store, so the main config is never touched by the dashboard system.
DASHBOARDS_KEY = "infinitix.dashboards"
DASHBOARDS_VERSION = 1
DASHBOARDS_PRE_INIT_KEY = "infinitix.dashboards.pre_init"
DASHBOARDS_CORRUPT_KEY = "infinitix.dashboards.corrupt"
