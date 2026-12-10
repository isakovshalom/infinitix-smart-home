"""Design templates (0.13.0): one look for the whole household, selectable by any signed-in user."""

from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix.const import DOMAIN


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _call(ws, i, **kw):
    await ws.send_json({"id": i, **kw})
    return await ws.receive_json()


async def test_template_default_choice_by_normal_user_and_persistence(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    admin, user = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _call(user, 1, type="infinitix/get_config"))["result"]["config"]["template"] == "classic"
    # a normal (non-admin) user may choose the look of the house
    assert (await _call(user, 2, type="infinitix/template/set", template="night"))["result"] == {"template": "night"}
    assert (await _call(user, 5, type="infinitix/template/set", template="signature"))["result"] == {"template": "signature"}
    assert (await _call(user, 6, type="infinitix/template/set", template="night"))["success"]
    # everybody sees it, and the technician's "save config" does not reset it
    assert (await _call(admin, 1, type="infinitix/get_config"))["result"]["config"]["template"] == "night"
    cfg = (await _call(admin, 2, type="infinitix/get_config"))["result"]["config"]
    cfg["template"] = "hotel"  # a client cannot sneak a template in through save_config
    assert (await _call(admin, 3, type="infinitix/save_config", config=cfg))["success"]
    assert (await _call(user, 7, type="infinitix/get_config"))["result"]["config"]["template"] == "night"
    assert hass.data[DOMAIN]["manager"].data["template"] == "night"


async def test_template_rejects_unknown_values(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    for bad in ("neon", "", "../x", 5, None):
        r = await _call(admin, 1 + len(str(bad)), type="infinitix/template/set", template=bad)
        assert r["success"] is False
    assert hass.data[DOMAIN]["manager"].data["template"] == "classic"


async def test_edge_template_can_be_chosen_and_persists(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    assert (await _call(admin, 1, type="infinitix/template/set", template="edge"))["result"] == {"template": "edge"}
    assert (await _call(admin, 2, type="infinitix/get_config"))["result"]["config"]["template"] == "edge"
    assert (await _call(admin, 3, type="infinitix/template/set", template="nope"))["success"] is False


def test_systems_are_validated_and_assignment_is_cleaned():
    """0.27.0: custom systems need an x-id and a name; an entity may only be assigned to a system that exists."""
    import pytest
    from custom_components.infinitix.validation import ConfigError, validate_config

    base = {"rooms": [], "entities": {"light.a": {"card": "light", "system": "xpool"}, "switch.b": {"card": "switch", "system": "xgone"}, "cover.c": {"card": "cover", "system": "media"}}}
    ok = validate_config({**base, "systems": [{"id": "xpool", "name": "  Pool  ", "icon": "💧"}]})
    assert ok["systems"] == [{"id": "xpool", "name": "Pool", "icon": "💧"}]
    assert ok["entities"]["light.a"]["system"] == "xpool"
    assert ok["entities"]["switch.b"]["system"] is None      # that system does not exist
    assert ok["entities"]["cover.c"]["system"] == "media"    # built-in ones always exist
    for bad in ([{"id": "pool", "name": "x"}], [{"id": "xa", "name": ""}], [{"id": "xa", "name": "a"}, {"id": "xa", "name": "b"}], [{"id": "x%"}], "nope", [{"id": f"x{i}", "name": "n"} for i in range(21)]):
        with pytest.raises(ConfigError):
            validate_config({"rooms": [], "entities": {}, "systems": bad})
    assert validate_config({"rooms": [], "entities": {}})["systems"] == []
