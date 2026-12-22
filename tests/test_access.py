"""Three access levels (0.57.0): regular user, manager, super user (entered with the super code)."""

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import access, technician
from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.validation import ConfigError, validate_access


async def _setup(hass, data=None):
    entry = MockConfigEntry(domain=DOMAIN, data=data or {}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _call(ws, i, **msg):
    await ws.send_json({"id": i, **msg})
    return await ws.receive_json()


async def _second_admin(hass, hass_ws_client, name="Tech"):
    user = await hass.auth.async_create_user(name, group_ids=["system-admin"])
    token = await hass.auth.async_create_refresh_token(user, "https://example.test/")
    return user, await hass_ws_client(hass, hass.auth.async_create_access_token(token))


def test_validate_access():
    rec = technician.hash_password("super-code-1")
    out = validate_access({"super": rec, "roles": {"u1": "user", "u2": "manager", "u3": "root"}})
    assert out["super"]["hash"] == rec["hash"] and out["roles"] == {"u1": "user", "u2": "manager"}
    assert validate_access(None) == {} and validate_access({}) == {}
    with pytest.raises(ConfigError):
        validate_access({"super": {"salt": "zz", "hash": "00"}})


async def test_get_config_reports_levels_and_never_the_hash(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    r = await _call(admin, 1, type="infinitix/get_config")
    assert r["result"]["access"] == {"has_super": False, "super": False, "role": "manager", "may_open_ha": True}
    assert (await _call(admin, 2, type="infinitix/access/set_super", code="abc"))["error"]["code"] == "too_short"
    assert (await _call(admin, 3, type="infinitix/access/set_super", code="super-code-1"))["result"]["has_super"] is True
    r = await _call(admin, 4, type="infinitix/get_config")
    assert "access" not in r["result"]["config"] and "technician" not in r["result"]["config"]
    assert r["result"]["access"]["has_super"] is True and r["result"]["access"]["super"] is True


async def test_super_code_gates_home_assistant_links_and_lockout(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    await _call(admin, 1, type="infinitix/access/set_super", code="super-code-1")
    await _call(admin, 2, type="infinitix/access/super_lock")
    r = await _call(admin, 3, type="infinitix/get_config")
    assert r["result"]["access"] == {"has_super": True, "super": False, "role": "manager", "may_open_ha": False}
    assert (await _call(admin, 4, type="infinitix/access/roles"))["error"]["code"] == "super_required"
    for i in range(4):
        assert (await _call(admin, 10 + i, type="infinitix/access/super_login", code="nope"))["error"]["code"] == "wrong_password"
    assert (await _call(admin, 20, type="infinitix/access/super_login", code="nope"))["error"]["code"] == "locked_out"
    assert (await _call(admin, 21, type="infinitix/access/super_login", code="super-code-1"))["error"]["code"] == "locked_out"  # even the right code waits


async def test_super_login_and_lock(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    assert (await _call(admin, 1, type="infinitix/access/super_login", code="x" * 8))["error"]["code"] == "no_super_code"
    await _call(admin, 2, type="infinitix/access/set_super", code="super-code-1")
    await _call(admin, 3, type="infinitix/access/super_lock")
    assert (await _call(admin, 4, type="infinitix/access/super_login", code="wrong-code"))["error"]["code"] == "wrong_password"
    assert (await _call(admin, 5, type="infinitix/access/super_login", code="super-code-1"))["result"]["super"] is True
    r = await _call(admin, 6, type="infinitix/get_config")
    assert r["result"]["access"]["super"] is True and r["result"]["access"]["may_open_ha"] is True


async def test_only_a_super_user_changes_the_code_or_the_technician_password(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    await _call(admin, 1, type="infinitix/access/set_super", code="super-code-1")
    assert (await _call(admin, 2, type="infinitix/technician/set", password="customer pw"))["success"] is True  # in super mode
    await _call(admin, 3, type="infinitix/access/super_lock")
    await _call(admin, 4, type="infinitix/technician/login", password="customer pw")
    # a manager cannot change, remove or replace either secret
    assert (await _call(admin, 5, type="infinitix/technician/set", password="other pw", current_password="customer pw"))["error"]["code"] == "super_required"
    assert (await _call(admin, 6, type="infinitix/technician/set", current_password="customer pw"))["error"]["code"] == "super_required"
    assert (await _call(admin, 7, type="infinitix/access/set_super", code="another-code"))["error"]["code"] == "super_required"
    assert (await _call(admin, 8, type="infinitix/access/set_super"))["error"]["code"] == "super_required"
    # a super user resets the technician password without knowing it, then locks it again
    await _call(admin, 9, type="infinitix/access/super_login", code="super-code-1")
    assert (await _call(admin, 10, type="infinitix/technician/set", password="reset by super"))["success"] is True
    assert (await _call(admin, 11, type="infinitix/access/set_super", code="another-code"))["result"]["has_super"] is True
    await _call(admin, 12, type="infinitix/access/super_lock")
    assert (await _call(admin, 13, type="infinitix/access/super_login", code="super-code-1"))["error"]["code"] == "wrong_password"
    assert (await _call(admin, 14, type="infinitix/access/super_login", code="another-code"))["success"] is True


async def test_roles_take_the_management_screens_away(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    other, other_ws = await _second_admin(hass, hass_ws_client)
    await _call(admin, 1, type="infinitix/access/set_super", code="super-code-1")
    r = await _call(admin, 2, type="infinitix/access/roles")
    names = {u["name"]: u for u in r["result"]["users"]}
    assert names["Tech"]["role"] == "manager" and any(u["self"] for u in r["result"]["users"])
    assert (await _call(admin, 3, type="infinitix/access/set_role", user_id=other.id, role="user"))["result"]["role"] == "user"
    r = await _call(other_ws, 1, type="infinitix/get_config")
    assert r["result"]["is_admin"] is False and r["result"]["access"]["role"] == "user"  # an administrator set to "user" is treated as a member
    assert (await _call(other_ws, 2, type="infinitix/purchases/delete", purchase_id="x"))["error"]["code"] == "technician_locked"
    assert (await _call(other_ws, 3, type="infinitix/access/roles"))["error"]["code"] == "super_required"
    assert (await _call(admin, 4, type="infinitix/access/set_role", user_id=other.id, role="manager"))["success"] is True
    assert (await _call(other_ws, 4, type="infinitix/purchases/delete", purchase_id="x"))["error"]["code"] == "not_found"
    assert (await _call(admin, 5, type="infinitix/access/set_role", user_id="nobody", role="user"))["error"]["code"] == "not_found"
    await _call(admin, 6, type="infinitix/access/super_lock")
    assert (await _call(admin, 7, type="infinitix/access/set_role", user_id=other.id, role="user"))["error"]["code"] == "super_required"


async def test_a_regular_user_cannot_touch_access(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    ro = await hass_ws_client(hass, hass_read_only_access_token)
    for i, msg in enumerate(({"type": "infinitix/access/super_login", "code": "123456"}, {"type": "infinitix/access/set_super", "code": "123456"},
                             {"type": "infinitix/access/roles"}, {"type": "infinitix/access/set_role", "user_id": "x", "role": "user"})):
        assert (await _call(ro, 1 + i, **msg))["error"]["code"] == "unauthorized"
    r = await _call(ro, 9, type="infinitix/get_config")
    assert r["result"]["access"] == {"has_super": False, "super": False, "role": "user", "may_open_ha": False}


async def test_the_code_chosen_at_installation_is_seeded_once(hass, hass_ws_client):
    rec = technician.hash_password("install-code")
    await _setup(hass, {"super": rec})
    admin = await hass_ws_client(hass)
    r = await _call(admin, 1, type="infinitix/get_config")
    assert r["result"]["access"]["has_super"] is True and r["result"]["access"]["super"] is False
    assert (await _call(admin, 2, type="infinitix/access/super_login", code="install-code"))["success"] is True
    assert access.has_super(hass.data[DOMAIN]["manager"].data)


async def test_config_flow_super_code(hass):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] == "form" and {"super_code", "super_code_repeat"} <= set(result["data_schema"].schema)
    bad = await hass.config_entries.flow.async_configure(result["flow_id"], {"super_code": "abc", "super_code_repeat": "abc"})
    assert bad["errors"] == {"super_code": "super_too_short"}
    bad = await hass.config_entries.flow.async_configure(result["flow_id"], {"super_code": "install-code", "super_code_repeat": "install-cod"})
    assert bad["errors"] == {"super_code_repeat": "super_mismatch"}
    done = await hass.config_entries.flow.async_configure(result["flow_id"], {"super_code": "install-code", "super_code_repeat": "install-code"})
    assert done["type"] == "create_entry"
    stored = done["data"]["super"]
    assert "install-code" not in str(done["data"]) and technician.check_password("install-code", stored)


async def test_config_flow_without_a_code_keeps_the_old_behaviour(hass):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    done = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert done["type"] == "create_entry" and done["data"] == {}
