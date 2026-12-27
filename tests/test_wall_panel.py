"""Bridge to the INFINITIX wall panels (wall_panel.py), against Home Assistant's own MQTT integration."""

import json
from datetime import datetime, timedelta

import pytest
from homeassistant.core import SupportsResponse
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_mqtt_message, async_fire_time_changed, async_mock_service

from custom_components.infinitix.wall_panel import WallPanelBridge, _clip


def sent(mqtt_mock, topic):
    return [json.loads(c.args[1]) for c in mqtt_mock.async_publish.call_args_list if c.args[0] == topic]


@pytest.fixture
async def bridge(hass, mqtt_mock):
    await hass.config.async_set_time_zone("Asia/Jerusalem")
    hass.config.latitude, hass.config.longitude = 31.77812, 35.23541
    reg = er.async_get(hass)
    ids = {k: reg.async_get_or_create("sensor", "jewish_calendar", f"x-{k}").entity_id for k in ("upcoming_candle_lighting", "upcoming_havdalah")}
    hass.states.async_set(ids["upcoming_candle_lighting"], "2027-01-01T14:06:00+00:00")
    hass.states.async_set(ids["upcoming_havdalah"], "2027-01-02T15:25:00+00:00")
    hass.states.async_set("cover.salon", "open", {"friendly_name": "תריס סלון", "current_position": 40})
    hass.states.async_set("cover.kitchen", "closed", {"friendly_name": "תריס מטבח"})
    b = WallPanelBridge(hass, lambda domain, key: ids.get(key))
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
    assert (site["lat"], site["lon"], site["tz"]) == (31.778, 35.235, "Asia/Jerusalem")
    assert site["candles"] == int(datetime.fromisoformat("2027-01-01T14:06:00+00:00").timestamp())
    assert site["havdalah"] - site["candles"] == 25 * 3600 + 19 * 60
    assert site["utc_offset"] in (120, 180)
    assert site["weather"] == {"temp": 17.0, "condition": "rainy", "high": 19.0 if days[1]["temperature"] == 66.2 else 19.6, "low": 11.0}
    assert all(c.args[3] is (c.args[0] != "infinitix/time") for c in mqtt_mock.async_publish.call_args_list)  # retained, except the clock
    assert abs(sent(mqtt_mock, "infinitix/time")[-1] - dt_util.utcnow().timestamp()) < 5


async def test_no_weather_and_no_calendar_still_publishes(hass, mqtt_mock):
    b = WallPanelBridge(hass, lambda domain, key: None)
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
    hass.states.async_set(own, "open")
    await bridge.async_start()
    assert sent(mqtt_mock, "infinitix/covers")[-1] == [{"e": "cover.kitchen", "n": "תריס מטבח", "p": 0}, {"e": "cover.salon", "n": "תריס סלון", "p": 40}]
    hass.states.async_set("cover.salon", "closed", {"friendly_name": "תריס סלון", "current_position": 0})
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
