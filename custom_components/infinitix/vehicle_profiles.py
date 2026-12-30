"""Which entity of a car integration is which value (INFINITIX CAR).

INFINITIX never talks to a car maker's cloud.  It reads entities that an installed integration already created; this table says
where to look, by the entity's translation key, so renamed entities are still found.  Only makes listed here can be added.
The keys were read from hass-chery-connect-il 0.3.1, from hass-byd-vehicle 0.0.122 and from Home Assistant 2026.12.3 (tesla_fleet, teslemetry, tessie).
"""

from __future__ import annotations

from typing import Any

# value key -> kind.  Kinds: see vehicles._normal
KEYS: dict[str, str] = {
    "battery": "pct", "ev_range": "km", "fuel": "pct", "fuel_range": "km", "total_range": "km", "odometer": "km", "speed": "kph",
    "charging": "charging", "charge_state": "text", "charge_power": "kw", "charge_left": "min", "charge_energy": "kwh", "charge_volt": "v", "charge_amp": "a", "plugged": "bool",
    "charge_limit": "pct", "port_open": "open", "capacity_left": "kwh",
    "v12": "v", "engine": "bool", "power_on": "bool", "locked": "locked",
    "door_fl": "open", "door_fr": "open", "door_rl": "open", "door_rr": "open", "window_fl": "open", "window_fr": "open", "window_rl": "open", "window_rr": "open", "trunk": "open", "hood": "open",
    "doors_any": "open", "windows_any": "open",  # one answer for all of them, from a car that does not tell which
    "tire_fl": "psi", "tire_fr": "psi", "tire_rl": "psi", "tire_rr": "psi", "tire_warn": "bool",
    "temp_in": "temp", "temp_out": "temp", "temp_set": "temp", "climate": "climate",
    "location": "location", "dist_today": "km", "dist_month": "km", "last_trip": "time", "cons_kwh": "num", "cons_l": "num",
    "awake": "bool", "shift": "text", "sentry": "bool", "keeper": "preset", "cabin_protect": "climate", "seat_l": "level", "seat_r": "level", "wheel_heat": "level", "software": "version", "update_ready": "update",
    "service_date": "date", "licence_date": "date", "insurance_date": "date",
}
# What a person may point to an entity of their own (a wall charger's meter, for example).
DOMAINS: dict[str, tuple[str, ...]] = {
    "pct": ("sensor", "number"), "km": ("sensor",), "kph": ("sensor",), "text": ("sensor",), "kw": ("sensor",), "min": ("sensor",), "kwh": ("sensor",), "v": ("sensor",), "a": ("sensor",),
    "psi": ("sensor",), "temp": ("sensor",), "date": ("sensor",), "time": ("sensor",), "num": ("sensor",), "bool": ("binary_sensor", "switch"),
    "level": ("select", "switch"), "version": ("update", "sensor"), "update": ("update",), "preset": ("climate",), "charging": ("binary_sensor", "sensor"),
    "open": ("binary_sensor", "cover"), "locked": ("lock", "binary_sensor"), "climate": ("climate", "binary_sensor"), "location": ("device_tracker",),
}

_TESLA: dict[str, tuple[str, ...]] = {
    "battery": ("sensor.charge_state_battery_level", "sensor.charge_state_usable_battery_level"), "ev_range": ("sensor.charge_state_battery_range",),
    "odometer": ("sensor.vehicle_state_odometer",), "speed": ("sensor.drive_state_speed",),
    "charging": ("sensor.charge_state_charging_state",), "charge_state": ("sensor.charge_state_charging_state",), "charge_power": ("sensor.charge_state_charger_power",),
    "charge_left": ("sensor.charge_state_minutes_to_full_charge",), "charge_energy": ("sensor.charge_state_charge_energy_added",), "charge_volt": ("sensor.charge_state_charger_voltage",),
    "charge_amp": ("sensor.charge_state_charger_actual_current",), "plugged": ("binary_sensor.charge_state_conn_charge_cable",), "locked": ("lock.vehicle_state_locked",),
    "door_fl": ("binary_sensor.vehicle_state_df",), "door_fr": ("binary_sensor.vehicle_state_pf",), "door_rl": ("binary_sensor.vehicle_state_dr",), "door_rr": ("binary_sensor.vehicle_state_pr",),
    "window_fl": ("binary_sensor.vehicle_state_fd_window",), "window_fr": ("binary_sensor.vehicle_state_fp_window",), "window_rl": ("binary_sensor.vehicle_state_rd_window",), "window_rr": ("binary_sensor.vehicle_state_rp_window",),
    "trunk": ("cover.vehicle_state_rt",), "hood": ("cover.vehicle_state_ft",),
    "tire_fl": ("sensor.vehicle_state_tpms_pressure_fl",), "tire_fr": ("sensor.vehicle_state_tpms_pressure_fr",), "tire_rl": ("sensor.vehicle_state_tpms_pressure_rl",), "tire_rr": ("sensor.vehicle_state_tpms_pressure_rr",),
    "temp_in": ("sensor.climate_state_inside_temp",), "temp_out": ("sensor.climate_state_outside_temp",), "temp_set": ("sensor.climate_state_driver_temp_setting",),
    "climate": ("climate.driver_temp", "climate.primary"), "location": ("device_tracker.location",),
    "charge_limit": ("number.charge_state_charge_limit_soc",), "port_open": ("cover.charge_state_charge_port_door_open", "binary_sensor.charge_state_charge_port_door_open"), "capacity_left": ("sensor.charge_state_energy_remaining",),
    "awake": ("binary_sensor.state",), "shift": ("sensor.drive_state_shift_state",), "sentry": ("switch.vehicle_state_sentry_mode",), "keeper": ("climate.driver_temp", "climate.primary"), "cabin_protect": ("climate.climate_state_cabin_overheat_protection",),
    "seat_l": ("select.climate_state_seat_heater_left",), "seat_r": ("select.climate_state_seat_heater_right",), "wheel_heat": ("select.climate_state_steering_wheel_heat_level", "switch.climate_state_steering_wheel_heater"),
    "software": ("update.vehicle_state_software_update_status", "update.update"), "update_ready": ("update.vehicle_state_software_update_status", "update.update"),
}
# A sleeping Tesla is not woken for data: its integration repeats the last values, so they are as old as the moment it fell asleep.
_TESLA_TIME: dict[str, Any] = {"asleep": "binary_sensor.state", "stale_hours": 6}

# platform (integration domain) -> profile
PLATFORMS: dict[str, dict[str, Any]] = {
    "chery_connect": {
        "make": "chery", "name": "Chery Connect", "url": "https://github.com/ziv-daniel/hass-chery-connect-il",
        # The battery of a plug-in hybrid comes from iPointer; the integration creates these entities only when they are real.
        "second": {"name": "iPointer", "keys": ("battery", "ev_range", "charging", "charge_state", "charge_left")},
        "map": {
            "battery": ("sensor.ev_battery_level",), "ev_range": ("sensor.electric_range",), "fuel": ("sensor.fuel_level",), "fuel_range": ("sensor.range",), "odometer": ("sensor.odometer",), "speed": ("sensor.speed",),
            "charging": ("binary_sensor.charging",), "charge_state": ("sensor.charge_status",), "charge_left": ("sensor.charge_time_remaining",), "v12": ("sensor.battery_voltage",), "engine": ("binary_sensor.engine_on",),
            "tire_fl": ("sensor.tyre_pressure_front_left",), "tire_fr": ("sensor.tyre_pressure_front_right",), "tire_rl": ("sensor.tyre_pressure_rear_left",), "tire_rr": ("sensor.tyre_pressure_rear_right",), "tire_warn": ("binary_sensor.tyre_pressure_low",),
            "location": ("device_tracker.location",), "dist_today": ("sensor.distance_today",), "dist_month": ("sensor.distance_this_month",), "last_trip": ("sensor.last_trip",),
            "service_date": ("sensor.next_service",), "licence_date": ("sensor.licence_date",), "insurance_date": ("sensor.insurance_date",),
        },
    },
    "tesla_fleet": {"make": "tesla", "name": "Tesla Fleet", "url": "https://www.home-assistant.io/integrations/tesla_fleet/", **_TESLA_TIME, "map": _TESLA},
    "teslemetry": {"make": "tesla", "name": "Teslemetry", "url": "https://www.home-assistant.io/integrations/teslemetry/", **_TESLA_TIME, "map": _TESLA},
    "tessie": {"make": "tesla", "name": "Tessie", "url": "https://www.home-assistant.io/integrations/tessie/", **_TESLA_TIME, "map": _TESLA},
    "byd_vehicle": {
        "make": "byd", "name": "BYD Vehicle", "url": "https://github.com/jkaberg/hass-byd-vehicle",
        # While the car sleeps this integration repeats the last reading, so the time comes from the car's own report, and a
        # parked car may be silent for hours.
        "time": "sensor.last_updated", "time_of": {"location": "sensor.gps_last_updated"}, "stale_hours": 6,
        "map": {
            "battery": ("sensor.elec_percent",), "ev_range": ("sensor.endurance_mileage",), "fuel": ("sensor.oil_percent",), "fuel_range": ("sensor.oil_endurance",), "odometer": ("sensor.total_mileage",), "speed": ("sensor.speed",),
            "charging": ("binary_sensor.is_charging",), "plugged": ("binary_sensor.is_charger_connected",), "charge_left": ("sensor.charge_remaining_time",), "power_on": ("binary_sensor.vehicle_state",),
            "locked": ("lock.lock", "binary_sensor.is_locked"), "doors_any": ("binary_sensor.is_any_door_open",), "windows_any": ("binary_sensor.is_any_window_open",),
            "door_fl": ("binary_sensor.left_front_door",), "door_fr": ("binary_sensor.right_front_door",), "door_rl": ("binary_sensor.left_rear_door",), "door_rr": ("binary_sensor.right_rear_door",),
            "window_fl": ("binary_sensor.left_front_window",), "window_fr": ("binary_sensor.right_front_window",), "window_rl": ("binary_sensor.left_rear_window",), "window_rr": ("binary_sensor.right_rear_window",),
            "trunk": ("binary_sensor.trunk_lid",), "hood": ("binary_sensor.forehold",),
            "tire_fl": ("sensor.left_front_tire_pressure",), "tire_fr": ("sensor.right_front_tire_pressure",), "tire_rl": ("sensor.left_rear_tire_pressure",), "tire_rr": ("sensor.right_rear_tire_pressure",), "tire_warn": ("binary_sensor.tirepressure_system",),
            "temp_in": ("sensor.temp_in_car",), "temp_out": ("sensor.temp_out_car",), "climate": ("binary_sensor.ac_running", "climate.climate"), "location": ("device_tracker.location",),
            "cons_kwh": ("sensor.last_50km_avg_ev_consumption",), "cons_l": ("sensor.last_50km_avg_fuel_consumption",),
            "sentry": ("binary_sensor.sentry_status",), "software": ("update.firmware", "update.None"), "update_ready": ("update.firmware", "update.None"),
        },
    },
}

MAKES: dict[str, dict[str, Any]] = {
    "chery": {"name": "Chery", "types": ("petrol", "phev", "ev"), "models": ("Tiggo 8 PHEV", "Tiggo 8", "Tiggo 7 PHEV", "Tiggo 7", "Tiggo 9", "Tiggo 4")},
    "tesla": {"name": "Tesla", "types": ("ev",), "models": ("Model Y Long Range", "Model Y", "Model 3", "Model S", "Model X", "Cybertruck")},
    "byd": {"name": "BYD", "types": ("ev", "phev"), "models": ("Atto 3", "Atto 2", "Dolphin Surf", "Dolphin", "Sealion 7", "Sealion 6", "Seal U DM-i", "Seal U EV", "Seal U", "Seal 6 DM-i", "Seal", "Tang", "Han")},
}
# Remote controls: what a make could do one day, by the entity that would do it.  This is only a list.  Nothing in INFINITIX
# reads it to act, there is no command for it, and it stays so until a control was approved and tried on a real car.
CONTROLS: dict[str, tuple[str, ...]] = {
    "lock": ("lock.vehicle_state_locked", "lock.lock"), "climate": ("climate.driver_temp", "climate.primary", "climate.climate"), "seat_heat": ("select.climate_state_seat_heater_left",),
    "charge": ("switch.charge_state_charging_state",), "charge_limit": ("number.charge_state_charge_limit_soc",), "charge_port": ("cover.charge_state_charge_port_door_open",),
    "sentry": ("switch.vehicle_state_sentry_mode",), "lights": ("button.flash_lights",), "horn": ("button.honk",),
}
CONTROLS_ENABLED = False
TYPES = ("ev", "phev", "petrol")
# Values that a car of this type cannot have; they are left out instead of shown as missing.
NOT_FOR: dict[str, tuple[str, ...]] = {
    "ev": ("fuel", "fuel_range", "cons_l", "engine"), "phev": (),
    "petrol": ("battery", "ev_range", "charging", "charge_state", "charge_power", "charge_left", "charge_energy", "charge_volt", "charge_amp", "plugged", "cons_kwh", "charge_limit", "port_open", "capacity_left"),
}
