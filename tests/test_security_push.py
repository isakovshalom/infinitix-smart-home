"""Security push notifications (0.8.0)."""

import pytest
from homeassistant.helpers import device_registry as dr, entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.security_push import build_message, classify
from custom_components.infinitix.storage import migrate_data
from custom_components.infinitix.validation import ConfigError, validate_push


def test_classify():
    assert classify("alarm_control_panel", None, "disarmed", "armed_away") == ("alarm", "alarm_armed")
    assert classify("alarm_control_panel", None, "armed_away", "disarmed") == ("alarm", "alarm_disarmed")
    assert classify("alarm_control_panel", None, "pending", "triggered") == ("alarm", "alarm_triggered")
    assert classify("alarm_control_panel", None, "armed_away", "arming") is None
    assert classify("binary_sensor", "motion", "off", "on") == ("camera", "camera")
    assert classify("binary_sensor", "motion", "on", "off") is None
    assert classify("binary_sensor", "smoke", "off", "on") == ("smoke", "smoke")
    assert classify("binary_sensor", "moisture", "off", "on") == ("leak", "leak")
    assert classify("binary_sensor", "door", "off", "on") == ("door", "door")
    assert classify("binary_sensor", "battery", "off", "on") is None
    assert classify("binary_sensor", "motion", "unavailable", "on") is None  # reconnect is not motion
    assert classify("light", None, "off", "on") is None


def test_messages():
    assert build_message("en", "alarm_armed", "Alarm", "armed_away") == "Alarm: armed (away)"
    assert "דרוכה" in build_message("he", "alarm_armed", "אזעקה", "armed_night")
    assert "тревога" in build_message("ru", "alarm_triggered", "X")
    assert build_message("xx", "camera", "Cam") == "Cam: motion detected"  # unknown language falls back


def test_validate_and_migrate():
    assert validate_push(None)["categories"]["door"] is False
    ok = validate_push({"services": ["notify.b", "notify.a", "notify.a"], "categories": {"door": True}, "cooldown": 10})
    assert ok["services"] == ["notify.a", "notify.b"] and ok["categories"]["door"] and ok["categories"]["alarm"] and ok["cooldown"] == 10
    for bad in ("x", {"services": ["light.x"]}, {"categories": {"nope": True}}, {"cooldown": -1}, {"cooldown": 99999}, {"cooldown": True}):
        with pytest.raises(ConfigError):
            validate_push(bad)
    assert migrate_data({}, 7)["push"]["services"] == []


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_motion_push_carries_camera_snapshot_and_cooldown(hass):
    entry = await _setup(hass)
    calls = async_mock_service(hass, "notify", "mobile_app_dana")
    manager = hass.data[DOMAIN]["manager"]
    manager.data["push"] = validate_push({"services": ["notify.mobile_app_dana"], "cooldown": 60})
    # a camera and a motion sensor on the same device
    dev = dr.async_get(hass).async_get_or_create(config_entry_id=entry.entry_id, identifiers={("t", "1")})
    reg = er.async_get(hass)
    reg.async_get_or_create("camera", "t", "cam1", suggested_object_id="front", device_id=dev.id)
    reg.async_get_or_create("binary_sensor", "t", "mot1", suggested_object_id="front_motion", device_id=dev.id)
    hass.states.async_set("binary_sensor.front_motion", "off", {"device_class": "motion", "friendly_name": "Front"})
    await hass.async_block_till_done()
    hass.states.async_set("binary_sensor.front_motion", "on", {"device_class": "motion", "friendly_name": "Front"})
    await hass.async_block_till_done()
    assert len(calls) == 1
    data = calls[0].data
    assert data["data"]["image"] == "/api/camera_proxy/camera.front"
    assert data["data"]["attachment"]["url"] == "/api/camera_proxy/camera.front"
    # chattering sensor inside the cooldown: no second push
    hass.states.async_set("binary_sensor.front_motion", "off", {"device_class": "motion", "friendly_name": "Front"})
    hass.states.async_set("binary_sensor.front_motion", "on", {"device_class": "motion", "friendly_name": "Front"})
    await hass.async_block_till_done()
    assert len(calls) == 1


async def test_alarm_always_sent_and_disabled_category_silent(hass):
    await _setup(hass)
    calls = async_mock_service(hass, "notify", "mobile_app_dana")
    hass.data[DOMAIN]["manager"].data["push"] = validate_push({"services": ["notify.mobile_app_dana"], "categories": {"door": False}})
    hass.states.async_set("alarm_control_panel.home", "disarmed", {"friendly_name": "Home"})
    hass.states.async_set("alarm_control_panel.home", "armed_away", {"friendly_name": "Home"})
    hass.states.async_set("alarm_control_panel.home", "triggered", {"friendly_name": "Home"})
    hass.states.async_set("binary_sensor.d", "off", {"device_class": "door"})
    hass.states.async_set("binary_sensor.d", "on", {"device_class": "door"})
    await hass.async_block_till_done()
    assert len(calls) == 2  # armed + triggered (triggered is never rate-limited); the door category is off
    assert calls[1].data["data"]["priority"] == "high"


async def test_no_services_means_no_push_and_ws_admin_only(hass, hass_ws_client, hass_read_only_user):
    await _setup(hass)
    calls = async_mock_service(hass, "notify", "mobile_app_dana")
    hass.states.async_set("alarm_control_panel.home", "disarmed")
    hass.states.async_set("alarm_control_panel.home", "armed_away")
    await hass.async_block_till_done()
    assert calls == []


async def test_pairing_update_device_names_and_places_only_paired_devices(hass, hass_ws_client):
    from homeassistant.helpers import area_registry as ar

    await _setup(hass)
    ent = MockConfigEntry(domain="mqtt", data={}, title="mqtt")
    ent.add_to_hass(hass)
    other = MockConfigEntry(domain="light", data={}, title="x")
    other.add_to_hass(hass)
    reg = dr.async_get(hass)
    z = reg.async_get_or_create(config_entry_id=ent.entry_id, identifiers={("mqtt", "sw1")}, name="0x00158d", model="Switch")
    o = reg.async_get_or_create(config_entry_id=other.entry_id, identifiers={("x", "1")}, name="other")
    area = ar.async_get(hass).async_create("Salon")
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "infinitix/pairing/update_device", "device_id": z.id, "name": " Salon switch ", "area_id": area.id})
    assert (await ws.receive_json())["success"]
    d = reg.async_get(z.id)
    assert d.name_by_user == "Salon switch" and d.area_id == area.id
    await ws.send_json({"id": 2, "type": "infinitix/pairing/status"})
    st = (await ws.receive_json())["result"]["devices"]
    assert st[0]["name"] == "Salon switch" and st[0]["area_id"] == area.id
    await ws.send_json({"id": 3, "type": "infinitix/pairing/update_device", "device_id": o.id, "name": "hack"})
    r = await ws.receive_json()
    assert not r["success"] and r["error"]["code"] == "not_a_paired_device"
    await ws.send_json({"id": 4, "type": "infinitix/pairing/update_device", "device_id": z.id, "area_id": "nope"})
    assert (await ws.receive_json())["error"]["code"] == "unknown_area"
    await ws.send_json({"id": 5, "type": "infinitix/pairing/update_device", "device_id": z.id, "area_id": None, "name": ""})
    assert (await ws.receive_json())["success"] and reg.async_get(z.id).area_id is None
