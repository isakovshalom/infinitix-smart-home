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


# ---- rules: schedule / condition / pause (0.9.5) ----

from datetime import datetime  # noqa: E402

from custom_components.infinitix import user_notify as un  # noqa: E402


def test_rule_validation():
    ok = validate_user_notify({"u": {"categories": {"camera": True}, "rules": {"camera": {"mode": "schedule", "from": "23:00", "to": "06:30", "days": [5, 0, 0], "cooldown": 15}}}})
    assert ok["u"]["rules"]["camera"]["days"] == [0, 5]
    for bad in ({"mode": "x"}, {"from": "25:00"}, {"days": []}, {"days": [7]}, {"cooldown": 7}, "str"):
        with pytest.raises(ConfigError):
            validate_user_notify({"u": {"categories": {}, "rules": {"camera": bad}}})


async def test_rule_allows_schedule_and_conditions(hass):
    sun = datetime(2026, 12, 6, 23, 30)  # a Sunday evening
    night = {**un.DEFAULT_RULE, "mode": "schedule", "from": "22:00", "to": "07:00", "days": [0]}  # only the night that starts on Sunday
    assert un.rule_allows(hass, night, sun)
    assert un.rule_allows(hass, night, datetime(2026, 12, 7, 6, 0))  # Monday 06:00 is still Sunday's night
    assert not un.rule_allows(hass, night, datetime(2026, 12, 7, 23, 30))  # Monday night is not ticked
    assert not un.rule_allows(hass, night, datetime(2026, 12, 6, 12, 0))
    day = {**un.DEFAULT_RULE, "mode": "schedule", "from": "08:00", "to": "17:00"}
    assert un.rule_allows(hass, day, datetime(2026, 12, 9, 8, 0)) and not un.rule_allows(hass, day, datetime(2026, 12, 9, 17, 0))
    armed = {**un.DEFAULT_RULE, "mode": "armed"}
    assert not un.rule_allows(hass, armed, sun)  # no panel at all -> not armed
    hass.states.async_set("alarm_control_panel.home", "armed_away")
    assert un.rule_allows(hass, armed, sun)
    away = {**un.DEFAULT_RULE, "mode": "away"}
    assert not un.rule_allows(hass, away, sun)  # no person entities -> unknown, not "away"
    hass.states.async_set("person.a", "home")
    hass.states.async_set("person.b", "not_home")
    assert not un.rule_allows(hass, away, sun)
    hass.states.async_set("person.a", "not_home")
    assert un.rule_allows(hass, away, sun)


async def test_recipients_apply_rules_cooldown_and_urgent(hass, hass_admin_user):
    pushes = []
    _phone(hass, hass_admin_user, "Admin phone", pushes)
    data = {"user_notify": {hass_admin_user.id: {"categories": {"camera": True, "leak": True}, "rules": {
        "camera": {"mode": "armed", "cooldown": 15}, "leak": {"mode": "armed", "cooldown": 15}}}}}
    assert un.recipients(hass, data, "camera") == []  # condition not met
    hass.states.async_set("alarm_control_panel.home", "armed_home")
    assert un.recipients(hass, data, "camera") == ["notify.mobile_app_admin_phone"]
    assert un.recipients(hass, data, "camera") == []  # paused for 15 minutes after the first one
    hass.states.async_set("alarm_control_panel.home", "disarmed")
    assert un.recipients(hass, data, "leak", urgent=True) == ["notify.mobile_app_admin_phone"]  # urgent ignores rules


async def test_set_rules_via_websocket(hass, hass_ws_client, hass_admin_user):
    await _setup(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "infinitix/user_notify/set", "categories": {"camera": True}, "rules": {"camera": {"mode": "schedule", "from": "23:00", "to": "06:00", "cooldown": 30}}})
    r = (await ws.receive_json())["result"]
    assert r["rules"]["camera"]["mode"] == "schedule" and r["rules"]["camera"]["cooldown"] == 30 and r["rules"]["alarm"]["mode"] == "always"
    await ws.send_json({"id": 2, "type": "infinitix/user_notify/set", "rules": {"camera": {"from": "99:99"}}})
    assert (await ws.receive_json())["success"] is False
    await ws.send_json({"id": 3, "type": "infinitix/user_notify/get"})
    assert (await ws.receive_json())["result"]["me"]["rules"]["camera"]["to"] == "06:00"


# ---- receipt history (0.9.6) ----

from custom_components.infinitix import receipts  # noqa: E402
from custom_components.infinitix.validation import validate_prices, validate_purchases  # noqa: E402


def test_price_history_and_purchases_helpers():
    prices: dict = {}
    receipts.set_price(prices, "חלב", 6.5, "2026-12-01T10:00:00+00:00", "שופרסל")
    receipts.set_price(prices, "חלב", 6.9, "2026-12-01T18:00:00+00:00", "שופרסל")  # same day replaces
    receipts.set_price(prices, "חלב", 7.2, "2026-12-05T10:00:00+00:00", "רמי לוי")
    assert [h["price"] for h in prices["חלב"]["history"]] == [6.9, 7.2] and prices["חלב"]["price"] == 7.2
    assert validate_prices(prices)["חלב"]["history"][1]["store"] == "רמי לוי"
    purchases: list = []
    for i in range(receipts.MAX_PURCHASES + 3):
        e = receipts.add_purchase(purchases, [{"name": "a", "price": 1.5}, {"name": "b", "price": 2.0}], "s", f"2026-12-05T10:{i % 60:02d}:00+00:00")
    assert e["total"] == 3.5 and len(purchases) == receipts.MAX_PURCHASES
    assert validate_purchases(purchases[:2])[0]["items"][0]["name"] == "a"
    with pytest.raises(ConfigError):
        validate_purchases({"x": 1})


async def test_scan_save_creates_visible_history(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    await admin.send_json({"id": 1, "type": "infinitix/prices/set_many", "store": "שופרסל", "items": [{"name": "חלב", "price": 6.9}, {"name": "לחם", "price": 9}, {"name": "", "price": 5}]})
    r = (await admin.receive_json())["result"]
    assert r["purchase"]["total"] == 15.9 and len(r["purchase"]["items"]) == 2
    member = await hass_ws_client(hass, hass_read_only_access_token)
    await member.send_json({"id": 1, "type": "infinitix/purchases/list"})
    hidden = (await member.receive_json())["result"]
    assert hidden == {"purchases": [], "hidden": True}  # 0.11.0: a normal user has no money permission by default
    await admin.send_json({"id": 9, "type": "infinitix/purchases/list"})
    got = (await admin.receive_json())["result"]["purchases"]
    assert got[0]["store"] == "שופרסל" and got[0]["items"][0]["name"] == "חלב"
    await member.send_json({"id": 2, "type": "infinitix/purchases/delete", "purchase_id": got[0]["id"]})
    assert (await member.receive_json())["error"]["code"] == "unauthorized"
    await member.send_json({"id": 3, "type": "infinitix/get_config"})
    assert "purchases" not in (await member.receive_json())["result"]["config"]
    await admin.send_json({"id": 10, "type": "infinitix/purchases/delete", "purchase_id": got[0]["id"]})
    assert (await admin.receive_json())["success"] is True
    await admin.send_json({"id": 11, "type": "infinitix/purchases/delete", "purchase_id": "nope"})
    assert (await admin.receive_json())["error"]["code"] == "not_found"
    await admin.send_json({"id": 12, "type": "infinitix/purchases/list"})
    assert (await admin.receive_json())["result"]["purchases"] == []
