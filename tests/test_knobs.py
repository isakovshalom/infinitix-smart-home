"""INFINITIX knobs (knobs.py): pairing, the encrypted link, and what a knob may never move."""

import asyncio
import os

import pytest
from homeassistant.helpers import entity_registry as er
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.knobs import KnobHub, _in_home, valid

from knob_sim import Knob

ID = "a0b1c2d3e4f5"


@pytest.fixture
async def hub(hass, hass_storage):
    entry = MockConfigEntry(domain=DOMAIN, data={})
    entry.add_to_hass(hass)
    assert await async_setup_component(hass, "http", {})
    assert await hass.config_entries.async_setup(entry.entry_id)
    hass.states.async_set("light.salon", "on", {"friendly_name": "אור סלון", "brightness": 128, "supported_color_modes": ["brightness"]})
    hass.states.async_set("switch.boiler", "off", {"friendly_name": "דוד"})
    hass.states.async_set("cover.salon", "open", {"friendly_name": "תריס סלון", "device_class": "shutter", "current_position": 40, "supported_features": 15})
    hub = hass.data[DOMAIN]["knobs"]
    await hub.async_enable(True)
    yield hub
    await hub.async_stop()


@pytest.fixture
async def knob(hass, hub, hass_client_no_auth):
    return Knob(await hass_client_no_auth())


async def pair(hub, knob):
    assert (await knob.pair()) == {"t": "hello"}
    assert hub.waiting.code == knob.code
    await knob.send(t="confirm")
    assert hub.async_answer(knob.code, True)
    assert (await knob.recv()) == {"t": "paired"}
    await knob.ws.close()
    await asyncio.sleep(0.05)
    assert hub.waiting is None


NEW = {"kinds": ["climate", "media", "tv", "scene", "rocket"], "pin": True}


async def linked(hub, knob, *items, **hello):
    await pair(hub, knob)
    hub.settings["knobs"][ID]["items"] = list(items)
    return await knob.link(**hello)


async def test_pair_choose_and_control(hass, hub, knob):
    await pair(hub, knob)
    first = await knob.link()
    assert first == {"t": "items", "name": "סלון", "items": []}
    assert hub.status()["knobs"][0]["online"] and "key" not in hub.status()["knobs"][0]
    await knob.send(t="catalog", **{"from": 0})
    cat = await knob.recv()
    assert [i["e"] for i in cat["items"]] == ["light.salon", "switch.boiler", "cover.salon"] and cat["chosen"] == []
    await knob.send(t="choose", items=["cover.salon", "light.salon", "switch.boiler"], name="פינת אוכל")
    assert (await knob.recv()) == {"t": "chosen", "ok": True}
    items = await knob.recv()
    assert items["name"] == "פינת אוכל"
    assert items["items"][0] == {"e": "cover.salon", "k": "cover", "n": "תריס סלון", "a": True, "on": False, "v": 40, "r": True}
    assert items["items"][1] == {"e": "light.salon", "k": "light", "n": "אור סלון", "a": True, "on": True, "v": 50, "r": True}

    calls = {(d, s): async_mock_service(hass, d, s) for d, s in (("light", "turn_on"), ("light", "turn_off"), ("switch", "turn_on"), ("cover", "set_cover_position"), ("cover", "stop_cover"))}
    await knob.send(t="do", e="light.salon", a="level", v=30)
    await knob.send(t="do", e="light.salon", a="level", v=0)
    await knob.send(t="do", e="switch.boiler", a="on")
    await knob.send(t="do", e="cover.salon", a="level", v=250)
    await knob.send(t="do", e="cover.salon", a="stop")
    await knob.send(t="do", e="cover.salon", a="explode")
    await asyncio.sleep(0.1)
    await hass.async_block_till_done()
    assert calls["light", "turn_on"][0].data == {"entity_id": "light.salon", "brightness_pct": 30}
    assert len(calls["light", "turn_off"]) == len(calls["switch", "turn_on"]) == len(calls["cover", "stop_cover"]) == 1
    assert calls["cover", "set_cover_position"][0].data == {"entity_id": "cover.salon", "position": 100}

    hass.states.async_set("light.salon", "off", {"friendly_name": "אור סלון", "supported_color_modes": ["brightness"]})
    assert (await knob.recv())["item"]["on"] is False  # a change made elsewhere arrives


async def test_unsafe_devices_are_never_listed_chosen_or_moved(hass, hub, knob):
    bad = {
        "cover.main": {"device_class": "gate"}, "cover.g": {"device_class": "garage"}, "cover.untyped": {}, "switch.gate_relay": {},
        "switch.r1": {"friendly_name": "פתיחת שער"}, "switch.r2": {"friendly_name": "אזעקה"}, "lock.front": {}, "alarm_control_panel.home": {},
        "switch.grp": {"entity_id": ["switch.r1"]}, "cover.grp": {"device_class": "shutter", "entity_id": ["cover.salon", "cover.main"]}, "script.open": {},
    }
    for e, a in bad.items():
        hass.states.async_set(e, "off", a)
    hass.states.async_set("switch.clock", "off", {"friendly_name": "Block clock"})  # not a lock
    hass.states.async_set("light.gate", "off", {"friendly_name": "אור שער"})  # a lamp is only a lamp
    await linked(hub, knob, "light.salon", *bad)  # even when the list was tampered with
    await knob.send(t="catalog")
    cat = await knob.recv()
    listed = {i["e"] for i in cat["items"]}
    assert not listed & set(bad) and {"switch.clock", "light.gate"} <= listed and cat["untyped"] == 1 and "פתיחת שער" in cat["blocked"]
    calls = []
    hass.bus.async_listen("call_service", lambda ev: calls.append(ev.data))
    for e in [*bad, "switch.boiler"]:
        await knob.send(t="do", e=e, a="open")
        await knob.send(t="do", e=e, a="on")
        await knob.send(t="choose", items=[e])
        assert (await knob.recv()) == {"t": "chosen", "ok": e == "switch.boiler"}
    await hass.async_block_till_done()
    assert calls == []


async def test_marked_cover_is_allowed(hass, hub, knob):
    hass.states.async_set("cover.untyped", "open", {})
    hass.data[DOMAIN]["wall_panel"].settings["covers"] = ["cover.untyped"]
    assert [i["e"] for i in (await linked(hub, knob, "cover.untyped"))["items"]] == ["cover.untyped"]


async def test_a_switch_whose_device_is_a_gate(hass, hub, knob):
    from homeassistant.helpers import device_registry as dr

    entry = hass.config_entries.async_entries(DOMAIN)[0]
    dev = dr.async_get(hass).async_get_or_create(config_entry_id=entry.entry_id, identifiers={("x", "1")}, name="Garage opener")
    e = er.async_get(hass).async_get_or_create("switch", "x", "1", device_id=dev.id, suggested_object_id="relay").entity_id
    hass.states.async_set(e, "off", {"friendly_name": "Relay"})
    assert hub._allowed(e) is None


async def test_both_people_have_to_agree(hass, hub, knob):
    await knob.pair()
    assert not hub.async_answer("000000" if knob.code != "000000" else "000001", True)
    assert hub.async_answer(knob.code, True)
    await asyncio.sleep(0.05)
    assert not hub.settings["knobs"]  # the knob has not agreed
    await knob.send(t="refuse")
    await asyncio.sleep(0.05)
    assert not hub.settings["knobs"] and hub.waiting is None

    await knob.pair()
    await knob.send(t="confirm")
    await asyncio.sleep(0.05)
    assert not hub.settings["knobs"]
    assert hub.async_answer(knob.code, False)
    assert (await knob.recv()) == {"t": "refused"}
    assert not hub.settings["knobs"]


async def test_leaving_after_agreeing_frees_the_place(hass, hub, knob, hass_client_no_auth):
    await knob.pair()
    other = Knob(await hass_client_no_auth(), "ffffffffffff")
    assert (await other.pair()) == {"error": "busy"}
    await knob.send(t="confirm")
    await asyncio.sleep(0.05)
    await knob.ws.close()
    await asyncio.sleep(0.05)
    assert hub.waiting is None and not hub.settings["knobs"]
    assert (await other.pair()) == {"t": "hello"}


async def test_wrong_commitment_key_and_stranger(hass, hub, knob, hass_client_no_auth):
    await knob._open()
    assert (await knob.pair(commit="00" * 32)) is None
    await pair(hub, knob)
    thief = Knob(await hass_client_no_auth(), ID)
    thief.key = os.urandom(32)
    assert (await thief.link()) is None and not hub.links
    stranger = Knob(await hass_client_no_auth(), "0" * 12)
    stranger.key = os.urandom(32)
    assert (await stranger.link()) == {"error": "unknown"}


async def test_a_repeated_message_ends_the_connection(hass, hub, knob):
    await linked(hub, knob, "switch.boiler")
    calls = async_mock_service(hass, "switch", "turn_on")
    await knob.send(t="do", e="switch.boiler", a="on")
    knob.sent -= 1
    await knob.send(t="do", e="switch.boiler", a="on")
    assert (await knob.recv()) is None
    await hass.async_block_till_done()
    assert len(calls) == 1


async def test_off_and_forget(hass, hub, knob):
    await linked(hub, knob, "switch.boiler")
    assert await hub.async_forget(ID)
    assert (await knob.recv()) is None
    assert (await knob.link()) == {"error": "unknown"}
    await pair(hub, knob)
    await knob.link()
    await hub.async_enable(False)
    assert (await knob.recv()) is None
    assert (await knob.link()) == {"error": "off"}


async def test_garbage_and_browsers(hass, hub, knob):
    r = await knob.client.get("/api/infinitix/knob")
    assert r.status == 404
    r = await knob.client.get("/api/infinitix/knob", headers={"Origin": "http://evil", "Upgrade": "websocket", "Connection": "Upgrade", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": "AAAAAAAAAAAAAAAAAAAAAA=="})
    assert r.status == 404
    for junk in ("x", "[]", "{}", '{"v":1}', '{"v":1,"id":"a0b1c2d3e4f5","op":"zz"}', '{"v":1,"id":"a0b1c2d3e4f5","op":"pair","commit":5}', "[" * 3000):
        await knob._open()
        await knob.ws.send_str(junk)
        await knob.ws.send_str(junk)
        while (m := await knob.ws.receive(timeout=5)).type.name == "TEXT":
            pass
    assert hub.waiting is None
    assert not hub._open


def test_addresses():
    assert _in_home("192.168.1.9") and _in_home("::ffff:10.0.0.3") and _in_home("fd00::1")
    assert not _in_home("8.8.8.8") and not _in_home(None) and not _in_home("x")


def test_damaged_file():
    assert valid("x") == {"enabled": False, "knobs": {}}
    assert valid({"enabled": 1, "knobs": {"zz": {}, ID: {"key": "short"}}}) == {"enabled": False, "knobs": {}}


async def test_websocket_commands(hass, hub, knob, hass_ws_client, hass_read_only_access_token):
    ws = await hass_ws_client(hass)
    await knob.pair()
    await ws.send_json_auto_id({"type": "infinitix/knobs/get"})
    r = (await ws.receive_json())["result"]
    assert r["waiting"]["code"] == knob.code and hub._store.key == "infinitix.knobs"
    await knob.send(t="confirm")
    await ws.send_json_auto_id({"type": "infinitix/knobs/set", "approve": knob.code})
    assert (await ws.receive_json())["success"]
    assert (await knob.recv()) == {"t": "paired"}
    await ws.send_json_auto_id({"type": "infinitix/knobs/set", "forget": ID})
    assert (await ws.receive_json())["result"]["knobs"] == []
    user = await hass_ws_client(hass, hass_read_only_access_token)
    for m in ({"type": "infinitix/knobs/get"}, {"type": "infinitix/knobs/set", "enabled": False}):
        await user.send_json_auto_id(m)
        assert (await user.receive_json())["error"]["code"] == "unauthorized"


AC = {"friendly_name": "מזגן סלון", "hvac_modes": ["off", "cool", "heat", "fan_only"], "temperature": 24, "current_temperature": 26.4, "min_temp": 16, "max_temp": 30, "target_temp_step": 0.5, "supported_features": 1}
AMP = {"friendly_name": "מגבר", "supported_features": 1 | 4 | 16 | 32 | 128 | 256 | 2048 | 16384, "volume_level": 0.35, "source_list": ["Radio", "ספוטיפיי", "TV"], "source": "TV", "media_title": "שיר", "media_artist": "זמר"}


async def do(hass, knob, calls, **m):
    """The service call that a command from the knob makes, or None."""
    calls.clear()
    await knob.send(t="do", **m)
    await asyncio.sleep(0.05)
    await hass.async_block_till_done()
    return (calls[0]["service"], {k: v for k, v in calls[0]["service_data"].items() if k != "entity_id"}) if calls else None


@pytest.fixture
def calls(hass):
    out = []
    hass.bus.async_listen("call_service", lambda ev: out.append(ev.data))
    for d, names in {"climate": ("set_temperature", "set_hvac_mode", "turn_on"), "scene": ("turn_on",), "light": ("turn_on",),
                     "media_player": ("turn_on", "turn_off", "volume_set", "volume_up", "volume_down", "media_play_pause", "media_next_track", "media_previous_track", "select_source")}.items():
        for n in names:
            async_mock_service(hass, d, n)
    return out


async def test_an_older_knob_sees_only_what_it_knows(hass, hub, knob):
    hass.states.async_set("climate.ac", "cool", AC)
    hass.states.async_set("scene.other", "unknown", {"friendly_name": "משהו"})
    first = await linked(hub, knob, "climate.ac", "switch.boiler")
    assert [i["e"] for i in first["items"]] == ["switch.boiler"]
    await knob.send(t="catalog")
    cat = await knob.recv()
    assert {i["k"] for i in cat["items"]} == {"light", "switch", "cover"} and cat["blocked"] == []


async def test_climate(hass, hub, knob, calls):
    hass.states.async_set("climate.ac", "cool", AC)
    item = (await linked(hub, knob, "climate.ac", **NEW))["items"][0]
    assert item == {"e": "climate.ac", "k": "climate", "n": "מזגן סלון", "a": True, "on": True, "v": -1, "r": True, "ms": ["cool", "heat", "fan"], "m": "cool", "c": 264, "t": 240, "lo": 160, "hi": 300, "st": 5}
    assert await do(hass, knob, calls, e="climate.ac", a="temp", v=225) == ("set_temperature", {"temperature": 22.5})
    assert await do(hass, knob, calls, e="climate.ac", a="temp", v=900) == ("set_temperature", {"temperature": 30.0})
    assert await do(hass, knob, calls, e="climate.ac", a="heat") == ("set_hvac_mode", {"hvac_mode": "heat"})
    assert await do(hass, knob, calls, e="climate.ac", a="fan") == ("set_hvac_mode", {"hvac_mode": "fan_only"})
    assert await do(hass, knob, calls, e="climate.ac", a="off") == ("set_hvac_mode", {"hvac_mode": "off"})
    assert await do(hass, knob, calls, e="climate.ac", a="on") == ("set_hvac_mode", {"hvac_mode": "cool"})
    assert await do(hass, knob, calls, e="climate.ac", a="dry") is None
    assert await do(hass, knob, calls, e="climate.ac", a="temp", v="x") is None
    hass.states.async_set("climate.ac", "off", {**AC, "temperature": None, "supported_features": 1 | 256})
    item = (await knob.recv())["item"]
    assert not item["on"] and "t" not in item and not item["r"]
    assert await do(hass, knob, calls, e="climate.ac", a="on") == ("turn_on", {})
    assert await do(hass, knob, calls, e="climate.ac", a="temp", v=200) is None


async def test_music_and_tv(hass, hub, knob, calls):
    hass.states.async_set("media_player.amp", "playing", AMP)
    hass.states.async_set("media_player.tv", "on", {"friendly_name": "טלוויזיה", "device_class": "tv", "supported_features": 1024 | 256, "app_name": "Netflix"})
    items = (await linked(hub, knob, "media_player.amp", "media_player.tv", **NEW))["items"]
    assert items[0] == {"e": "media_player.amp", "k": "media", "n": "מגבר", "a": True, "on": True, "v": 35, "r": True, "f": 31, "p": True, "tt": "שיר, זמר"}
    assert items[1]["k"] == "tv" and items[1]["f"] == 48 and items[1]["v"] == -1 and items[1]["tt"] == "Netflix"
    assert await do(hass, knob, calls, e="media_player.amp", a="level", v=40) == ("volume_set", {"volume_level": 0.4})
    assert await do(hass, knob, calls, e="media_player.amp", a="play") == ("media_play_pause", {})
    assert await do(hass, knob, calls, e="media_player.amp", a="next") == ("media_next_track", {})
    assert await do(hass, knob, calls, e="media_player.amp", a="source", v=1) is None  # it has not asked for the list
    await knob.send(t="sources", e="media_player.amp")
    assert (await knob.recv()) == {"t": "sources", "e": "media_player.amp", "now": 2, "items": ["Radio", "ספוטיפיי", "TV"]}
    assert await do(hass, knob, calls, e="media_player.amp", a="source", v=1) == ("select_source", {"source": "ספוטיפיי"})
    assert await do(hass, knob, calls, e="media_player.amp", a="source", v=3) is None
    assert await do(hass, knob, calls, e="media_player.tv", a="up") == ("volume_up", {})
    assert await do(hass, knob, calls, e="media_player.tv", a="off") == ("turn_off", {})
    for a in ("level", "on", "play"):  # it cannot
        assert await do(hass, knob, calls, e="media_player.tv", a=a, v=5) is None
    await knob.send(t="sources", e="switch.boiler")
    assert (await knob.recv())["items"] == []
    hass.states.async_set("media_player.amp", "playing", {**AMP, "media_position": 5})
    hass.states.async_set("media_player.amp", "paused", AMP)
    assert (await knob.recv())["item"]["p"] is False  # the position alone was not worth a message


async def test_scenes_that_may_open_the_house_are_not_offered(hass, hub, knob, calls):
    hass.states.async_set("switch.r1", "off", {"friendly_name": "פתיחת שער"})
    hass.states.async_set("scene.evening", "unknown", {"friendly_name": "ערב", "entity_id": ["light.salon", "cover.salon"]})
    bad = {"scene.a": ["lock.front"], "scene.b": ["light.salon", "switch.r1"], "scene.c": None, "scene.d": ["alarm_control_panel.x"], "scene.e": ["cover.missing"], "scene.f": ["script.anything"], "scene.g": ["input_boolean.open_gate"]}
    for e, members in bad.items():
        hass.states.async_set(e, "unknown", {"entity_id": members} if members else {})
    data = hass.data[DOMAIN]["manager"].data if "manager" in hass.data[DOMAIN] else hub._manager.data
    base = {"icon": "", "enabled": True, "days": [], "shabbat": "any", "trigger": {}, "behavior": "auto"}
    data["scenarios"] = [
        {**base, "id": "s1", "name": "לילה טוב", "dashboard": True, "actions": [{"entity_id": "light.salon", "op": "off"}]},
        {**base, "id": "s2", "name": "מוסתר", "dashboard": False, "actions": [{"entity_id": "light.salon", "op": "off"}]},
        {**base, "id": "s3", "name": "יציאה", "dashboard": True, "actions": [{"entity_id": "lock.front", "op": "unlock"}]},
        {**base, "id": "s4", "name": "ריק", "dashboard": True, "actions": []},
    ]
    good = ["scene.evening", "infinitix.s1"]
    items = (await linked(hub, knob, *good, *bad, "infinitix.s2", "infinitix.s3", "infinitix.s4", **NEW))["items"]
    assert [(i["e"], i["k"], i["a"]) for i in items] == [(e, "scene", True) for e in good]
    await knob.send(t="catalog")
    cat = await knob.recv()
    assert {i["e"] for i in cat["items"] if i["k"] == "scene"} == set(good) and cat["blocked_n"] == len(bad) + 1
    for e in (*bad, "infinitix.s2", "infinitix.s3"):
        assert await do(hass, knob, calls, e=e, a="run") is None
    assert await do(hass, knob, calls, e="scene.evening", a="run") == ("turn_on", {})
    ran = []

    async def run(sid, **kw):
        ran.append((sid, kw))

    hass.data[DOMAIN]["runner"].async_run = run
    await do(hass, knob, calls, e="infinitix.s1", a="run")
    assert ran == [("s1", {"reason": "knob", "force": True})]


async def test_the_management_code_is_dropped_when_the_knob_is_back(hass, hub, knob):
    await linked(hub, knob, **NEW)
    assert hub.status()["knobs"][0]["pin"] and not await hub.async_unlock("0" * 12)
    await knob.ws.close()
    await asyncio.sleep(0.05)
    assert await hub.async_unlock(ID) and hub.status()["knobs"][0]["unlock"]
    await knob.link(**NEW)
    assert (await knob.recv()) == {"t": "unlock"}
    await knob.send(t="unlocked")
    await asyncio.sleep(0.05)
    assert not hub.status()["knobs"][0]["unlock"]
    assert await hub.async_unlock(ID)
    assert (await knob.recv()) == {"t": "unlock"}
