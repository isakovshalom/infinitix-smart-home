"""Adding an ONVIF camera on Home Assistant versions with and without a "name" field in the ONVIF form (removed in 2026.12)."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
import voluptuous as vol
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix.cameras import async_add_camera

BASE = {vol.Required("host"): str, vol.Required("port", default=80): int, vol.Optional("username", default=""): str, vol.Optional("password", default=""): str}


@pytest.fixture
def onvif(hass):
    """Home Assistant's ONVIF form; it validates like the real one, so an unknown field is refused."""
    entry = MockConfigEntry(domain="onvif", title="UNIVIEW X - AA:BB", unique_id="AA:BB", data={"host": "10.0.0.5", "name": "UNIVIEW X"})
    entry.add_to_hass(hass)
    reg = er.async_get(hass)
    reg.async_get_or_create("camera", "onvif", "main", config_entry=entry)
    reg.async_get_or_create("camera", "onvif", "sub", config_entry=entry, disabled_by=er.RegistryEntryDisabler.INTEGRATION)
    out = SimpleNamespace(entry=entry, schema=vol.Schema(BASE), sent=None)

    async def configure(_flow_id, data):
        if "auto" in data:
            return {"type": FlowResultType.FORM, "step_id": "configure", "data_schema": out.schema}
        out.sent = out.schema(data)
        return {"type": FlowResultType.CREATE_ENTRY, "result": entry, "title": entry.title}

    flow = hass.config_entries.flow
    with (
        patch.object(flow, "async_init", AsyncMock(return_value={"flow_id": "f"})), patch.object(flow, "async_configure", side_effect=configure),
        patch.object(flow, "async_abort"), patch.object(hass.config_entries, "async_reload", AsyncMock()) as out.reload,
    ):
        yield out


CAM = {"host": "10.0.0.9", "port": 80, "name": "סלון", "username": "admin", "password": "p"}


async def test_without_a_name_field_the_camera_still_gets_the_typed_name(hass, onvif):
    r = await async_add_camera(hass, CAM)
    assert onvif.sent == {"host": "10.0.0.9", "port": 80, "username": "admin", "password": "p"}
    assert onvif.entry.data["name"] == "סלון" and r["title"] == onvif.entry.title == "סלון - AA:BB"
    onvif.reload.assert_awaited_once_with(onvif.entry.entry_id)
    assert r["entity_ids"] == ["camera.onvif_main"]  # not the disabled low resolution stream


async def test_with_a_name_field_it_is_sent_as_before(hass, onvif):
    onvif.schema = vol.Schema({vol.Required("name"): str, **BASE})
    await async_add_camera(hass, CAM)
    assert onvif.sent["name"] == "סלון"
    onvif.reload.assert_not_awaited()


@pytest.mark.parametrize("name", ["", "10.0.0.9"])
async def test_no_typed_name_keeps_the_makers_name(hass, onvif, name):
    await async_add_camera(hass, {**CAM, "name": name})
    assert onvif.entry.data["name"] == "UNIVIEW X"
    onvif.reload.assert_not_awaited()
