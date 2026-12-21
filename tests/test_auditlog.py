"""Audit log (0.22.0): who logged in, who created users, technician actions - and nothing secret."""

import json

from homeassistant.auth.const import GROUP_ID_ADMIN, GROUP_ID_USER
from homeassistant.core import Context
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import auditlog
from custom_components.infinitix.const import DOMAIN


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN]["audit"]


async def _call(ws, i, **msg):
    await ws.send_json({"id": i, **msg})
    return await ws.receive_json()


def _actions(log, cat=None):
    return [(e["cat"], e["action"]) for e in log.entries if cat is None or e["cat"] == cat]


async def test_technician_flow_is_logged_without_secrets(hass, hass_ws_client):
    log = await _setup(hass)
    admin = await hass_ws_client(hass)
    await _call(admin, 1, type="infinitix/get_config")
    await _call(admin, 2, type="infinitix/technician/set", password="correct horse")
    await _call(admin, 3, type="infinitix/technician/lock")
    await _call(admin, 4, type="infinitix/technician/login", password="wrong pass")
    await _call(admin, 5, type="infinitix/technician/login", password="correct horse")
    await _call(admin, 6, type="infinitix/technician/set", password="another one", current_password="correct horse")
    got = _actions(log)
    assert ("access", "panel_open") in got
    for a in ("password_set", "lock", "login_failed", "login", "password_changed"):
        assert ("technician", a) in got
    assert next(e for e in log.entries if e["action"] == "login_failed")["ok"] is False
    blob = json.dumps(log.entries)
    assert "correct horse" not in blob and "another one" not in blob and "wrong pass" not in blob


async def test_admin_commands_are_logged_reads_are_not(hass, hass_ws_client):
    log = await _setup(hass)
    admin = await hass_ws_client(hass)
    await _call(admin, 1, type="infinitix/scenarios/list")  # read: not logged
    await _call(admin, 2, type="infinitix/permissions/set", defaults={"scan": True})
    await _call(admin, 3, type="infinitix/permissions/set", defaults={"scan": True})  # repeated within a minute: one line
    rows = [e for e in log.entries if e["cat"] == "config"]
    assert [e["action"] for e in rows] == ["permissions/set"] and rows[0].get("n") == 2
    assert all(e["action"] != "scenarios/list" for e in log.entries)


async def test_member_attempts_are_denied_and_cannot_read(hass, hass_ws_client, hass_read_only_access_token):
    log = await _setup(hass)
    member = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _call(member, 1, type="infinitix/permissions/set", defaults={"scan": True}))["error"]["code"] == "unauthorized"
    assert (await _call(member, 2, type="infinitix/audit/list"))["error"]["code"] == "unauthorized"
    assert ("denied", "permissions/set") in _actions(log)


async def test_list_filter_paging_and_locked_technician(hass, hass_ws_client):
    log = await _setup(hass)
    admin = await hass_ws_client(hass)
    await _call(admin, 1, type="infinitix/technician/set", password="correct horse")
    for i in range(5):
        log.record("users", "user_created", user_name=f"u{i}")
    r = (await _call(admin, 2, type="infinitix/audit/list", cat="users", limit=3))["result"]
    assert [e["user"] for e in r["entries"]] == ["u4", "u3", "u2"] and r["more"] is True  # newest first
    r2 = (await _call(admin, 3, type="infinitix/audit/list", cat="users", limit=3, before=r["entries"][-1]["id"]))["result"]
    assert [e["user"] for e in r2["entries"]] == ["u1", "u0"] and r2["more"] is False
    await _call(admin, 4, type="infinitix/technician/lock")
    assert (await _call(admin, 5, type="infinitix/audit/list"))["error"]["code"] == "technician_locked"  # a locked technician cannot read it
    assert (await _call(admin, 6, type="infinitix/audit/list", cat="bogus"))["error"]["code"] == "invalid_format"


async def test_user_created_changed_removed(hass):
    log = await _setup(hass)
    await hass.auth.async_create_user("Owner", group_ids=[GROUP_ID_ADMIN])  # the first user is the owner and cannot be removed
    user = await hass.auth.async_create_user("Dana", group_ids=[GROUP_ID_USER])
    await hass.async_block_till_done()
    await hass.auth.async_update_user(user, group_ids=[GROUP_ID_ADMIN])
    await hass.async_block_till_done()
    await hass.auth.async_update_user(user, name="Dana K")
    await hass.async_block_till_done()
    await hass.auth.async_remove_user(user)
    await hass.async_block_till_done()
    users = [(e["action"], e["user"], e["detail"]) for e in log.entries if e["cat"] == "users"]
    assert ("user_created", "Dana", "") in users
    assert ("user_admin_changed", "Dana", "False -> True") in users
    assert ("user_name_changed", "Dana K", "Dana -> Dana K") in users
    assert ("user_removed", "Dana K", "admin") in users


async def test_new_sign_in_and_long_lived_token(hass):
    log = await _setup(hass)
    user = await hass.auth.async_create_user("Dana", group_ids=[GROUP_ID_USER])
    await hass.async_block_till_done()
    await log._poll_tokens()  # nothing new yet
    assert not [e for e in log.entries if e["cat"] in ("access", "security")]
    rt = await hass.auth.async_create_refresh_token(user, "https://ha.local/", client_name="Dana's phone")
    ll = await hass.auth.async_create_refresh_token(user, client_name="my script", token_type="long_lived_access_token", access_token_expiration=__import__("datetime").timedelta(days=365))
    await log._poll_tokens()
    got = [(e["cat"], e["action"], e["user"]) for e in log.entries]
    assert ("access", "login_new_device", "Dana") in got and ("security", "token_created", "Dana") in got
    await log._poll_tokens()  # not reported twice
    assert len([e for e in log.entries if e["action"] in ("login_new_device", "token_created")]) == 2
    hass.auth.async_remove_refresh_token(ll)
    hass.auth.async_remove_refresh_token(rt)
    await log._poll_tokens()
    got = [(e["cat"], e["action"]) for e in log.entries]
    assert ("security", "token_removed") in got and ("access", "session_ended") in got


async def test_alarm_and_lock_actions_by_a_person_never_store_the_code(hass):
    log = await _setup(hass)
    user = await hass.auth.async_create_user("Dana", group_ids=[GROUP_ID_USER])
    await hass.async_block_till_done()
    ctx = Context(user_id=user.id)
    hass.bus.async_fire("call_service", {"domain": "alarm_control_panel", "service": "alarm_disarm", "service_data": {"entity_id": "alarm_control_panel.home", "code": "1234"}}, context=ctx)
    hass.bus.async_fire("call_service", {"domain": "lock", "service": "unlock", "service_data": {"entity_id": ["lock.front"]}}, context=ctx)
    hass.bus.async_fire("call_service", {"domain": "light", "service": "turn_on", "service_data": {"entity_id": "light.x"}}, context=ctx)  # not a security domain
    hass.bus.async_fire("call_service", {"domain": "lock", "service": "lock", "service_data": {"entity_id": "lock.front"}})  # an automation: no person
    await hass.async_block_till_done()
    sec = [(e["action"], e["user"], e["detail"]) for e in log.entries if e["cat"] == "security"]
    assert sec == [("alarm_control_panel.alarm_disarm", "Dana", "alarm_control_panel.home"), ("lock.unlock", "Dana", "lock.front")]
    assert "1234" not in json.dumps(log.entries)


async def test_rotation_and_persistence(hass, hass_storage, monkeypatch):
    monkeypatch.setattr(auditlog, "MAX_ENTRIES", 10)
    log = await _setup(hass)
    for i in range(25):
        log.record("users", "user_created", user_name=f"u{i}")
    assert len(log.entries) == 10 and log.entries[0]["user"] == "u15" and log.entries[-1]["user"] == "u24"
    ids = [e["id"] for e in log.entries]
    assert ids == sorted(ids) and len(set(ids)) == 10  # ids keep growing
    await log._store.async_save(log._data())
    assert hass_storage[auditlog.STORAGE_KEY]["data"]["entries"][-1]["user"] == "u24"
    again = auditlog.AuditLog(hass)
    await again.async_load()
    assert again.entries[-1]["user"] == "u24" and again._seq == log._seq


async def test_entries_cannot_grow_without_bound_or_carry_long_text(hass):
    log = await _setup(hass)
    log.record("config", "x", user_name="n" * 500, detail="d\n" * 500)
    e = log.entries[-1]
    assert len(e["user"]) <= auditlog.DETAIL_MAX and len(e["detail"]) <= auditlog.DETAIL_MAX and "\n" not in e["detail"]
    assert auditlog.target_of({"entity_id": "light.a", "password": "secret", "key": "k"}) == "entity_id=light.a, key=k"


async def test_house_events_are_logged_by_group_with_the_person_when_there_is_one(hass, monkeypatch):
    log = await _setup(hass)
    monkeypatch.setattr(log, "_started", log._started - 1000)  # past the start-up quiet period
    hass.data[DOMAIN]["manager"].data["entities"] = {"light.known": {}, "camera.door": {}}
    hass.states.async_set("alarm_control_panel.home", "disarmed", {"friendly_name": "Home"})
    hass.states.async_set("alarm_control_panel.home", "armed_away", {"friendly_name": "Home"}, context=Context(user_id=log._users and next(iter(log._users)) or None))
    hass.states.async_set("alarm_control_panel.home", "triggered", {"friendly_name": "Home"})
    hass.states.async_set("lock.front", "locked", {"friendly_name": "Front"})
    hass.states.async_set("lock.front", "jammed", {"friendly_name": "Front"})
    hass.states.async_set("binary_sensor.door", "off", {"device_class": "door", "friendly_name": "Entrance"})
    hass.states.async_set("binary_sensor.door", "on", {"device_class": "door", "friendly_name": "Entrance"})
    hass.states.async_set("binary_sensor.door", "off", {"device_class": "door", "friendly_name": "Entrance"})
    hass.states.async_set("binary_sensor.pir", "off", {"device_class": "motion", "friendly_name": "Garden"})
    hass.states.async_set("binary_sensor.pir", "on", {"device_class": "motion", "friendly_name": "Garden"})
    hass.states.async_set("light.known", "on")
    hass.states.async_set("light.known", "unavailable")
    hass.states.async_set("light.known", "on")
    hass.states.async_set("light.stranger", "on")
    hass.states.async_set("light.stranger", "unavailable")  # not a device of the app: not reported
    hass.states.async_set("camera.door", "idle")
    hass.states.async_set("camera.door", "unavailable")
    await hass.async_block_till_done()
    got = _actions(log)
    for a in ("alarm_armed_away", "alarm_triggered"):
        assert ("systems", a) in got
    for a in ("lock_jammed", "door_open", "door_closed", "device_offline", "device_online"):
        assert ("systems", a) in got
    assert ("cameras", "motion") in got and ("cameras", "device_offline") in got
    assert sum(1 for c, a in got if a == "device_offline") == 2 and not any("stranger" in e["detail"] for e in log.entries)


async def test_boot_flapping_is_not_reported(hass):
    log = await _setup(hass)
    hass.data[DOMAIN]["manager"].data["entities"] = {"light.known": {}}
    hass.states.async_set("light.known", "on")
    hass.states.async_set("light.known", "unavailable")
    await hass.async_block_till_done()
    assert not [e for e in log.entries if e["cat"] == "systems"]


async def test_push_log_names_the_phone_and_owner_and_hides_list_text(hass):
    log = await _setup(hass)
    log.record_push("alarm", "Home: alarm triggered!", {"notify.mobile_app_a": "ok", "notify.mobile_app_b": "boom"})
    log.record_push("shopping", "milk, eggs", {"notify.mobile_app_a": "ok"})
    a, b = [e for e in log.entries if e["cat"] == "notifications"]
    assert a["action"] == "push_alarm" and a["ok"] is False and a["detail"].startswith("Home") and a["targets"][1]["result"] == "boom"
    assert b["action"] == "push_shopping" and b["ok"] is True and b["detail"] == "" and "milk" not in json.dumps(b)


async def test_event_budget_does_not_push_out_the_admin_trail(hass, monkeypatch):
    log = await _setup(hass)
    monkeypatch.setattr(auditlog, "MAX_EVENTS", 5)
    log.record("security", "token_created")
    for i in range(12):
        log.record("systems", "door_open", detail=f"d{i}")
    assert sum(1 for e in log.entries if e["cat"] == "systems") == 5
    assert ("security", "token_created") in _actions(log)
