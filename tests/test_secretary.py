"""Smart secretary (0.24.0): visibility, ownership, privacy and what the audit log may contain."""

from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import secretary
from custom_components.infinitix.const import DOMAIN


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _call(ws, i, **msg):
    await ws.send_json({"id": i, **msg})
    return await ws.receive_json()


def test_clean_item_drops_bad_input_and_owner_comes_from_the_server():
    members = [{"id": "m1", "name": "Dana", "role": "adult", "user_id": "u1"}]
    it = secretary.clean_item({"title": "  Dentist \n visit ", "kind": "bogus", "date": "2026-02-30", "time": "25:00", "repeat": "weekly",
                               "lead": 99, "scope": "selected", "audience": ["m1", "zzz"], "owner": "evil", "status": "??", "assignee": "nope"},
                              owner="u1", members=members)
    assert it["title"] == "Dentist visit" and it["kind"] == "task" and it["date"] == "" and it["time"] == ""
    assert it["repeat"] == "none"  # a repeat needs a valid date
    assert it["lead"] == 0 and it["owner"] == "u1" and it["audience"] == ["m1"] and it["status"] == "open" and it["assignee"] == ""
    assert secretary.clean_item({"title": "   "}, owner="u1", members=[]) is None


async def test_visibility_edit_rights_and_done(hass, hass_ws_client, hass_read_only_access_token, hass_read_only_user):
    await _setup(hass)
    admin, user = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    fam = (await _call(admin, 1, type="infinitix/secretary/save", item={"title": "Family dinner", "kind": "meal", "date": "2026-12-12", "scope": "family"}))["result"]["item"]
    priv = (await _call(admin, 2, type="infinitix/secretary/save", item={"title": "Surprise gift", "scope": "private"}))["result"]["item"]
    # the user sees the family item, never the administrator's private one
    ids = {i["id"] for i in (await _call(user, 3, type="infinitix/secretary/list"))["result"]["items"]}
    assert fam["id"] in ids and priv["id"] not in ids
    # an administrator does not read another person's private item either
    mine = (await _call(user, 4, type="infinitix/secretary/save", item={"title": "My secret", "scope": "private"}))["result"]["item"]
    assert mine["id"] not in {i["id"] for i in (await _call(admin, 5, type="infinitix/secretary/list"))["result"]["items"]}
    assert (await _call(admin, 6, type="infinitix/secretary/delete", item_id=mine["id"]))["success"] is False
    # a normal user cannot edit or delete someone else's family item, but may tick it done
    assert (await _call(user, 7, type="infinitix/secretary/save", item={**fam, "title": "Hacked"}))["success"] is False
    assert (await _call(user, 8, type="infinitix/secretary/delete", item_id=fam["id"]))["success"] is False
    done = await _call(user, 9, type="infinitix/secretary/done", item_id=fam["id"], day="2026-12-12", value=True)
    assert done["result"]["item"]["status"] == "done"
    # the administrator may edit a family item of a user (not a private one)
    uf = (await _call(user, 10, type="infinitix/secretary/save", item={"title": "Kids homework", "scope": "family"}))["result"]["item"]
    assert (await _call(admin, 11, type="infinitix/secretary/save", item={**uf, "title": "Homework (edited)"}))["result"]["item"]["owner"] == uf["owner"]
    assert (await _call(user, 12, type="infinitix/secretary/delete", item_id=uf["id"]))["result"] == {"deleted": True}


async def test_selected_audience_and_member_management_is_admin_only(hass, hass_ws_client, hass_read_only_access_token, hass_read_only_user):
    await _setup(hass)
    admin, user = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _call(user, 1, type="infinitix/secretary/member_save", member={"name": "Me"}))["success"] is False
    kid = (await _call(admin, 2, type="infinitix/secretary/member_save", member={"name": "Noa", "role": "child", "user_id": hass_read_only_user.id}))["result"]["member"]
    assert kid["user_id"] == hass_read_only_user.id
    assert (await _call(admin, 3, type="infinitix/secretary/member_save", member={"name": "Ghost", "user_id": "not-a-user"}))["result"]["member"]["user_id"] == ""
    sel = (await _call(admin, 4, type="infinitix/secretary/save", item={"title": "School trip form", "scope": "selected", "audience": [kid["id"]]}))["result"]["item"]
    other = (await _call(admin, 5, type="infinitix/secretary/save", item={"title": "Adults only", "scope": "selected", "audience": []}))["result"]["item"]
    ids = {i["id"] for i in (await _call(user, 6, type="infinitix/secretary/list"))["result"]["items"]}
    assert sel["id"] in ids and other["id"] not in ids
    # removing a person clears references to them
    assert (await _call(admin, 7, type="infinitix/secretary/member_delete", item_id=kid["id"]))["success"]
    assert hass.data[DOMAIN]["secretary"].get(sel["id"])["audience"] == []


async def test_repeating_item_is_ticked_per_day_and_audit_never_holds_titles(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    it = (await _call(admin, 1, type="infinitix/secretary/save", item={"title": "Take medicine SECRETTITLE", "kind": "health", "date": "2026-12-01", "repeat": "daily", "scope": "private", "note": "SECRETNOTE"}))["result"]["item"]
    r = await _call(admin, 2, type="infinitix/secretary/done", item_id=it["id"], day="2026-12-03", value=True)
    assert r["result"]["item"]["completions"] == ["2026-12-03"] and r["result"]["item"]["status"] == "open"
    r = await _call(admin, 3, type="infinitix/secretary/done", item_id=it["id"], day="2026-12-03", value=False)
    assert r["result"]["item"]["completions"] == []
    dump = str(hass.data[DOMAIN]["audit"].entries)
    assert "SECRETTITLE" not in dump and "SECRETNOTE" not in dump and "secretary/save" in dump


async def test_secretary_survives_a_reload(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    await _call(admin, 1, type="infinitix/secretary/save", item={"title": "Boiler service", "kind": "maintenance", "date": "2027-01-10", "repeat": "yearly"})
    sec = hass.data[DOMAIN]["secretary"]
    await sec.async_save()
    sec.items, sec.members = [], []
    await sec.async_load()
    assert [i["title"] for i in sec.items] == ["Boiler service"]


async def test_floors_command_maps_areas_to_floors(hass, hass_ws_client):
    from homeassistant.helpers import area_registry as ar, floor_registry as fr
    await _setup(hass)
    f0 = fr.async_get(hass).async_create("Ground", level=0)
    f1 = fr.async_get(hass).async_create("Upstairs", level=1)
    a = ar.async_get(hass).async_create("Kitchen")
    ar.async_get(hass).async_update(a.id, floor_id=f0.floor_id)
    ar.async_get(hass).async_create("Garden")  # no floor
    admin = await hass_ws_client(hass)
    r = (await _call(admin, 1, type="infinitix/floors"))["result"]
    assert [f["name"] for f in r["floors"]] == ["Upstairs", "Ground"]   # highest level first
    assert r["areas"] == {a.id: f0.floor_id}
    assert f1.floor_id in [f["id"] for f in r["floors"]]
