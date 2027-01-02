"""INFINITIX CAMERA against a stand-in server (tests/fake_frigate.py).  No real Frigate and no real camera takes part."""

import asyncio
import copy
import json
import logging
import time
from unittest.mock import patch

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix.camera import BACKUP_KEY, STORE_KEY, model
from custom_components.infinitix.camera.client import FrigateError, clean_url
from custom_components.infinitix.camera.vault import Vault, VaultLocked
from custom_components.infinitix.const import DOMAIN

from fake_frigate import CONFIG, FakeFrigate


@pytest.fixture
async def nvr(socket_enabled):
    f = await FakeFrigate().start()
    yield f
    await f.stop()


class Client:
    def __init__(self, ws):
        self.ws, self.n = ws, 0

    async def __call__(self, kind, **kw):
        self.n += 1
        await self.ws.send_json({"id": self.n, "type": f"infinitix/{kind}", **kw})
        while True:
            m = await self.ws.receive_json()
            if m["id"] == self.n and m["type"] == "result":
                return m


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, title="INFINITIX", data={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN]["camera"]


async def _until(what, seconds=5):
    for _ in range(seconds * 50):
        if what():
            return
        await asyncio.sleep(0.02)
    raise AssertionError("did not happen in time")


async def _connected(hass, hass_ws_client, nvr):
    hub = await _setup(hass)
    admin = Client(await hass_ws_client(hass))
    r = await admin("nvr/connect", url=nvr.url, user="infinitix", password="pw")
    assert r["success"], r
    await _until(lambda: hub.online)
    return hub, admin, r["result"]


@pytest.fixture(autouse=True)
def _own_key(hass, tmp_path):
    """Every test has a key of its own, away from the shared test configuration folder."""
    real = hass.config.path
    with patch.object(hass.config, "path", lambda *p: str(tmp_path.joinpath(*p)) if p[:1] == (".cache",) else real(*p)):
        yield tmp_path / ".cache" / "infinitix_camera.key"


# ---- pure -------------------------------------------------------------------------------------------------
def test_addresses():
    assert clean_url("192.168.1.5") == "https://192.168.1.5:8971" and clean_url("http://nvr.local:8971/") == "http://nvr.local:8971"
    for bad in ("", "ftp://x", "https://a:b@x", "https://x/path", "https://x?y=1", "https://x:99999999"):
        with pytest.raises(FrigateError):
            clean_url(bad)


def test_cameras_and_events():
    cams = model.cameras(CONFIG)
    assert list(cams) == ["gate", "yard"] and cams["gate"]["name"] == "שער" and (cams["gate"]["main"], cams["gate"]["sub"]) == ("gate", "gate_sub")
    assert (cams["yard"]["main"], cams["yard"]["sub"]) == ("yard", "yard")
    assert model.cameras({"cameras": {"a": {"live": {"streams": {"a": "a"}}}}})["a"]["main"] == ""  # no go2rtc stream: no live video is promised
    e = model.event({"id": "1.2-ab", "camera": "gate", "label": "person", "start_time": 5, "sub_label": "Dana", "data": {"sub_label_score": 0.913, "top_score": 0.8}})
    assert (e["name"], e["match"], e["score"], e["end"]) == ("Dana", 91, 80, None)
    assert model.event({"id": "1.2-ab", "camera": "g", "label": "person", "start_time": 5, "sub_label": "Dana", "data": {}})["match"] is None  # never invented
    assert model.event({"id": "../x", "start_time": 5}) is None


def test_lights_person_before_object_before_motion():
    x = model.Lights()
    ev = lambda eid, label, kind="update", **kw: {"type": kind, "after": {"id": eid, "camera": "gate", "label": label, **kw}}  # noqa: E731
    assert x.take("gate/motion", "ON", 0) and x.of("gate")["kind"] == "motion" and not x.take("gate/motion", "ON", 0)
    assert x.take("events", ev("1", "car"), 0) and x.of("gate") == {"kind": "object", "label": "car", "name": ""}
    assert x.take("events", ev("2", "person", sub_label=["Dana", 0.9]), 0) and x.of("gate") == {"kind": "person", "label": "person", "name": "Dana"}
    x.take("events", ev("2", "person", "end"), 0)
    assert x.take("events", ev("1", "car", stationary=True), 0) and x.of("gate")["kind"] == "motion"  # a parked car gives no light
    x.take("gate/motion", "OFF", 0)
    assert x.of("gate") is None and x.of("yard") is None


def test_detection_settings():
    now = model.detection(CONFIG)
    assert now["face"]["match"] == 90 and now["objects"]["car"] == {"on": True, "score": 70} and now["objects"]["dog"]["on"] is False
    face = {"enabled": True, "match": 85, "unknown": 90, "hits": 2, "area": 900, "model": "small"}
    assert model.face_update(face)["unknown_score"] == 0.84  # below the match, or nobody would ever be recognised
    for bad in ({"match": 60}, {"match": "90"}, {"match": True}, {"hits": 9}):
        with pytest.raises(ValueError):
            model.face_update({**face, **bad})
    assert model.objects_update({"person": {"score": 45}, "car": {"on": False}, "dog": {"on": True}}, CONFIG, None) == {"track": ["person", "dog"], "filters": {"person": {"threshold": 0.45, "min_score": 0.45}}}
    with pytest.raises(ValueError):
        model.objects_update({"person": {"on": False}, "car": {"on": False}}, CONFIG, None)
    with pytest.raises(ValueError):
        model.objects_update({"dragon": {"on": True}}, CONFIG, None)


# ---- through Home Assistant -------------------------------------------------------------------------------
async def test_off_until_connected(hass, hass_ws_client, hass_client):
    hub = await _setup(hass)
    admin = Client(await hass_ws_client(hass))
    assert (await admin("get_config"))["result"]["nvr"] is False and hub.client is None
    assert (await admin("nvr/set", enabled=True))["error"]["code"] == "nvr_address"
    assert (await (await hass_client()).get("/api/infinitix/nvr/now/gate")).status == 404


async def test_connect_checks_first_and_keeps_secrets(hass, hass_ws_client, nvr, hass_storage, caplog):
    caplog.set_level(logging.DEBUG)
    hub = await _setup(hass)
    admin = Client(await hass_ws_client(hass))
    bad = await admin("nvr/connect", url=nvr.url, user="infinitix", password="wrong-PW-1")
    assert bad["error"]["code"] == "nvr_login" and hub.data["server"] is None
    nvr.role = "viewer"
    assert (await admin("nvr/connect", url=nvr.url, user="infinitix", password="pw"))["error"]["code"] == "nvr_role" and hub.data["server"] is None
    nvr.role, nvr.password = "admin", "sekret-PW-2"
    got = await admin("nvr/connect", url=nvr.url, user="infinitix", password="sekret-PW-2")
    assert got["success"] and len(got["result"]["server"]["pin"]) == 64 and got["result"]["old"] is False
    await _until(lambda: hub.online)
    assert "sekret-PW-2" not in json.dumps(got) + json.dumps((await admin("nvr/admin"))["result"]) + json.dumps((await admin("audit/list"))["result"])
    assert hub.data["server"]["password"] == "sekret-PW-2" and "sekret" not in json.dumps(hass_storage[STORE_KEY]) and "sealed" in hass_storage[STORE_KEY]["data"]["server"]["password"]
    ours = [r.getMessage() for r in caplog.records if r.name.startswith("custom_components.infinitix")]
    assert not [m for m in ours if "PW-1" in m or "PW-2" in m]
    nvr.version = "0.17.1"
    assert (await admin("nvr/connect", url=nvr.url, user="infinitix"))["result"]["old"] is True  # the saved password is used again
    assert (await admin("nvr/connect", url=nvr.url, user="somebody"))["error"]["code"] == "nvr_login"  # but never for another user or address
    hub.data["server"]["pin"] = "ab" * 32
    assert (await admin("nvr/connect", url=nvr.url, user="infinitix"))["error"]["code"] == "nvr_certificate"
    assert (await admin("nvr/connect", url=nvr.url, user="infinitix", trust=True))["success"]


async def test_a_changed_certificate_stops_it(hass, hass_ws_client, nvr):
    hub, _admin, _ = await _connected(hass, hass_ws_client, nvr)
    await hub.async_stop()
    hub.data["server"]["pin"] = "ab" * 32
    before = len(nvr.seen)
    hub.async_start()
    await _until(lambda: hub.error == "certificate")
    assert not hub.online and len(nvr.seen) == before  # the password was not even sent


async def test_lights_arrive_and_reconnect(hass, hass_ws_client, nvr):
    hub, _admin, _ = await _connected(hass, hass_ws_client, nvr)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "infinitix/nvr/subscribe"})
    assert (await ws.receive_json())["success"]
    first = (await ws.receive_json())["event"]
    assert [c["id"] for c in first["cameras"]] == ["gate", "yard"] and first["cameras"][0]["light"] is None and first["online"]
    await nvr.say("events", {"type": "new", "after": {"id": "9.1-a", "camera": "gate", "label": "person"}})
    assert (await asyncio.wait_for(ws.receive_json(), 5))["event"]["cameras"][0]["light"]["kind"] == "person"
    for feed in list(nvr.feeds):
        await feed.close()
    await _until(lambda: not hub.online)
    assert hub.lights.of("gate") is None
    await _until(lambda: hub.online, 8)


async def test_every_camera_is_checked_for_every_person(hass, hass_ws_client, hass_client, hass_read_only_access_token, hass_read_only_user, nvr):
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    uid = hass_read_only_user.id
    user, web = Client(await hass_ws_client(hass, hass_read_only_access_token)), await hass_client(hass_read_only_access_token)
    # nothing by default
    assert (await user("nvr/live", camera="gate"))["error"]["code"] == "unauthorized"
    assert (await user("nvr/events"))["error"]["code"] == "unauthorized" and (await web.get("/api/infinitix/nvr/now/gate")).status == 404
    for cmd, kw in (("nvr/admin", {}), ("nvr/connect", {"url": "x", "user": "x"}), ("nvr/set", {"enabled": False}), ("nvr/detection", {})):
        assert (await user(cmd, **kw))["error"]["code"] == "unauthorized", cmd
    # live pictures, one camera
    await admin("permissions/set", user_id=uid, perms={"cameras": True})
    await admin("nvr/set", viewers={"camera": "gate", "users": []})
    assert [c["id"] for c in hub.public(hass_read_only_user)["cameras"]] == ["yard"]
    assert (await web.get("/api/infinitix/nvr/now/yard")).status == 200 and (await web.get("/api/infinitix/nvr/now/gate")).status == 404
    assert (await user("nvr/live", camera="gate"))["error"]["code"] == "invalid" and (await user("nvr/live", camera="yard"))["success"]
    assert (await web.get("/api/infinitix/nvr/event/2.1-yard")).status == 404  # recordings are a permission of their own
    # recordings too
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": True})
    rows = (await user("nvr/events", cameras=["gate", "yard"]))["result"]["events"]
    assert [e["camera"] for e in rows] == ["yard"]
    assert (await web.get("/api/infinitix/nvr/event/2.1-yard")).status == 200 and (await web.get("/api/infinitix/nvr/event/3.1-gate")).status == 404
    assert (await user("nvr/play", camera="gate", start=100, end=110))["error"]["code"] == "invalid"
    url = (await user("nvr/play", camera="yard", start=100, end=110))["result"]["mp4"]
    assert await (await web.get(url)).read() == b"mp4-bytes"
    live = (await user("nvr/live", camera="yard"))["result"]["url"]
    # taking the permission away works at once, also for addresses that were already given out
    await admin("nvr/set", viewers={"camera": "yard", "users": []})
    assert (await web.get(url)).status == 404 and (await web.get(live)).status == 404


async def test_live_video_passes_through(hass, hass_ws_client, hass_client_no_auth, nvr):
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    url = (await admin("nvr/live", camera="gate"))["result"]["url"]
    web = await hass_client_no_auth()
    ws = await web.ws_connect(url)
    await ws.send_str('{"type":"webrtc/offer","value":"x"}')  # not passed on
    await ws.send_str('{"type":"mse","value":"avc1.640029"}')
    assert "avc1" in (await ws.receive_json())["value"] and await ws.receive_bytes() == b"init" and await ws.receive_bytes() == b"frag"
    await ws.close()
    assert ("GET", "/live/mse/api/ws", {"src": "gate_sub"}) in nvr.seen
    assert (await web.get(url)).status == 404  # one ticket, one connection
    assert (await web.get("/api/infinitix/nvr/live/nonsense")).status == 404


async def test_recordings(hass, hass_ws_client, hass_client_no_auth, nvr):
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    r = (await admin("nvr/events", limit=2))["result"]
    assert [e["id"] for e in r["events"]] == ["3.1-gate", "2.1-yard"] and r["more"] and r["events"][0]["match"] == 94
    assert [e["id"] for e in (await admin("nvr/events", label="car"))["result"]["events"]] == ["1.1-gate"]
    assert [e["id"] for e in (await admin("nvr/events", name="Shalom"))["result"]["events"]] == ["3.1-gate"]
    for a, b in ((10, 10), (10, 5), (0, 99999)):
        assert (await admin("nvr/play", camera="gate", start=a, end=b))["error"]["code"] == "invalid"
    urls = (await admin("nvr/play", camera="gate", start=100.25, end=130))["result"]
    web = await hass_client_no_auth()
    assert "#EXTM3U8" in await (await web.get(urls["hls"])).text()
    assert await (await web.get(urls["hls"].replace("master.m3u8", "seg-1.m4s"))).read() == b"segment"
    assert ("GET", "/vod/gate/start/100.25/end/130.0/master.m3u8", {}) in nvr.seen
    for evil in ("..%2f..%2fapi%2fconfig", "config", "a.json"):
        assert (await web.get(urls["hls"].replace("master.m3u8", evil))).status in (400, 404)


async def test_detection_is_backed_up_checked_and_put_back(hass, hass_ws_client, nvr, hass_storage):
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    face = {**(await admin("nvr/detection"))["result"]["face"], "match": 80, "unknown": 70}
    r = await admin("nvr/detection", face=face)
    assert r["result"]["face"]["match"] == 80 and r["result"]["restart"] is False  # Frigate takes a new threshold while running
    assert nvr.sets[-1]["update_topic"] == "config/face_recognition" and nvr.sets[-1]["config_data"]["face_recognition"]["recognition_threshold"] == 0.8
    saved = hass_storage[BACKUP_KEY]["data"]
    assert "SECRET-CAMERA" not in json.dumps(saved) + json.dumps((await admin("nvr/admin"))["result"]) and (await _hub._backups())[0]["text"] == nvr.raw
    r = await admin("nvr/detection", camera="yard", objects={"person": {"score": 80}, "dog": {"on": True}})
    assert nvr.sets[-1]["config_data"] == {"cameras": {"yard": {"objects": {"track": ["person", "dog"], "filters": {"person": {"threshold": 0.8}}}}}} and r["result"]["restart"] is True
    nvr.refuse = "Your configuration is invalid"
    r = await admin("nvr/detection", face=face)
    assert r["error"]["code"] == "nvr_refused" and "invalid" in r["error"]["message"]
    nvr.refuse, old = "", nvr.raw
    nvr.raw = "changed: true\n"
    assert (await admin("nvr/set", restore=saved[0]["at"]))["success"] and nvr.raw == old
    assert (await admin("nvr/set", restart=True))["result"]["restart"] is False
    assert (await admin("nvr/detection", face={"match": 10}))["error"]["code"] == "invalid"


async def test_wall_switch_and_forget(hass, hass_ws_client, nvr, hass_storage):
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    assert (await admin("nvr/wall", n=8, order=["yard", "gate", "nope", "yard"]))["success"]
    assert list(hub.data["walls"].values()) == [{"n": 8, "order": ["yard", "gate"]}]
    assert not (await admin("nvr/wall", n=7, order=[]))["success"]
    assert (await admin("nvr/set", enabled=False))["result"]["enabled"] is False and hub.client is None
    assert (await admin("nvr/set", enabled=True))["success"]
    await _until(lambda: hub.online)
    assert (await admin("nvr/set", forget=True))["result"]["server"] is None and STORE_KEY not in hass_storage and BACKUP_KEY not in hass_storage


# ---- encryption -------------------------------------------------------------------------------------------
async def test_an_older_readable_password_is_encrypted_at_once(hass, hass_storage, _own_key, nvr):
    server = {"url": nvr.url, "user": "infinitix", "password": "plain-PW-9", "pin": ""}
    hass_storage[STORE_KEY] = {"version": 1, "key": STORE_KEY, "data": {"enabled": False, "server": server, "viewers": {"gate": ["u"]}, "walls": {}}}
    hass_storage[BACKUP_KEY] = {"version": 1, "key": BACKUP_KEY, "data": [{"at": "x", "text": nvr.raw}]}
    hub = await _setup(hass)
    assert hub.data["server"]["password"] == "plain-PW-9" and hub.data["viewers"] == {"gate": ["u"]}
    assert "plain-PW-9" not in json.dumps(hass_storage[STORE_KEY]) and "SECRET-CAMERA" not in json.dumps(hass_storage[BACKUP_KEY])
    assert (await hub._backups())[0]["text"] == nvr.raw
    assert _own_key.stat().st_mode & 0o777 == 0o600 and len(_own_key.read_bytes()) == 32


async def test_it_survives_a_restart_and_asks_again_without_the_key(hass, hass_ws_client, nvr, _own_key, hass_storage):
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    await admin("nvr/detection", face={**(await admin("nvr/detection"))["result"]["face"], "match": 85})
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert await hass.config_entries.async_reload(entry.entry_id)
    hub = hass.data[DOMAIN]["camera"]
    await _until(lambda: hub.online)
    # a backup restored on another machine: the files are there, the key is not
    sealed = hass_storage[STORE_KEY]["data"]["server"]["password"]
    _own_key.unlink()
    seen = len(nvr.seen)
    assert await hass.config_entries.async_reload(entry.entry_id)
    hub = hass.data[DOMAIN]["camera"]
    got = (await admin("nvr/admin"))["result"]
    assert got["error"] == "key" and got["backups"] == [] and hub.client is None and len(nvr.seen) == seen
    await admin("nvr/set", enabled=False)  # saving something else does not destroy what may still be opened with the old key
    assert hass_storage[STORE_KEY]["data"]["server"]["password"] == sealed
    assert (await admin("nvr/connect", url=nvr.url, user="infinitix"))["error"]["code"] == "nvr_login"
    assert (await admin("nvr/connect", url=nvr.url, user="infinitix", password="pw"))["success"]
    await _until(lambda: hub.online)
    assert (await admin("nvr/set", forget=True))["success"] and not _own_key.exists()


def test_a_changed_or_swapped_secret_is_refused(hass, tmp_path):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    v = Vault(hass)
    v._aes = AESGCM(b"k" * 32)
    box = v.seal("x", "password")
    assert v.unseal(box, "password") == "x" and v.seal("x", "password") != box
    for raw, what in ((box, "backup"), ({"sealed": box["sealed"][:-4] + "AAA="}, "password"), ({"sealed": "?"}, "password"), ({}, "password"), (None, "password")):
        with pytest.raises(VaultLocked):
            v.unseal(raw, what)


# ---- the recordings screen --------------------------------------------------------------------------------
def test_pieces_know_what_time_a_video_shows():
    rows = [{"start_time": a, "end_time": a + 10} for a in (100, 110, 120, 300, 310)]
    assert model.pieces(rows, 105, 315) == [[105, 130, 25], [300, 315, 15]]  # two pieces: 40 seconds of video for 210 of the clock
    assert model.pieces([], 0, 10) == [] and model.pieces(rows, 130, 300) == []
    assert model.gaps([{"start_time": 0, "end_time": 50}, {"start_time": 90, "end_time": 95}], 20, 92) == [[20, 50], [90, 92]]
    assert model.movement([{"start_time": 1, "motion": 2.0}, {"start_time": 2, "motion": 64.4}]) == [[2, 64]]


def test_recording_settings():
    now = model.recording(CONFIG, ["gate"])
    assert now == {"always": 3, "motion": 0, "object": 10, "before": 5, "after": 5, "mixed": False}
    assert model.recording(CONFIG, ["gate", "yard"])["mixed"] is True
    new = model.recording_update({"always": 0, "motion": 7, "object": 14, "before": 5, "after": 10})
    assert new["enabled"] and new["motion"] == {"days": 7} and new["alerts"] == {"pre_capture": 5, "post_capture": 10, "retain": {"days": 14}} == new["detections"]
    assert model.recording_update({"always": 0, "motion": 0, "object": 0}) == {"enabled": False}
    for bad in ({"always": -1}, {"motion": 999}, {"before": 61}, {"after": "x"}, {"object": True}):
        with pytest.raises(ValueError):
            model.recording_update({"always": 1, "motion": 1, "object": 1, "before": 5, "after": 5, **bad})


async def test_a_day_of_recordings(hass, hass_ws_client, hass_client_no_auth, nvr):
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    now = time.time()
    nvr.holes = [(now - 3600, now - 1800)]
    days = (await admin("nvr/days", camera="gate", zone="Asia/Jerusalem"))["result"]
    assert len(days) == 3 and not (await admin("nvr/days", camera="gate", zone="Mars/Base"))["success"]
    day = (await admin("nvr/day", camera="gate", start=now - 7200, end=now + 7200))["result"]
    assert [round(x - now) for x in day["gaps"][0]] in ([-3600, -1800], [-3601, -1801]) and day["motion"] and all(t < now for t, _ in day["motion"])
    assert [e["id"] for e in day["events"]] == ["3.1-gate", "2.1-yard", "1.1-gate"]  # the log is of all cameras
    assert (await admin("nvr/day", camera="gate", start=now + 9000, end=now + 9900))["result"]["events"] == []
    for a, b in ((now, now), (now - 200000, now), (now, now - 5)):
        assert (await admin("nvr/day", camera="gate", start=a, end=b))["error"]["code"] == "invalid"
    got = (await admin("nvr/play", camera="gate", start=now - 3700, end=now - 1900 - 0.5))["result"]
    assert len(got["pieces"]) == 1 and got["pieces"][0][1] <= now - 3590 and got["hls"]
    assert (await admin("nvr/play", camera="gate", start=now - 3000, end=now - 2500))["result"] == {"pieces": []}


async def test_downloading_is_a_permission_of_its_own(hass, hass_ws_client, hass_client_no_auth, hass_read_only_access_token, hass_read_only_user, nvr):
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    user, web, uid, now = Client(await hass_ws_client(hass, hass_read_only_access_token)), await hass_client_no_auth(), hass_read_only_user.id, time.time()
    span = {"camera": "gate", "start": now - 120, "end": now - 60}
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": True})
    assert (await user("nvr/play", **span))["success"] and (await user("nvr/day", **span))["success"]
    assert (await user("nvr/download", **span))["error"]["code"] == "unauthorized" and (await user("nvr/recording"))["error"]["code"] == "unauthorized"
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": False, "camera_download": True})
    assert (await user("nvr/download", **span))["error"]["code"] == "invalid"  # not without the recordings themselves
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": True, "camera_download": True})
    url = (await user("nvr/download", **span))["result"]["url"]
    r = await web.get(url)
    assert r.status == 200 and r.headers["Content-Disposition"].startswith('attachment; filename="gate_20') and await r.read() == b"mp4-bytes"
    assert (await web.get(url.replace("clip.mp4", "master.m3u8"))).status == 404
    assert any("nvr/download" in json.dumps(e) and "gate 20" in json.dumps(e) for e in (await admin("audit/list"))["result"]["entries"])
    assert (await user("nvr/download", camera="gate", start=now - 9000, end=now))["error"]["code"] == "invalid"
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": True, "camera_download": False})
    assert (await web.get(url)).status == 404


async def test_recording_settings_reach_frigate(hass, hass_ws_client, nvr):
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    want = {"always": 2, "motion": 7, "object": 14, "before": 5, "after": 10}
    r = (await admin("nvr/recording", set=want))["result"]
    assert r == {**want, "mixed": False, "restart": False}
    job = nvr.sets[-1]
    assert job["update_topic"] == "config/cameras/*/record" and set(job["config_data"]["cameras"]) == {"gate", "yard"}
    assert nvr.config["cameras"]["gate"]["record"]["alerts"]["retain"] == {"days": 14, "mode": "motion"}  # what we do not know stays
    assert len((await admin("nvr/admin"))["result"]["backups"]) == 1
    r = (await admin("nvr/recording", camera="yard", set={**want, "always": 0, "motion": 0, "object": 0}))["result"]
    assert r["restart"] is True and nvr.sets[-1]["config_data"] == {"cameras": {"yard": {"record": {"enabled": False}}}} and "update_topic" not in nvr.sets[-1]
    assert (await admin("nvr/recording"))["result"]["mixed"] is True
    assert (await admin("nvr/recording", camera="nope"))["error"]["code"] == "invalid" and (await admin("nvr/recording", set={"always": 1}))["error"]["code"] == "invalid"


def _past(hours, mb=100.0):
    """Recordings of 600 seconds that overlap the next one a little, as Frigate's do; they start `hours` ago, at a full hour."""
    first = (time.time() // 3600 - hours) * 3600
    return [[first + i * 600, first + i * 600 + 600.04, mb] for i in range(hours * 6)]


def test_what_may_be_deleted():
    rows = [{"start_time": i * 10.0, "end_time": i * 10 + 10.05, "segment_size": 2} for i in range(6)]
    assert model.runs(rows, [], 0, 60) == [(0.01, 60.04, 12)]
    got = model.runs(rows, [(21, 29)], 0, 50)  # the third stays, and so does the one that begins after the hour
    assert got == [(0.01, 19.99, 4), (30.06, 49.99, 4)]
    gone = lambda a, b: [i for i, r in enumerate(rows) if r["start_time"] <= b and r["end_time"] >= a]  # noqa: E731
    assert [gone(a, b) for a, b, _ in got] == [[0, 1], [3, 4]]


async def test_recycling_keeps_space_free(hass, hass_ws_client, nvr, hass_storage):
    hub, admin, first = await _connected(hass, hass_ws_client, nvr)
    nvr.past = {"gate": _past(30), "yard": _past(20)}  # 30 GB
    nvr.other = 35000.0
    assert first["recycle"]["on"] is False and first["recycle"]["gb"] == 10  # deletes, so it is off until someone wants it
    kept = nvr.past["gate"][8]
    nvr.events.append({**nvr.make("9.1-gate", "gate", "person", kept[0] + 100), "retain_indefinitely": True})
    newest = {c: [x for x in rows if x[0] > time.time() - 3 * 3600] for c, rows in nvr.past.items()}
    r = (await admin("nvr/set", recycle={"on": True, "gb": 10}))["result"]["recycle"]
    assert r["disk"]["free"] == 5000 and hass_storage[STORE_KEY]["data"]["recycle"] == {"on": True, "gb": 10}
    assert await hub.recycler.round() is True and hub.recycler.state == "ok"
    await hub.disk()
    assert 11264 <= nvr.disk["free"] < 11264 + 2000  # the threshold and a little more, not everything
    assert kept in nvr.past["gate"] and min(x[0] for x in nvr.past["yard"]) >= min(x[0] for x in nvr.past["gate"] if x != kept) - 3600  # the oldest of all cameras
    before = copy.deepcopy(nvr.past)
    assert await hub.recycler.round() is False  # waits for a new measurement
    assert await hub.recycler.round() is True and nvr.past == before
    hub.recycler.__init__(hub)
    nvr.other = 5000.0  # something else fills the disk
    await hub.recycler.round()
    assert hub.recycler.state == "stuck" and kept in nvr.past["gate"]
    assert all(x in nvr.past[c] for c, rows in newest.items() for x in rows)
    assert (await admin("nvr/admin"))["result"]["recycle"]["state"] == "stuck"
    assert any(e["action"] == "nvr/recycle" for e in hass.data[DOMAIN]["audit"].entries)


async def test_recycling_does_not_trust_an_old_measurement(hass, hass_ws_client, nvr):
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    nvr.past, nvr.disk["free"] = {"gate": _past(40)}, 5000.0
    await admin("nvr/set", recycle={"on": True, "gb": 10})
    await hub.recycler.round()
    left = len(nvr.past["gate"])
    with patch.object(type(hub), "disk", return_value={"free": 5000.0, "total": 200000.0, "at": 7}):
        for _ in range(4):
            assert await hub.recycler.round() is False
    assert len(nvr.past["gate"]) == left


async def test_recycling_settings_are_checked(hass, hass_ws_client, hass_read_only_access_token, nvr):
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    for bad in ({"on": True, "gb": 1}, {"on": True}, {"on": True, "gb": 150}):  # 150 of 195 GB would empty the disk
        assert not (await admin("nvr/set", recycle=bad))["success"]
    user = Client(await hass_ws_client(hass, hass_read_only_access_token))
    assert not (await user("nvr/set", recycle={"on": True, "gb": 10}))["success"] and hub.data["recycle"]["on"] is False


def test_previews_are_taken_only_from_their_own_camera():
    rows = [{"src": s, "start": 1, "end": 2} for s in ("/clips/previews/gate/1.0-2.5.mp4", "/clips/previews/yard/1.0-2.5.mp4", "/clips/previews/gate/../../x.mp4", "/recordings/gate/1.0-2.0.mp4")]
    assert model.previews(rows, "gate") == [(1.0, 2.0, "/clips/previews/gate/1.0-2.5.mp4")]
    names = ["preview_gate-10.5.webp", "preview_gate-11.0.webp", "preview_gate-13.webp", "preview_gate-2-20.0.webp", "preview_yard-30.webp", "../x"]
    assert model.frames(names, "gate") == [(10.5, "preview_gate-10.5.webp"), (13.0, "preview_gate-13.webp")]


async def test_the_scene_under_the_live_pictures(hass, hass_ws_client, hass_client_no_auth, hass_read_only_access_token, hass_read_only_user, nvr):
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    web, now = await hass_client_no_auth(), time.time()
    nvr.bare, nvr.holes = "yard", [(now - 3600, now - 1800)]
    span = {"start": now - 7200, "end": now + 7200}
    got = (await admin("nvr/scene", cameras=["gate", "yard"], **span))["result"]
    gate, yard = got["cameras"]["gate"], got["cameras"]["yard"]
    assert len(gate["previews"]) in (2, 3) and yard["previews"] == [] and yard["frames"] == [] and len(gate["gaps"]) == 1 and len(got["events"]) == 3
    r = await web.get(f"{gate['base']}/p0.mp4")
    assert r.status == 200 and await r.read() == b"preview-bytes" and any(p.startswith("/clips/previews/gate/") for _, p, _ in nvr.seen)
    for bad in ("p99.mp4", "f99999.webp", "p0.webp", "clip.mp4", "master.m3u8", "x.mp4"):
        assert (await web.get(f"{gate['base']}/{bad}")).status == 404, bad
    if gate["frames"]:
        assert (await (await web.get(f"{gate['base']}/f0.webp")).read()).startswith(b"small:preview_gate-")
    for bad in ({"cameras": []}, {"cameras": ["gate", "gate"]}, {"cameras": ["nope"]}, {"start": now - 200000}):
        assert not (await admin("nvr/scene", **{"cameras": ["gate"], **span, **bad}))["success"], bad
    user, uid = Client(await hass_ws_client(hass, hass_read_only_access_token)), hass_read_only_user.id
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": False})
    assert (await user("nvr/scene", cameras=["gate"], **span))["error"]["code"] == "unauthorized"
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": True})
    url = (await user("nvr/scene", cameras=["gate"], **span))["result"]["cameras"]["gate"]["base"] + "/p0.mp4"
    assert (await web.get(url)).status == 200
    await admin("nvr/set", viewers={"camera": "gate", "users": []})
    assert (await web.get(url)).status == 404 and (await user("nvr/scene", cameras=["gate", "yard"], **span))["error"]["code"] == "invalid"


async def test_locking_makes_a_file_that_stays(hass, hass_ws_client, hass_client, hass_client_no_auth, hass_read_only_access_token, hass_read_only_user, nvr, hass_storage):
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    web, signed, now = await hass_client_no_auth(), await hass_client(), time.time()
    user, uid = Client(await hass_ws_client(hass, hass_read_only_access_token)), hass_read_only_user.id
    span = {"camera": "yard", "start": now - 405, "end": now - 380, "event": "2.1-yard"}
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": True})
    assert (await user("nvr/keep", **span))["error"]["code"] == "unauthorized"
    nvr.slow = 3
    got = (await admin("nvr/keep", **span))["result"]
    assert got == {"id": "yard_x1", "again": False} and next(e for e in nvr.events if e["id"] == "2.1-yard")["retain_indefinitely"] is True
    row = (await admin("nvr/kept"))["result"]["rows"][0]
    assert row["state"] == "busy" and row["event"] == "2.1-yard" and row["label"] == "person" and round(row["end"] - row["start"]) == 25
    assert (await admin("nvr/kept", open="yard_x1"))["error"]["code"] == "invalid"
    assert (await admin("nvr/kept"))["result"]["rows"][0]["state"] == "ready"
    assert (await admin("nvr/keep", **span))["result"] == {"id": "yard_x1", "again": True} and len(nvr.exports) == 1  # not twice
    assert next(e for e in (await admin("nvr/events"))["result"]["events"] if e["id"] == "2.1-yard")["locked"] is True
    url = (await user("nvr/kept", open="yard_x1"))["result"]["url"]
    r = await web.get(url)
    assert r.status == 200 and await r.read() == b"export-bytes" and "Content-Disposition" not in r.headers and (await web.get(url.replace("clip.mp4", "master.m3u8"))).status == 404
    assert (await user("nvr/kept", open="yard_x1", download=True))["error"]["code"] == "invalid" and (await user("nvr/unkeep", key="yard_x1"))["error"]["code"] == "unauthorized"
    url2 = (await admin("nvr/kept", open="yard_x1", download=True))["result"]["url"]
    assert (await web.get(url2)).headers["Content-Disposition"] == 'attachment; filename="yard_x1.mp4"'
    assert await (await signed.get("/api/infinitix/nvr/kept/yard_x1")).read() == b"export-thumb"
    nvr.exports["gate_ui"] = {**nvr.exports["yard_x1"], "id": "gate_ui", "camera": "gate", "name": "From Frigate", "date": now, "video_path": "/media/frigate/../etc/passwd"}
    rows = (await admin("nvr/kept"))["result"]["rows"]
    assert [(x["id"], x["state"]) for x in rows] == [("gate_ui", "failed"), ("yard_x1", "ready")] and rows[0]["name"] == "From Frigate"  # a path that is not an export is never opened
    await admin("nvr/set", viewers={"camera": "yard", "users": []})
    assert (await web.get(url)).status == 404 and [x["id"] for x in (await user("nvr/kept"))["result"]["rows"]] == ["gate_ui"]
    assert [x["id"] for x in (await admin("nvr/unkeep", key="yard_x1"))["result"]["rows"]] == ["gate_ui"]
    assert next(e for e in nvr.events if e["id"] == "2.1-yard")["retain_indefinitely"] is False and hass_storage[STORE_KEY]["data"]["kept"] == {}
    for bad in ({"start": now - 4000}, {"end": now - 500}, {"event": "1.1-gate"}, {"camera": "nope"}):
        assert not (await admin("nvr/keep", **{**span, **bad}))["success"], bad
    assert any(e["action"] == "nvr/keep" for e in hass.data[DOMAIN]["audit"].entries)
    hub.data["kept"]["yard_x9"] = {"camera": "yard", "start": now, "end": now + 1, "at": now - 60, "event": "", "label": "", "name": "", "by": ""}
    await admin("nvr/kept")
    assert "yard_x9" not in hub.data["kept"]  # somebody deleted it in Frigate


async def test_watched_is_counted_for_every_person(hass, hass_ws_client, hass_read_only_access_token, hass_read_only_user, nvr):
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    user = Client(await hass_ws_client(hass, hass_read_only_access_token))
    await admin("permissions/set", user_id=hass_read_only_user.id, perms={"cameras": True, "recordings": True})
    assert (await admin("nvr/seen"))["result"]["left"] == 3 and (await admin("nvr/seen", event="2.1-yard"))["result"]["left"] == 2
    assert [(e["id"], e["seen"]) for e in (await admin("nvr/events"))["result"]["events"]] == [("3.1-gate", False), ("2.1-yard", True), ("1.1-gate", False)]
    assert [e["id"] for e in (await admin("nvr/events", unseen=True))["result"]["events"]] == ["3.1-gate", "1.1-gate"]
    assert (await user("nvr/seen"))["result"]["left"] == 3  # another person
    assert (await admin("nvr/seen", all=True))["result"]["left"] == 0 and (await user("nvr/seen"))["result"]["left"] == 3
    me = hub.seen
    me.mark("x", [{"id": str(i), "start": time.time() + i} for i in range(700)])
    assert len(me.data["x"]["ids"]) == 500 and me.has("x", {"id": "5", "start": me.data["x"]["until"] - 1}) and not me.has("x", {"id": "n", "start": time.time() + 900})


async def test_a_server_without_encryption_is_told_apart(hass, hass_ws_client, socket_enabled):
    f = await FakeFrigate().start(tls=False)
    await _setup(hass)
    admin = Client(await hass_ws_client(hass))
    assert (await admin("nvr/connect", url=f"https://127.0.0.1:{f.port}", user="infinitix", password="pw"))["error"]["code"] == "nvr_plain"
    await f.stop()
    assert (await admin("nvr/connect", url=f"https://127.0.0.1:{f.port}", user="infinitix", password="pw"))["error"]["code"] == "nvr_network"
