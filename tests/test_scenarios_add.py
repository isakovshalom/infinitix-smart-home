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
    # 0.28.1: the full scenarios page works for every signed-in user, limited to their own scenarios
    admin_sc = _sc("adm1", "Admin one")
    assert (await _call(admin, 1, type="infinitix/scenarios/save", scenarios=[admin_sc, alert]))["success"]  # the technician sends the whole list: the user's one keeps its owner
    listing = (await _call(user, 5, type="infinitix/scenarios/list"))["result"]
    assert listing["full"] is False and {s["id"]: s["editable"] for s in listing["scenarios"]} == {"auto_n": True, "adm1": False}
    # the user "saves" a list that renames the technician's scenario and drops it: neither takes effect, their own one stays
    tampered = [{**admin_sc, "name": "Hacked"}, alert]
    res = (await _call(user, 6, type="infinitix/scenarios/save", scenarios=tampered))["result"]
    assert [(s["id"], s["name"]) for s in res["scenarios"]] == [("adm1", "Admin one"), ("auto_n", "N")]
    # they may delete their own scenario, but never the technician's
    res = (await _call(user, 7, type="infinitix/scenarios/save", scenarios=[]))["result"]
    assert [s["id"] for s in res["scenarios"]] == ["adm1"]
    # running: only your own
    assert (await _call(user, 8, type="infinitix/scenarios/run", scenario_id="adm1"))["error"]["code"] == "unauthorized"
    # an administrator adds without being asked for a technician password
    r = await _call(admin, 2, type="infinitix/scenarios/add", scenarios=[_sc("auto_b", "B")])
    assert r["success"] and r["result"]["added"] == 1
