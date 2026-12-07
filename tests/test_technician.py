"""Technician login (0.9.7): a password in front of the management screens and API."""

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import technician
from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.validation import ConfigError, validate_config


def test_hash_and_check():
    rec = technician.hash_password("s3cret-pw")
    assert rec["hash"] != "s3cret-pw" and len(rec["salt"]) == 32
    assert technician.check_password("s3cret-pw", rec) and not technician.check_password("S3cret-pw", rec)
    assert not technician.check_password("x", {}) and not technician.check_password("x", {"salt": "zz", "hash": "00"})
    assert technician.hash_password("s3cret-pw")["hash"] != rec["hash"]  # fresh salt every time


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _call(ws, i, **msg):
    await ws.send_json({"id": i, **msg})
    return await ws.receive_json()


async def test_full_flow(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    r = await _call(admin, 1, type="infinitix/get_config")
    assert r["result"]["is_admin"] is True and r["result"]["tech"]["has_password"] is False

    assert (await _call(admin, 2, type="infinitix/technician/set", password="abc"))["error"]["code"] == "too_short"
    assert (await _call(admin, 3, type="infinitix/technician/set", password="correct horse"))["result"]["has_password"] is True
    r = await _call(admin, 4, type="infinitix/get_config")
    assert r["result"]["is_admin"] is True and "technician" not in r["result"]["config"]  # the setter is unlocked, the hash never leaves

    await _call(admin, 5, type="infinitix/technician/lock")
    r = await _call(admin, 6, type="infinitix/get_config")
    assert r["result"]["is_admin"] is False and r["result"]["tech"] == {"admin": True, "has_password": True, "unlocked": False}
    assert "push" not in r["result"]["config"]  # a locked technician sees what a member sees
    assert (await _call(admin, 7, type="infinitix/purchases/delete", purchase_id="x"))["error"]["code"] == "technician_locked"

    assert (await _call(admin, 8, type="infinitix/technician/login", password="wrong"))["error"]["code"] == "wrong_password"
    assert (await _call(admin, 9, type="infinitix/technician/login", password="correct horse"))["result"]["unlocked"] is True
    assert (await _call(admin, 10, type="infinitix/purchases/delete", purchase_id="x"))["error"]["code"] == "not_found"

    # changing needs the current password even while unlocked
    assert (await _call(admin, 11, type="infinitix/technician/set", password="another one"))["error"]["code"] == "wrong_password"
    assert (await _call(admin, 12, type="infinitix/technician/set", password="another one", current_password="correct horse"))["success"] is True
    await _call(admin, 13, type="infinitix/technician/lock")
    assert (await _call(admin, 14, type="infinitix/technician/login", password="correct horse"))["error"]["code"] == "wrong_password"
    assert (await _call(admin, 15, type="infinitix/technician/login", password="another one"))["success"] is True

    # remove it again
    assert (await _call(admin, 16, type="infinitix/technician/set", current_password="another one"))["result"]["has_password"] is False
    r = await _call(admin, 17, type="infinitix/get_config")
    assert r["result"]["tech"]["has_password"] is False and r["result"]["is_admin"] is True


async def test_lockout_after_five_wrong_passwords(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    await _call(admin, 1, type="infinitix/technician/set", password="correct horse")
    await _call(admin, 2, type="infinitix/technician/lock")
    codes = [(await _call(admin, 10 + i, type="infinitix/technician/login", password="nope"))["error"]["code"] for i in range(5)]
    assert codes == ["wrong_password"] * 4 + ["locked_out"]
    r = await _call(admin, 20, type="infinitix/technician/login", password="correct horse")  # even the right one is refused while locked out
    assert r["error"]["code"] == "locked_out" and int(r["error"]["message"]) > 0


async def test_members_cannot_use_it(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    member = await hass_ws_client(hass, hass_read_only_access_token)
    r = await _call(member, 1, type="infinitix/technician/status")
    assert r["result"] == {"admin": False, "has_password": False, "unlocked": False}
    assert (await _call(member, 2, type="infinitix/technician/login", password="x"))["error"]["code"] == "unauthorized"
    assert (await _call(member, 3, type="infinitix/technician/set", password="abcdef"))["error"]["code"] == "unauthorized"


def test_config_validation_keeps_only_a_well_formed_record():
    rec = technician.hash_password("abcdef")
    assert validate_config({"technician": rec})["technician"]["hash"] == rec["hash"]
    assert validate_config({})["technician"] == {}
    with pytest.raises(ConfigError):
        validate_config({"technician": {"salt": "x", "hash": "y"}})


async def test_lockout_survives_a_restart(hass, hass_ws_client, hass_storage):
    """0.22.0: the wrong-password counter and the 5-minute lockout are saved, so restarting is not a way around them."""
    import time
    from homeassistant.const import EVENT_HOMEASSISTANT_FINAL_WRITE

    await _setup(hass)
    admin = await hass_ws_client(hass)
    await _call(admin, 1, type="infinitix/technician/set", password="correct horse")
    await _call(admin, 2, type="infinitix/technician/lock")
    for i in range(5):
        await _call(admin, 10 + i, type="infinitix/technician/login", password="nope")
    hass.bus.async_fire(EVENT_HOMEASSISTANT_FINAL_WRITE)  # what HA does on shutdown: pending delayed saves are written
    await hass.async_block_till_done()
    saved = hass_storage[technician.LOCK_STORAGE_KEY]["data"]
    assert saved and all(r["until"] > time.time() for r in saved.values())
    technician._state(hass)["fails"].clear()  # what a restart does to memory
    await technician.async_load_lockouts(hass)
    r = await _call(admin, 30, type="infinitix/technician/login", password="correct horse")
    assert r["error"]["code"] == "locked_out"
