"""Smart shopping import (0.10.0): learned aliases and the structured image-scan result."""

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import receipts
from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.validation import ConfigError, validate_aliases, validate_config


def test_alias_validation_normalises_and_dedupes():
    out = validate_aliases([{"alias": "  קולה   זירו ", "name": "קולה זירו"}, {"alias": "קולה זירו", "name": "קוקה קולה זירו"}])
    assert out == [{"alias": "קולה זירו", "name": "קוקה קולה זירו"}]  # same alias twice: the last one wins
    for bad in ([{"alias": "", "name": "x"}], [{"alias": "x", "name": " "}], ["x"], "nope"):
        with pytest.raises(ConfigError):
            validate_aliases(bad)
    assert validate_config({})["shopping_aliases"] == []


def test_clean_lines_never_trusts_the_ai():
    lines = receipts.clean_lines([
        {"name": "  חלב   3% ", "quantity": 2, "unit": "בקבוק", "price": 13.8, "confidence": 0.93},
        {"name": "לחם", "confidence": "high"},                       # not a number -> medium (0.5), never "high"
        {"name": "x", "confidence": 7, "quantity": -3, "price": True},  # clamped / dropped
        {"name": "  "}, {"price": 4}, "junk",
    ])
    assert [l["name"] for l in lines] == ["חלב 3%", "לחם", "x"]
    assert lines[0] == {"name": "חלב 3%", "quantity": 2.0, "unit": "בקבוק", "price": 13.8, "confidence": 0.93}
    assert lines[1]["confidence"] == 0.5 and lines[1]["quantity"] is None
    assert lines[2]["confidence"] == 1.0 and lines[2]["quantity"] is None and lines[2]["price"] is None


async def _ws(hass, hass_ws_client, token=None):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return await hass_ws_client(hass, token) if token else await hass_ws_client(hass)


async def _call(ws, i, **msg):
    await ws.send_json({"id": i, **msg})
    return await ws.receive_json()


async def test_learn_is_open_to_members_forget_is_admin_only(hass, hass_ws_client, hass_read_only_access_token):
    admin = await _ws(hass, hass_ws_client)
    member = await hass_ws_client(hass, hass_read_only_access_token)
    r = await _call(member, 1, type="infinitix/shopping/learn", aliases=[{"alias": "קולה זירו", "name": "קולה זירו"}])
    assert r["success"] and r["result"]["aliases"] == [{"alias": "קולה זירו", "name": "קולה זירו"}]
    assert (await _call(member, 2, type="infinitix/shopping/learn", aliases=[{"alias": "", "name": "x"}]))["error"]["code"] == "invalid_format"
    assert (await _call(member, 3, type="infinitix/shopping/forget"))["error"]["code"] == "unauthorized"
    # an administrator saving the settings must not wipe what the household taught
    cfg = (await _call(admin, 4, type="infinitix/get_config"))["result"]["config"]
    assert cfg["shopping_aliases"] == [{"alias": "קולה זירו", "name": "קולה זירו"}]
    assert (await _call(admin, 5, type="infinitix/save_config", config={**cfg, "shopping_aliases": []}))["success"]
    assert (await _call(admin, 6, type="infinitix/get_config"))["result"]["config"]["shopping_aliases"] == [{"alias": "קולה זירו", "name": "קולה זירו"}]
    assert (await _call(admin, 7, type="infinitix/shopping/forget", alias="קולה זירו"))["result"]["aliases"] == []
