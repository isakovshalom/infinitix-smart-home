"""Areas in the picture, and alerts that differ for each camera.  Frigate is the stand-in."""

import time

import pytest

from custom_components.infinitix.camera import scenes, zones
from custom_components.infinitix.camera.alerts import Watch
from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.user_notify import camera_choice, for_camera
from custom_components.infinitix.validation import ConfigError, validate_scenarios, validate_user_notify
from test_camera_alerts import _ev, _kinds, _phone
from test_camera_nvr import Client, _connected, _own_key, _until, nvr  # noqa: F401

BOX = [[0, 0], [1, 0], [1, 1], [0, 0.5]]


def test_corners():
    assert zones.written(BOX) == "0,0,1,0,1,1,0,0.5"  # never "1.0": Frigate would read pixels
    assert zones.points("0,0,1,0,1,1,0,0.5") == zones.points(["0,0", "1,0", "1,1", "0,0.5"]) == [[0, 0], [1, 0], [1, 1], [0, 0.5]]
    assert zones.points("10,10,300,10,300,300") is None and zones.points("x") is None and zones.points(None) is None and zones.points("0,0,1") is None
    for bad in (None, BOX[:2], [[0, 0], [1, 0], [1, 2]], [[0, 0], [1, 0], ["1", 1]], [[0, 0], [1, 0], [True, 1]], [[0, 0], [0.01, 0], [0.01, 0.01]], [[0.5, 0.5]] * 21, [[0, 0], [1, 0], [float("nan"), 1]]):
        with pytest.raises(ValueError):
            zones.written(bad)


def test_an_area_that_frigate_needs_is_known():
    cam = {"zones": {"a": {"coordinates": "0,0,1,0,1,1"}, "b": {}, "c": {"enabled": False}}, "review": {"alerts": {"required_zones": ["a"]}}, "profiles": {"night": {"zones": {"b": {}}}}}
    assert [(z["id"], z["needed"], z["on"]) for z in zones.listed({"cameras": {"x": cam}}, "x")] == [("a", True, True), ("b", True, True), ("c", False, False)]
    assert zones.inside([], {}, []) and zones.inside(["a"], {"a": 1}, ["a"]) and not zones.inside(["a"], {"a": 1}, ["b"]) and zones.inside(["gone"], {"a": 1}, [])


def test_entering_an_area_is_news_again():
    w = Watch()
    w.take(_ev(), 0, True)
    first = w.wait(9, True)
    assert _kinds(first) == [("unknown", False)] and first[0]["zones"] == []
    assert w.take(_ev(), 10, True) == []
    second = w.take(_ev(entered_zones=["path"]), 11, True)
    assert _kinds(second) == [("unknown", False)] and second[0]["zones"] == ["path"] and w.take(_ev(entered_zones=["path"]), 12, True) == []
    assert _kinds(w.take(_ev(entered_zones=["path"], sub_label=["Dana", 0.9]), 13, True)) == [("known", True)]


def test_the_choice_for_one_camera():
    good = {"u": {"categories": {"nvr": True}, "nvr": {"kinds": ["unknown"]}, "nvr_each": {"gate": {"kinds": ["car", "off"], "zones": ["p", "p"]}, "yard": {"kinds": [], "zones": []}, "hall": {"kinds": None, "zones": []}}}}
    conf = validate_user_notify(good)["u"]
    assert conf["nvr_each"] == {"gate": {"kinds": ["car", "off"], "zones": ["p"]}, "yard": {"kinds": [], "zones": []}}
    c = camera_choice(conf)
    assert for_camera(c, "gate") == (["car", "off"], ["p"]) and for_camera(c, "yard") == ([], []) and for_camera(c, "hall") == (["unknown"], []) == for_camera(c, "")
    for bad in ([], {"../x": {}}, {"gate": {"kinds": ["disk"]}}, {"gate": {"zones": [1]}}, {"gate": {"x": 1}}, {"gate": 1}):
        with pytest.raises(ConfigError):
            validate_user_notify({"u": {"nvr_each": bad or [1]}})


def test_a_scenario_waits_for_an_area():
    spec = scenes.valid({"what": "person"})
    assert scenes.fits(spec, "gate", "person", "", None, False, None, []) and scenes.fits(spec, "gate", "person", "", None, False, ["p"], ["p", "q"]) and not scenes.fits(spec, "gate", "person", "", None, False, ["p"], ["q"])
    item = {"id": "s", "name": "x", "trigger": {"type": "manual"}, "actions": [{"entity_id": "light.a", "op": "on"}], "camera": {"what": "person", "zones": {"gate": ["p"], "yard": []}}}
    kept = validate_scenarios([item])[0]
    assert "zones" not in kept["camera"] and kept["camera_zones"] == {"gate": ["p"]} and validate_scenarios([kept])[0] == kept
    assert "camera_zones" not in validate_scenarios([{**kept, "camera": {**kept["camera"], "zones": None}}])[0]
    with pytest.raises(ConfigError):
        validate_scenarios([{**item, "camera": {"what": "person", "zones": {"gate": "p"}}}])


async def test_areas_are_drawn_changed_and_deleted(hass, hass_ws_client, hass_read_only_access_token, nvr):  # noqa: F811
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    user = Client(await hass_ws_client(hass, hass_read_only_access_token))
    assert (await user("nvr/zones", camera="gate"))["error"]["code"] == "unauthorized"
    assert [z["name"] for z in (await admin("nvr/zones", camera="gate"))["result"]["zones"]] == ["drive way"] and not nvr.sets
    r = (await admin("nvr/zones", camera="gate", save={"name": " שביל  לדלת ", "points": BOX}))["result"]
    zid = r["zones"][1]["id"]
    assert r["zones"][1] == {"id": zid, "name": "שביל לדלת", "points": [[0, 0], [1, 0], [1, 1], [0, 0.5]], "on": True, "needed": False, "scenes": []}
    assert nvr.sets[-1] == {"config_data": {"cameras": {"gate": {"zones": {zid: {"friendly_name": "שביל לדלת", "coordinates": "0,0,1,0,1,1,0,0.5"}}}}}, "requires_restart": 0, "update_topic": "config/cameras/gate/zones"}
    assert hub.cams["gate"]["zones"][zid] == "שביל לדלת" and not hub.restart and len((await admin("nvr/admin"))["result"]["backups"]) == 1
    assert (await admin("nvr/zones", camera="gate", save={"name": "שביל לדלת", "points": BOX}))["error"]["code"] == "nvr_zone_name"
    assert (await admin("nvr/zones", camera="gate", save={"zone": zid, "name": "שביל", "points": BOX[:3]}))["result"]["zones"][1]["name"] == "שביל"
    for bad in ({"name": "x", "points": BOX[:2]}, {"name": "  ", "points": BOX}, {"zone": "nothing", "name": "x", "points": BOX}):
        assert (await admin("nvr/zones", camera="gate", save=bad))["error"]["code"] == "invalid"
    assert (await admin("nvr/zones", camera="nothing"))["error"]["code"] == "invalid"
    nvr.config["cameras"]["gate"]["review"] = {"alerts": {"required_zones": [zid]}}
    assert (await admin("nvr/zones", camera="gate", drop=zid))["error"]["code"] == "nvr_zone_needed"
    nvr.config["cameras"]["gate"].pop("review")
    runner = hass.data[DOMAIN]["runner"]
    row = {"id": "s", "name": "אור", "trigger": {"type": "manual"}, "actions": [{"entity_id": "light.a", "op": "on"}], "camera": {"what": "person", "zones": {"gate": [zid]}}}
    assert (await admin("scenarios/save", scenarios=[row]))["success"] and runner.all()[0]["camera_zones"] == {"gate": [zid]}
    assert (await admin("nvr/zones", camera="gate", drop=zid))["error"]["code"] == "nvr_zone_scene"
    assert (await admin("scenarios/save", scenarios=[]))["success"]
    assert [z["id"] for z in (await admin("nvr/zones", camera="gate", drop=zid))["result"]["zones"]] == ["drive_way"] and zid not in hub.cams["gate"]["zones"]


async def test_only_who_enters_the_area_is_told(hass, hass_ws_client, hass_admin_user, nvr):  # noqa: F811
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    calls, now = await _phone(hass, hass_admin_user.id, "dana"), time.time()
    each = {"gate": {"kinds": ["car"], "zones": ["drive_way"]}, "yard": {"kinds": [], "zones": []}}
    r = await admin("user_notify/set", categories={"nvr": True}, nvr={"kinds": ["car", "pet"], "each": each}, rules={"nvr": {"cooldown": 0}})
    assert r["result"]["nvr"]["each"] == each
    car = lambda eid, **kw: nvr.say("events", _ev(eid, kw.pop("label", "car"), start_time=now, frame_time=now + 1, **kw))  # noqa: E731
    await car("1.1-a")  # drives past in the street
    await car("1.2-a", camera="yard")
    await car("1.3-a", label="dog", entered_zones=["drive_way"])
    await car("1.1-a", entered_zones=["drive_way"])  # now it turned in
    await _until(lambda: calls)
    await car("1.1-a", entered_zones=["drive_way", "other"])
    await hass.async_block_till_done()
    assert [(c.data["data"]["tag"], c.data["message"].rpartition(",")[0]) for c in calls] == [("infinitix_nvr_1.1-a", "שער, drive way")]
    assert [a["id"] for a in hub.public(hass_admin_user)["alerts"]] == ["1.1-a"]
    await admin("user_notify/set", categories={})
    assert (await admin("user_notify/get"))["result"]["me"]["nvr"]["each"] == each  # another change leaves it alone
    await admin("nvr/zones", camera="gate", drop="drive_way")
    await car("1.4-a")  # the area is gone: the whole picture counts again
    await _until(lambda: len(calls) == 2)
