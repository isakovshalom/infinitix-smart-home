"""Personal settings and personal rooms (0.15.0): validation, privacy between users, permissions, entity access."""

from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import prefs
from custom_components.infinitix.const import DOMAIN


async def _setup(hass, tmp_path):
    hass.config.config_dir = str(tmp_path)
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _call(ws, i, **kw):
    await ws.send_json({"id": i, **kw})
    return await ws.receive_json()


def test_validation_drops_junk_and_limits():
    v = prefs.valid({"template": "evil", "anim": "x", "layout": {"order": ["a", "a", "../x", 5, "b"], "hidden": "no", "size": {"a": "l", "b": "xl"}, "names": {"a": "  Hi   there ", "b": ""}},
                     "rooms": [{"id": "uabc", "name": " Kids ", "entities": ["light.a", "light.a", "bad id", 7]}, {"id": "room1", "name": "x"}, {"id": "uabc", "name": "dup"}]})
    assert v["template"] is None and v["anim"] == "full" and v["compact"] is False
    assert prefs.valid({"compact": True})["compact"] is True and prefs.valid({"compact": "yes"})["compact"] is False
    assert v["layout"] == {"order": ["a", "b"], "hidden": [], "size": {"a": "l"}, "names": {"a": "Hi there"}}
    assert v["rooms"] == [{"id": "uabc", "name": "Kids", "icon": "", "entities": ["light.a"]}]
    sc = prefs.valid({"scenes": [{"id": "s1", "name": " Movie ", "icon": "🎬", "actions": [{"entity_id": "light.a", "action": "off"}, {"entity_id": "lock.door", "action": "on"}, {"entity_id": "alarm_control_panel.h", "action": "off"}, {"entity_id": "cover.b", "action": "explode"}, {"entity_id": "cover.b", "action": "close"}]}, {"id": "bad id", "name": "x"}]})["scenes"]
    assert sc == [{"id": "s1", "name": "Movie", "icon": "🎬", "actions": [{"entity_id": "light.a", "action": "off"}, {"entity_id": "cover.b", "action": "close"}]}]  # locks / alarms / bad actions dropped
    assert len(prefs.valid({"rooms": [{"id": f"u{i}", "name": "n"} for i in range(50)]})["rooms"]) == prefs.MAX_ROOMS
    assert prefs.valid(None)["rooms"] == []


async def test_prefs_are_private_permissioned_and_entity_checked(hass, hass_ws_client, hass_read_only_access_token, hass_read_only_user, tmp_path):
    await _setup(hass, tmp_path)
    hass.states.async_set("light.kids", "on")
    admin_ws, user_ws = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _call(admin_ws, 1, type="infinitix/permissions/set", defaults={"rooms": False}))["success"]  # 0.27.3: personal spaces are allowed by default; this test turns it off first
    # a normal user may arrange (layout) but, with that off, not create rooms
    r = await _call(user_ws, 1, type="infinitix/prefs/set", prefs={"anim": "off", "layout": {"hidden": ["room1"]}})
    assert r["success"] and r["result"]["prefs"]["anim"] == "off"
    denied = await _call(user_ws, 2, type="infinitix/prefs/set", prefs={"anim": "off", "layout": {"hidden": ["room1"]}, "rooms": [{"id": "uk", "name": "Kids", "entities": ["light.kids"]}]})
    assert denied["success"] is False and denied["error"]["code"] == "unauthorized"
    # nobody else sees them: the admin has their own, and get_config carries nobody's
    assert (await _call(admin_ws, 2, type="infinitix/prefs/get"))["result"]["prefs"]["anim"] == "full"
    assert "user_prefs" not in (await _call(admin_ws, 3, type="infinitix/get_config"))["result"]["config"]
    # the permission can be given; only entities the user may read stay in a personal room
    assert (await _call(admin_ws, 4, type="infinitix/permissions/set", defaults={"rooms": True}))["success"]
    ok = await _call(user_ws, 3, type="infinitix/prefs/set", prefs={"anim": "off", "layout": {"hidden": ["room1"]}, "rooms": [{"id": "uk", "name": "Kids", "entities": ["light.kids"]}]})
    assert ok["success"] and ok["result"]["prefs"]["rooms"][0]["name"] == "Kids"
    assert (await _call(user_ws, 4, type="infinitix/prefs/get"))["result"]["prefs"]["rooms"][0]["id"] == "uk"
    # save_config by an administrator must not wipe anybody's personal settings
    cfg = (await _call(admin_ws, 5, type="infinitix/get_config"))["result"]["config"]
    assert (await _call(admin_ws, 6, type="infinitix/save_config", config=cfg))["success"]
    assert (await _call(user_ws, 5, type="infinitix/prefs/get"))["result"]["prefs"]["rooms"][0]["id"] == "uk"
    # layout permission off -> arrangement refused
    assert (await _call(admin_ws, 7, type="infinitix/permissions/set", defaults={"layout": False}))["success"]
    assert (await _call(user_ws, 6, type="infinitix/prefs/set", prefs={"anim": "full"}))["success"] is False


async def test_personal_scenes_need_permission_and_drop_devices_the_user_cannot_control(hass, hass_ws_client, hass_read_only_access_token, hass_read_only_user, tmp_path):
    await _setup(hass, tmp_path)
    admin_ws, user_ws = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    body = {"scenes": [{"id": "s1", "name": "Movie", "icon": "🎬", "actions": [{"entity_id": "light.kids", "action": "off"}, {"entity_id": "lock.door", "action": "on"}]}]}
    assert (await _call(admin_ws, 1, type="infinitix/permissions/set", defaults={"scenes": False}))["success"]  # 0.27.2: allowed by default, so the test turns it off first
    denied = await _call(user_ws, 1, type="infinitix/prefs/set", prefs=body)
    assert denied["success"] is False and denied["error"]["code"] == "unauthorized"
    assert (await _call(admin_ws, 2, type="infinitix/permissions/set", defaults={"scenes": True}))["success"]
    ok = await _call(user_ws, 2, type="infinitix/prefs/set", prefs=body)
    saved = ok["result"]["prefs"]["scenes"][0]
    assert ok["success"] and saved["name"] == "Movie" and saved["actions"] == []  # this read-only user may not CONTROL anything in Home Assistant, so nothing is kept


def test_appearance_prefs_are_clamped_and_defaulted():
    """0.30.0: personal look values are clamped; anything unknown falls back to the default (never trusted)."""
    v = prefs.valid({"template": "obsidian", "anim": "reduced", "csize": "xl", "dens": "roomy", "radius": 99, "shadow": -4, "fs": "big", "hc": 1, "big": True})
    assert v["template"] == "obsidian" and v["anim"] == "reduced"
    assert v["csize"] == "m" and v["dens"] == "roomy"
    assert v["radius"] == 28 and v["shadow"] == 0 and v["fs"] == 100
    assert v["hc"] is False and v["big"] is True          # only a real boolean counts
    d = prefs.valid({})
    assert d["radius"] is None and d["shadow"] is None and d["fs"] == 100 and d["csize"] == "m" and d["anim"] == "full"
    assert prefs.valid({"anim": "bogus"})["anim"] == "full"
    assert prefs.valid({"radius": True})["radius"] is None  # a boolean is not a number


def test_system_pages_are_cleaned():
    got = prefs.valid({"sys": {"lighting": {"order": ["light.a", "light.a", 5], "hidden": ["light.b"], "size": {"light.a": "l", "light.b": "huge"}, "names": {"light.a": "  My   lamp "}, "flat": True, "cams": {"on": False}},
                               "security": {"cams": {"ids": ["gate", "../x"], "end": True}}, "../bad": {}, "x1": "no"}})["sys"]
    assert got == {
        "lighting": {"order": ["light.a"], "hidden": ["light.b"], "size": {"light.a": "l"}, "names": {"light.a": "My lamp"}, "flat": True},
        "security": {"order": [], "hidden": [], "flat": False, "size": {}, "names": {}, "cams": {"on": True, "news": True, "end": True, "ids": ["gate"]}},
    }
    assert prefs.valid({})["sys"] == {} and prefs.valid({"sys": []})["sys"] == {}
