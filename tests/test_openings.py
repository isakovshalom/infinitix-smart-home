"""A scenario may not open a gate, a garage or a door: refused when it is saved, and again when it runs."""

import pytest
from homeassistant.core import Context
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.openings import classify


@pytest.mark.parametrize(("domain", "kind", "name", "want"), [
    ("cover", "shutter", "תריס סלון", ""), ("cover", "", "תריס סלון", ""), ("cover", "", "Living room blind", ""),
    ("cover", "gate", "x", "gate"), ("cover", "garage", "x", "gate"), ("cover", "door", "x", "gate"), ("cover", "", "שער חניה", "gate"),
    ("cover", "shutter", "שער ראשי", "gate"), ("cover", "", "Ворота", "gate"), ("cover", "", "תריס דלת מרפסת", ""), ("cover", "", "ממסר 3", "unsure"),
    ("switch", "", "שער חשמלי", "gate"), ("switch", "", "דלת כניסה", "gate"), ("switch", "", "תאורת שער", ""), ("switch", "", "אור שער", ""), ("switch", "", "דוד", ""),
    ("switch", "", "מאוורר", ""), ("switch", "", "Front gate", "gate"), ("switch", "", "Navigate", ""), ("script", "", "פתיחת שער", "gate"), ("script", "", "סגירת שער", ""),
    ("scene", "", "ערב", ""),
])
def test_what_opens_the_house(domain, kind, name, want):
    assert classify(domain, kind, [name]) == want


def _sc(sid, *actions, **over):
    return {"id": sid, "name": sid, "enabled": True, "trigger": {"type": "manual"}, "days": [], "shabbat": "any", "actions": [{"entity_id": e, "op": o} for e, o in actions], **over}


async def _call(ws, i, kind, **kw):
    await ws.send_json({"id": i, "type": f"infinitix/{kind}", **kw})
    return await ws.receive_json()


@pytest.fixture
async def home(hass):
    for eid, attrs in {
        "cover.parking": {"friendly_name": "שער חניה"}, "cover.salon": {"friendly_name": "תריס סלון"}, "cover.relay3": {"friendly_name": "ממסר 3"}, "switch.main_gate": {}, "light.a": {},
        "cover.all": {"friendly_name": "כל התריסים", "entity_id": ["cover.salon", "cover.parking"]}, "scene.evening": {"friendly_name": "ערב", "entity_id": ["light.a", "switch.main_gate"]},
    }.items():
        hass.states.async_set(eid, "off", attrs)
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass


async def test_a_gate_cannot_be_saved_but_can_be_closed(home, hass_ws_client):
    ws = await hass_ws_client(home)
    for i, action in enumerate([("cover.parking", "open"), ("cover.relay3", "open"), ("switch.main_gate", "on"), ("cover.all", "open"), ("scene.evening", "activate")], 1):
        r = await _call(ws, 2 * i, "scenarios/save", scenarios=[_sc("a", action)])
        assert r["error"]["code"] == "opening_blocked", action
        r = await _call(ws, 2 * i + 1, "scenarios/add", scenarios=[_sc("b", action)])
        assert r["error"]["code"] == "opening_blocked", action
    r = await _call(ws, 50, "scenarios/save", scenarios=[_sc("a", ("cover.parking", "close"), ("cover.parking", "stop"), ("switch.main_gate", "off"), ("cover.salon", "open"))])
    assert r["success"], r
    assert r["result"]["openings"] == {"cover.parking": "gate", "cover.relay3": "unsure", "switch.main_gate": "gate", "cover.all": "gate", "scene.evening": "gate"}


async def test_an_old_scenario_no_longer_opens_the_gate(home, hass_ws_client):
    opened, lit = async_mock_service(home, "cover", "open_cover"), async_mock_service(home, "light", "turn_on")
    manager, ws = home.data[DOMAIN]["manager"], await hass_ws_client(home)
    manager.data["scenarios"] = (await _call(ws, 1, "scenarios/save", scenarios=[_sc("old", ("light.a", "on"))]))["result"]["scenarios"]
    manager.data["scenarios"][0]["actions"].append({"entity_id": "cover.parking", "op": "open"})  # saved by an earlier version
    r = (await _call(ws, 2, "scenarios/run", scenario_id="old"))["result"]["last_run"]
    assert not opened and len(lit) == 1 and r["ok"] is False and "שער חניה" in r["note"]  # the rest of it still works
    view = (await _call(ws, 3, "scenarios/list"))["result"]
    assert [(x["scenario"], x["entity_id"], x["kind"]) for x in view["refused"]] == [("old", "cover.parking", "gate")]
    old = {k: v for k, v in view["scenarios"][0].items() if k not in ("next_run", "editable")}
    assert (await _call(ws, 4, "scenarios/save", scenarios=[old, _sc("new", ("light.a", "on"))]))["success"]  # the others can still be edited
    r = await _call(ws, 5, "scenarios/save", scenarios=[old, _sc("new", ("cover.parking", "open"))])
    assert r["error"]["code"] == "opening_blocked"


async def test_the_technician_can_say_it_is_a_shutter(home, hass_ws_client, hass_read_only_access_token, hass_storage):
    opened, ws = async_mock_service(home, "cover", "open_cover"), await hass_ws_client(home)
    user = await hass_ws_client(home, hass_read_only_access_token)
    assert not (await _call(user, 1, "scenarios/opening", entity_id="cover.relay3", ok=True))["success"]
    r = (await _call(ws, 1, "scenarios/opening", entity_id="cover.relay3", ok=True))["result"]
    assert "cover.relay3" not in r["openings"] and r["allowed"][0]["name"] == "ממסר 3" and hass_storage["infinitix.openings"]["data"] == {"ok": ["cover.relay3"]}
    assert (await _call(ws, 2, "scenarios/save", scenarios=[_sc("a", ("cover.relay3", "open"))]))["success"]
    await _call(ws, 3, "scenarios/run", scenario_id="a")
    assert len(opened) == 1
    await _call(ws, 4, "scenarios/opening", entity_id="cover.relay3", ok=False)
    await _call(ws, 5, "scenarios/run", scenario_id="a")
    assert len(opened) == 1


async def test_toggle_and_the_gate_button(home, hass_ws_client):
    ws = await hass_ws_client(home)
    assert (await _call(ws, 1, "scenario_ext/flag_set", enabled=True, confirm=True))["success"]
    r = await _call(ws, 2, "scenario_ext/scenarios_save", scenarios=[_sc("x-1", ("switch.main_gate", "toggle"))])
    assert r["error"]["code"] == "opening_blocked" and home.data[DOMAIN]["scenario_ext"].data["scenarios"] == []
    opened = async_mock_service(home, "cover", "open_cover")
    await home.services.async_call("cover", "open_cover", {"entity_id": "cover.parking"}, blocking=True, context=Context())
    assert len(opened) == 1  # a person who presses the gate's own button is not stopped
