"""INFINITIX CAR (vehicles.py): finding a car's entities, honest values, privacy, trips and alerts."""

from datetime import timedelta

from unittest.mock import MagicMock

import pytest
from homeassistant.config_entries import ConfigEntryState
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed, async_mock_service

from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.vehicles import valid, valid_vehicle

CHERY = {
    "sensor.odometer": ("12458", "km"), "sensor.fuel_level": ("65", "%"), "sensor.range": ("640", "km"), "sensor.battery_voltage": ("12.8", "V"), "sensor.speed": ("0", "km/h"),
    "sensor.tyre_pressure_front_left": ("34", "psi"), "sensor.tyre_pressure_front_right": ("2.34", "bar"), "sensor.tyre_pressure_rear_left": ("28", "psi"), "sensor.tyre_pressure_rear_right": ("34", "psi"),
    "binary_sensor.engine_on": ("off", None), "device_tracker.location": ("home", None),
}
IPOINTER = {"sensor.ev_battery_level": ("78", "%"), "sensor.electric_range": ("72", "km"), "binary_sensor.charging": ("off", None)}


@pytest.fixture
async def hub(hass, hass_storage):
    entry = MockConfigEntry(domain=DOMAIN, data={})
    entry.add_to_hass(hass)
    assert await async_setup_component(hass, "http", {})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN]["car"]


def make(hass, platform, states, name="Chery Tiggo 8 PHEV", vin="V1"):
    entry = MockConfigEntry(domain=platform, data={}, unique_id=vin)
    entry.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(config_entry_id=entry.entry_id, identifiers={(platform, vin)}, name=name, model="TIGGO 8")
    ids = {}
    for key, (state, unit) in states.items():
        domain, tkey = key.split(".")
        # the entity id is on purpose not the key: a renamed entity must still be found
        e = er.async_get(hass).async_get_or_create(domain, platform, f"{vin}-{tkey}", device_id=device.id, translation_key=tkey, suggested_object_id=f"renamed_{len(ids)}", config_entry=entry)
        attrs = {"unit_of_measurement": unit} if unit else {}
        if domain == "device_tracker":
            attrs = {"latitude": 32.08, "longitude": 34.78, "address": "רחוב 1"}
        hass.states.async_set(e.entity_id, state, attrs)
        ids[key] = e.entity_id
    return device.id, ids


def car(device=None, **more):
    return {"make": "chery", "model": "Tiggo 8 PHEV", "type": "phev", "device_id": device, **more}


async def add(hub, raw):
    await hub.async_switch("enabled", True)
    return await hub.async_save(raw)


async def test_finds_reads_and_converts(hass, hub):
    device, _ = make(hass, "chery_connect", {**CHERY, **IPOINTER})
    assert [(f["device_id"], f["make"], f["via"]) for f in hub.found()] == [(device, "chery", "Chery Connect")]
    await add(hub, car(device, tire={"front": 34, "rear": 34}))
    assert hub.found() == []
    c = hub.public()["vehicles"][0]
    v = c["values"]
    assert (v["battery"]["v"], v["battery"]["src"], v["battery"]["q"]) == (78, "iPointer", "ok")
    assert (v["fuel"]["v"], v["fuel"]["src"]) == (65, "Chery Connect")
    assert (v["total_range"]["v"], v["total_range"]["src"]) == (712, "calc")
    assert v["tire_fr"]["v"] == 33.9 and v["tire_fr"]["st"] == "ok" and v["tire_rl"]["st"] == "low"
    assert v["door_fl"] == {"q": "unsupported"} and v["locked"] == {"q": "unsupported"} and v["climate"] == {"q": "unsupported"}
    assert [(a["k"], a["wheel"]) for a in c["alerts"]] == [("tire_low", "rl")]
    assert c["connections"] == [{"name": "Chery Connect", "state": "ok"}, {"name": "iPointer", "state": "ok"}]


async def test_missing_is_never_zero_or_good(hass, hub):
    device, ids = make(hass, "chery_connect", CHERY)
    hass.states.async_set(ids["sensor.fuel_level"], "unknown")
    hass.states.async_set(ids["sensor.odometer"], "unavailable")
    hass.states.async_set(ids["sensor.battery_voltage"], "nan")
    await add(hub, car(device))
    c = hub.public()["vehicles"][0]
    v = c["values"]
    assert "v" not in v["fuel"] and v["fuel"]["q"] == "unavailable"
    assert v["odometer"] == {"q": "offline", "src": "Chery Connect"}
    assert "v" not in v["v12"] and v["battery"] == {"q": "unset"} and "v" not in v["total_range"]
    assert v["tire_rl"]["st"] is None and c["alerts"] == []  # no recommended pressure was entered
    assert c["connections"][1] == {"name": "iPointer", "state": "missing"}


async def test_old_values_are_marked_and_do_not_alert(hass, hub, freezer):
    device, _ = make(hass, "chery_connect", CHERY)
    await add(hub, car(device, tire={"front": 34, "rear": 34}))
    assert hub.public()["vehicles"][0]["alerts"]
    freezer.tick(timedelta(hours=2))
    c = hub.public()["vehicles"][0]
    assert c["values"]["tire_rl"]["q"] == "stale" and c["alerts"] == [] and c["connections"][0]["state"] == "stale"


async def test_tesla_covers_lock_and_timestamps(hass, hub):
    soon = (dt_util.utcnow() + timedelta(minutes=90)).isoformat()
    device, ids = make(hass, "tesla_fleet", {
        "sensor.vehicle_state_odometer": ("100", "mi"), "sensor.charge_state_charging_state": ("charging", None), "lock.vehicle_state_locked": ("unlocked", None),
        "binary_sensor.vehicle_state_df": ("on", None), "cover.vehicle_state_rt": ("closed", None), "climate.driver_temp": ("off", None),
    }, "Model Y", "T1")
    left = er.async_get(hass).async_get_or_create("sensor", "tesla_fleet", "T1-left", device_id=device, translation_key="charge_state_minutes_to_full_charge")
    hass.states.async_set(left.entity_id, soon, {"device_class": "timestamp"})
    await add(hub, {"make": "tesla", "model": "Model Y", "type": "ev", "device_id": device})
    v = hub.public()["vehicles"][0]["values"]
    assert v["odometer"]["v"] == 160.9 and v["charging"]["v"] is True and v["locked"]["v"] is False
    assert v["door_fl"]["v"] is True and v["trunk"]["v"] is False and v["climate"]["v"] is False and v["charge_left"]["v"] in (89, 90)
    assert "fuel" not in v and "engine" not in v


async def test_only_known_makes(hass, hub):
    for bad in ({"make": "audi", "model": "x", "type": "ev"}, {"make": "tesla", "model": "x", "type": "phev"}, {"make": "chery", "model": "", "type": "ev"}, car(map={"battery": "light.x"}), car(map={"evil": "sensor.x"})):
        with pytest.raises(ValueError):
            valid_vehicle(bad)
    device, _ = make(hass, "chery_connect", CHERY)
    with pytest.raises(ValueError):
        await add(hub, {"make": "tesla", "model": "Model 3", "type": "ev", "device_id": device})
    await add(hub, car(device))
    with pytest.raises(ValueError):
        await hub.async_save(car(device))
    assert valid({"enabled": 1, "vehicles": [{"make": "audi"}, car()]})["vehicles"][0]["make"] == "chery"


async def test_own_mapping_and_manual_dates(hass, hub):
    device, _ = make(hass, "chery_connect", CHERY)
    hass.states.async_set("sensor.wallbox", "3600", {"unit_of_measurement": "W"})
    await add(hub, car(device, map={"charge_power": "sensor.wallbox", "v12": ""}, docs={"insurance_date": "2020-01-01", "service_km": 13000}))
    c = hub.public()["vehicles"][0]
    assert (c["values"]["charge_power"]["v"], c["values"]["charge_power"]["src"]) == (3.6, "Home Assistant")
    assert c["values"]["v12"] == {"q": "unsupported"} and c["values"]["insurance_date"]["src"] == "manual" and c["values"]["service_left"]["v"] == 542
    assert [(a["k"], a["level"]) for a in c["alerts"]] == [("insurance_date", "danger"), ("service_km", "warn")]


async def test_trips_need_tracking_and_measure_distance(hass, hub, freezer):
    device, ids = make(hass, "chery_connect", CHERY)
    vid = await add(hub, car(device))
    hass.states.async_set(ids["binary_sensor.engine_on"], "on")
    await tick(hass, freezer, 2)
    hass.states.async_set(ids["sensor.odometer"], "12470", {"unit_of_measurement": "km"})
    hass.states.async_set(ids["device_tracker.location"], "work", {"latitude": 1.0, "longitude": 2.0})
    await tick(hass, freezer, 1200)
    hass.states.async_set(ids["binary_sensor.engine_on"], "off")
    await tick(hass, freezer, 2)
    trip = hub.public()["vehicles"][0]["trips"][0]
    assert (trip["km"], trip["min"], trip["from"], trip["to"]) == (12.0, 20, "home", "work")
    hidden = hub.public(location=False)["vehicles"][0]
    assert "from" not in hidden["trips"][0] and hidden["values"]["location"] == {"q": "private"}
    await hub.async_save({**hub.data["vehicles"][0], "track": False})
    assert hub.data["trips"] == {} and hub.public()["vehicles"][0]["values"]["location"] == {"q": "private"}
    assert await hub.async_forget(vid) and not await hub.async_forget(vid)


async def tick(hass, freezer, seconds):
    await hass.async_block_till_done()  # the state change first starts its short delay
    freezer.tick(timedelta(seconds=seconds))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()


async def test_alert_once_when_charging_ends(hass, hub, freezer, monkeypatch):
    calls = async_mock_service(hass, "notify", "mobile_app_a")
    monkeypatch.setattr("custom_components.infinitix.vehicles.recipients", lambda hass, data, cat, **k: ["notify.mobile_app_a"] if cat == "car" else [])
    device, ids = make(hass, "chery_connect", {**CHERY, **IPOINTER})
    await add(hub, car(device))
    for state in ("on", "unavailable", "on", "off", "off"):
        hass.states.async_set(ids["binary_sensor.charging"], state)
        await tick(hass, freezer, 2)
    assert len(calls) == 1 and "78%" in calls[0].data["message"]


async def test_permissions_over_the_websocket(hass, hub, hass_ws_client, hass_admin_user, hass_read_only_access_token):
    device, _ = make(hass, "chery_connect", CHERY)
    admin = await hass_ws_client(hass)

    async def ask(ws, **msg):
        await ws.send_json_auto_id(msg)
        return await ws.receive_json()

    assert (await ask(admin, type="infinitix/car/set", enabled=True))["success"]
    r = await ask(admin, type="infinitix/car/save", car=car(device))
    assert r["success"] and len(r["result"]["vehicles"]) == 1
    assert not (await ask(admin, type="infinitix/car/save", car={"make": "audi", "model": "a", "type": "ev"}))["success"]
    assert (await ask(admin, type="infinitix/get_config"))["result"]["car"] is True
    user = await hass_ws_client(hass, hass_read_only_access_token)
    for kind in ("get", "subscribe", "admin"):
        assert (await ask(user, type=f"infinitix/car/{kind}"))["error"]["code"] == "unauthorized"
    assert (await ask(user, type="infinitix/get_config"))["result"]["car"] is False
    hass.data[DOMAIN]["manager"].data["permissions"] = {"defaults": {"car": True}, "users": {}}
    got = (await ask(user, type="infinitix/car/get"))["result"]["vehicles"][0]
    assert got["values"]["location"] == {"q": "private"} and got["values"]["fuel"]["v"] == 65
    assert (await ask(user, type="infinitix/car/set", enabled=False))["error"]["code"] == "unauthorized"


async def test_byd_units_clock_and_the_time_the_car_itself_reported(hass, hub, freezer):
    told = dt_util.utcnow() - timedelta(hours=3)
    device, ids = make(hass, "byd_vehicle", {
        "sensor.elec_percent": ("64", "%"), "sensor.endurance_mileage": ("290", "km"), "sensor.oil_percent": ("50", "%"), "sensor.oil_endurance": ("400", "km"), "sensor.charge_remaining_time": ("01:35", None),
        "sensor.left_front_tire_pressure": ("250", "kPa"), "sensor.right_front_tire_pressure": ("2.5", "bar"), "binary_sensor.is_locked": ("unknown", None), "binary_sensor.is_any_door_open": ("off", None),
        "binary_sensor.ac_running": ("off", None), "sensor.last_updated": (told.isoformat(), None), "device_tracker.location": ("home", None),
    }, "BYD Seal U DM-i", "B1")
    assert [(f["make"], f["fuel"]) for f in hub.found()] == [("byd", True)]  # found although the odometer is missing while the car sleeps
    await add(hub, {"make": "byd", "model": "Seal U DM-i", "type": "phev", "device_id": device})
    v = hub.public()["vehicles"][0]["values"]
    assert (v["battery"]["v"], v["battery"]["q"], v["battery"]["at"], v["battery"]["src"]) == (64, "ok", told.isoformat(), "BYD Vehicle")
    assert v["location"]["at"] == told.isoformat()  # no GPS time of its own: the time of the report
    assert v["total_range"]["v"] == 690 and v["charge_left"]["v"] == 95 and v["tire_fl"]["v"] == v["tire_fr"]["v"] == 36.3
    assert v["locked"]["q"] == "unavailable" and v["doors_any"]["v"] is False and v["door_fl"] == {"q": "unsupported"} and v["v12"] == {"q": "unsupported"} and v["climate"]["v"] is False
    freezer.tick(timedelta(hours=4))  # repeated by the integration, but the car said nothing for seven hours
    hass.states.async_set(ids["sensor.elec_percent"], "64", {"unit_of_measurement": "%"}, force_update=True)
    assert hub.public()["vehicles"][0]["values"]["battery"]["q"] == "stale"


async def test_a_byd_without_fuel_is_electric(hass, hub):
    device, _ = make(hass, "byd_vehicle", {"sensor.elec_percent": ("64", "%"), "sensor.total_mileage": ("100", "km")}, "BYD ATTO 3", "B2")
    assert hub.found()[0]["fuel"] is False
    await add(hub, {"make": "byd", "model": "Atto 3", "type": "ev", "device_id": device})
    v = hub.public()["vehicles"][0]["values"]
    assert "fuel" not in v and v["odometer"]["v"] == 100 and v["battery"]["q"] == "ok"


TESLA = {
    "sensor.vehicle_state_odometer": ("28712", "km"), "sensor.charge_state_battery_level": ("40", "%"), "sensor.charge_state_charging_state": ("disconnected", None), "sensor.charge_state_charge_energy_added": ("0", "kWh"),
    "binary_sensor.state": ("on", None), "switch.vehicle_state_sentry_mode": ("on", None), "number.charge_state_charge_limit_soc": ("80", "%"), "select.climate_state_seat_heater_left": ("low", None),
}


def tesla(device, **more):
    return {"make": "tesla", "model": "Model Y", "type": "ev", "device_id": device, **more}


async def test_a_sleeping_tesla_keeps_the_time_it_fell_asleep(hass, hub, freezer):
    device, ids = make(hass, "tesla_fleet", TESLA, "Model Y", "T2")
    update = er.async_get(hass).async_get_or_create("update", "tesla_fleet", "T2-u", device_id=device, translation_key="vehicle_state_software_update_status")
    hass.states.async_set(update.entity_id, "on", {"installed_version": "2026.44.3"})
    climate = er.async_get(hass).async_get_or_create("climate", "tesla_fleet", "T2-c", device_id=device, translation_key="driver_temp")
    hass.states.async_set(climate.entity_id, "off", {"preset_mode": "dog"})
    await add(hub, tesla(device))
    v = hub.public()["vehicles"][0]["values"]
    assert (v["awake"]["v"], v["sentry"]["v"], v["charge_limit"]["v"], v["seat_l"]["v"], v["software"]["v"], v["update_ready"]["v"], v["keeper"]["v"]) == (True, True, 80, "low", "2026.44.3", True, "dog")
    freezer.tick(timedelta(minutes=10))
    hass.states.async_set(ids["binary_sensor.state"], "off")
    slept = dt_util.utcnow().isoformat()
    freezer.tick(timedelta(hours=2))
    hass.states.async_set(ids["sensor.charge_state_battery_level"], "40", {"unit_of_measurement": "%"}, force_update=True)  # repeated while asleep
    v = hub.public()["vehicles"][0]["values"]
    assert v["battery"]["at"] == slept and v["battery"]["q"] == "ok" and v["awake"]["v"] is False
    freezer.tick(timedelta(hours=5))
    assert hub.public()["vehicles"][0]["values"]["battery"]["q"] == "stale"


async def test_charges_measured_by_the_car_by_power_and_by_level(hass, hub, freezer):
    device, ids = make(hass, "tesla_fleet", TESLA, "Model Y", "T3")
    vid = await add(hub, tesla(device, capacity=75))
    put = lambda key, value: hass.states.async_set(ids[key], value, {"unit_of_measurement": TESLA[key][1]} if TESLA[key][1] else {})  # noqa: E731

    async def charge(added, level, how_long=1800):
        put("sensor.charge_state_charging_state", "charging")
        await tick(hass, freezer, 2)
        if added:
            put("sensor.charge_state_charge_energy_added", added)
        put("sensor.charge_state_battery_level", level)
        await tick(hass, freezer, how_long)
        put("sensor.charge_state_charging_state", "stopped")
        await tick(hass, freezer, 2)
        return hub.data["charges"][vid][0]

    row = await charge("12.5", "56")
    assert (row["kwh"], row["how"], row["from"], row["to"]) == (12.5, "car", 40, 56)
    hass.states.async_set("sensor.wallbox", "7.2", {"unit_of_measurement": "kW"})
    await hub.async_save({**hub.data["vehicles"][0], "map": {"charge_power": "sensor.wallbox", "charge_energy": ""}})
    row = await charge(None, "61")
    assert row["how"] == "power" and 3.5 < row["kwh"] < 3.7
    await hub.async_save({**hub.data["vehicles"][0], "map": {"charge_power": "", "charge_energy": ""}})
    row = await charge(None, "71")
    assert (row["kwh"], row["how"]) == (7.5, "level")
    await hub.async_save({**hub.data["vehicles"][0], "capacity": None})
    row = await charge(None, "75")
    assert row["kwh"] is None and row["to"] == 75
    assert len(hub.data["charges"][vid]) == 4
    await charge(None, "75")  # plugged in and out, nothing charged
    assert len(hub.data["charges"][vid]) == 4


async def test_a_car_kept_for_some_people(hass, hub):
    device, _ = make(hass, "tesla_fleet", TESLA, "Model Y", "T4")
    a, b = "a" * 32, "b" * 32
    await add(hub, tesla(device, viewers=[a, "junk"]))
    assert hub.data["vehicles"][0]["viewers"] == [a]
    assert len(hub.public(user_id=a)["vehicles"]) == 1 and hub.public(user_id=b)["vehicles"] == [] and len(hub.public()["vehicles"]) == 1


async def test_no_command_can_be_sent(hass, hub):
    """The controls are a list and nothing else: no websocket command for them, no service call in the module."""
    import inspect

    from custom_components.infinitix import vehicles, websocket_api

    device, _ = make(hass, "tesla_fleet", {**TESLA, "lock.vehicle_state_locked": ("locked", None), "button.honk": ("unknown", None)}, "Model Y", "T5")
    await add(hub, tesla(device))
    c = hub.public()["vehicles"][0]["controls"]
    assert c["enabled"] is False and {"lock", "horn", "sentry", "charge_limit"} <= set(c["could"])
    assert "services.async_call" not in inspect.getsource(vehicles)
    source = inspect.getsource(websocket_api)
    assert {m.split('"')[0] for m in source.split("infinitix/car/")[1:]} == {"get", "subscribe", "admin", "preview", "save", "set"}


async def test_the_byd_update_entity_has_no_key_of_its_own(hass, hub):
    device, _ = make(hass, "byd_vehicle", {"sensor.elec_percent": ("64", "%")}, "BYD SEAL U EV", "B9")
    update = er.async_get(hass).async_get_or_create("update", "byd_vehicle", "B9-u", device_id=device)
    hass.states.async_set(update.entity_id, "off", {"installed_version": "1.4"})
    await add(hub, {"make": "byd", "model": "Seal U EV", "type": "ev", "device_id": device})
    v = hub.public()["vehicles"][0]["values"]
    assert (v["software"]["v"], v["update_ready"]["v"]) == ("1.4", False)


async def test_how_far_a_connection_is(hass, hub, monkeypatch, tmp_path):
    async def state(domain="byd_vehicle"):
        return (await hub.async_admin())["platforms"][domain]["state"]

    monkeypatch.setattr(hass.config, "config_dir", str(tmp_path))
    known = {}

    async def custom(_hass):
        return known

    monkeypatch.setattr("custom_components.infinitix.vehicles.async_get_custom_components", custom)
    assert await state() == "absent" and await state("tessie") == "setup"  # Tessie is a part of Home Assistant
    for name in ("byd_vehicle", "my_byd"):
        (tmp_path / "custom_components" / name).mkdir(parents=True)
        (tmp_path / "custom_components" / name / "manifest.json").write_text("{}")
    assert await state() == "restart"
    assert (await hub.async_admin())["other"] == [{"make": "byd", "name": "my_byd"}]
    known["byd_vehicle"] = MagicMock()
    assert await state() == "setup"
    entry = MockConfigEntry(domain="byd_vehicle", data={}, state=ConfigEntryState.SETUP_RETRY)
    entry.add_to_hass(hass)
    assert await state() == "error"
    entry.mock_state(hass, ConfigEntryState.LOADED)
    assert await state() == "empty"
    make(hass, "byd_vehicle", {"sensor.total_mileage": ("100", "km")})
    assert await state() == "ok"
