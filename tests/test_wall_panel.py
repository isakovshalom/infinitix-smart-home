"""Bridge to the INFINITIX wall panels (wall_panel.py), against Home Assistant's own MQTT integration."""

import json
from datetime import datetime, timedelta

import pytest
from homeassistant.core import SupportsResponse
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_mqtt_message, async_fire_time_changed, async_mock_service

from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.wall_panel import WallPanelBridge, _clip, valid


def sent(mqtt_mock, topic):
    return [json.loads(c.args[1]) for c in mqtt_mock.async_publish.call_args_list if c.args[0] == topic]


def raw(mqtt_mock):
    """Every message as (topic, payload, retain)."""
    return [(c.args[0], c.args[1], c.args[3]) for c in mqtt_mock.async_publish.call_args_list]


async def settle(hass):
    await hass.async_block_till_done(wait_background_tasks=True)


@pytest.fixture
async def bridge(hass, mqtt_mock):
    await hass.config.async_set_time_zone("Asia/Jerusalem")
    hass.config.latitude, hass.config.longitude = 31.77812, 35.23541
    reg = er.async_get(hass)
    ids = {k: reg.async_get_or_create("sensor", "jewish_calendar", f"x-{k}").entity_id for k in ("upcoming_candle_lighting", "upcoming_havdalah")}
    hass.states.async_set(ids["upcoming_candle_lighting"], "2027-01-01T14:06:00+00:00")
    hass.states.async_set(ids["upcoming_havdalah"], "2027-01-02T15:25:00+00:00")
    hass.states.async_set("cover.salon", "open", {"friendly_name": "תריס סלון", "current_position": 40, "device_class": "shutter"})
    hass.states.async_set("cover.kitchen", "closed", {"friendly_name": "תריס מטבח", "device_class": "blind"})
    b = WallPanelBridge(hass, lambda domain, key: ids.get(key))
    b.settings = valid({"enabled": True})
    yield b
    b.async_stop()


async def test_site_has_location_times_and_weather(hass, mqtt_mock, bridge):
    hass.states.async_set("weather.home", "rainy", {"temperature": 62.6, "temperature_unit": "°F"})
    noon = dt_util.now().replace(hour=12, minute=0, second=0, microsecond=0)
    days = [{"datetime": (noon + timedelta(days=d)).isoformat(), "temperature": 66.2 + d, "templow": 51.8} for d in (-1, 0, 1)]
    days[0]["temperature"] = 100
    hass.services.async_register("weather", "get_forecasts", lambda call: {"weather.home": {"forecast": days}}, supports_response=SupportsResponse.ONLY)
    await bridge.async_start()
    site = sent(mqtt_mock, "infinitix/site")[-1]
    assert (site["lat"], site["lon"], site["tz"]) == (31.78, 35.24, "Asia/Jerusalem")
    assert site["candles"] == int(datetime.fromisoformat("2027-01-01T14:06:00+00:00").timestamp())
    assert site["havdalah"] - site["candles"] == 25 * 3600 + 19 * 60
    assert site["utc_offset"] in (120, 180)
    assert site["weather"] == {"temp": 17.0, "condition": "rainy", "high": 19.0 if days[1]["temperature"] == 66.2 else 19.6, "low": 11.0}
    assert all(c.args[3] is (c.args[0] != "infinitix/time") for c in mqtt_mock.async_publish.call_args_list)  # retained, except the clock
    assert abs(sent(mqtt_mock, "infinitix/time")[-1] - dt_util.utcnow().timestamp()) < 5


async def test_no_weather_and_no_calendar_still_publishes(hass, mqtt_mock):
    b = WallPanelBridge(hass, lambda domain, key: None)
    b.settings = valid({"enabled": True})
    await b.async_start()
    site = sent(mqtt_mock, "infinitix/site")[-1]
    assert site["weather"] is None and site["candles"] == 0 and site["havdalah"] == 0
    b.async_stop()


async def test_weather_that_does_not_change_is_sent_again_every_hour(hass, mqtt_mock, bridge):
    hass.states.async_set("weather.home", "sunny", {"temperature": 20, "temperature_unit": "°C"})
    await bridge.async_start()
    await bridge._tick()
    assert len(sent(mqtt_mock, "infinitix/site")) == 1
    bridge._site_at -= 3600
    await bridge._tick()
    await bridge._tick()
    assert len(sent(mqtt_mock, "infinitix/site")) == 2


async def test_weather_that_appears_later_is_sent_at_once(hass, mqtt_mock, bridge):
    await bridge.async_start()
    hass.states.async_set("weather.home", "sunny", {"temperature": 20, "temperature_unit": "°C"})
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=2))
    await hass.async_block_till_done()
    assert sent(mqtt_mock, "infinitix/site")[-1]["weather"] == {"temp": 20, "condition": "sunny"}


async def test_covers_list_hides_the_panels_own_shutters(hass, mqtt_mock, bridge):
    own = er.async_get(hass).async_get_or_create("cover", "mqtt", "infx_a1b2c3_shutter1").entity_id
    hass.states.async_set(own, "open", {"device_class": "shutter"})
    await bridge.async_start()
    assert sent(mqtt_mock, "infinitix/covers")[-1] == [{"e": "cover.kitchen", "n": "תריס מטבח", "p": 0}, {"e": "cover.salon", "n": "תריס סלון", "p": 40}]
    hass.states.async_set("cover.salon", "closed", {"friendly_name": "תריס סלון", "current_position": 0, "device_class": "shutter"})
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=2))
    await hass.async_block_till_done()
    assert sent(mqtt_mock, "infinitix/covers")[-1][1]["p"] == 0


async def test_commands(hass, mqtt_mock, bridge):
    calls = {a: async_mock_service(hass, "cover", f"{a}_cover") for a in ("open", "close", "stop")}
    locks = async_mock_service(hass, "lock", "unlock")
    await bridge.async_start()
    topic = "infinitix/panel/a1b2c3/cover"
    for action in calls:
        async_fire_mqtt_message(hass, topic, json.dumps({"entity_id": "cover.salon", "action": action}))
    for bad in ("", "[]", "{}", '{"entity_id":"cover.salon","action":"toggle"}', '{"entity_id":"cover.nope","action":"open"}', '{"entity_id":"lock.door","action":"open"}', '{"entity_id":["cover.salon"],"action":"open"}'):
        async_fire_mqtt_message(hass, topic, bad)
    async_fire_mqtt_message(hass, topic, json.dumps({"entity_id": "cover.salon", "action": "open"}), retain=True)
    await hass.async_block_till_done()
    assert {a: len(c) for a, c in calls.items()} == {"open": 1, "close": 1, "stop": 1} and not locks
    assert calls["open"][0].data["entity_id"] == "cover.salon"


async def test_without_mqtt_nothing_happens(hass):
    b = WallPanelBridge(hass, lambda domain, key: None)
    b.settings = valid({"enabled": True})
    await b.async_start()
    assert not b._unsubs


def test_names_are_cut_on_a_letter():
    assert _clip("תריס חדר שינה הורים", 39).encode() == "תריס חדר שינה הורים".encode()[: len(_clip("תריס חדר שינה הורים", 39).encode())]
    assert len(_clip("א" * 40, 39).encode()) == 38


async def test_home_assistant_accepts_what_a_panel_announces(hass, mqtt_mock):
    """The same discovery messages the firmware sends (infx_app.c, announce_all)."""
    base, dev = "infinitix/panel/a1b2c3", {"identifiers": ["infinitix_a1b2c3"], "name": "INFINITIX Panel", "manufacturer": "INFINITIX"}

    def announce(kind, obj, data):
        extra = {} if kind == "device_automation" else {"unique_id": f"infx_a1b2c3_{obj}", "availability_topic": f"{base}/status"}
        async_fire_mqtt_message(hass, f"homeassistant/{kind}/infx_a1b2c3/{obj}/config", json.dumps({**data, "device": dev, **extra}))

    announce("light", "light1", {"name": "ספוטים", "state_topic": f"{base}/light/1/state", "command_topic": f"{base}/light/1/set"})
    announce("cover", "shutter1", {"name": "תריס סלון", "state_topic": f"{base}/shutter/1/state", "command_topic": f"{base}/shutter/1/set", "position_topic": f"{base}/shutter/1/position", "device_class": "shutter"})
    announce("switch", "lock", {"name": "נעילת מסך", "state_topic": f"{base}/lock/state", "command_topic": f"{base}/lock/set"})
    announce("device_automation", "scene1", {"automation_type": "trigger", "type": "button_short_press", "subtype": "scene1", "payload": "scene1", "topic": f"{base}/event"})
    await hass.async_block_till_done()
    async_fire_mqtt_message(hass, f"{base}/status", "online")
    async_fire_mqtt_message(hass, f"{base}/light/1/state", "ON")
    async_fire_mqtt_message(hass, f"{base}/shutter/1/state", "stopped")
    async_fire_mqtt_message(hass, f"{base}/shutter/1/position", "40")
    await hass.async_block_till_done()
    reg = er.async_get(hass)
    light, cover, lock = (reg.async_get_entity_id(d, "mqtt", f"infx_a1b2c3_{o}") for d, o in (("light", "light1"), ("cover", "shutter1"), ("switch", "lock")))
    assert hass.states.get(light).state == "on" and lock
    assert hass.states.get(cover).state == "open" and hass.states.get(cover).attributes["current_position"] == 40
    await hass.services.async_call("light", "turn_off", {"entity_id": light}, blocking=True)
    await hass.services.async_call("cover", "close_cover", {"entity_id": cover}, blocking=True)
    said = {(c.args[0], c.args[1]) for c in mqtt_mock.async_publish.call_args_list}
    assert {(f"{base}/light/1/set", "OFF"), (f"{base}/shutter/1/set", "CLOSE")} <= said
    from homeassistant.components.device_automation import DeviceAutomationType, async_get_device_automations

    device = reg.async_get(light).device_id
    found = await async_get_device_automations(hass, DeviceAutomationType.TRIGGER, [device])
    assert any(t.get("subtype") == "scene1" for t in found[device])
    # a name and an icon changed on the panel reach Home Assistant, on the same entity
    announce("light", "light1", {"name": "פינת קפה", "icon": "mdi:coffee", "state_topic": f"{base}/light/1/state", "command_topic": f"{base}/light/1/set"})
    template = "{% if value == 'scene1' %}{\"event_type\":\"press\"}{% endif %}"
    announce("event", "scene1", {"name": "ערב סרט", "icon": "mdi:movie", "state_topic": f"{base}/event", "event_types": ["press"], "value_template": template})
    await hass.async_block_till_done()
    async_fire_mqtt_message(hass, f"{base}/status", "online")
    await hass.async_block_till_done()
    assert reg.async_get_entity_id("light", "mqtt", "infx_a1b2c3_light1") == light
    assert hass.states.get(light).attributes["friendly_name"].endswith("פינת קפה") and hass.states.get(light).attributes["icon"] == "mdi:coffee"
    scene = reg.async_get_entity_id("event", "mqtt", "infx_a1b2c3_scene1")
    async_fire_mqtt_message(hass, f"{base}/event", "scene2")
    await hass.async_block_till_done()
    assert hass.states.get(scene).state == "unknown"
    async_fire_mqtt_message(hass, f"{base}/event", "scene1")
    await hass.async_block_till_done()
    assert hass.states.get(scene).attributes["event_type"] == "press"
    async_fire_mqtt_message(hass, "homeassistant/light/infx_a1b2c3/light1/config", "")
    await hass.async_block_till_done()
    assert reg.async_get(light) is None


# ---- 0.62.1: gates, covers without a type, the location and the switch


async def command(hass, entity_id, action="open"):
    async_fire_mqtt_message(hass, "infinitix/panel/a1b2c3/cover", json.dumps({"entity_id": entity_id, "action": action}))
    await hass.async_block_till_done()


@pytest.mark.parametrize("kind", ["gate", "garage", "door"])
async def test_gates_and_doors_are_never_listed_or_moved_even_when_chosen(hass, mqtt_mock, bridge, kind):
    calls = [async_mock_service(hass, "cover", f"{a}_cover") for a in ("open", "close", "stop")]
    hass.states.async_set("cover.entrance", "closed", {"friendly_name": "כניסה", "device_class": kind})
    await bridge.async_set(covers=["cover.entrance"])
    await settle(hass)
    assert [c["e"] for c in sent(mqtt_mock, "infinitix/covers")[-1]] == ["cover.kitchen", "cover.salon"]
    for action in ("open", "close", "stop"):
        await command(hass, "cover.entrance", action)
    assert not any(calls)
    assert bridge.status()["blocked"] == ["כניסה"] and bridge.status()["choices"] == []


async def test_a_gate_known_only_to_the_registry_or_inside_a_group_is_blocked(hass, mqtt_mock, bridge):
    opened = async_mock_service(hass, "cover", "open_cover")
    reg = er.async_get(hass)
    gate = reg.async_get_or_create("cover", "demo", "g", original_device_class="gate").entity_id
    hass.states.async_set(gate, "closed")  # the state itself does not say what it is
    hass.states.async_set("cover.all", "closed", {"device_class": "shutter", "entity_id": ["cover.salon", "cover.inner"]})
    hass.states.async_set("cover.inner", "closed", {"entity_id": [gate, "cover.all"]})  # nested, and pointing back
    await bridge.async_set(covers=[gate, "cover.all", "cover.inner"])
    await settle(hass)
    assert [c["e"] for c in bridge.covers()] == ["cover.kitchen", "cover.salon"]
    for eid in (gate, "cover.all", "cover.inner"):
        await command(hass, eid)
    assert not opened


async def test_a_shutter_that_becomes_a_gate_is_blocked_at_once(hass, mqtt_mock, bridge):
    opened = async_mock_service(hass, "cover", "open_cover")
    await bridge.async_start()
    hass.states.async_set("cover.salon", "open", {"device_class": "gate"})
    await command(hass, "cover.salon")
    assert not opened


@pytest.mark.parametrize("attributes", [{}, {"device_class": "something_new"}])
async def test_a_cover_without_a_known_type_appears_only_when_chosen(hass, mqtt_mock, bridge, attributes):
    opened = async_mock_service(hass, "cover", "open_cover")
    hass.states.async_set("cover.mystery", "closed", {"friendly_name": "לא ידוע", **attributes})
    await bridge.async_start()
    assert "cover.mystery" not in [c["e"] for c in sent(mqtt_mock, "infinitix/covers")[-1]]
    assert bridge.status()["choices"] == [{"entity_id": "cover.mystery", "name": "לא ידוע", "chosen": False}]
    await command(hass, "cover.mystery")
    assert not opened
    await bridge.async_set(covers=["cover.mystery"])
    await settle(hass)
    assert "cover.mystery" in [c["e"] for c in sent(mqtt_mock, "infinitix/covers")[-1]]
    await command(hass, "cover.mystery")
    assert len(opened) == 1
    await bridge.async_set(covers=[])
    await settle(hass)
    assert "cover.mystery" not in [c["e"] for c in sent(mqtt_mock, "infinitix/covers")[-1]]
    await command(hass, "cover.mystery")
    assert len(opened) == 1


async def test_location_has_two_digits_and_the_messages_keep_their_shape(hass, mqtt_mock, bridge):
    await bridge.async_start()
    site = sent(mqtt_mock, "infinitix/site")[-1]
    assert (site["lat"], site["lon"]) == (31.78, 35.24)
    assert list(site) == ["v", "lat", "lon", "tz", "utc_offset", "candles", "havdalah", "weather"] and site["v"] == 1
    assert all(list(c) == ["e", "n", "p"] for c in sent(mqtt_mock, "infinitix/covers")[-1])
    assert {t for t, _, _ in raw(mqtt_mock)} == {"infinitix/site", "infinitix/covers", "infinitix/time"}


async def test_turning_off_clears_the_broker_and_stops_everything(hass, mqtt_mock, bridge):
    opened = async_mock_service(hass, "cover", "open_cover")
    await bridge.async_start()
    mqtt_mock.async_publish.reset_mock()
    await bridge.async_set(enabled=False)
    await settle(hass)
    assert raw(mqtt_mock) == [("infinitix/covers", "[]", True), ("infinitix/site", "", True)]
    mqtt_mock.async_publish.reset_mock()
    await command(hass, "cover.salon")
    hass.states.async_set("cover.salon", "closed", {"device_class": "shutter"})
    for minutes in (1, 11, 61):
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=minutes))
        await settle(hass)
    assert not opened and raw(mqtt_mock) == []
    # and on again: everything is sent anew, although nothing changed
    await bridge.async_set(enabled=True)
    await settle(hass)
    assert [t for t, _, _ in raw(mqtt_mock)] == ["infinitix/site", "infinitix/covers", "infinitix/time"]
    await command(hass, "cover.salon")
    assert len(opened) == 1


async def test_a_message_on_its_way_is_not_sent_after_turning_off(hass, mqtt_mock, bridge):
    import asyncio

    gate = asyncio.Event()

    async def slow(_call):
        await gate.wait()
        return {}

    hass.states.async_set("weather.home", "sunny", {"temperature": 20, "temperature_unit": "°C"})
    hass.services.async_register("weather", "get_forecasts", slow, supports_response=SupportsResponse.ONLY)
    tick = hass.async_create_task(bridge._tick())
    await asyncio.sleep(0)
    await bridge.async_set(enabled=False)
    await settle_until(lambda: len(raw(mqtt_mock)) == 2)
    gate.set()
    await tick
    assert raw(mqtt_mock) == [("infinitix/covers", "[]", True), ("infinitix/site", "", True)]


async def settle_until(check):
    import asyncio

    for _ in range(200):
        if check():
            return
        await asyncio.sleep(0.01)
    raise AssertionError("timed out")


async def test_clearing_is_tried_again_when_the_broker_is_away(hass, mqtt_mock, bridge):
    from homeassistant.exceptions import HomeAssistantError

    await bridge.async_start()
    mqtt_mock.async_publish.side_effect = HomeAssistantError("away")
    await bridge.async_set(enabled=False)
    await settle(hass)
    assert bridge.settings["clean"] is False
    mqtt_mock.async_publish.side_effect = None
    mqtt_mock.async_publish.reset_mock()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=61))
    await settle(hass)
    assert raw(mqtt_mock) == [("infinitix/covers", "[]", True), ("infinitix/site", "", True)] and bridge.settings["clean"] is True


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    return entry


async def test_off_by_default_and_what_0620_left_is_removed_once(hass, mqtt_mock):
    hass.states.async_set("cover.salon", "open", {"device_class": "shutter"})
    entry = await _setup(hass)
    assert hass.data[DOMAIN]["wall_panel"].status()["enabled"] is False
    assert raw(mqtt_mock) == [("infinitix/covers", "[]", True), ("infinitix/site", "", True)]
    mqtt_mock.async_publish.reset_mock()
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert raw(mqtt_mock) == []


async def test_the_technician_switch_is_saved_and_survives_a_reload(hass, mqtt_mock, hass_ws_client):
    hass.states.async_set("cover.salon", "open", {"device_class": "shutter"})
    hass.states.async_set("cover.mystery", "open")
    entry = await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "infinitix/wall_panel/set", "enabled": True, "covers": ["cover.mystery", "light.x"]})
    assert (await ws.receive_json())["result"]["enabled"] is True
    await settle(hass)
    mqtt_mock.async_publish.reset_mock()
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert ("infinitix/covers", "[]", True) not in raw(mqtt_mock)
    assert [c["e"] for c in sent(mqtt_mock, "infinitix/covers")[-1]] == ["cover.mystery", "cover.salon"]
    await ws.send_json({"id": 2, "type": "infinitix/wall_panel/get"})
    r = (await ws.receive_json())["result"]
    assert r == {"enabled": True, "mqtt": True, "running": True, "listed": 2, "choices": [{"entity_id": "cover.mystery", "name": "mystery", "chosen": True}], "blocked": []}


async def test_only_the_technician_may_see_or_change_the_switch(hass, mqtt_mock, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    ro = await hass_ws_client(hass, hass_read_only_access_token)
    for i, msg in enumerate(({"type": "infinitix/wall_panel/get"}, {"type": "infinitix/wall_panel/set", "enabled": True}), 1):
        await ro.send_json({"id": i, **msg})
        assert (await ro.receive_json())["error"]["code"] == "unauthorized"
    assert hass.data[DOMAIN]["wall_panel"].on is False


def test_damaged_settings_mean_off():
    for bad in (None, [], {"enabled": "yes", "covers": "cover.a"}, {"covers": [1, "lock.x"]}):
        assert valid(bad) == {"enabled": False, "covers": [], "clean": False}
