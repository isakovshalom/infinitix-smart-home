"""Brand-first camera adding (0.8.0)."""

import pytest
from homeassistant import data_entry_flow
from homeassistant.config_entries import ConfigFlow
from pytest_homeassistant_custom_component.common import MockConfigEntry, mock_config_flow, mock_integration, MockModule, mock_platform

from custom_components.infinitix.camera_brands import BRANDS, catalogue, detect_brand, rtsp_urls
from custom_components.infinitix.cameras import CameraError
from custom_components.infinitix.const import DOMAIN


def test_detect_brand():
    assert detect_brand("Hikvision DS-2CD2143", None) == "hikvision"
    assert detect_brand("IPC3614", "UNV IPC") == "uniview"
    assert detect_brand("camera", "Provision-ISR DI-380") == "provision"
    assert detect_brand("RLC-510A", "Reolink") == "reolink"
    assert detect_brand("DH-IPC-HFW", "Dahua") == "dahua"
    assert detect_brand("cam", "unknown") is None
    assert detect_brand(None, None) is None


def test_rtsp_urls_encode_credentials_and_follow_vendor_patterns():
    d = rtsp_urls("dahua", "10.0.0.5", 554, "admin", "p@ss:w/rd", 2)
    assert d["stream"] == "rtsp://admin:p%40ss%3Aw%2Frd@10.0.0.5:554/cam/realmonitor?channel=2&subtype=0"
    assert rtsp_urls("uniview", "10.0.0.6", 554, "u", "p", 3)["stream"] == "rtsp://u:p@10.0.0.6:554/unicast/c3/s0/live"
    nx = rtsp_urls("nx", "10.0.0.7", 7001, "u", "p", 1, "{8964b9cd-61ea}")
    assert nx["stream"] == "rtsp://u:p@10.0.0.7:7001/8964b9cd-61ea?stream=0"
    assert nx["still"].startswith("https://10.0.0.7:7001/ec2/cameraThumbnail?cameraId=8964b9cd-61ea")
    for args in (("nx", "h", 7001, "u", "p", 1, ""), ("nx", "h", 7001, "u", "p", 1, "a/b"), ("provision", "h", 554, "u", "p", 1, ""), ("dahua", "h", 554, "u", "p", 0, "")):
        with pytest.raises(CameraError):
            rtsp_urls(*args)


def test_catalogue_has_all_six_brands_and_no_unsupported_methods(hass):
    cat = {b["id"]: b for b in catalogue(hass)}
    assert set(cat) == {"hikvision", "uniview", "provision", "reolink", "nx", "dahua"}
    assert cat["provision"]["methods"] == ["onvif"]  # no vendor-documented RTSP path was verified
    assert "rtsp" in cat["nx"]["methods"] and "camera_id" in cat["nx"]["fields"]["rtsp"]
    assert all("password" in f for b in cat.values() for f in b["fields"].values())


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def test_ws_admin_only_and_validation(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "infinitix/camera/brands"})
    r = await ws.receive_json()
    assert r["success"] and len(r["result"]["brands"]) == 6
    await ws.send_json({"id": 2, "type": "infinitix/camera/brand_add", "brand": "provision", "method": "rtsp", "host": "10.0.0.9"})
    r = await ws.receive_json()
    assert not r["success"] and r["error"]["code"] == "method_unsupported"
    await ws.send_json({"id": 3, "type": "infinitix/camera/brand_add", "brand": "nx", "method": "rtsp", "host": "bad host", "camera_id": "x"})
    r = await ws.receive_json()
    assert not r["success"] and r["error"]["code"] == "invalid_host"
    user = await hass_ws_client(hass, hass_read_only_access_token)
    for i, m in enumerate(({"type": "infinitix/camera/brands"}, {"type": "infinitix/camera/brand_add", "brand": "dahua", "method": "onvif", "host": "10.0.0.1"},
                           {"type": "infinitix/push/test"}, {"type": "infinitix/push/log"}), start=10):
        await user.send_json({"id": i, **m})
        r = await user.receive_json()
        assert not r["success"] and r["error"]["code"] == "unauthorized"
