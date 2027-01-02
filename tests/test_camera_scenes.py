"""Scenarios that start from what a camera recognised, against a stand-in server.  No real camera takes part."""

from datetime import timedelta
import time
from unittest.mock import patch

from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant_custom_component.common import async_fire_time_changed, async_mock_service

from custom_components.infinitix.camera import scenes
from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.validation import ConfigError, validate_scenarios

from test_camera_alerts import _ev
from test_camera_nvr import Client, _connected, _own_key, _until, nvr  # noqa: F401


def _spec(**kw):
    return scenes.valid({"what": "unknown", **kw})


def _sc(sid="c1", camera=None, **kw):
    return {"id": sid, "name": sid, "enabled": True, "trigger": {"type": "manual"}, "actions": [{"entity_id": "light.a", "op": "on"}], "camera": {"what": "person", "pause": 0, **(camera or {})}, **kw}


def test_the_choice_is_checked():
    assert _spec() == {"what": "unknown", "people": None, "cameras": None, "match": 90, "when": "any", "from": "22:00", "to": "06:00", "pause": 5, "back": 0}
    assert _spec(what="known", people=["b", "a", "a"], cameras=["gate"])["people"] == ["a", "b"] and _spec(what="car", people=["a"])["people"] is None
    for bad in ({"what": "motion"}, {"what": None}, {"match": 100}, {"match": True}, {"when": "x"}, {"from": "25:00"}, {"pause": 7}, {"back": -1}, {"cameras": ["../x"]}, {"what": "known", "people": "a"}, {"x": 1}):
        with pytest.raises(ValueError):
            _spec(**bad)
    kept = validate_scenarios([_sc()])[0]
    assert kept["camera"]["what"] == "person" and kept["trigger"] == {"type": "manual"} and "camera" not in validate_scenarios([{**_sc(), "camera": None}])[0]
    for bad in ({"trigger": {"type": "time", "at": "07:00"}}, {"camera": {"what": "motion"}}, {"actions": [{"entity_id": "script.x", "op": "activate"}]}, {"actions": [{"entity_id": "scene.x", "op": "activate"}]}):
        with pytest.raises(ConfigError):
            validate_scenarios([{**_sc(), **bad}])


def test_what_fits():
    f = scenes.fits
    known = _spec(what="known", people=["Noa"], match=92)
    assert f(known, "gate", "person", "Noa", 0.93, False) and not f(known, "gate", "person", "Noa", 0.91, False) and not f(known, "gate", "person", "Dan", 0.99, False)
    assert not f(known, "gate", "person", "Noa", None, False) and not f(known, "gate", "person", "", None, True)  # a name without a percentage was typed by somebody
    assert f(_spec(what="known"), "gate", "person", "Dan", 0.95, False) and not f(_spec(what="known", people=[]), "gate", "person", "Dan", 0.95, False)  # nobody is not everybody
    assert f(_spec(), "gate", "person", "", None, True) and not f(_spec(), "gate", "person", "", None, False) and not f(_spec(), "gate", "person", "Noa", 0.9, True) and not f(_spec(), "gate", "car", "", None, True)
    assert f(_spec(what="pet", cameras=["yard"]), "yard", "pet", "", None, False) and not f(_spec(what="pet", cameras=["yard"]), "gate", "pet", "", None, False) and not f(_spec(what="pet", cameras=[]), "gate", "pet", "", None, False)
    night, day = _spec(when="hours"), _spec(when="hours", **{"from": "08:00", "to": "17:00"})
    assert [scenes.hour_fits(night, x, False) for x in ("21:59", "22:00", "03:00", "06:00")] == [False, True, True, False] and [scenes.hour_fits(day, x, True) for x in ("07:59", "08:00", "17:00")] == [False, True, False]
    assert scenes.hour_fits(_spec(when="dark"), "12:00", True) and not scenes.hour_fits(_spec(when="dark"), "23:00", False)


async def _home(hass, hass_ws_client, nvr, *rows):  # noqa: F811
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    for x in "ab":
        hass.states.async_set(f"light.{x}", "off")
    on = async_mock_service(hass, "light", "turn_on")
    r = await admin("scenarios/save", scenarios=list(rows))
    assert r["success"], r
    return hub, admin, on


async def _see(nvr, eid, label="person", **kw):  # noqa: F811
    now = time.time()
    await nvr.say("events", _ev(eid, label, start_time=now, frame_time=now + 1, **kw))


async def test_it_runs_once_for_every_visit(hass, hass_ws_client, nvr):  # noqa: F811
    hub, admin, on = await _home(hass, hass_ws_client, nvr, _sc("any"), _sc("off", enabled=False), _sc("yard", {"cameras": ["yard"], "pause": 60}), _sc("noa", {"what": "known", "people": ["Noa"], "match": 95}))
    await _see(nvr, "1.1-a", "car")
    await _see(nvr, "1.2-a", position_changes=0)  # it never moved
    await _see(nvr, "1.3-a")
    await _until(lambda: on)
    await _see(nvr, "1.3-a", sub_label=["Noa", 0.91])
    await _see(nvr, "1.3-a", sub_label=["Noa", 0.96])  # now it is sure enough
    await _until(lambda: len(on) == 2)
    await _see(nvr, "1.4-a", camera="yard")
    await _until(lambda: len(on) == 4)
    await _see(nvr, "1.5-a", camera="yard")  # the pause of the yard
    await _until(lambda: len(on) == 5)
    await hass.async_block_till_done()
    rows = {s["id"]: s for s in (await admin("scenarios/list"))["result"]["scenarios"]}
    assert len(on) == 5 and rows["off"]["last_run"] is None and rows["yard"]["last_run"]["reason"] == "camera: yard" and rows["noa"]["last_run"]["ran"]


async def test_unknown_needs_time_and_the_recognition_of_faces(hass, hass_ws_client, nvr):  # noqa: F811
    hub, _admin, on = await _home(hass, hass_ws_client, nvr, _sc("who", {"what": "unknown"}))
    await _see(nvr, "1.1-a")
    await _until(lambda: "1.1-a" in hub.alerts.watch.open)
    hub.scenes.tick()
    await hass.async_block_till_done()
    assert not on
    hub.faces = False
    hub.alerts.watch.open["1.1-a"]["since"] -= 20
    hub.scenes.tick()
    await hass.async_block_till_done()
    assert not on  # nobody can be told apart
    hub.faces = True
    hub.scenes.tick()
    await _until(lambda: on)
    await nvr.say("events", {**_ev("1.3-a", start_time=time.time(), frame_time=time.time() + 1)})
    await nvr.say("events", {**_ev("1.3-a", kind="end", start_time=time.time(), frame_time=time.time() + 1)})  # gone before the eight seconds
    await _until(lambda: len(on) == 2)


async def test_what_it_switched_on_goes_off_again(hass, hass_ws_client, nvr):  # noqa: F811
    two = [{"entity_id": "light.a", "op": "on"}, {"entity_id": "light.b", "op": "on"}]
    hub, _admin, on = await _home(hass, hass_ws_client, nvr, _sc("lit", {"back": 1}, actions=two))
    off = async_mock_service(hass, "homeassistant", "turn_off")
    hass.states.async_set("light.b", "on")  # somebody had it on before
    await _see(nvr, "1.1-a")
    await _until(lambda: len(on) == 2)
    await hass.async_block_till_done()
    hass.states.async_set("light.a", "on")
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=61))
    await hass.async_block_till_done()
    assert not off  # the person is still there
    hub.alerts.watch.open.clear()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=130))
    await hass.async_block_till_done()
    assert [c.data["entity_id"] for c in off] == ["light.a"] or [c.data["entity_id"] for c in off] == [["light.a"]]


async def test_rules_of_every_scenario_count_here_too(hass, hass_ws_client, nvr):  # noqa: F811
    hass.states.async_set("cover.gate", "closed", {"device_class": "gate"})
    day = (dt_util.now().weekday() + 1) % 7
    hub, admin, on = await _home(hass, hass_ws_client, nvr, _sc("day", days=[day]), _sc("dark", {"when": "dark"}))
    r = await admin("scenarios/save", scenarios=[_sc("gate", actions=[{"entity_id": "cover.gate", "op": "open"}])])
    assert r["error"]["code"] == "opening_blocked"
    opened = async_mock_service(hass, "cover", "open_cover")
    hass.data[DOMAIN]["manager"].data["scenarios"].append(validate_scenarios([_sc("gate", actions=[{"entity_id": "cover.gate", "op": "open"}])])[0])  # however it got there
    with patch("custom_components.infinitix.camera.scenes.is_up", return_value=True):
        await _see(nvr, "1.1-a")
        await _until(lambda: next(s for s in hass.data[DOMAIN]["manager"].data["scenarios"] if s["id"] == "gate")["last_run"])
        await hass.async_block_till_done()
    rows = {s["id"]: s["last_run"] for s in hass.data[DOMAIN]["manager"].data["scenarios"]}
    assert not opened and not on and rows["day"]["note"] == "skipped_day" and rows["dark"] is None and rows["gate"]["note"].startswith("blocked_opening")
    with patch("custom_components.infinitix.camera.scenes.is_up", return_value=False):
        await _see(nvr, "1.2-a")
        await _until(lambda: on)


async def test_only_the_technician_connects_and_only_viewers_see_when_it_ran(hass, hass_ws_client, hass_read_only_access_token, hass_read_only_user, nvr):  # noqa: F811
    hub, admin, on = await _home(hass, hass_ws_client, nvr, _sc("noa", {"what": "known", "people": ["Noa"]}, dashboard=True))
    user, uid = Client(await hass_ws_client(hass, hass_read_only_access_token)), hass_read_only_user.id
    await _see(nvr, "1.1-a", sub_label=["Noa", 0.96])
    await _until(lambda: on)
    await hass.async_block_till_done()
    shown = (await user("scenarios/list"))["result"]["scenarios"][0]
    assert shown["hidden"] and "camera" not in shown and shown["last_run"] is None and "Noa" not in str(shown)
    assert (await user("scenarios/quick_list"))["result"]["scenarios"][0]["last_run"] is None
    assert (await user("nvr/scene_test"))["error"]["code"] == "unauthorized"
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": True})
    assert (await user("scenarios/list"))["result"]["scenarios"][0]["camera"]["people"] == ["Noa"]
    with patch.object(hass_read_only_user.permissions, "check_entity", return_value=True):
        await user("scenarios/add", scenarios=[_sc("mine")])
        assert next(s for s in hass.data[DOMAIN]["manager"].data["scenarios"] if s["id"] == "mine").get("camera") is None
        await user("scenarios/save", scenarios=[_sc("mine"), _sc("mine2")])
    assert [s["id"] for s in hass.data[DOMAIN]["manager"].data["scenarios"] if s.get("camera")] == ["noa"]


async def test_the_last_day_and_names_that_change(hass, hass_ws_client, nvr):  # noqa: F811
    hub, admin, on = await _home(hass, hass_ws_client, nvr, _sc("one", {"what": "known", "people": ["Shalom"]}))
    info = (await admin("nvr/scene_test"))["result"]
    assert [c["id"] for c in info["cameras"]] == ["gate", "yard"] and info["people"] == ["Shalom"] and info["faces"] and "hits" not in info
    got = (await admin("nvr/scene_test", camera={"what": "known", "pause": 0}))["result"]
    assert [(h["id"], h["match"]) for h in got["hits"]] == [("3.1-gate", 94)] and got["count"] == 1
    assert [h["id"] for h in (await admin("nvr/scene_test", camera={"what": "unknown"}))["result"]["hits"]] == ["2.1-yard"]
    assert (await admin("nvr/scene_test", camera={"what": "known", "match": 95}))["result"]["count"] == 0 and (await admin("nvr/scene_test", camera={"what": "person", "pause": 15}))["result"]["count"] == 1
    assert (await admin("nvr/scene_test", camera={"what": "x"}))["error"]["code"] == "invalid" and not on
    people = lambda: hass.data[DOMAIN]["manager"].data["scenarios"][0]["camera"]["people"]  # noqa: E731
    assert (await admin("nvr/faces_edit", do="rename", name="Shalom", to="שלום"))["success"] and people() == ["שלום"]
    assert (await admin("nvr/faces_edit", do="forget", name="שלום"))["success"] and people() == []
