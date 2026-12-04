"""Alarm systems (Risco / PIMA / Paradox) - ported from the 0.4 line of the project."""

from homeassistant.helpers import device_registry as dr, entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix.const import DOMAIN


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _ws(client, i, **payload):
    await client.send_json({"id": i, **payload})
    return await client.receive_json()


# ------------------------------------------------------------------ alarms
async def test_alarm_status_and_detection(hass, hass_ws_client):
    entry = await _setup(hass)
    admin = await hass_ws_client(hass)
    reg, dreg = er.async_get(hass), dr.async_get(hass)
    reg.async_get_or_create("alarm_control_panel", "risco", "p1", suggested_object_id="risco_home")
    # a PAI (MQTT) panel is recognised by its device manufacturer
    dev = dreg.async_get_or_create(config_entry_id=entry.entry_id, identifiers={("mqtt", "pai")}, manufacturer="Paradox", name="EVO192")
    reg.async_get_or_create("alarm_control_panel", "mqtt", "pai1", device_id=dev.id, suggested_object_id="paradox_area_1")
    r = (await _ws(admin, 1, type="infinitix/alarm/status"))["result"]
    by = {b["id"]: b for b in r["brands"]}
    assert by["risco"]["available"] is True and by["risco"]["entities"] == ["alarm_control_panel.risco_home"]
    assert by["pima"]["available"] is False and by["pima"]["repo"].endswith("pima4ha")
    assert by["paradox"]["entities"] == ["alarm_control_panel.paradox_area_1"]
    assert by["paradox"]["available"] is False and r["mqtt"] is False  # PAI needs MQTT


async def test_alarm_flows(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    r = await _ws(admin, 1, type="infinitix/alarm/start", brand="pima")
    assert not r["success"] and r["error"]["code"] == "integration_missing"
    r = await _ws(admin, 2, type="infinitix/alarm/start", brand="paradox")
    assert not r["success"] and r["error"]["code"] == "no_flow"
    # Risco: HA's own flow starts with a cloud/local menu
    r = await _ws(admin, 3, type="infinitix/alarm/start", brand="risco")
    assert r["success"], r
    res = r["result"]
    assert res["status"] == "menu" and set(res["options"]) >= {"cloud", "local"}
    r = await _ws(admin, 4, type="infinitix/alarm/continue", flow_id=res["flow_id"], data={"next_step_id": "local"})
    form = r["result"]
    assert form["status"] == "form" and {"host", "port", "pin"} <= {f["name"] for f in form["fields"]}
    r = await _ws(admin, 5, type="infinitix/alarm/abort", flow_id=res["flow_id"])
    assert r["success"]
    # flows of other integrations can never be driven from here
    other = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    r = await _ws(admin, 6, type="infinitix/alarm/continue", flow_id=other["flow_id"], data={})
    assert not r["success"] and r["error"]["code"] == "unknown_flow"


async def test_alarm_commands_admin_only(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    user = await hass_ws_client(hass, hass_read_only_access_token)
    for i, m in enumerate(({"type": "infinitix/alarm/status"}, {"type": "infinitix/alarm/start", "brand": "risco"},
                           {"type": "infinitix/alarm/continue", "flow_id": "x"}, {"type": "infinitix/alarm/abort", "flow_id": "x"}), start=1):
        r = await _ws(user, i, **m)
        assert not r["success"] and r["error"]["code"] == "unauthorized"
