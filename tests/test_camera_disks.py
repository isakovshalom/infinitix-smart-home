"""Another disk for the recordings.  The system and its disks are stand-ins: folders, and links in place of connected disks."""

import asyncio
import threading
from types import SimpleNamespace

import pytest

from custom_components.infinitix.camera import disks
from custom_components.infinitix.camera.disks import Failed
from test_camera_alerts import _phone
from test_camera_nvr import Client, _connected, _own_key, _until, nvr  # noqa: F401

GB = 1024**3


class System:
    """Does what the system does, as its source says: refuses a folder with files, leaves an empty one behind."""

    def __init__(self, tmp):
        self.media, self.tmp, self.calls, self.fail = tmp / "media", tmp, [], {}
        self.app, self.state = "started", {}
        self.media.mkdir()
        for name, text in {"clips/faces/Dana/a.webp": "face", "recordings/2027-01-02/10/gate/00.10.mp4": "video", "exports/x.mp4": "locked"}.items():
            f = self.media / "frigate" / name
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(text)
        for d in ("big", "usb"):
            (tmp / d).mkdir()
        (tmp / "big" / "family.txt").write_text("mine")
        self.mounts = [{"name": "NVR", "type": "disk", "usage": "media", "uuid": "big", "filesystem": "ntfs", "read_only": False}, {"name": "safe", "type": "disk", "usage": "backup", "uuid": "b2", "filesystem": "ext4", "read_only": False}]
        (self.media / "NVR").symlink_to(tmp / "big")

    def here(self):
        return True

    async def __call__(self, path, method="get", payload=None, seconds=0):
        self.calls.append(f"{method} {path}")
        for k, v in self.fail.items():
            if f"{method} {path}".startswith(k):
                if v == "hang":
                    await asyncio.sleep(999)
                raise Failed("host", v)
        if path == "/mounts" and method == "get":
            return {"mounts": [{**m, "state": self.state.get(m["name"], "active")} for m in self.mounts]}
        if path == "/host/disks":
            return {"disks": [{"name": "USB", "partitions": [{"device": "/dev/sdc1", "uuid": "usb", "label": "", "filesystem": "ext4", "size": 5 * GB, "read_only": False, "mountable": True}, {"uuid": "fat", "label": "STICK", "filesystem": "vfat", "size": GB, "read_only": False, "mountable": True}]}]}
        if path == "/addons":
            return {"addons": [{"slug": "ccab4aaf_frigate-fa", "state": self.app}, {"slug": "core_ssh", "state": "started"}]}
        if path.startswith("/addons/ccab4aaf_frigate-fa/"):
            self.app = {"stop": "stopped", "start": "started"}[path.rpartition("/")[2]]
            return {}
        if method == "delete":
            name = path.rpartition("/")[2]
            self.mounts = [m for m in self.mounts if m["name"] != name]
            (self.media / name).unlink()
            (self.media / name).mkdir()
            return {}
        assert method == "post" and path == "/mounts"
        at = self.media / payload["name"]
        if at.exists():
            at.rmdir()  # fails when there are files in it
        at.symlink_to(self.tmp / payload["uuid"])
        self.mounts.append({"filesystem": "ntfs", "read_only": False, **payload})
        return {}


@pytest.fixture
async def moved(hass, hass_ws_client, nvr, tmp_path, monkeypatch):  # noqa: F811
    hub, admin, _ = await _connected(hass, hass_ws_client, nvr)
    system, d = System(tmp_path), hub.disks
    d.host, d.media, d.patience, d.calm = system, system.media, 3, 0
    monkeypatch.setattr(d, "connected", lambda p: p.is_symlink())
    monkeypatch.setattr(disks, "room", lambda p: (900 * GB, 700 * GB) if p.resolve().name == "big" else (110 * GB, 60 * GB))

    async def disk():
        return {"total": disks.room(system.media / "frigate")[0] / 1024**2, "free": 50000.0, "type": ""}

    monkeypatch.setattr(hub, "disk", disk)

    async def end():
        await _until(lambda: not d.busy)
        return (await admin("nvr/disks"))["result"]

    return SimpleNamespace(hub=hub, admin=admin, system=system, d=d, end=end, tmp=tmp_path)


def _files(root):
    return sorted(str(p.relative_to(root)) for p in root.rglob("*") if p.is_file())


async def test_moving_there_and_back(moved, hass, hass_ws_client, hass_read_only_access_token):
    m, media = moved, moved.system.media
    user = Client(await hass_ws_client(hass, hass_read_only_access_token))
    assert (await user("nvr/disks"))["error"]["code"] == "unauthorized"
    v = (await m.admin("nvr/disks"))["result"]
    assert [(d["uuid"], d["name"], d["can"]) for d in v["disks"]] == [("big", "NVR", True), ("b2", "safe", False), ("usb", "USB", True), ("fat", "STICK", False)] and v["now"] is None and v["why"] == "" and v["main"]["free"] == 60 * GB
    was = _files(media / "frigate")
    for bad in ("b2", "fat", "nothing"):
        assert (await m.admin("nvr/disks", move=bad))["error"]["code"] == "invalid"
    assert (await m.admin("nvr/disks", move="big"))["result"]["busy"] is True
    assert (await m.admin("nvr/disks", move="usb"))["error"]["code"] == "nvr_disk_busy" == (await m.admin("nvr/set", enabled=False))["error"]["code"]
    v = await m.end()
    assert v["result"] == {"ok": True, "code": ""} and v["now"]["ok"] and v["old"] == "frigate_old" and m.system.app == "started"
    assert _files(m.tmp / "big") == sorted([*was, "family.txt"]) and _files(media / "frigate_old") == was  # nothing of the disk is gone, and the copy stays
    assert [x for x in m.system.calls if not x.startswith("get")] == ["post /addons/ccab4aaf_frigate-fa/stop", "delete /mounts/NVR", "post /mounts", "post /addons/ccab4aaf_frigate-fa/start"]
    assert (await m.admin("nvr/disks", move="usb"))["error"]["code"] == "nvr_disk_already"
    assert (await m.admin("nvr/disks", drop_old=True))["result"]["old"] == "" and not (media / "frigate_old").exists()
    (media / "frigate/clips/faces/Dana/b.webp").write_text("learned since")
    assert (await m.admin("nvr/disks", back=True))["success"]
    v = await m.end()
    assert v["result"] == {"ok": True, "code": ""} and v["now"] is None and not (media / "frigate").is_symlink()
    assert _files(media / "frigate") == ["clips/faces/Dana/a.webp", "clips/faces/Dana/b.webp", "exports/x.mp4"] and "recordings/2027-01-02/10/gate/00.10.mp4" in _files(m.tmp / "big")
    assert (await m.admin("nvr/disks", back=True))["error"]["code"] == "invalid" == (await m.admin("nvr/disks", drop_old=True))["error"]["code"]


@pytest.mark.parametrize("what", ["post /mounts", "delete /mounts/NVR", "copy", "small", "post /addons/ccab4aaf_frigate-fa/stop"])
async def test_what_fails_is_put_back(moved, monkeypatch, what):
    m, media = moved, moved.system.media
    was, mounts = _files(media / "frigate"), list(m.system.mounts)
    if what == "copy":
        def broken(src, dst, count, stop):
            raise OSError("the disk is broken")
        monkeypatch.setattr(disks, "copy_tree", broken)
    elif what == "small":
        monkeypatch.setattr(disks, "room", lambda p: (110 * GB, 1000) if p.is_symlink() else (110 * GB, 60 * GB))
    else:
        m.system.fail = {what: "no"}

        async def once(*a, real=m.system, **k):
            try:
                return await real(*a, **k)
            except Failed:
                real.fail = {}
                raise
        once.here = lambda: True
        m.d.host = once
    assert (await m.admin("nvr/disks", move="big"))["success"]
    v = await m.end()
    assert v["result"]["ok"] is False and v["result"]["safe"] is True and v["now"] is None
    assert _files(media / "frigate") == was and not (media / "frigate").is_symlink() and not (media / "frigate_old").exists() and m.system.app == "started"
    assert sorted(x["name"] for x in m.system.mounts) == sorted(x["name"] for x in mounts) and (m.tmp / "big/family.txt").exists() and m.hub.data["disks"] == {"job": None, "old": ""}


async def test_a_power_cut_in_the_middle(moved):
    m, media = moved, moved.system.media
    was = _files(media / "frigate")
    m.system.fail = {"post /mounts": "hang"}
    assert (await m.admin("nvr/disks", move="big"))["success"]
    await _until(lambda: "post /mounts" in m.system.calls)
    await m.d.close()
    assert (media / "frigate_old").is_dir() and m.hub.data["disks"]["job"]["kind"] == "move"
    (media / "frigate/recordings").mkdir(parents=True)
    (media / "frigate/recordings/new.mp4").write_text("after the cut")  # Frigate started with the computer
    m.system.fail, m.d._next = {}, 0  # noqa: SLF001
    await m.d.tick()
    assert _files(media / "frigate") == sorted([*was, "recordings/new.mp4"]) and not (media / "frigate_old").exists() and m.hub.data["disks"]["job"] is None and m.system.app == "started"
    assert (await m.admin("nvr/disks"))["result"]["result"]["code"] == "power"


async def test_a_disk_that_is_gone_is_told_once(moved, hass, hass_admin_user):
    m, calls = moved, await _phone(hass, hass_admin_user.id, "dana")
    await m.admin("user_notify/set", categories={"nvr": True}, rules={"nvr": {"cooldown": 0}})
    await m.admin("nvr/disks", move="big")
    await m.end()
    m.system.state = {"frigate": "failed"}
    for _ in range(4):
        m.d._next = 0  # noqa: SLF001
        await m.d.tick()
    await hass.async_block_till_done()
    assert [c.data["title"] for c in calls] == ["הדיסק של ההקלטות התנתק"] and calls[0].data["message"].startswith("ההקלטות לא נשמרות עכשיו")


async def test_not_where_it_cannot_work(moved, monkeypatch):
    m = moved
    m.hub.data["server"]["url"] = "https://192.168.1.50:8971"  # Frigate on another computer, and one that sleeps here
    m.system.app = "stopped"
    assert (await m.admin("nvr/disks"))["result"]["why"] == "far" and (await m.admin("nvr/disks", move="big"))["error"]["code"] == "nvr_disk_far"
    m.system.app = "started"

    async def other():
        return {"total": 5.0, "free": 1.0, "type": ""}
    monkeypatch.setattr(m.hub, "disk", other)
    assert (await m.admin("nvr/disks", move="big"))["error"]["code"] == "nvr_disk_folder"
    m.system.fail = {"get /host/disks": "404"}
    assert (await m.admin("nvr/disks"))["result"]["why"] == "system" and m.system.app == "started"


def test_copying(tmp_path):
    a, b, n = tmp_path / "a", tmp_path / "b", []
    (a / "x").mkdir(parents=True)
    (a / "x/1").write_bytes(b"123")
    (b / "x").mkdir(parents=True)
    (b / "x/1").write_bytes(b"12")
    disks.copy_tree(a, b, n.append, threading.Event())
    assert (b / "x/1").read_bytes() == b"123" and n == [3] == [disks.weight(a)]
    stop = threading.Event()
    stop.set()
    with pytest.raises(OSError):
        disks.copy_tree(a, tmp_path / "c", n.append, stop)
    assert disks.valid({"old": "../x", "job": {"app": 1}}) == {"job": None, "old": ""} and disks.valid({"old": "frigate_old2"})["old"] == "frigate_old2"
