"""Messages to phones about what the cameras recognised.  Frigate is the stand-in; no real phone takes part."""

import time

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.infinitix.camera.alerts import Watch
from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.validation import ConfigError, validate_user_notify
from test_camera_nvr import Client, _connected, _own_key, _until, nvr  # noqa: F401


def _ev(eid="1.1-a", label="person", kind="update", age=3, **over):
    return {"type": kind, "after": {"id": eid, "camera": "gate", "label": label, "sub_label": None, "start_time": 1000.0, "frame_time": 1000.0 + age, "position_changes": 1, "false_positive": False, **over}}


def _kinds(news):
    return [(n["kind"], n["again"]) for n in news]


def test_a_person_gets_time_to_be_recognised():
    w = Watch()
    assert w.take(_ev(kind="new"), 0, True) == [] and w.wait(5, True) == []
    assert _kinds(w.wait(8.1, True)) == [("unknown", False)] and w.wait(20, True) == []  # once
    assert _kinds(w.take(_ev(sub_label=["Dana", 0.93]), 21, True)) == [("known", True)]  # a name that came late corrects it, once
    assert w.take(_ev(sub_label=["Dana", 0.95]), 22, True) == [] and w.take(_ev(kind="end"), 23, True) == [] and not w.open
    w = Watch()
    assert w.take(_ev(), 0, True) == [] and _kinds(w.take(_ev(sub_label="Dana"), 1, True)) == [("known", False)]
    assert _kinds(Watch().take(_ev(), 0, False)) == [("unknown", False)]  # without face recognition nobody waits
    w = Watch()
    w.take(_ev(), 0, True)
    assert _kinds(w.take(_ev(kind="end"), 2, True)) == [("unknown", False)]  # gone before the time was over


def test_what_is_no_news():
    assert Watch().take(_ev(label="car", position_changes=0), 0, True) == []  # parked
    assert _kinds(Watch().take(_ev(label="car"), 0, True)) == [("car", False)] and _kinds(Watch().take(_ev(label="cat"), 0, True)) == [("pet", False)]
    assert Watch().take(_ev(label="car", age=500), 0, True) == []  # was there before the connection broke
    assert Watch().take(_ev(label="car", false_positive=True), 0, True) == [] and Watch().take(_ev(label="bird"), 0, True) == []
    for bad in (None, "ON", {}, {"after": None}, {"after": {}}):
        assert Watch().take(bad, 0, True) == []


def test_a_camera_without_a_picture_is_told_once():
    w = Watch()
    for t in range(0, 100, 10):  # Frigate tries again and again: "online" for a moment does not mean that it works
        w.health("gate", "detect", "offline", t)
        w.health("gate", "record", "offline", t + 1)
        w.health("gate", "detect", "online", t + 5)
        assert w.gone(t + 6) == []
    w.health("gate", "detect", "offline", 100)
    assert w.gone(101) == [("gate", "detect")] and w.gone(110) == []  # once, and not also that it does not record
    assert w.gone(200) == [] and not w.bad  # it held for a minute: back again
    for t in (300, 395):
        w.health("gate", "record", "offline", t)
    assert w.gone(396) == [("gate", "record")]
    w.health("yard", "detect", "offline", 400)
    w.health("yard", "detect", "disabled", 401)
    assert ("yard", "detect") not in w.bad


def test_the_choice_is_checked():
    good = {"u": {"categories": {"nvr": True}, "nvr": {"kinds": ["car", "unknown"], "cameras": ["b", "a", "a"], "picture": False}}}
    assert validate_user_notify(good)["u"]["nvr"] == {"kinds": ["unknown", "car"], "cameras": ["a", "b"], "picture": False}
    for bad in ({"kinds": ["motion"]}, {"cameras": ["../x"]}, {"picture": 1}, {"people": [1]}, {"people": "x"}, {"x": 1}, [], "x"):
        with pytest.raises(ConfigError):
            validate_user_notify({"u": {"nvr": bad}})
    assert "nvr" not in validate_user_notify({"u": {"categories": {"car": True}}})["u"]  # what 0.71 saved stays as it was


async def _phone(hass, uid, name):
    calls = async_mock_service(hass, "notify", f"mobile_app_{name}")
    MockConfigEntry(domain="mobile_app", title=name, data={"user_id": uid, "device_name": name}).add_to_hass(hass)
    return calls


async def test_a_message_with_a_picture_that_opens_the_recording(hass, hass_ws_client, hass_client_no_auth, hass_admin_user, nvr):  # noqa: F811
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    calls, web, now = await _phone(hass, hass_admin_user.id, "dana"), await hass_client_no_auth(), time.time()
    await nvr.say("events", _ev("5.5-x", "car", start_time=now, frame_time=now + 1))
    await nvr.say("gate/motion", "ON")
    me = (await admin("user_notify/get"))["result"]["me"]
    assert me["nvr"] == {"kinds": ["unknown", "off", "norec", "disk"], "cameras": None, "picture": True, "people": None, "each": {}} and [c["id"] for c in me["nvr_cameras"]] == ["gate", "yard"] and me["rules"]["nvr"]["cooldown"] == 5
    assert not calls  # off until this person switches it on
    await admin("user_notify/set", categories={"nvr": True}, nvr={"kinds": ["known", "car"]}, rules={"nvr": {"cooldown": 0}})
    await nvr.say("events", _ev("3.1-gate", sub_label=["Shalom", 0.94], start_time=now, frame_time=now + 1))
    await _until(lambda: calls)
    m = calls[0].data
    assert m["title"] == "Shalom" and m["message"].startswith("שער, ") and m["data"]["clickAction"] == m["data"]["url"] == "/infinitix?nvr=3.1-gate"
    r = await web.get(m["data"]["image"])
    assert r.status == 200 and (await r.read()).startswith(b"\xff\xd8") and any(p == "/api/events/3.1-gate/snapshot.jpg" for _, p, _ in nvr.seen)
    got = (await admin("nvr/event", event="3.1-gate"))["result"]
    assert got["camera"] == "gate" and got["name"] == "Shalom"
    await admin("user_notify/set", nvr={"picture": False, "cameras": ["yard"]})
    await nvr.say("events", _ev("6.1-x", "car", start_time=now, frame_time=now + 1))
    await nvr.say("events", _ev("6.2-x", "car", camera="yard", start_time=now, frame_time=now + 1))
    await _until(lambda: len(calls) == 2)
    assert calls[1].data["message"].startswith("yard") and "image" not in calls[1].data["data"]
    assert (await admin("nvr/event", event="6.2-x"))["result"]["camera"] == "yard"  # still going on: Frigate does not know it yet
    assert (await admin("nvr/event", event="9.9-nothing"))["error"]["code"] == "invalid"


async def test_only_people_who_may_see_it(hass, hass_ws_client, hass_client_no_auth, hass_read_only_access_token, hass_read_only_user, nvr):  # noqa: F811
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    user, uid, now = Client(await hass_ws_client(hass, hass_read_only_access_token)), hass_read_only_user.id, time.time()
    calls, web = await _phone(hass, uid, "noa"), await hass_client_no_auth()
    await admin("user_notify/set", user_id=uid, categories={"nvr": True}, nvr={"kinds": ["car"]}, rules={"nvr": {"cooldown": 5}})
    car = lambda eid, **kw: nvr.say("events", _ev(eid, "car", start_time=now, frame_time=now + 1, **kw))  # noqa: E731
    await car("1.1-a")
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": True})
    assert (await user("nvr/event", event="1.1-gate"))["success"]
    await car("1.2-a")
    await _until(lambda: calls)
    await car("1.3-a")  # the pause between alerts of this camera
    await car("1.4-a", camera="yard")
    await _until(lambda: len(calls) == 2)
    assert [c.data["data"]["tag"] for c in calls] == ["infinitix_nvr_1.2-a", "infinitix_nvr_1.4-a"]
    assert [a["id"] for a in hub.public(hass_read_only_user)["alerts"]] == ["1.2-a", "1.3-a", "1.4-a"]  # the bell has all of them
    picture = calls[0].data["data"]["image"]
    await admin("nvr/set", viewers={"camera": "gate", "users": []})
    assert (await web.get(picture)).status == 404 and [a["id"] for a in hub.public(hass_read_only_user)["alerts"]] == ["1.4-a"]
    assert (await user("nvr/event", event="1.1-gate"))["error"]["code"] == "invalid"


async def test_the_home_card_is_kept_per_person(hass, hass_ws_client, nvr):  # noqa: F811
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    r = await admin("prefs/set", prefs={"cams": {"on": True, "ids": ["gate", "../x", "yard", "a", "b", "c"], "shape": "z", "size": "l", "pos": 9}})
    assert r["result"]["prefs"]["cams"] == {"on": True, "ids": ["gate", "yard", "a", "b"], "shape": "grid", "size": "l", "pos": 2}
    assert (await admin("prefs/set", prefs={}))["result"]["prefs"]["cams"]["on"] is False


async def test_the_disk_is_watched(hass, hass_ws_client, hass_admin_user, nvr):  # noqa: F811
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    calls = await _phone(hass, hass_admin_user.id, "dana")
    await admin("user_notify/set", categories={"nvr": True}, rules={"nvr": {"cooldown": 0}})

    async def look():
        hub.storage._next = 0  # noqa: SLF001
        await hub.storage.tick()
        await hass.async_block_till_done()

    await look()
    assert not calls and hub.data["net"] is False
    nvr.disk["free"], nvr.mount = 9216.0, "nfs4"
    await look()
    await look()
    assert len(calls) == 1 and "כמעט מלא" in calls[0].data["title"] and calls[0].data["message"].startswith("נשארו 9 ") and "clickAction" not in calls[0].data["data"] and hub.data["net"] is True
    nvr.disk["free"], nvr.mount = 90000.0, "ext4"  # the network drive is gone: Frigate goes on, on the local disk
    await look()
    await look()
    assert len(calls) == 2 and "כונן הרשת" in calls[1].data["title"]
    assert (await admin("nvr/storage"))["result"]["was_network"] is True
    assert (await admin("nvr/storage", local=True))["result"]["was_network"] is False
    await admin("nvr/set", recycle={"on": True, "gb": 10})
    nvr.disk["free"] = 5000.0
    await look()
    assert len(calls) == 2  # recycling takes care of it
    hub.recycler.state = "stuck"
    await look()
    assert len(calls) == 3


async def test_what_is_on_the_disk(hass, hass_ws_client, hass_read_only_access_token, nvr):  # noqa: F811
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    nvr.usage = {"שער": {"usage": 5000.0, "bandwidth": 1200.0}, "yard": {"usage": None, "bandwidth": 0}}
    nvr.config["cameras"]["gate"]["record"] = {"enabled": True, "continuous": {"days": 3}, "motion": {"days": 5}}
    r = (await admin("nvr/storage"))["result"]
    gate, yard = r["cameras"]
    assert r["disk"]["total"] == 200000 and r["network"] is False and r["keep"] == 1200 and r["here"] is False
    assert gate["used"] == 5000 and gate["hour"] == 1200 and abs(gate["recorded"] - 1) < 0.01 and abs(gate["motion"] - 0.3) < 0.01 and abs(gate["object"] - 0.1) < 0.01 and gate["days"] == {"always": 3, "motion": 5, "object": 0}
    assert yard["motion"] is None and yard["used"] == 0
    user = Client(await hass_ws_client(hass, hass_read_only_access_token))
    assert not (await user("nvr/storage"))["success"]
