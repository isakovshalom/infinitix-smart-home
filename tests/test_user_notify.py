"""Per-user phone notifications (0.9.1): each person's own phones and choices."""

import pytest
from homeassistant.core import Context, SupportsResponse
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.storage import migrate_data
from custom_components.infinitix.validation import ConfigError, validate_user_notify


def test_validate_and_migrate():
    assert validate_user_notify(None) == {}
    out = validate_user_notify({"u1": {"categories": {"alarm": True}}})
    assert out["u1"]["categories"]["alarm"] is True and out["u1"]["categories"]["shopping"] is False
    for bad in ({"u1": {"categories": {"nope": True}}}, {"u1": "x"}, [], {"": {"categories": {}}}):
        with pytest.raises(ConfigError):
            validate_user_notify(bad)
    assert migrate_data({}, 9)["user_notify"] == {}


def _phone(hass, user, device_name, pushes):
    MockConfigEntry(domain="mobile_app", data={"user_id": user.id, "device_name": device_name}, title=device_name).add_to_hass(hass)
    slug = device_name.lower().replace(" ", "_").replace("'", "")
    hass.services.async_register("notify", f"mobile_app_{slug}", lambda c, n=device_name: pushes.append((n, c.data["message"])))


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def test_each_user_sees_and_edits_only_their_own(hass, hass_ws_client, hass_admin_user, hass_read_only_user):
    pushes = []
    _phone(hass, hass_admin_user, "Admin phone", pushes)
    _phone(hass, hass_read_only_user, "Dana phone", pushes)
    await _setup(hass)

    admin = await hass_ws_client(hass)
    await admin.send_json({"id": 1, "type": "infinitix/user_notify/get"})
    r = (await admin.receive_json())["result"]
    assert [p["service"] for p in r["me"]["phones"]] == ["notify.mobile_app_admin_phone"]
    others = {u["user_id"]: u for u in r["users"]}
    assert [p["service"] for p in others[hass_read_only_user.id]["phones"]] == ["notify.mobile_app_dana_phone"]
    assert r["me"]["categories"]["alarm"] is False  # nothing is sent until the owner opts in

    # admin sets Dana's choices; unknown user and unknown category are rejected
    await admin.send_json({"id": 2, "type": "infinitix/user_notify/set", "user_id": hass_read_only_user.id, "categories": {"alarm": True, "shopping": True}})
    assert (await admin.receive_json())["result"]["categories"]["alarm"] is True
    await admin.send_json({"id": 3, "type": "infinitix/user_notify/set", "user_id": "nobody", "categories": {"alarm": True}})
    assert (await admin.receive_json())["success"] is False
    await admin.send_json({"id": 4, "type": "infinitix/user_notify/set", "categories": {"bogus": True}})
    assert (await admin.receive_json())["success"] is False


async def test_member_cannot_touch_others_or_see_them(hass, hass_ws_client, hass_read_only_user, hass_read_only_access_token, hass_admin_user):
    pushes = []
    _phone(hass, hass_admin_user, "Admin phone", pushes)
    await _setup(hass)
    member = await hass_ws_client(hass, hass_read_only_access_token)
    await member.send_json({"id": 1, "type": "infinitix/user_notify/get"})
    r = (await member.receive_json())["result"]
    assert r["users"] == [] and r["me"]["user_id"] == hass_read_only_user.id
    await member.send_json({"id": 2, "type": "infinitix/user_notify/set", "user_id": hass_admin_user.id, "categories": {"alarm": True}})
    assert (await member.receive_json())["error"]["code"] == "unauthorized"
    await member.send_json({"id": 3, "type": "infinitix/user_notify/test", "user_id": hass_admin_user.id})
    assert (await member.receive_json())["error"]["code"] == "unauthorized"
    await member.send_json({"id": 4, "type": "infinitix/user_notify/set", "categories": {"leak": True}})  # own choice is fine
    assert (await member.receive_json())["result"]["categories"]["leak"] is True
    await member.send_json({"id": 5, "type": "infinitix/get_config"})
    assert "user_notify" not in (await member.receive_json())["result"]["config"]


async def test_security_alert_goes_only_to_phones_that_opted_in(hass, hass_admin_user, hass_read_only_user):
    pushes = []
    _phone(hass, hass_admin_user, "Admin phone", pushes)
    _phone(hass, hass_read_only_user, "Dana phone", pushes)
    await _setup(hass)
    data = hass.data[DOMAIN]["manager"].data
    data["user_notify"] = {hass_read_only_user.id: {"categories": {"leak": True}}}
    hass.states.async_set("binary_sensor.kitchen_leak", "off", {"device_class": "moisture", "friendly_name": "Kitchen leak"})
    await hass.async_block_till_done()
    hass.states.async_set("binary_sensor.kitchen_leak", "on", {"device_class": "moisture", "friendly_name": "Kitchen leak"})
    await hass.async_block_till_done()
    assert [n for n, _ in pushes] == ["Dana phone"]


async def test_shopping_change_skips_the_person_who_made_it(hass, hass_admin_user, hass_read_only_user):
    items = [{"summary": "milk", "status": "needs_action"}]
    hass.services.async_register("todo", "get_items", lambda c: {c.data["entity_id"]: {"items": list(items)}}, supports_response=SupportsResponse.ONLY)
    pushes = []
    _phone(hass, hass_admin_user, "Admin phone", pushes)
    _phone(hass, hass_read_only_user, "Dana phone", pushes)
    hass.states.async_set("todo.shopping_list", "1", {"friendly_name": "Shopping list"})
    await _setup(hass)
    await hass.data[DOMAIN]["shopping"]._snapshot_all()
    hass.data[DOMAIN]["manager"].data["user_notify"] = {
        hass_admin_user.id: {"categories": {"shopping": True}},
        hass_read_only_user.id: {"categories": {"shopping": True}},
    }
    items.append({"summary": "eggs", "status": "needs_action"})
    hass.states.async_set("todo.shopping_list", "2", {"friendly_name": "Shopping list"}, context=Context(user_id=hass_read_only_user.id))
    await hass.async_block_till_done()
    assert [n for n, _ in pushes] == ["Admin phone"]  # Dana made the change herself


async def test_test_notification_reaches_only_that_users_phones(hass, hass_ws_client, hass_admin_user, hass_read_only_user):
    pushes = []
    _phone(hass, hass_admin_user, "Admin phone", pushes)
    _phone(hass, hass_read_only_user, "Dana phone", pushes)
    await _setup(hass)
    admin = await hass_ws_client(hass)
    await admin.send_json({"id": 1, "type": "infinitix/user_notify/test"})
    assert (await admin.receive_json())["result"]["results"] == {"notify.mobile_app_admin_phone": "ok"}
    await admin.send_json({"id": 2, "type": "infinitix/user_notify/test", "user_id": hass_read_only_user.id})
    assert (await admin.receive_json())["result"]["results"] == {"notify.mobile_app_dana_phone": "ok"}
    assert [n for n, _ in pushes] == ["Admin phone", "Dana phone"]
