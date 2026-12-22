"""Open INFINITIX first: the system-wide default dashboard (0.57.1)."""

from homeassistant.components.frontend.storage import async_system_store
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix.const import DOMAIN, PANEL_URL_PATH


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _call(ws, i, **msg):
    await ws.send_json({"id": i, **msg})
    return await ws.receive_json()


async def test_turn_on_and_off_only_touches_its_own_value(hass, hass_ws_client):
    await _setup(hass)
    ws = await hass_ws_client(hass)
    r = await _call(ws, 1, type="infinitix/default_panel/get")
    assert r["result"] == {"supported": True, "enabled": False, "current": None}
    store = await async_system_store(hass)
    store.data["core"] = {"other_setting": 7}  # an unrelated system setting must survive
    r = await _call(ws, 2, type="infinitix/default_panel/set", enabled=True)
    assert r["result"]["enabled"] is True and store.data["core"] == {"other_setting": 7, "default_panel": PANEL_URL_PATH}
    r = await _call(ws, 3, type="infinitix/default_panel/set", enabled=False)
    assert r["result"]["enabled"] is False and store.data["core"] == {"other_setting": 7}
    # a different default chosen by someone else is never removed
    store.data["core"] = {"default_panel": "lovelace-other"}
    r = await _call(ws, 4, type="infinitix/default_panel/set", enabled=False)
    assert store.data["core"] == {"default_panel": "lovelace-other"} and r["result"]["current"] == "lovelace-other"


async def test_only_an_administrator_may_change_it(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    ro = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _call(ro, 1, type="infinitix/default_panel/set", enabled=True))["error"]["code"] == "unauthorized"
    assert (await _call(ro, 2, type="infinitix/default_panel/get"))["error"]["code"] == "unauthorized"
