"""The people that the cameras recognise, against a stand-in server.  No real face and no real Frigate takes part."""

import base64
import time

from homeassistant.util import dt as dt_util
import pytest

from custom_components.infinitix import permissions
from custom_components.infinitix.camera import STORE_KEY, faces
from custom_components.infinitix.const import DOMAIN

from test_camera_alerts import _ev, _phone
from test_camera_nvr import Client, _connected, _own_key, _until, nvr  # noqa: F401

JPEG = base64.b64encode(b"\xff\xd8\xff\xe0picture").decode()


def _face(event, at, name="unknown", score=0.5):
    return f"{event}-{at}-{name}-{score}.webp"


def test_names():
    assert faces.clean_name("  נועה   כהן ") == "נועה כהן" and faces.clean_name("ג׳ורג׳") == "ג'ורג'" and faces.clean_name("O’Neil") == "O'Neil"
    for bad in ("", "  ", "a-b", "a/b", "..", "train", "Unknown", "x" * 41, "a,b", "'", "a\u202eb", None):
        with pytest.raises(ValueError):
            faces.clean_name(bad)


def test_what_frigate_writes_into_a_file_name():
    rows = faces.seen(["1700000000.123-ab1cd2-1700000005.5-unknown-0.0.webp", "1700000000.123-ab1cd2-1700000009.5-נועה כהן-0.8712.webp", "1700000000.1-ab1cd2-1700000001.5-Dan-9.1e-05.webp", "other.webp", "../x.webp", 5])
    assert [(r["event"], r["name"], r["match"]) for r in rows] == [("1700000000.123-ab1cd2", "נועה כהן", 87), ("1700000000.123-ab1cd2", "", 0), ("1700000000.1-ab1cd2", "Dan", 0)]


def test_who_may():
    class U:
        def __init__(self, uid="u", admin=False):
            self.id, self.is_admin = uid, admin

    who = lambda perms: permissions.may_manage_faces({"permissions": {"users": {"u": perms}}}, U())  # noqa: E731
    assert permissions.may_manage_faces({}, U(admin=True)) and who(dict(permissions.LEVELS["trusted"]))
    assert not who({}) and not who(dict(permissions.LEVELS["member"])) and not who({**permissions.LEVELS["member"], "cameras": True, "recordings": True})
    assert not who({**permissions.LEVELS["trusted"], "recordings": False}) and not who({**permissions.LEVELS["trusted"], "finance": False})  # a level of their own


async def test_people_are_added_corrected_and_forgotten(hass, hass_ws_client, hass_client, nvr, hass_storage):  # noqa: F811
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    now, web = time.time(), await hass_client()
    nvr.events += [nvr.make("1700000000.1-aaa111", "gate", "person", now - 30), nvr.make("1700000000.2-bbb222", "yard", "person", now - 20)]
    a, b, c, d = _face("1700000000.1-aaa111", now - 30), _face("1700000000.1-aaa111", now - 29, "Shalom", 0.83), _face("1700000000.2-bbb222", now - 20), _face("1600000000.9-zzz999", now - 10)
    nvr.faces["train"] = [a, b, c, d]
    got = (await admin("nvr/faces"))["result"]
    assert got["on"] is True and got["need"] == 90 and [(p["name"], len(p["images"])) for p in got["people"]] == [("Shalom", 3)]
    assert got["people"][0]["last"]["camera"] == "gate" and got["people"][0]["images"] == nvr.faces["Shalom"][::-1]
    assert [(s["id"], s["camera"], s["name"], s["match"]) for s in got["seen"]] == [(d, "", "", 50), (c, "yard", "", 50), (b, "gate", "Shalom", 83), (a, "gate", "", 50)]
    assert await (await web.get(f"/api/infinitix/nvr/face/train/{a}")).read() == b"face:" + a.encode()
    assert (await web.get("/api/infinitix/nvr/face/train/x.webp")).status == 404 and (await web.get(f"/api/infinitix/nvr/face/Nobody/{a}")).status == 404

    # somebody new has to have agreed
    edit = lambda do, **kw: admin("nvr/faces_edit", do=do, **kw)  # noqa: E731
    assert (await edit("learn", name="נועה כהן", files=[a]))["error"]["code"] == "invalid" and "נועה כהן" not in nvr.faces
    r = (await edit("learn", name="נועה כהן", files=[a, b], agreed=True, group="family"))["result"]
    assert len(nvr.faces["נועה כהן"]) == 2 and [s["id"] for s in r["seen"]] == [d, c] and next(p for p in r["people"] if p["name"] == "נועה כהן")["group"] == "family"
    kept = hass_storage[STORE_KEY]["data"]["people"]["נועה כהן"]
    assert kept["by"] and kept["at"] > now - 60
    pic = nvr.faces["נועה כהן"][0]
    assert (await web.get(f"/api/infinitix/nvr/face/נועה כהן/{pic}")).status == 200
    assert (await edit("learn", name="נועה כהן", files=[a]))["error"]["code"] == "invalid"  # it is not there any more

    # a picture from the phone; the answer of Frigate reaches the person
    assert (await edit("photo", name="נועה כהן", image=JPEG))["success"] and nvr.uploads[-1] == base64.b64decode(JPEG) and len(nvr.faces["נועה כהן"]) == 3
    nvr.nobody = True
    assert (await edit("photo", name="Dan", image=JPEG, agreed=True))["error"]["code"] == "nvr_noface" and "Dan" not in hub.data["people"]
    assert (await admin("nvr/face_test", image=JPEG))["error"]["code"] == "nvr_noface"
    nvr.nobody = False
    nvr.tokens.clear()  # signed out in the meantime: the picture is sent again
    assert (await admin("nvr/face_test", image=JPEG))["result"] == {"name": "Shalom", "match": 93, "need": 90}
    for bad in (base64.b64encode(b"GIF89a").decode(), "%%%", ""):
        assert (await admin("nvr/face_test", image=bad))["error"]["code"] == "invalid"

    # moving, renaming with the choices of people, correcting an event
    await admin("user_notify/set", nvr={"kinds": ["known"], "people": ["Shalom", "נועה כהן"]})
    assert (await edit("move", name="Shalom", to="נועה כהן", files=nvr.faces["Shalom"][:1]))["success"] and len(nvr.faces["Shalom"]) == 2
    assert (await edit("rename", name="Shalom", to="נועה כהן"))["error"]["code"] == "invalid" and (await edit("rename", name="Shalom", to="a/b"))["error"]["code"] == "invalid"
    assert (await edit("rename", name="Shalom", to="שלום"))["success"] and "Shalom" not in nvr.faces
    me = (await admin("user_notify/get"))["result"]["me"]
    assert me["nvr"]["people"] == ["נועה כהן", "שלום"] and me["nvr_people"] == ["נועה כהן", "שלום"]
    assert (await edit("fix", event="3.1-gate", name="נועה כהן"))["success"]
    fixed = (await admin("nvr/event", event="3.1-gate"))["result"]
    assert fixed["name"] == "נועה כהן" and fixed["match"] is None
    assert (await edit("fix", event="3.1-gate"))["success"] and (await admin("nvr/event", event="3.1-gate"))["result"]["name"] == ""
    assert (await edit("fix", event="3.1-gate", name="Nobody"))["error"]["code"] == "invalid"

    # deleting
    assert (await edit("drop", files=[c]))["success"] and nvr.faces["train"] == [d]
    assert (await edit("drop", name="שלום", files=["../../config.yml"]))["error"]["code"] == "invalid"
    assert (await edit("forget", name="נועה כהן"))["success"] and "נועה כהן" not in nvr.faces and "נועה כהן" not in hub.data["people"]
    assert (await admin("user_notify/get"))["result"]["me"]["nvr"]["people"] == ["שלום"]
    for bad in ("train", "..", "x/y"):
        assert (await edit("forget", name=bad))["error"]["code"] == "invalid"
    log = [e["action"] for e in hass.data[DOMAIN]["audit"].entries]
    assert {"nvr/faces_learn", "nvr/faces_forget", "nvr/faces_fix"} <= set(log) and JPEG not in str(list(hass.data[DOMAIN]["audit"].entries))


async def test_only_administrators_and_extended_members(hass, hass_ws_client, hass_client, hass_read_only_access_token, hass_read_only_user, nvr):  # noqa: F811
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    user, uid, now = Client(await hass_ws_client(hass, hass_read_only_access_token)), hass_read_only_user.id, time.time()
    web = await hass_client(hass_read_only_access_token)
    nvr.events.append(nvr.make("1700000000.1-aaa111", "gate", "person", now - 30))
    a, lost = _face("1700000000.1-aaa111", now - 30), _face("1600000000.9-zzz999", now - 10)
    nvr.faces["train"] = [a, lost]
    url, mine = f"/api/infinitix/nvr/face/train/{a}", f"/api/infinitix/nvr/face/Shalom/{nvr.faces['Shalom'][0]}"
    await admin("permissions/set", user_id=uid, perms={"cameras": True, "recordings": True})
    for kind, kw in (("nvr/faces", {}), ("nvr/faces_edit", {"do": "forget", "name": "Shalom"}), ("nvr/face_test", {"image": JPEG})):
        assert (await user(kind, **kw))["error"]["code"] == "unauthorized", kind
    assert (await web.get(url)).status == 404 and (await web.get(mine)).status == 404 and hub.public(hass_read_only_user)["faces"] is False and len(nvr.faces["Shalom"]) == 3
    await admin("permissions/set", user_id=uid, level="trusted")
    assert hub.public(hass_read_only_user)["faces"] is True
    assert [s["id"] for s in (await user("nvr/faces"))["result"]["seen"]] == [a]  # the other one belongs to no camera any more
    assert (await web.get(url)).status == 200 and (await web.get(mine)).status == 200
    assert (await user("nvr/faces_edit", do="drop", files=[lost]))["error"]["code"] == "invalid"
    await admin("nvr/set", viewers={"camera": "gate", "users": []})  # not this camera
    got = (await user("nvr/faces"))["result"]
    assert got["seen"] == [] and got["people"][0]["last"] is None and (await web.get(url)).status == 404
    assert (await user("nvr/faces_edit", do="learn", name="Shalom", files=[a]))["error"]["code"] == "invalid"
    assert (await user("nvr/faces_edit", do="fix", event="1.1-gate", name="Shalom"))["error"]["code"] == "invalid"


async def test_alerts_about_chosen_people(hass, hass_ws_client, hass_admin_user, nvr):  # noqa: F811
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    calls, now = await _phone(hass, hass_admin_user.id, "dana"), dt_util.utcnow().timestamp()
    await admin("user_notify/set", categories={"nvr": True}, nvr={"kinds": ["known"], "people": ["Noa"]}, rules={"nvr": {"cooldown": 0}})
    await nvr.say("events", _ev("7.1-x", sub_label=["Shalom", 0.94], start_time=now, frame_time=now + 1))
    await nvr.say("events", _ev("7.2-x", sub_label=["Noa", 0.94], start_time=now, frame_time=now + 1))
    await _until(lambda: calls)
    assert [c.data["title"] for c in calls] == ["Noa"]


async def test_recognition_that_is_off(hass, hass_ws_client, nvr):  # noqa: F811
    nvr.config["face_recognition"]["enabled"] = False
    _hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    assert (await admin("nvr/faces"))["result"]["on"] is False
