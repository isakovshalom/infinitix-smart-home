"""0.27.3: any user with the scenes permission may ADD scenarios without the technician login; nothing else about scenarios opens up."""

from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix.const import DOMAIN


async def _call(ws, mid, **msg):
    await ws.send_json({"id": mid, **msg})
    return await ws.receive_json()


def _sc(sid, name, eid="light.kitchen"):
    return {"id": sid, "name": name, "trigger": {"type": "manual"}, "actions": [{"entity_id": eid, "op": "on"}], "behavior": "run"}


async def test_user_adds_scenarios_without_technician_but_cannot_edit(hass, hass_ws_client, hass_read_only_access_token, hass_read_only_user):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    admin, user = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    # a read-only Home Assistant user may control nothing: the scenario is left with no action and is dropped
    r = await _call(user, 1, type="infinitix/scenarios/add", scenarios=[_sc("auto_a", "A")])
    assert r["success"] and r["result"] == {"added": 0, "skipped": 1}
    # an alert-only scenario needs no control rights
    alert = {"id": "auto_n", "name": "N", "trigger": {"type": "state", "entity_id": "binary_sensor.smoke", "mode": "equals", "value": "on"}, "behavior": "notify", "message": "x"}
    r = await _call(user, 2, type="infinitix/scenarios/add", scenarios=[alert])
    assert r["success"] and r["result"]["added"] == 1
    assert [s["id"] for s in (await _call(user, 3, type="infinitix/scenarios/ids"))["result"]["scenarios"]] == ["auto_n"]
    r = await _call(user, 4, type="infinitix/scenarios/add", scenarios=[alert])  # same id again: skipped, not duplicated
    assert r["result"] == {"added": 0, "skipped": 1}
    # editing, deleting and reading the full list stay with the technician
    assert (await _call(user, 5, type="infinitix/scenarios/save", scenarios=[]))["error"]["code"] == "unauthorized"
    assert (await _call(user, 6, type="infinitix/scenarios/list"))["error"]["code"] == "unauthorized"
    # an administrator adds without being asked for a technician password
    r = await _call(admin, 1, type="infinitix/scenarios/add", scenarios=[_sc("auto_b", "B")])
    assert r["success"] and r["result"]["added"] == 1
    # a user whose scenes permission is off is refused
    assert (await _call(admin, 2, type="infinitix/permissions/set", defaults={"scenes": False}))["success"]
    assert (await _call(user, 7, type="infinitix/scenarios/add", scenarios=[alert]))["error"]["code"] == "unauthorized"
