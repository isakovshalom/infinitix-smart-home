"""Validation / sanitising of configuration sent by the frontend.

The frontend is untrusted input (a non-admin could craft a websocket message),
so everything that is stored is normalised here; unknown keys are dropped.
Pure Python, unit tested.
"""

from __future__ import annotations

import re
from typing import Any

from .scenario_ops import ACTION_DOMAINS, OPS, VALUE_RANGE
from .const import BUILTIN_SYSTEMS, CARD_TYPES, MAX_SYSTEMS, UNASSIGNED_ROOM
from .storage import LAYOUT_RENAMES, default_config

_ENTITY_ID_MAX = 255
_TEXT_MAX = 120
_SIZES = ("s", "m", "l")
_LANGS = ("he", "en", "ru")
_SCREENS = ("mobile", "tablet", "desktop")
_MODES = ("auto", "manual", "hybrid")
_THEME_MODES = ("auto", "light", "dark")
_LAYOUTS = ("mosaic", "rows", "rail", "stage")
_SCENARIO_MAX = 100
_ACTIONS_MAX = 50
_TRIGGER_SUN = ("sunrise", "sunset")
_TRIGGER_JEWISH = ("candle_lighting", "havdalah")
_SHABBAT = ("any", "only", "not")
_OFFSET_MAX = 360


class ConfigError(ValueError):
    """Raised when a payload cannot be accepted."""


def _text(value: Any, max_len: int = _TEXT_MAX) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ConfigError("expected string")
    value = value.strip()
    return value[:max_len] or None


def _entity_id(value: Any) -> str:
    if (
        not isinstance(value, str)
        or len(value) > _ENTITY_ID_MAX
        or value.count(".") != 1
        or value != value.lower()
        or " " in value
    ):
        raise ConfigError(f"invalid entity_id: {value!r}")
    return value


def _choice(value: Any, allowed: tuple[str, ...], default: str) -> str:
    return value if value in allowed else default


def _icon(value: Any) -> str | None:
    text = _text(value, 80)
    if text and not text.startswith("mdi:"):
        return None  # only Material Design Icons are rendered
    return text


_STATE_MODES = ("equals", "above", "below", "changes")  # "changes" = any change of the state (a button press, a switch flipped either way); triggers only


def _scenario_trigger(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise ConfigError("scenario trigger must be an object")
    kind = raw.get("type")
    if kind == "manual":
        return {"type": "manual"}
    if kind == "state":
        mode = raw.get("mode")
        value = str(raw.get("value") if raw.get("value") is not None else "").strip()[:80]
        if mode == "changes":
            return {"type": "state", "entity_id": _entity_id(raw.get("entity_id")), "mode": "changes", "value": ""}
        if mode not in _STATE_MODES or not value:
            raise ConfigError("state trigger needs a mode and a value")
        if mode != "equals":
            try:
                float(value)
            except ValueError as err:
                raise ConfigError("above/below needs a number") from err
        return {"type": "state", "entity_id": _entity_id(raw.get("entity_id")), "mode": mode, "value": value}
    if kind == "time":
        at = raw.get("at")
        try:
            hh, mm = str(at).split(":")
            if not (len(hh) == 2 and len(mm) == 2 and 0 <= int(hh) <= 23 and 0 <= int(mm) <= 59):
                raise ValueError
        except ValueError as err:
            raise ConfigError("trigger time must be HH:MM") from err
        return {"type": "time", "at": f"{hh}:{mm}"}
    allowed = _TRIGGER_SUN if kind == "sun" else _TRIGGER_JEWISH if kind == "jewish" else None
    if allowed is None:
        raise ConfigError("unknown trigger type")
    event = raw.get("event")
    offset = raw.get("offset_min", 0)
    if event not in allowed:
        raise ConfigError("unknown trigger event")
    if not isinstance(offset, int) or isinstance(offset, bool) or abs(offset) > _OFFSET_MAX:
        raise ConfigError("trigger offset out of range")
    return {"type": kind, "event": event, "offset_min": offset}


def _scenario_condition(raw: Any) -> dict[str, Any] | None:
    """Optional extra condition checked when the trigger fires (same shape as a state trigger)."""
    if raw in (None, {}):
        return None
    cond = _scenario_trigger({**raw, "type": "state"}) if isinstance(raw, dict) else None
    if cond is None:
        raise ConfigError("scenario condition must be an object")
    cond.pop("type")
    return cond


def _scenario_action(a: Any) -> dict[str, Any]:
    if not isinstance(a, dict):
        raise ConfigError("action must be an object")
    eid = _entity_id(a.get("entity_id"))
    domain = eid.split(".", 1)[0]
    if domain not in ACTION_DOMAINS:
        raise ConfigError(f"scenarios can control only {', '.join(ACTION_DOMAINS)}")
    op = a.get("op", a.get("state"))  # "state" is the pre-0.4 field name
    if op not in OPS[domain]:
        raise ConfigError(f"{domain} does not support {op!r} in scenarios")
    action: dict[str, Any] = {"entity_id": eid, "op": op}
    value = a.get("value", a.get("brightness_pct"))
    rng = VALUE_RANGE.get((domain, op))
    if (domain, op) == ("climate", "temperature") and value is None:
        raise ConfigError("temperature needs a value")
    if rng and value is not None:
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not rng[0] <= value <= rng[1]:
            raise ConfigError(f"value for {domain} {op} must be {rng[0]}-{rng[1]}")
        action["value"] = value
    return action


def _scenario_camera(item: dict[str, Any]) -> dict[str, Any]:
    """Runs when a camera recognises something (camera/scenes.py).  The trigger itself stays "manual"."""
    if item.get("camera") is None:
        return {}
    from .camera.scenes import safe, valid

    if (item.get("trigger") or {}).get("type") != "manual":
        raise ConfigError("a camera scenario has no other trigger")
    if not safe(item.get("actions") or []):
        raise ConfigError("a camera scenario cannot run a scene or a script")
    try:
        return {"camera": valid({k: v for k, v in item["camera"].items() if k != "zones"} if isinstance(item["camera"], dict) else item["camera"]), **_scenario_zones(item)}
    except ValueError as err:
        raise ConfigError(str(err)) from err


def _scenario_zones(item: dict[str, Any]) -> dict[str, Any]:
    """{camera: [areas of its picture]}.  Beside the rest of the choice: an older version refuses what it does not know in there."""
    raw = item["camera"]["zones"] if "zones" in item["camera"] else item.get("camera_zones")
    if not raw:
        return {}
    if not isinstance(raw, dict) or len(raw) > 64 or any(not isinstance(z, list) or len(z) > 30 or any(not isinstance(x, str) or not 0 < len(x) <= 100 for x in z) for z in raw.values()):
        raise ConfigError("camera: a list of areas is wrong")
    clean = {str(c)[:64]: sorted(set(z)) for c, z in raw.items() if z}
    return {"camera_zones": clean} if clean else {}


def _scenario_last_run(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict) or not isinstance(raw.get("at"), str):
        return None
    return {
        "at": raw["at"][:40],
        "ok": bool(raw.get("ok")),
        "ran": bool(raw.get("ran")),
        "note": str(raw.get("note") or "")[:300],
        **({"reason": str(raw["reason"])[:40]} if isinstance(raw.get("reason"), str) else {}),
        **({"occurrence": raw["occurrence"][:40]} if isinstance(raw.get("occurrence"), str) else {}),
    }


def _scenario_alert(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict) or not isinstance(raw.get("at"), str):
        return None
    return {"at": raw["at"][:40], "message": str(raw.get("message") or "")[:160]}


def validate_push(raw: Any) -> dict[str, Any]:
    """Security push settings: notify services, active categories, per-sensor cooldown (seconds)."""
    default = {"services": [], "categories": {"alarm": True, "camera": True, "smoke": True, "leak": True, "door": False}, "cooldown": 60}
    if raw is None:
        return default
    if not isinstance(raw, dict):
        raise ConfigError("push must be an object")
    services = raw.get("services", [])
    if not isinstance(services, list) or len(services) > 20 or any(not isinstance(x, str) or not _NOTIFY_RE.match(x) for x in services):
        raise ConfigError("push.services must be a list of notify.<service> names")
    cats = raw.get("categories", {})
    if not isinstance(cats, dict) or any(k not in default["categories"] for k in cats):
        raise ConfigError("unknown push category")
    cooldown = raw.get("cooldown", 60)
    if isinstance(cooldown, bool) or not isinstance(cooldown, int) or not 0 <= cooldown <= 3600:
        raise ConfigError("push.cooldown must be 0-3600 seconds")
    return {"services": sorted(set(services)), "categories": {k: bool(cats.get(k, v)) for k, v in default["categories"].items()}, "cooldown": cooldown}


_PLAYER_RE = re.compile(r"^media_player\.[a-z0-9_]{1,200}$")


def validate_music_accounts(raw: Any) -> dict[str, str]:
    """{HA user id: media_player entity id} - each person's own "my music" player."""
    if raw is None:
        return {}
    if not isinstance(raw, dict) or len(raw) > 200:
        raise ConfigError("music_accounts must be an object with at most 200 entries")
    out = {}
    for user_id, eid in raw.items():
        if not isinstance(user_id, str) or not 0 < len(user_id) <= 64 or not isinstance(eid, str) or not _PLAYER_RE.match(eid):
            raise ConfigError("music_accounts entries must be user id -> media_player entity id")
        out[user_id] = eid
    return out


def _each_camera(raw: Any) -> dict[str, dict[str, Any]]:
    """Alerts that differ for one camera: {camera: {kinds: None (as chosen for all) | [...], zones: [...]}}."""
    from .user_notify import CAMERA_KINDS

    if not isinstance(raw, dict) or len(raw) > 64:
        raise ConfigError("invalid choice for one camera")
    kinds_of_one, out = [k for k in CAMERA_KINDS if k != "disk"], {}
    for cam, own in raw.items():
        own = own if isinstance(own, dict) else {"bad": 1}
        kinds, zones = own.get("kinds"), own.get("zones", [])
        if (
            not isinstance(cam, str) or not re.match(r"^[A-Za-z0-9_-]{1,64}$", cam) or set(own) - {"kinds", "zones"}
            or not (kinds is None or isinstance(kinds, list) and all(k in kinds_of_one for k in kinds))
            or not isinstance(zones, list) or len(zones) > 30 or any(not isinstance(z, str) or not 0 < len(z) <= 100 for z in zones)
        ):
            raise ConfigError("invalid choice for one camera")
        if kinds is not None or zones:
            out[cam] = {"kinds": None if kinds is None else [k for k in kinds_of_one if k in kinds], "zones": list(dict.fromkeys(zones))}
    return out


def validate_user_notify(raw: Any) -> dict[str, dict[str, Any]]:
    """{HA user id: {"categories": {cat: bool}, "rules": {cat: {mode, from, to, days, cooldown}}}}."""
    import re

    from .user_notify import CAMERA_KINDS, CATEGORIES, COOLDOWNS, DEFAULT_CAMERAS, RULE_MODES, default_rule

    if raw is None:
        return {}
    if not isinstance(raw, dict) or len(raw) > 200:
        raise ConfigError("user_notify must be an object with at most 200 entries")
    hhmm = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
    out: dict[str, dict[str, Any]] = {}
    for user_id, conf in raw.items():
        cats = conf.get("categories", {}) if isinstance(conf, dict) else None
        rules = conf.get("rules", {}) if isinstance(conf, dict) else None
        if not isinstance(user_id, str) or not 0 < len(user_id) <= 64 or not isinstance(cats, dict) or not isinstance(rules, dict) or any(k not in CATEGORIES for k in [*cats, *rules]):
            raise ConfigError("user_notify entries must be user id -> {categories: {...}, rules: {...}}")
        clean_rules = {}
        for cat, rule in rules.items():
            if not isinstance(rule, dict):
                raise ConfigError("a notification rule must be an object")
            merged = {**default_rule(cat), **rule}
            days = merged["days"]
            if (
                merged["mode"] not in RULE_MODES
                or not isinstance(merged["from"], str) or not hhmm.match(merged["from"])
                or not isinstance(merged["to"], str) or not hhmm.match(merged["to"])
                or not isinstance(days, list) or not days or any(isinstance(d, bool) or not isinstance(d, int) or not 0 <= d <= 6 for d in days)
                or merged["cooldown"] not in COOLDOWNS
            ):
                raise ConfigError("invalid notification rule")
            clean_rules[cat] = {"mode": merged["mode"], "from": merged["from"], "to": merged["to"], "days": sorted(set(days)), "cooldown": merged["cooldown"]}
        out[user_id] = {"categories": {c: bool(cats.get(c, False)) for c in CATEGORIES}, "rules": clean_rules}
        if (nvr := conf.get("nvr")) is not None:
            merged = {**DEFAULT_CAMERAS, **nvr} if isinstance(nvr, dict) else {}
            kinds, cams, people = merged.get("kinds"), merged.get("cameras"), merged.get("people")
            if (
                set(merged) != set(DEFAULT_CAMERAS) or not isinstance(merged["picture"], bool)
                or not isinstance(kinds, list) or any(k not in CAMERA_KINDS for k in kinds)
                or not (cams is None or isinstance(cams, list) and len(cams) <= 64 and all(isinstance(c, str) and re.match(r"^[A-Za-z0-9_-]{1,64}$", c) for c in cams))
                or not (people is None or isinstance(people, list) and len(people) <= 200 and all(isinstance(p, str) and 0 < len(p) <= 60 for p in people))
            ):
                raise ConfigError("invalid choice of camera alerts")
            out[user_id]["nvr"] = {"kinds": [k for k in CAMERA_KINDS if k in kinds], "cameras": cams if cams is None else sorted(set(cams)), "picture": merged["picture"], **({} if people is None else {"people": sorted(set(people))})}
        if each := conf.get("nvr_each"):
            out[user_id]["nvr_each"] = _each_camera(each)
    return out


def validate_prices(raw: Any) -> dict[str, dict[str, Any]]:
    """Last paid price per product: {key: {name, price, at, store}}."""
    if raw is None:
        return {}
    if not isinstance(raw, dict) or len(raw) > 3000:
        raise ConfigError("prices must be an object with at most 3000 entries")
    out: dict[str, dict[str, Any]] = {}
    for key, v in raw.items():
        price = v.get("price") if isinstance(v, dict) else None
        if not isinstance(key, str) or isinstance(price, bool) or not isinstance(price, (int, float)) or not 0 < price < 100000:
            raise ConfigError("each price needs a name key and a number between 0 and 100000")
        history = []
        for h in (v.get("history") or [])[-12:]:
            hp = h.get("price") if isinstance(h, dict) else None
            if isinstance(hp, (int, float)) and not isinstance(hp, bool) and 0 < hp < 100000:
                history.append({"at": _text(h.get("at"), 40) or "", "price": round(float(hp), 2), "store": _text(h.get("store"), 60) or ""})
        out[key[:100]] = {"name": _text(v.get("name"), 100) or key[:100], "price": round(float(price), 2),
                          "at": _text(v.get("at"), 40) or "", "store": _text(v.get("store"), 60) or "", "history": history}
    return out


def validate_purchases(raw: Any) -> list[dict[str, Any]]:
    """Receipts history: [{id, at, store, who, items: [{name, price}], total}], newest last."""
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > 500:
        raise ConfigError("purchases must be a list of at most 500 receipts")
    out = []
    for p in raw:
        if not isinstance(p, dict) or not isinstance(p.get("items"), list) or len(p["items"]) > 100:
            raise ConfigError("each purchase needs an items list")
        items = [{"name": _text(i.get("name"), 100) or "?", "price": round(float(i["price"]), 2)}
                 for i in p["items"] if isinstance(i, dict) and isinstance(i.get("price"), (int, float)) and not isinstance(i.get("price"), bool) and 0 < i["price"] < 100000]
        out.append({"id": _text(p.get("id"), 20) or "", "at": _text(p.get("at"), 40) or "", "store": _text(p.get("store"), 60) or "",
                    "who": _text(p.get("who"), 60) or "", "items": items, "total": round(sum(i["price"] for i in items), 2)})
    return out


MAX_ALIASES = 500


def validate_aliases(raw: Any) -> list[dict[str, str]]:
    """Learned shopping aliases: [{alias, name}] (what was heard / typed -> the product it means)."""
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > MAX_ALIASES:
        raise ConfigError(f"aliases must be a list of at most {MAX_ALIASES}")
    out: dict[str, dict[str, str]] = {}
    for a in raw:
        if not isinstance(a, dict):
            raise ConfigError("each alias needs alias and name")
        alias = " ".join(str(a.get("alias", "")).casefold().split())[:60]
        name = " ".join(str(a.get("name", "")).split())[:100]
        if not alias or not name:
            raise ConfigError("alias and name must not be empty")
        out[alias] = {"alias": alias, "name": name}
    return list(out.values())


def validate_shopping_lists(raw: Any) -> dict[str, Any]:
    """Which to-do lists INFINITIX shows (references by registry id + entity id) and the default one."""
    from .lists import MAX_LISTS, valid_ref

    if raw is None:
        return {"connected": [], "default": None}
    conn = raw.get("connected", []) if isinstance(raw, dict) else None
    if not isinstance(conn, list) or len(conn) > MAX_LISTS or not all(valid_ref(r) for r in conn):
        raise ConfigError("shopping_lists.connected must be a list of {id, entity_id}")
    default = raw.get("default")
    if default is not None and not (isinstance(default, str) and 0 < len(default) <= 80):
        raise ConfigError("shopping_lists.default must be a string or empty")
    return {"connected": [{"id": r.get("id"), "entity_id": r["entity_id"]} for r in conn], "default": default}


def validate_permissions(raw: Any) -> dict[str, Any]:
    from .permissions import valid

    try:
        return valid(raw)
    except ValueError as err:
        raise ConfigError(str(err)) from err


def validate_voice_assistant(raw: Any) -> dict[str, Any]:
    """INFINITIX Voice settings (see voice_assistant.py); also reads the older `voice_command` shape."""
    from .voice_assistant import validate_voice

    try:
        return validate_voice(raw)
    except ValueError as err:
        raise ConfigError(str(err)) from err


_NOTIFY_RE = re.compile(r"^notify\.[a-z0-9_]{1,80}$")


def validate_shopping(raw: Any) -> dict[str, Any]:
    """Shopping-list notifications: which `notify.*` services get a phone push."""
    if raw is None:
        return {"push_services": [], "budget": None}
    services = raw.get("push_services", []) if isinstance(raw, dict) else None
    if not isinstance(services, list) or len(services) > 20 or any(not isinstance(x, str) or not _NOTIFY_RE.match(x) for x in services):
        raise ConfigError("shopping.push_services must be a list of notify.<service> names")
    budget = raw.get("budget")
    if budget is not None and (isinstance(budget, bool) or not isinstance(budget, (int, float)) or not 0 < budget <= 1_000_000):
        raise ConfigError("shopping.budget must be a number between 0 and 1,000,000, or empty")
    return {"push_services": sorted(set(services)), "budget": round(float(budget), 2) if budget is not None else None}


def validate_scenarios(raw: Any) -> list[dict[str, Any]]:
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > _SCENARIO_MAX:
        raise ConfigError(f"scenarios must be a list of at most {_SCENARIO_MAX} items")
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in raw:
        if not isinstance(item, dict):
            raise ConfigError("scenario must be an object")
        sid = _text(item.get("id"), 40)
        if not sid or sid in seen:
            raise ConfigError("scenario ids must be unique and non-empty")
        seen.add(sid)
        days = item.get("days") or []
        if not isinstance(days, list) or any(not isinstance(d, int) or isinstance(d, bool) or not 0 <= d <= 6 for d in days):
            raise ConfigError("scenario days must be numbers 0-6")
        actions_raw = item.get("actions") or []
        behavior = _choice(item.get("behavior"), ("run", "notify"), "run")
        if not isinstance(actions_raw, list) or len(actions_raw) > _ACTIONS_MAX or (behavior == "run" and not actions_raw):
            raise ConfigError("a scenario needs 1-50 actions (an alert-only scenario may have none)")
        actions = [_scenario_action(a) for a in actions_raw]
        out.append(
            {
                "id": sid,
                "name": _text(item.get("name"), 80) or sid,
                "enabled": bool(item.get("enabled", True)),
                "trigger": _scenario_trigger(item.get("trigger")),
                "days": sorted(set(days)),
                "shabbat": _choice(item.get("shabbat"), _SHABBAT, "any"),
                "actions": actions,
                "behavior": behavior,
                "message": _text(item.get("message"), 160) or "",
                "condition": _scenario_condition(item.get("condition")),
                "alert": _scenario_alert(item.get("alert")),
                "dashboard": bool(item.get("dashboard", False)),
                "owner": _text(item.get("owner"), 64) or "",  # owned by the server: the user who created it ("" = the technician)
                "icon": _text(item.get("icon"), 40) or "",
                "last_run": _scenario_last_run(item.get("last_run")),
                **_scenario_camera(item),
            }
        )
    return out


def validate_config(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise ConfigError("config must be an object")
    out = default_config()

    home = raw.get("home") or {}
    out["home"] = {
        "name": _text(home.get("name")) or "",
        "language": _choice(home.get("language"), _LANGS, "he"),
        "screen": _choice(home.get("screen"), _SCREENS, "tablet"),
        "property_type": _choice(home.get("property_type"), ("private", "business"), "private"),
        # disarming from the app asks the phone's own fingerprint / face / screen lock (WebAuthn)
        "alarm_verify": bool(home.get("alarm_verify", True)),
        # a device that cannot do that: "allow" disarms anyway (so nobody is locked out with a siren on), "block" refuses
        "alarm_verify_fallback": _choice(home.get("alarm_verify_fallback"), ("allow", "block"), "allow"),
    }
    out["mode"] = _choice(raw.get("mode"), _MODES, "auto")

    theme = raw.get("theme") or {}
    accent = _text(theme.get("accent"), 9)
    if accent is not None and not (
        accent.startswith("#")
        and len(accent) in (4, 7, 9)
        and all(c in "0123456789abcdefABCDEF" for c in accent[1:])
    ):
        accent = None
    out["theme"] = {
        "mode": _choice(theme.get("mode"), _THEME_MODES, "auto"),
        "accent": accent,
        "layout": _choice(LAYOUT_RENAMES.get(theme.get("layout"), theme.get("layout")), _LAYOUTS, "mosaic"),
    }

    wizard = raw.get("wizard") or {}
    step = wizard.get("step", 0)
    draft = wizard.get("draft", {})
    out["wizard"] = {
        "completed": bool(wizard.get("completed", False)),
        "step": step if isinstance(step, int) and 0 <= step <= 20 else 0,
        # draft is only ever read back by the same wizard; keep it bounded
        "draft": draft if isinstance(draft, dict) and len(str(draft)) < 200_000 else {},
    }

    rooms = raw.get("rooms") or []
    if not isinstance(rooms, list) or len(rooms) > 200:
        raise ConfigError("rooms must be a list of at most 200 items")
    seen_rooms: set[str] = set()
    clean_rooms = []
    for i, room in enumerate(rooms):
        rid = _text(room.get("id"), 80)
        if not rid or rid in seen_rooms:
            raise ConfigError("room ids must be unique and non-empty")
        seen_rooms.add(rid)
        clean_rooms.append(
            {
                "id": rid,
                "area_id": _text(room.get("area_id"), 80),
                "name": _text(room.get("name")),
                "icon": _icon(room.get("icon")),
                "order": room["order"] if isinstance(room.get("order"), int) else i,
                "visible": bool(room.get("visible", True)),
            }
        )
    out["rooms"] = clean_rooms

    systems_raw = raw.get("systems") or []
    if not isinstance(systems_raw, list) or len(systems_raw) > MAX_SYSTEMS:
        raise ConfigError(f"systems must be a list of at most {MAX_SYSTEMS} items")
    clean_systems: list[dict[str, Any]] = []
    for sysd in systems_raw:
        sid = sysd.get("id") if isinstance(sysd, dict) else None
        name = _text(sysd.get("name"), 30) if isinstance(sysd, dict) else None
        if not isinstance(sid, str) or not re.fullmatch(r"x[A-Za-z0-9_\-]{1,40}", sid) or not name or any(s["id"] == sid for s in clean_systems):
            raise ConfigError("a system needs a unique id (x...) and a name")
        clean_systems.append({"id": sid, "name": name, "icon": _text(sysd.get("icon"), 8) or ""})
    out["systems"] = clean_systems
    system_ids = set(BUILTIN_SYSTEMS) | {s["id"] for s in clean_systems}

    entities = raw.get("entities") or {}
    if not isinstance(entities, dict) or len(entities) > 5000:
        raise ConfigError("entities must be an object of at most 5000 items")
    clean_entities: dict[str, Any] = {}
    for eid, pref in entities.items():
        eid = _entity_id(eid)
        pref = pref or {}
        room = _text(pref.get("room"), 80)
        if room and room != UNASSIGNED_ROOM and room not in seen_rooms:
            room = None
        card = pref.get("card")
        clean_entities[eid] = {
            "card": card if card in CARD_TYPES else "generic",
            "name": _text(pref.get("name")),
            "icon": _icon(pref.get("icon")),
            "room": room,
            "system": pref.get("system") if pref.get("system") in system_ids else None,
            "hidden": bool(pref.get("hidden", False)),
            "favorite": bool(pref.get("favorite", False)),
            "size": _choice(pref.get("size"), _SIZES, "m"),
            "order": pref["order"] if isinstance(pref.get("order"), int) else 0,
        }
    out["entities"] = clean_entities

    temp = raw.get("room_temp_sensor") or {}
    out["room_temp_sensor"] = {
        rid: _entity_id(eid)
        for rid, eid in temp.items()
        if rid in seen_rooms or rid == UNASSIGNED_ROOM
    }
    weather = raw.get("weather_entity")
    out["weather_entity"] = _entity_id(weather) if weather else None
    if out["weather_entity"] and not out["weather_entity"].startswith("weather."):
        raise ConfigError("weather_entity must be a weather entity")

    tablet = raw.get("tablet") or {}
    out["tablet"] = {"hide_nav": bool(tablet.get("hide_nav", False))}

    seen = raw.get("seen_entities") or []
    if not isinstance(seen, list) or len(seen) > 20_000:
        raise ConfigError("seen_entities too large")
    out["seen_entities"] = [_entity_id(e) for e in seen]
    out["scenarios"] = validate_scenarios(raw.get("scenarios"))
    out["shopping"] = validate_shopping(raw.get("shopping"))
    out["shopping_aliases"] = validate_aliases(raw.get("shopping_aliases"))
    out["shopping_lists"] = validate_shopping_lists(raw.get("shopping_lists"))
    out["permissions"] = validate_permissions(raw.get("permissions"))
    out["voice_assistant"] = validate_voice_assistant(raw.get("voice_assistant") if raw.get("voice_assistant") is not None else raw.get("voice_command"))
    tech = raw.get("technician") or {}
    if tech and not (isinstance(tech, dict) and re.fullmatch(r"[0-9a-f]{32}", str(tech.get("salt", ""))) and re.fullmatch(r"[0-9a-f]{64}", str(tech.get("hash", "")))):
        raise ConfigError("invalid technician record")
    out["technician"] = {"salt": tech["salt"], "hash": tech["hash"], "set_at": _text(tech.get("set_at"), 40) or ""} if tech else {}
    out["access"] = validate_access(raw.get("access"))
    out["prices"] = validate_prices(raw.get("prices"))
    out["purchases"] = validate_purchases(raw.get("purchases"))
    out["push"] = validate_push(raw.get("push"))
    out["user_notify"] = validate_user_notify(raw.get("user_notify"))
    out["music_accounts"] = validate_music_accounts(raw.get("music_accounts"))
    return out


def validate_access(raw: Any) -> dict[str, Any]:
    """The access record: the hashed super code and the role of each administrator (set only by infinitix/access/*)."""
    if not isinstance(raw, dict) or not raw:
        return {}
    out: dict[str, Any] = {}
    sup = raw.get("super") or {}
    if sup:
        if not (isinstance(sup, dict) and re.fullmatch(r"[0-9a-f]{32}", str(sup.get("salt", ""))) and re.fullmatch(r"[0-9a-f]{64}", str(sup.get("hash", "")))):
            raise ConfigError("invalid super code record")
        out["super"] = {"salt": sup["salt"], "hash": sup["hash"], "set_at": _text(sup.get("set_at"), 40) or ""}
    roles = raw.get("roles") or {}
    if not isinstance(roles, dict) or len(roles) > 500:
        raise ConfigError("invalid roles")
    out["roles"] = {str(uid)[:64]: r for uid, r in roles.items() if r in ("user", "manager")}
    return out
