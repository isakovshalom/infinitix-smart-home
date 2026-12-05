"""Last paid prices and receipt scanning (0.7.0)."""

import pytest
from homeassistant.core import SupportsResponse
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import receipts
from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.storage import migrate_data
from custom_components.infinitix.validation import ConfigError, validate_prices


def test_normalize_and_clean_items():
    assert receipts.normalize("  חלב   3%  ") == receipts.normalize("חלב 3%")
    assert receipts.normalize("MILK") == "milk"
    raw = [{"name": " Milk ", "price": 6.9}, {"name": "x", "price": -1}, {"name": "", "price": 3}, {"name": "y", "price": "3"},
           {"name": "z", "price": True}, "bad", {"name": "Bread", "price": 12.456}]
    assert receipts.clean_items(raw) == [{"name": "Milk", "price": 6.9}, {"name": "Bread", "price": 12.46}]
    assert receipts.clean_items("nope") == []


def test_set_price_overwrites_clears_and_caps():
    p = {}
    receipts.set_price(p, "Milk", 6.9, "2026-01-01")
    receipts.set_price(p, " milk ", 7.5, "2026-02-01", "Shufersal")
    assert list(p) == ["milk"] and p["milk"]["price"] == 7.5 and p["milk"]["store"] == "Shufersal"
    receipts.set_price(p, "milk", None, "x")
    assert p == {}
    for i in range(receipts.MAX_PRICES + 5):
        receipts.set_price(p, f"item{i}", 1, f"2026-01-01T00:00:{i:05d}")
    assert len(p) == receipts.MAX_PRICES and "item0" not in p


def test_validate_prices_and_migration():
    assert validate_prices(None) == {}
    ok = validate_prices({"milk": {"name": "Milk", "price": 6.9, "at": "t", "store": "S"}})
    assert ok["milk"]["price"] == 6.9
    for bad in ({"milk": {"price": 0}}, {"milk": {"price": "6"}}, {"milk": "x"}, [1]):
        with pytest.raises(ConfigError):
            validate_prices(bad)
    assert migrate_data({}, 6)["prices"] == {}


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def test_prices_any_user_set_admin_many_and_general_save_keeps_them(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    user = await hass_ws_client(hass, hass_read_only_access_token)
    admin = await hass_ws_client(hass)
    await admin.send_json({"id": 90, "type": "infinitix/prices/set", "name": "Milk", "price": 6.9})
    assert (await admin.receive_json())["result"]["prices"]["milk"]["price"] == 6.9
    # 0.11.0: a normal user has no money permission by default: no prices in, none out
    await user.send_json({"id": 1, "type": "infinitix/prices/set", "name": "Milk", "price": 7})
    assert (await user.receive_json())["error"]["code"] == "unauthorized"
    await user.send_json({"id": 2, "type": "infinitix/prices/list"})
    assert (await user.receive_json())["result"] == {"prices": {}, "hidden": True}
    # ... but the default "scan" permission lets them save a scanned receipt, and they are told nothing about the money
    await user.send_json({"id": 3, "type": "infinitix/prices/set_many", "items": [{"name": "x", "price": 1}]})
    assert (await user.receive_json())["result"] == {"prices": {}, "purchase": None, "saved": 1}
    await admin.send_json({"id": 91, "type": "infinitix/prices/set", "name": "Milk", "price": 0})
    assert not (await admin.receive_json())["success"]  # out of range
    await admin.send_json({"id": 92, "type": "infinitix/prices/set_many", "store": "Shufersal", "items": [{"name": "Bread", "price": 12}, {"name": "bad", "price": -3}]})
    prices = (await admin.receive_json())["result"]["prices"]
    assert set(prices) == {"milk", "x", "bread"} and prices["bread"]["store"] == "Shufersal"
    # a general config save with a stale copy must not overwrite prices
    cfg = hass.data[DOMAIN]["manager"].data | {"prices": {}}
    await admin.send_json({"id": 93, "type": "infinitix/save_config", "config": cfg})
    assert (await admin.receive_json())["success"]
    await admin.send_json({"id": 94, "type": "infinitix/prices/list"})
    assert set((await admin.receive_json())["result"]["prices"]) == {"milk", "x", "bread"}


async def test_receipt_scan_with_fake_ai_task(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    await admin.send_json({"id": 1, "type": "infinitix/receipt/scan", "media_content_id": "media-source://media_source/local/r.jpg"})
    assert "AI Task is not set up" in (await admin.receive_json())["error"]["message"]

    seen = {}

    def fake(call):
        seen.update(call.data)
        return {"data": {"store": "Shufersal", "items": [{"name": "חלב 3%", "price": 6.9}, {"name": "junk", "price": "x"}]}}

    hass.services.async_register("ai_task", "generate_data", fake, supports_response=SupportsResponse.ONLY)
    hass.states.async_set("ai_task.gemini", "unknown", {"supported_features": 1, "friendly_name": "Gemini"})
    hass.states.async_set("ai_task.imageonly", "unknown", {"supported_features": 2})
    await admin.send_json({"id": 2, "type": "infinitix/receipt/status"})
    st = (await admin.receive_json())["result"]
    assert [e["entity_id"] for e in st["ai_entities"]] == ["ai_task.gemini"]

    await admin.send_json({"id": 3, "type": "infinitix/receipt/scan", "media_content_id": "/etc/passwd"})
    assert (await admin.receive_json())["error"]["code"] == "scan_failed"
    await admin.send_json({"id": 4, "type": "infinitix/receipt/scan", "media_content_id": "media-source://media_source/local/r.jpg"})
    await admin.receive_json()
    assert seen["entity_id"] == "ai_task.gemini"  # the only AI entity is chosen when none is given
    await admin.send_json({"id": 5, "type": "infinitix/receipt/scan", "media_content_id": "media-source://media_source/local/r.jpg", "entity_id": "ai_task.gemini"})
    res = (await admin.receive_json())["result"]
    assert res == {"store": "Shufersal", "items": [{"name": "חלב 3%", "price": 6.9}]}
    assert seen["attachments"][0]["media_content_id"].endswith("r.jpg") and seen["attachments"][0]["media_content_type"] == "image/jpeg" and seen["entity_id"] == "ai_task.gemini" and "items" in seen["structure"]
    # scanning is admin only
    user = await hass_ws_client(hass, hass_read_only_access_token)
    await user.send_json({"id": 1, "type": "infinitix/receipt/scan", "media_content_id": "media-source://media_source/local/r.jpg"})
    assert (await user.receive_json())["error"]["code"] == "unauthorized"
