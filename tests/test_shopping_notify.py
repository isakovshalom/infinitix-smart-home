"""Shopping-list change notifications (0.6.0)."""

import pytest
from homeassistant.core import Context, SupportsResponse
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.shopping_notify import diff_items, push_message
from custom_components.infinitix.storage import migrate_data
from custom_components.infinitix.validation import ConfigError, validate_shopping


def test_diff_and_message():
    assert diff_items(None, {"a"}) == ([], [])  # unknown before-state: name nothing
    assert diff_items({"milk"}, {"milk", "eggs"}) == (["eggs"], [])
    assert diff_items({"milk", "eggs"}, {"milk"}) == ([], ["eggs"])
    assert push_message("en", "Dana", ["eggs"], []) == "Dana updated the shopping list – added: eggs"
    assert push_message("he", None, [], []).startswith("מישהו")


def test_validate_and_migrate():
    assert validate_shopping(None) == {"push_services": [], "budget": None}
    assert validate_shopping({"push_services": ["notify.mobile_app_a", "notify.mobile_app_a"]}) == {"push_services": ["notify.mobile_app_a"], "budget": None}
    for bad in ({"push_services": ["light.x"]}, {"push_services": "notify.a"}, {"push_services": ["notify.A b"]}, "x"):
        with pytest.raises(ConfigError):
            validate_shopping(bad)
    assert migrate_data({}, 5)["shopping"] == {"push_services": []}


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def test_change_by_user_reaches_subscribers_and_push(hass, hass_ws_client, hass_read_only_user):
    items = [{"summary": "milk", "status": "needs_action"}]
    hass.services.async_register(
        "todo", "get_items", lambda c: {c.data["entity_id"]: {"items": list(items)}}, supports_response=SupportsResponse.ONLY
    )
    pushes = []
    hass.services.async_register("notify", "mobile_app_dana", lambda c: pushes.append(c.data["message"]))
    hass.states.async_set("todo.shopping_list", "1", {"friendly_name": "Shopping list"})
    await _setup(hass)
    await hass.data[DOMAIN]["shopping"]._snapshot_all()  # what start() does once HA is running
    hass.data[DOMAIN]["manager"].data["shopping"] = {"push_services": ["notify.mobile_app_dana", "notify.gone"]}

    admin = await hass_ws_client(hass)
    await admin.send_json({"id": 1, "type": "infinitix/shopping/notify_services"})
    assert "notify.mobile_app_dana" in (await admin.receive_json())["result"]["services"]
    await admin.send_json({"id": 2, "type": "infinitix/shopping/subscribe"})
    assert (await admin.receive_json())["success"]

    items.append({"summary": "eggs", "status": "needs_action"})
    hass.states.async_set("todo.shopping_list", "2", {"friendly_name": "Shopping list"}, context=Context(user_id=hass_read_only_user.id))
    await hass.async_block_till_done()
    ev = (await admin.receive_json())["event"]
    assert ev["added"] == ["eggs"] and ev["removed"] == [] and ev["user_id"] == hass_read_only_user.id
    assert ev["user_name"] == hass_read_only_user.name
    assert len(pushes) == 1 and "eggs" in pushes[0]  # the unknown service is skipped, not an error

    # an edit that keeps the count is ignored; an automation (no user) is reported without a name
    hass.states.async_set("todo.shopping_list", "2", {"friendly_name": "Shopping list", "x": 1})
    items.pop(0)
    hass.states.async_set("todo.shopping_list", "1", {"friendly_name": "Shopping list"})
    await hass.async_block_till_done()
    ev = (await admin.receive_json())["event"]
    assert ev["user_name"] is None and ev["removed"] == ["milk"]


async def test_other_todo_lists_are_ignored(hass, hass_ws_client):
    hass.services.async_register("todo", "get_items", lambda c: {c.data["entity_id"]: {"items": []}}, supports_response=SupportsResponse.ONLY)
    hass.states.async_set("todo.chores", "1")
    await _setup(hass)
    admin = await hass_ws_client(hass)
    await admin.send_json({"id": 1, "type": "infinitix/shopping/subscribe"})
    await admin.receive_json()
    hass.states.async_set("todo.chores", "2")
    await hass.async_block_till_done()
    assert not hass.data[DOMAIN]["shopping"].is_shopping("todo.chores")
