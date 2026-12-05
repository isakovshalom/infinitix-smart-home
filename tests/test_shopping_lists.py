"""Shopping Lists settings (0.10.1): references by registry identity, default handling, rename."""

import pytest
from homeassistant.helpers import entity_registry as er

from custom_components.infinitix import lists
from custom_components.infinitix.lists import ListError
from custom_components.infinitix.validation import ConfigError, validate_shopping_lists


def _todo(hass, eid, name="List"):
    reg = er.async_get(hass)
    entry = reg.async_get_or_create("todo", "local_todo", eid.split(".")[1], suggested_object_id=eid.split(".")[1])
    hass.states.async_set(entry.entity_id, "0", {"friendly_name": name})
    return entry


def test_validate_shopping_lists():
    assert validate_shopping_lists(None) == {"connected": [], "default": None}
    ok = {"connected": [{"id": "abc", "entity_id": "todo.a"}, {"entity_id": "todo.b"}], "default": "abc"}
    assert validate_shopping_lists(ok)["connected"][1] == {"id": None, "entity_id": "todo.b"}
    for bad in ({"connected": [{"entity_id": "light.x"}]}, {"connected": "x"}, {"connected": [{"entity_id": "todo.a"}] * 21},
                {"connected": [], "default": 5}, {"connected": [{"entity_id": "todo.A b"}]}):
        with pytest.raises(ConfigError):
            validate_shopping_lists(bad)


async def test_unmanaged_until_a_list_is_connected(hass):
    data = {}
    assert lists.overview(hass, data) == {"managed": False, "lists": [], "default": None, "default_entity": None, "issue": None}


async def test_connect_default_and_disconnect_keeps_the_list(hass):
    a, b = _todo(hass, "todo.a", "A"), _todo(hass, "todo.b", "B")
    data = {}
    lists.connect(hass, data, "todo.a")
    lists.connect(hass, data, "todo.b", make_default=True)
    lists.connect(hass, data, "todo.b")  # idempotent
    ov = lists.overview(hass, data)
    assert [l["entity_id"] for l in ov["lists"]] == ["todo.a", "todo.b"] and ov["default_entity"] == "todo.b" and ov["issue"] is None
    lists.set_default(hass, data, a.id)
    assert lists.overview(hass, data)["default_entity"] == "todo.a"
    lists.disconnect(hass, data, a.id)  # removing the default: the next list takes over, nothing is deleted in HA
    assert lists.overview(hass, data)["default_entity"] == "todo.b"
    assert hass.states.get("todo.a") is not None and er.async_get(hass).async_get("todo.a") is not None
    with pytest.raises(ListError):
        lists.disconnect(hass, data, "todo.zzz")
    with pytest.raises(ListError):
        lists.set_default(hass, data, "todo.zzz")
    with pytest.raises(ListError):
        lists.connect(hass, data, "todo.does_not_exist")


async def test_reference_survives_entity_id_change(hass):
    a = _todo(hass, "todo.a", "A")
    data = {}
    lists.connect(hass, data, "todo.a")
    er.async_get(hass).async_update_entity("todo.a", new_entity_id="todo.renamed")
    hass.states.async_set("todo.renamed", "0", {"friendly_name": "A"})
    item = lists.overview(hass, data)["lists"][0]
    assert item["entity_id"] == "todo.renamed" and item["moved"] and item["registry_id"] == a.id and item["resolved"]
    assert lists.overview(hass, data)["default_entity"] == "todo.renamed"


async def test_missing_default_reports_issue_and_reconnect(hass):
    _todo(hass, "todo.a", "A")
    c = _todo(hass, "todo.c", "C")
    data = {"shopping_lists": {"connected": [{"id": None, "entity_id": "todo.gone"}, {"id": None, "entity_id": "todo.a"}], "default": "todo.gone"}}
    ov = lists.overview(hass, data)
    assert ov["issue"] == "unavailable" and ov["lists"][0]["resolved"] is False
    lists.reconnect(hass, data, "todo.gone", "todo.c")
    ov = lists.overview(hass, data)
    assert ov["issue"] is None and ov["default_entity"] == "todo.c" and ov["default"] == c.id
    data["shopping_lists"]["default"] = "something-removed"
    assert lists.overview(hass, data)["issue"] == "missing"


async def test_discover_marks_connected(hass):
    _todo(hass, "todo.a", "Zeta")
    _todo(hass, "todo.b", "Alpha")
    data = {}
    lists.connect(hass, data, "todo.a")
    found = lists.discover(hass, data)
    assert [x["name"] for x in found] == ["Alpha", "Zeta"] and [x["connected"] for x in found] == [False, True]


async def test_rename_uses_the_registry(hass):
    _todo(hass, "todo.a", "A")
    out = lists.rename(hass, "todo.a", "  Shabbat   shopping ")
    assert out["name"] == "Shabbat shopping" and er.async_get(hass).async_get("todo.a").name == "Shabbat shopping"
    for bad in ("", " " * 3, "x" * 61):
        with pytest.raises(ListError):
            lists.rename(hass, "todo.a", bad)
    with pytest.raises(ListError):
        lists.rename(hass, "todo.nope", "x")


async def test_connect_limit(hass):
    data = {"shopping_lists": {"connected": [{"id": None, "entity_id": f"todo.l{i}"} for i in range(lists.MAX_LISTS)], "default": None}}
    _todo(hass, "todo.extra")
    with pytest.raises(ListError):
        lists.connect(hass, data, "todo.extra")


async def test_reconnect_onto_an_already_connected_list_has_no_duplicate(hass):
    a = _todo(hass, "todo.a", "A")
    data = {"shopping_lists": {"connected": [{"id": None, "entity_id": "todo.gone"}, {"id": a.id, "entity_id": "todo.a"}], "default": "todo.gone"}}
    lists.reconnect(hass, data, "todo.gone", "todo.a")
    assert data["shopping_lists"]["connected"] == [{"id": a.id, "entity_id": "todo.a"}]
    assert lists.overview(hass, data)["default_entity"] == "todo.a" and lists.overview(hass, data)["issue"] is None
