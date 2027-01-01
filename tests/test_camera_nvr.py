"""INFINITIX CAMERA against a stand-in server (tests/fake_frigate.py).  No real Frigate and no real camera takes part."""

import asyncio
import json
import logging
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
