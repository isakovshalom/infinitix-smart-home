"""INFINITIX CAR: one picture of every car, from the entities other integrations created.  Read only: it never sends a command to a car.

A value that is missing stays missing: it carries a reason ("unsupported", "unset", "unavailable", "offline", "private") and never a zero.
Every value carries its source and the time it was last reported; an old one is marked and never raises an alert.
"""

from __future__ import annotations

import logging
import math
import re
import secrets
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Callable

from homeassistant.config_entries import SOURCE_REAUTH, ConfigEntryState
from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import HomeAssistant, State, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.event import async_call_later, async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.loader import async_get_custom_components
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import DistanceConverter, DurationConverter, EnergyConverter, PowerConverter, PressureConverter, SpeedConverter, TemperatureConverter

from .user_notify import async_send, recipients
from .vehicle_profiles import CONTROLS, CONTROLS_ENABLED, DOMAINS, KEYS, MAKES, NOT_FOR, PLATFORMS, TYPES

_LOGGER = logging.getLogger(__name__)

STORE_KEY = "infinitix.vehicles"
MAX_VEHICLES = 8
MAX_TRIPS = 60
MAX_CHARGES = 120
USER_RE = re.compile(r"[0-9a-f]{32}")
STALE = timedelta(minutes=60)  # the slowest known integration reports every 10 minutes
SOON_DAYS = 30
ID_RE = re.compile(r"[0-9a-f]{8}")
ENTITY_RE = re.compile(r"[a-z_]+\.[a-z0-9_]+")
COLORS = ("white", "black", "gray", "silver", "blue", "red", "green", "other")
DOCS = ("service_date", "licence_date", "insurance_date")
ALERTS = ("charge_done", "low_battery", "low_fuel", "tire", "v12", "docs", "unlocked")
LOW_BATTERY, LOW_FUEL, LOW_V12 = 20, 10, 11.8
_UNITS = {
    "km": (DistanceConverter, "km"), "kph": (SpeedConverter, "km/h"), "kw": (PowerConverter, "kW"), "kwh": (EnergyConverter, "kWh"), "psi": (PressureConverter, "psi"),
    "temp": (TemperatureConverter, "°C"), "min": (DurationConverter, "min"),
}
UNIT = {"pct": "%", "km": "km", "kph": "km/h", "kw": "kW", "kwh": "kWh", "psi": "psi", "temp": "°C", "min": "min", "v": "V", "a": "A"}


def _downloaded(folder: str) -> set[str]:
    """Custom integrations that lie on the disk now, also those Home Assistant has not read yet."""
    try:
        return {p.parent.name for p in Path(folder).glob("*/manifest.json")}
    except OSError:
        return set()


def _text(raw: Any, limit: int) -> str:
    return re.sub(r"[\x00-\x1f]", " ", raw).strip()[:limit] if isinstance(raw, str) else ""


def _day(raw: Any) -> str | None:
    try:
        return date.fromisoformat(raw).isoformat() if isinstance(raw, str) and raw else None
    except ValueError:
        return None


def _num(raw: Any, low: float, high: float) -> float | None:
    return round(float(raw), 1) if isinstance(raw, (int, float)) and not isinstance(raw, bool) and math.isfinite(raw) and low <= raw <= high else None


def valid_vehicle(raw: Any) -> dict[str, Any]:
    """One stored car.  Raises ValueError for anything that cannot be a car we support."""
    if not isinstance(raw, dict) or raw.get("make") not in MAKES or raw.get("type") not in MAKES[raw["make"]]["types"]:
        raise ValueError("only Chery, Tesla and BYD cars can be added")
    model = _text(raw.get("model"), 40)
    if not model:
        raise ValueError("a model is required")
    year = raw.get("year")
    wanted = raw.get("map") if isinstance(raw.get("map"), dict) else {}
    mapping = {}
    for key, eid in wanted.items():
        if key in KEYS and eid == "":  # "do not show this value"
            mapping[key] = ""
        elif key in KEYS and isinstance(eid, str) and ENTITY_RE.fullmatch(eid) and eid.split(".")[0] in DOMAINS[KEYS[key]]:
            mapping[key] = eid
        else:
            raise ValueError(f"this entity cannot be used for {key}")
    tire = raw.get("tire") if isinstance(raw.get("tire"), dict) else {}
    docs = raw.get("docs") if isinstance(raw.get("docs"), dict) else {}
    alerts = raw.get("alerts") if isinstance(raw.get("alerts"), dict) else {}
    vid = raw.get("id")
    return {
        "id": vid if isinstance(vid, str) and ID_RE.fullmatch(vid) else secrets.token_hex(4),
        "make": raw["make"],
        "model": model,
        "year": year if isinstance(year, int) and not isinstance(year, bool) and 1990 <= year <= 2100 else None,
        "type": raw["type"],
        "name": _text(raw.get("name"), 40) or f"{MAKES[raw['make']]['name']} {model}",
        "color": raw.get("color") if raw.get("color") in COLORS else "white",
        "device_id": raw.get("device_id") if isinstance(raw.get("device_id"), str) else None,
        "map": mapping,
        "tire": {"front": _num(tire.get("front"), 15, 80), "rear": _num(tire.get("rear"), 15, 80), "tolerance": _num(tire.get("tolerance"), 1, 15) or 3.0},
        "docs": {d: _day(docs.get(d)) for d in DOCS} | {"service_km": _num(docs.get("service_km"), 0, 2_000_000)},
        "alerts": {a: alerts.get(a) is not False for a in ALERTS},
        "track": raw.get("track") is not False,
        "capacity": _num(raw.get("capacity"), 5, 250),
        # None: everybody with the car permission; a list: only these people (administrators always)
        "viewers": sorted({u for u in raw["viewers"] if isinstance(u, str) and USER_RE.fullmatch(u)})[:50] if isinstance(raw.get("viewers"), list) else None,
    }


def valid(raw: Any) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    cars, seen = [], set()
    for item in raw.get("vehicles") if isinstance(raw.get("vehicles"), list) else []:
        try:
            car = valid_vehicle(item)
        except ValueError:
            continue
        if car["id"] not in seen and len(cars) < MAX_VEHICLES:
            seen.add(car["id"])
            cars.append(car)

    def history(name: str, limit: int) -> dict[str, list[dict[str, Any]]]:
        rows = raw.get(name) if isinstance(raw.get(name), dict) else {}
        return {k: [t for t in v if isinstance(t, dict)][:limit] for k, v in rows.items() if k in seen and isinstance(v, list)}

    return {"enabled": raw.get("enabled") is True, "demo": raw.get("demo") is True, "vehicles": cars, "trips": history("trips", MAX_TRIPS), "charges": history("charges", MAX_CHARGES)}


def _normal(kind: str, st: State) -> Any:
    """The value in our own unit, or None when the state does not hold one."""
    s, domain = st.state, st.entity_id.split(".")[0]
    if kind == "location":
        lat, lon = st.attributes.get("latitude"), st.attributes.get("longitude")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            return None
        address = st.attributes.get("address")
        return {"lat": lat, "lon": lon, "acc": st.attributes.get("gps_accuracy"), "zone": s, "address": address if isinstance(address, str) and address else None}
    if kind == "version":
        s = st.attributes.get("installed_version") if domain == "update" else s
        return s.strip()[:40] or None if isinstance(s, str) else None
    if kind == "preset":
        mode = st.attributes.get("preset_mode")
        return mode if isinstance(mode, str) and mode in ("off", "keep", "dog", "camp") else None
    if kind == "level":
        return s[:20]
    if kind in ("bool", "open", "locked", "climate", "charging", "update"):
        if domain == "lock":
            return {"locked": True, "unlocked": False}.get(s)
        if domain == "cover":
            return {"open": True, "opening": True, "closed": False, "closing": True}.get(s)
        if domain == "climate":
            return s != "off"
        if domain in ("binary_sensor", "switch", "update"):
            on = {"on": True, "off": False}.get(s)
            return (not on if on is not None and st.attributes.get("device_class") == "lock" else on) if kind == "locked" else on
        return s.lower() in ("charging", "starting")
    if kind == "text":
        return s[:80] or None
    if kind in ("date", "time"):
        if kind == "date":
            return _day(s[:10])
        when = dt_util.parse_datetime(s)
        return when.isoformat() if when else None
    if kind == "min" and st.attributes.get("device_class") == "timestamp":  # Tesla tells when, not how long
        when = dt_util.parse_datetime(s)
        return max(0, round((when - dt_util.utcnow()).total_seconds() / 60)) if when else None
    if kind == "min" and (clock := re.fullmatch(r"(\d{1,3}):([0-5]\d)", s)):  # BYD tells hours:minutes
        return int(clock[1]) * 60 + int(clock[2])
    try:
        value = float(s)
    except ValueError:
        return None
    if not math.isfinite(value):
        return None
    unit = st.attributes.get("unit_of_measurement")
    if kind in _UNITS:
        converter, ours = _UNITS[kind]
        if unit and unit != ours:
            if unit not in converter.VALID_UNITS:
                return None
            value = converter.convert(value, unit, ours)
    if kind == "pct" and not 0 <= value <= 100:
        return None
    return round(value, 1)


class VehicleHub:
    def __init__(self, hass: HomeAssistant, manager: Any) -> None:
        self.hass = hass
        self._manager = manager
        self.data = valid(None)
        self._store: Store = Store(hass, 1, STORE_KEY, private=True)
        self._unsub: list[Callable[[], None]] = []
        self._listeners: set[Callable[[], None]] = set()
        self._soon: Callable[[], None] | None = None
        self._before: dict[str, dict[str, Any]] = {}  # what the alerts compare with
        self._trip: dict[str, dict[str, Any]] = {}
        self._charge: dict[str, dict[str, Any]] = {}

    # -- life
    async def async_load(self) -> None:
        try:
            self.data = valid(await self._store.async_load())
        except Exception:  # noqa: BLE001 - a damaged file means no cars; it never stops the integration
            _LOGGER.warning("The cars could not be read; INFINITIX CAR stays off", exc_info=True)
        self._watch()

    async def async_remove(self) -> None:
        await self._store.async_remove()

    @callback
    def async_stop(self) -> None:
        for stop in [*self._unsub, self._soon]:
            if stop:
                stop()
        self._unsub, self._soon = [], None

    async def _changed(self) -> None:
        await self._store.async_save(self.data)
        self._watch()
        self._tell()

    @callback
    def _watch(self) -> None:
        self.async_stop()
        self._before.clear()
        self._trip.clear()
        self._charge.clear()
        if not self.data["enabled"] or not self.data["vehicles"]:
            return
        eids = {e for car in self.data["vehicles"] for e in self.entities(car).values()}
        if eids:
            self._unsub.append(async_track_state_change_event(self.hass, sorted(eids), self._on_state))
        self._unsub.append(async_track_time_interval(self.hass, self._on_time, timedelta(minutes=30)))  # values get old, dates get near
        self._check()

    @callback
    def _on_state(self, _event: Any) -> None:
        if self._soon is None:  # one refresh of a car changes many entities at once
            self._soon = async_call_later(self.hass, 1, self._after)

    @callback
    def _after(self, _now: Any) -> None:
        self._soon = None
        self._check()
        self._tell()

    @callback
    def _on_time(self, _now: Any) -> None:
        self._check()
        self._tell()

    @callback
    def listen(self, func: Callable[[], None]) -> Callable[[], None]:
        self._listeners.add(func)
        return lambda: self._listeners.discard(func)

    @callback
    def _tell(self) -> None:
        for func in list(self._listeners):
            func()

    # -- finding the entities
    def _platform(self, device_id: str | None) -> str | None:
        device = dr.async_get(self.hass).async_get(device_id) if device_id else None
        if device is None:
            return None
        # one device belongs to one entry since Home Assistant 2026.12; before that it was a set
        for entry_id in [device.config_entry_id] if hasattr(device, "config_entry_id") else device.config_entries:
            entry = self.hass.config_entries.async_get_entry(entry_id)
            if entry and entry.domain in PLATFORMS:
                return entry.domain
        return None

    def _have(self, device_id: str | None, platform: str | None) -> dict[str, str]:
        """domain.translation_key -> entity id, for the entities that are switched on."""
        if platform is None:
            return {}
        have = {}
        for e in er.async_entries_for_device(er.async_get(self.hass), device_id):
            if e.platform == platform and not e.disabled_by:
                have[f"{e.domain}.{e.translation_key}"] = e.entity_id
        return have

    def automatic(self, device_id: str | None) -> dict[str, str]:
        platform = self._platform(device_id)
        have = self._have(device_id, platform)
        return {key: next(have[c] for c in names if c in have) for key, names in (PLATFORMS[platform]["map"] if have else {}).items() if any(c in have for c in names)}

    def entities(self, car: dict[str, Any]) -> dict[str, str]:
        found = {**self.automatic(car["device_id"]), **car["map"]}
        return {k: e for k, e in found.items() if e and k not in NOT_FOR[car["type"]]}

    def found(self) -> list[dict[str, Any]]:
        """Cars other integrations know and that were not added yet."""
        taken = {c["device_id"] for c in self.data["vehicles"]}
        out = []
        for platform, p in PLATFORMS.items():
            for entry in self.hass.config_entries.async_entries(platform):
                for d in dr.async_entries_for_config_entry(dr.async_get(self.hass), entry.entry_id):
                    keys = self.automatic(d.id)
                    if d.id not in taken and {"odometer", "battery", "location"} & keys.keys():  # not a Powerwall
                        out.append({"device_id": d.id, "make": p["make"], "platform": platform, "via": p["name"], "name": d.name_by_user or d.name or "", "model": d.model or "", "keys": len(keys), "fuel": "fuel" in keys})
        return out

    # -- reading
    def _read(self, car: dict[str, Any], key: str, eid: str | None, source: str, told: datetime | None = None, stale: timedelta = STALE) -> dict[str, Any]:
        if eid is None:
            return {"q": "unsupported"}
        st = self.hass.states.get(eid)
        if st is None or st.state == STATE_UNAVAILABLE:
            return {"q": "offline", "src": source}
        value = _normal(KEYS[key], st) if st.state != STATE_UNKNOWN or key == "location" else None
        at = min(st.last_reported, told) if told else st.last_reported
        if value is None:
            return {"q": "unavailable", "src": source, "at": at.isoformat()}
        out = {"v": value, "q": "stale" if dt_util.utcnow() - at > stale else "ok", "src": source, "at": at.isoformat()}
        if unit := UNIT.get(KEYS[key]):
            out["u"] = unit
        return out

    def values(self, car: dict[str, Any], location: bool = True) -> dict[str, dict[str, Any]]:
        platform = PLATFORMS.get(self._platform(car["device_id"]) or "", {})
        second = platform.get("second", {})
        auto, eids, out = self.automatic(car["device_id"]), self.entities(car), {}
        have = self._have(car["device_id"], self._platform(car["device_id"])) if "time" in platform or "asleep" in platform else {}
        sleeper = self.hass.states.get(have.get(platform.get("asleep", ""), ""))
        slept = sleeper.last_changed if sleeper and sleeper.state == "off" else None
        stale = timedelta(hours=platform["stale_hours"]) if "stale_hours" in platform else STALE

        def told(key: str) -> datetime | None:
            if "asleep" in platform:
                return None if key == "awake" else slept
            st = self.hass.states.get(have.get(platform.get("time_of", {}).get(key)) or have.get(platform.get("time"), ""))
            when = dt_util.parse_datetime(st.state) if st else None
            return when if when and when.tzinfo else None

        for key in KEYS:
            if key in NOT_FOR[car["type"]]:
                continue
            eid = eids.get(key)
            own = eid is not None and auto.get(key) == eid
            source = (second["name"] if key in second.get("keys", ()) else platform.get("name")) if own else "Home Assistant"
            out[key] = self._read(car, key, eid, source or "Home Assistant", *((told(key), stale) if own else ()))
            if eid is None and key in second.get("keys", ()) and key not in car["map"]:
                out[key] = {"q": "unset"}  # the car has it, its second connection was not set up
        if out["location"].get("v") is not None and not (car["track"] and location):
            out["location"] = {"q": "private"}
        for d in DOCS:
            if out[d].get("v") is None and car["docs"][d]:
                out[d] = {"v": car["docs"][d], "q": "ok", "src": "manual"}
        parts = [out[k] for k in ("ev_range", "fuel_range") if k in out]
        if out["total_range"].get("v") is None and parts and all(p.get("v") is not None for p in parts):
            out["total_range"] = {"v": round(sum(p["v"] for p in parts), 1), "u": "km", "src": "calc", "q": "stale" if any(p["q"] == "stale" for p in parts) else "ok", "at": min(p["at"] for p in parts)}
        elif out["total_range"]["q"] == "unsupported" and any(p["q"] == "unset" for p in parts):
            out["total_range"] = {"q": "unset"}
        if car["docs"]["service_km"] is not None and out["odometer"].get("v") is not None:
            out["service_left"] = {"v": round(car["docs"]["service_km"] - out["odometer"]["v"]), "u": "km", "src": "calc", "q": out["odometer"]["q"], "at": out["odometer"]["at"]}
        for wheel in ("fl", "fr", "rl", "rr"):
            t, want = out[f"tire_{wheel}"], car["tire"]["front" if wheel[0] == "f" else "rear"]
            if t.get("v") is not None:  # without a recommended pressure nothing is called good or bad
                t["st"] = None if want is None else "low" if t["v"] < want - car["tire"]["tolerance"] else "high" if t["v"] > want + 2 * car["tire"]["tolerance"] else "ok"
        return out

    def alerts(self, car: dict[str, Any], v: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
        """What needs attention, worst first.  Only from fresh values."""
        out = []
        fresh = lambda k: v.get(k, {}).get("v") if v.get(k, {}).get("q") == "ok" else None  # noqa: E731
        wheels = [w for w in ("fl", "fr", "rl", "rr") if v[f"tire_{w}"].get("st") in ("low", "high") and v[f"tire_{w}"]["q"] == "ok"]
        out += [{"k": f"tire_{v[f'tire_{w}']['st']}", "level": "danger" if v[f"tire_{w}"]["st"] == "low" else "warn", "wheel": w, "n": v[f"tire_{w}"]["v"]} for w in wheels]
        if fresh("tire_warn") and not wheels:
            out.append({"k": "tire_warn", "level": "danger"})
        if (volt := fresh("v12")) is not None and volt < LOW_V12:
            out.append({"k": "v12_low", "level": "warn", "n": volt})
        today = dt_util.now().date()
        for d in DOCS:
            if day := v[d].get("v"):
                left = (date.fromisoformat(day) - today).days
                if left <= SOON_DAYS:
                    out.append({"k": d, "level": "danger" if left < 0 else "warn", "days": left})
        if (km := v.get("service_left", {}).get("v")) is not None and km <= 1000:
            out.append({"k": "service_km", "level": "danger" if km < 0 else "warn", "n": km})
        return sorted(out, key=lambda a: a["level"] != "danger")

    def _connections(self, car: dict[str, Any], v: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
        p = PLATFORMS.get(self._platform(car["device_id"]) or "")
        if p is None:
            return []
        second = p.get("second")
        rows = [(p["name"], [k for k in p["map"] if not second or k not in second["keys"]])]
        if second and car["type"] != "petrol":
            rows.append((second["name"], second["keys"]))
        auto = self.automatic(car["device_id"])
        out = []
        for name, keys in rows:
            states = [v[k]["q"] for k in keys if k in v and k in auto]
            out.append({"name": name, "state": "missing" if not states else "offline" if all(q == "offline" for q in states) else "stale" if all(q in ("offline", "stale") for q in states) else "ok"})
        return out

    def public(self, location: bool = True, user_id: str | None = None) -> dict[str, Any]:
        """What a person with the car permission may see; the location and the trips need their own permission.

        `user_id` is given for a person who does not manage the home: cars kept for other people are left out.
        """
        out = []
        for car in self.data["vehicles"] if self.data["enabled"] else []:
            if user_id is not None and car["viewers"] is not None and user_id not in car["viewers"]:
                continue
            v = self.values(car, location)
            times = [x["at"] for x in v.values() if x.get("at") and x.get("src") != "calc"]
            show = location and car["track"]
            trips = [t if show else {k: x for k, x in t.items() if k not in ("from", "to")} for t in self.data["trips"].get(car["id"], [])[:20]]
            out.append({k: car[k] for k in ("id", "make", "model", "year", "type", "name", "color", "track", "tire")} | {
                "make_name": MAKES[car["make"]]["name"], "values": v, "alerts": self.alerts(car, v), "notify": car["alerts"], "connections": self._connections(car, v), "updated": max(times, default=None), "trips": trips,
                "v12_entity": self.entities(car).get("v12"),
                "capacity": car["capacity"], "charges": self.data["charges"].get(car["id"], []), "controls": {"enabled": CONTROLS_ENABLED, "could": self._could(car)},
            })
        return {"enabled": self.data["enabled"], "demo": self.data["demo"], "vehicles": out}

    def _could(self, car: dict[str, Any]) -> list[str]:
        """Controls this car's integration has an entity for.  Shown as "off in this version", never carried out."""
        have = self._have(car["device_id"], self._platform(car["device_id"]))
        return [k for k, names in CONTROLS.items() if any(n in have for n in names)]

    # -- managing (technician)
    async def async_connections(self) -> tuple[dict[str, str], list[dict[str, str]]]:
        """How far each connection is, as a person has to go on from it, and custom integrations of these makes that are not known here.

        absent, restart (downloaded, not read yet), setup (nobody signed in), disabled, reauth, error, empty (works, without a car), ok
        """
        known = await async_get_custom_components(self.hass)
        disk = await self.hass.async_add_executor_job(_downloaded, self.hass.config.path("custom_components"))
        cars = {f["platform"] for f in self.found()} | {self._platform(c["device_id"]) for c in self.data["vehicles"]}
        out = {}
        for domain, p in PLATFORMS.items():
            entries = self.hass.config_entries.async_entries(domain)
            active = [e for e in entries if not e.disabled_by]
            if not entries:
                out[domain] = "setup" if domain in known or p["url"].startswith("https://www.home-assistant.io/") else "restart" if domain in disk else "absent"
            elif not active:
                out[domain] = "disabled"
            elif any(f["context"].get("source") == SOURCE_REAUTH for f in self.hass.config_entries.flow.async_progress_by_handler(domain)):
                out[domain] = "reauth"
            elif domain in cars:
                out[domain] = "ok"
            else:
                out[domain] = "empty" if any(e.state is ConfigEntryState.LOADED for e in active) else "error"
        other = [{"make": m, "name": known[d].name if d in known else d} for d in sorted(disk | set(known)) for m in MAKES if m in d and d not in PLATFORMS]
        return out, other

    async def async_admin(self) -> dict[str, Any]:
        states, other = await self.async_connections()
        return {
            "other": other,
            "enabled": self.data["enabled"], "demo": self.data["demo"], "found": self.found(), "keys": KEYS, "domains": DOMAINS, "colors": COLORS, "alerts": ALERTS,
            "makes": MAKES, "platforms": {k: {"make": p["make"], "name": p["name"], "url": p["url"], "state": states[k]} for k, p in PLATFORMS.items()},
            "vehicles": [{**c, "auto": self.automatic(c["device_id"]), "connections": self._connections(c, self.values(c)), "trips": len(self.data["trips"].get(c["id"], [])), "charges": len(self.data["charges"].get(c["id"], []))} for c in self.data["vehicles"]],
        }

    def preview(self, raw: Any) -> dict[str, Any]:
        car = valid_vehicle(raw)
        return {"values": self.values(car), "auto": self.automatic(car["device_id"])}

    async def async_switch(self, name: str, on: bool) -> None:
        self.data[name] = on
        await self._changed()

    async def async_save(self, raw: Any) -> str:
        car = valid_vehicle(raw)
        cars = self.data["vehicles"]
        same = next((i for i, c in enumerate(cars) if c["id"] == car["id"]), None)
        if car["device_id"]:
            platform = self._platform(car["device_id"])
            if platform is None or PLATFORMS[platform]["make"] != car["make"]:
                raise ValueError("this device is not a car of this make")
            if any(c["device_id"] == car["device_id"] and c["id"] != car["id"] for c in cars):
                raise ValueError("this car was already added")
        if same is None and len(cars) >= MAX_VEHICLES:
            raise ValueError("too many cars")
        if same is None:
            cars.append(car)
        else:
            cars[same] = car
            if not car["track"]:
                self.data["trips"].pop(car["id"], None)  # tracking off also means no history
        await self._changed()
        return car["id"]

    async def async_forget(self, vid: str) -> bool:
        keep = [c for c in self.data["vehicles"] if c["id"] != vid]
        if len(keep) == len(self.data["vehicles"]):
            return False
        self.data["vehicles"] = keep
        self.data["trips"].pop(vid, None)
        self.data["charges"].pop(vid, None)
        await self._changed()
        return True

    async def async_order(self, ids: list[str]) -> None:
        self.data["vehicles"].sort(key=lambda c: ids.index(c["id"]) if c["id"] in ids else len(ids))
        await self._changed()

    async def async_clear_trips(self, vid: str) -> None:
        self.data["trips"].pop(vid, None)
        await self._changed()

    # -- trips and alerts
    @callback
    def _check(self) -> None:
        for car in self.data["vehicles"]:
            v = self.values(car)
            self._trips(car, v)
            self._charging(car, v)
            self._notify(car, v)

    @callback
    def _trips(self, car: dict[str, Any], v: dict[str, dict[str, Any]]) -> None:
        """A trip is from the engine (or the speed) starting to it stopping; the distance is the difference of the odometer."""
        if not car["track"]:
            return
        moving = [v[k]["v"] for k in ("engine", "power_on", "speed") if v.get(k, {}).get("q") == "ok"]
        km = v["odometer"].get("v")
        if not moving or km is None:
            return
        zone = (v["location"].get("v") or {}).get("zone")
        now, open_trip = dt_util.utcnow(), self._trip.get(car["id"])
        if any(moving) and open_trip is None:
            self._trip[car["id"]] = {"start": now, "km": km, "from": zone}
        elif not any(moving) and open_trip:
            del self._trip[car["id"]]
            if km - open_trip["km"] >= 0.5:
                trip = {"start": open_trip["start"].isoformat(), "end": now.isoformat(), "km": round(km - open_trip["km"], 1), "min": max(1, round((now - open_trip["start"]).total_seconds() / 60)), "from": open_trip["from"], "to": zone}
                self.data["trips"][car["id"]] = [trip, *self.data["trips"].get(car["id"], [])][:MAX_TRIPS]
                self._store.async_delay_save(lambda: self.data, 10)

    @callback
    def _charging(self, car: dict[str, Any], v: dict[str, dict[str, Any]]) -> None:
        """Charges with their energy.  How the energy is known is kept with it, best source first:
        "car" - the car's own meter; "power" - the sum of a power sensor over time; "level" - the rise of the battery times its size (an estimate)."""
        on = v.get("charging", {}).get("v") if v.get("charging", {}).get("q") == "ok" else None
        if on is None:
            return
        get = lambda k: v.get(k, {}).get("v")  # noqa: E731
        now, run = dt_util.utcnow(), self._charge.get(car["id"])
        if on and run is None:
            run = self._charge[car["id"]] = {"start": now, "from": get("battery"), "first": get("charge_energy") or 0.0, "added": 0.0, "sum": 0.0, "seen": False, "at": now, "kw": None}
        if run is None:
            return
        if run["kw"] is not None:  # the power that was known since the last look
            run["sum"] += run["kw"] * (now - run["at"]).total_seconds() / 3600
            run["seen"] = True
        run["at"], run["kw"] = now, get("charge_power") if on and v.get("charge_power", {}).get("q") == "ok" else None
        if (added := get("charge_energy")) is not None:
            if added < run["first"]:
                run["first"] = 0.0  # the car's meter started again for this charge
            run["added"] = max(run["added"], added - run["first"])
        if on:
            return
        del self._charge[car["id"]]
        level = get("battery")
        rise = level - run["from"] if level is not None and run["from"] is not None else None
        if run["added"] > 0:
            kwh, how = run["added"], "car"
        elif run["seen"] and run["sum"] > 0:
            kwh, how = run["sum"], "power"
        elif car["capacity"] and rise is not None and rise > 0:
            kwh, how = car["capacity"] * rise / 100, "level"
        else:
            kwh, how = None, None
        if kwh is None and not (rise is not None and rise > 0):
            return  # a cable that was only plugged in
        row = {"start": run["start"].isoformat(), "end": now.isoformat(), "from": run["from"], "to": level, "kwh": None if kwh is None else round(kwh, 2), "how": how}
        self.data["charges"][car["id"]] = [row, *self.data["charges"].get(car["id"], [])][:MAX_CHARGES]
        self._store.async_delay_save(lambda: self.data, 10)

    @callback
    def _notify(self, car: dict[str, Any], v: dict[str, dict[str, Any]]) -> None:
        fresh = lambda k: v.get(k, {}).get("v") if v.get(k, {}).get("q") == "ok" else None  # noqa: E731
        found = self.alerts(car, v)
        away = (fresh("location") or {}).get("zone") not in (None, "home")
        now = {
            "charging": fresh("charging"), "low_battery": None if (b := fresh("battery")) is None else b <= LOW_BATTERY, "low_fuel": None if (f := fresh("fuel")) is None else f <= LOW_FUEL,
            "tire": any(a["k"].startswith("tire") for a in found) if any(v[f"tire_{w}"]["q"] == "ok" for w in ("fl", "fr", "rl", "rr")) else None,
            "v12": None if (volt := fresh("v12")) is None else volt < LOW_V12, "docs": tuple(sorted(a["k"] for a in found if a["k"] in (*DOCS, "service_km"))),
            "unlocked": None if fresh("locked") is None else fresh("locked") is False and away and not fresh("speed"),
        }
        old = self._before.setdefault(car["id"], {})
        first = not old
        hits = []
        if not first:
            if old.get("charging") is True and now["charging"] is False:
                hits.append(("charge_done", b))
            hits += [(k, {"low_battery": b, "low_fuel": f, "v12": volt}.get(k)) for k in ("low_battery", "low_fuel", "tire", "v12", "unlocked") if now[k] is True and old.get(k) is False]
            if set(now["docs"]) - set(old.get("docs", ())):
                hits.append(("docs", None))
        old.update({k: x for k, x in now.items() if x is not None})  # a gap in the data is not a change
        texts = _TEXT.get(self._manager.data.get("home", {}).get("language", "he"), _TEXT["en"])
        for kind, number in hits:
            if car["alerts"][kind]:
                message = f"{car['name']}: {texts[kind].format(n=round(number, 1) if number is not None else '?').replace('.0', '')}"
                self.hass.async_create_task(self._send(car, {"title": "INFINITIX CAR", "message": message, "data": {"tag": f"infinitix_car_{car['id']}_{kind}"}}))

    async def _send(self, car: dict[str, Any], payload: dict[str, Any]) -> None:
        """To the people who may see this car and switched the car messages on."""
        only = None
        if car["viewers"] is not None:
            only = {*car["viewers"], *(u.id for u in await self.hass.auth.async_get_users() if u.is_admin)}
        if services := recipients(self.hass, self._manager.data, "car", only=only):
            await async_send(self.hass, services, payload, "car")


_TEXT = {
    "he": {"charge_done": "הטעינה הסתיימה, הסוללה ב־{n}%", "low_battery": "סוללה נמוכה, {n}%", "low_fuel": "דלק נמוך, {n}%", "tire": "לחץ אוויר חריג בצמיג", "v12": "מתח נמוך במצבר 12V, {n} וולט", "docs": "מועד טיפול, רישיון או ביטוח מתקרב", "unlocked": "הרכב לא נעול ונמצא מחוץ לבית"},
    "en": {"charge_done": "charging ended, battery at {n}%", "low_battery": "low battery, {n}%", "low_fuel": "low fuel, {n}%", "tire": "unusual tire pressure", "v12": "low 12V battery voltage, {n} V", "docs": "service, licence or insurance is due soon", "unlocked": "the car is unlocked away from home"},
    "ru": {"charge_done": "зарядка завершена, батарея {n}%", "low_battery": "низкий заряд, {n}%", "low_fuel": "мало топлива, {n}%", "tire": "необычное давление в шине", "v12": "низкое напряжение 12V, {n} В", "docs": "скоро срок обслуживания, прав или страховки", "unlocked": "машина не заперта и не дома"},
}
