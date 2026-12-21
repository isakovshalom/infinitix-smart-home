"""Room / scenario pictures stored on the server (0.14.0): processing, permission, serving, cleanup, no path leaks."""

import io

import aiohttp
from PIL import Image
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import images
from custom_components.infinitix.const import DOMAIN


def _png(w=1600, h=900, color=(20, 120, 160)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (w, h), color).save(buf, "PNG")
    return buf.getvalue()


def _form(key="room:living", data=None, ctype="image/png", params=None):
    f = aiohttp.FormData()
    f.add_field("key", key)
    if params is not None:
        import json

        f.add_field("params", json.dumps(params))
    f.add_field("file", _png() if data is None else data, filename="x.png", content_type=ctype)
    return f


async def _setup(hass, tmp_path):
    hass.config.config_dir = str(tmp_path)
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _call(ws, i, **kw):
    await ws.send_json({"id": i, **kw})
    return await ws.receive_json()


def test_process_resizes_makes_thumbnail_and_rejects_garbage(tmp_path):
    name = images.process(_png(4000, 2000), tmp_path)
    big, small = Image.open(tmp_path / f"{name}.webp"), Image.open(tmp_path / f"{name}_t.webp")
    assert big.format == "WEBP" and max(big.size) == images.MAX_SIDE and max(small.size) == images.THUMB_SIDE
    for bad in (b"not an image", b"", b"\x89PNG\r\n\x1a\n" + b"0" * 50):
        try:
            images.process(bad, tmp_path)
        except ValueError:
            continue
        raise AssertionError("garbage accepted")


def test_key_scene_and_param_validation():
    assert images.valid_key("room:living") == "room:living" and images.valid_key("scenario:abc-1") == "scenario:abc-1" and images.valid_key("light:light.salon") == "light:light.salon"
    for bad in ("room:", "x:1", "room:../etc", "room:a b", 5, None, "room:" + "a" * 65):
        try:
            images.valid_key(bad)
        except ValueError:
            continue
        raise AssertionError(bad)
    assert images.valid_params({"zoom": 99, "x": -5, "bright": "x", "overlay": 2}) == {"zoom": 3.0, "x": -1.0, "y": 0.0, "bright": 1.0, "overlay": 0.9}
    assert images.valid_scene({"kind": "living", "style": "warm"}) == {"kind": "living", "style": "warm"}
    for bad in ({"kind": "../x", "style": "warm"}, {"kind": "living"}, "living"):
        try:
            images.valid_scene(bad)
        except ValueError:
            continue
        raise AssertionError(bad)


async def test_upload_permission_serving_replace_and_clear(hass, hass_client, hass_ws_client, hass_read_only_access_token, hass_read_only_user, tmp_path):
    await _setup(hass, tmp_path)
    admin_c, user_c = await hass_client(), await hass_client(hass_read_only_access_token)
    admin_ws, user_ws = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    # a normal user may NOT change pictures by default, but can view them
    assert (await user_c.post("/api/infinitix/image/upload", data=_form())).status == 403
    assert (await _call(user_ws, 1, type="infinitix/image/clear", key="room:living"))["error"]["code"] == "unauthorized"
    r = await admin_c.post("/api/infinitix/image/upload", data=_form(params={"zoom": 1.5, "bright": 0.9}))
    body = await r.json()
    assert r.status == 200 and body["zoom"] == 1.5 and len(body["file"]) == 32
    first = body["file"]
    folder = tmp_path / images.SUBDIR
    assert (folder / f"{first}.webp").exists() and (folder / f"{first}_t.webp").exists()
    # everyone signed in sees it in get_config - file id and adjustments only, no server path
    cfg = (await _call(user_ws, 2, type="infinitix/get_config"))["result"]["config"]
    assert cfg["images"]["room:living"]["file"] == first and "path" not in str(cfg["images"]) and str(tmp_path) not in str(cfg["images"])
    served = await user_c.get(f"/api/infinitix/image/{first}.webp")
    assert served.status == 200 and served.headers["Content-Type"] == "image/webp" and "immutable" in served.headers["Cache-Control"]
    assert (await user_c.get(f"/api/infinitix/image/{first}_t.webp")).status == 200
    for bad in ("..%2Fsecrets.yaml", "x.webp", "0" * 32 + ".png", "0" * 32 + ".webp"):
        assert (await user_c.get(f"/api/infinitix/image/{bad}")).status in (400, 404)  # HA itself rejects the traversal with 400
    # the permission can be given; replacing deletes the old files
    pr = await _call(admin_ws, 1, type="infinitix/permissions/set", defaults={"scan": True, "finance": False, "voice": True, "design": True})
    assert pr["success"], pr
    second = (await (await user_c.post("/api/infinitix/image/upload", data=_form(data=_png(800, 600, (200, 50, 50))))).json())["file"]
    assert second != first and (folder / f"{first}.webp").exists() and (folder / f"{second}_t.webp").exists()  # a replaced picture stays in the library (0.46.2)
    # gallery scene replaces the upload and removes its files; params keep working; clear removes the entry
    assert (await _call(user_ws, 3, type="infinitix/image/set_scene", key="room:living", scene={"kind": "living", "style": "warm"}, params={"zoom": 2}))["success"]
    assert (folder / f"{second}.webp").exists()  # clearing a room never destroys the upload
    assert (await _call(user_ws, 4, type="infinitix/image/params", key="room:living", params={"bright": 1.2}))["success"]
    assert (await _call(user_ws, 5, type="infinitix/image/params", key="room:none", params={}))["success"] is False
    cfg = (await _call(user_ws, 6, type="infinitix/get_config"))["result"]["config"]["images"]["room:living"]
    assert cfg["scene"] == {"kind": "living", "style": "warm"} and cfg["bright"] == 1.2 and cfg["zoom"] == 2.0
    assert (await _call(user_ws, 7, type="infinitix/image/clear", key="room:living"))["success"]
    assert "room:living" not in (await _call(user_ws, 8, type="infinitix/get_config"))["result"]["config"]["images"]
    assert (await _call(user_ws, 9, type="infinitix/image/set_scene", key="light:switch.hall", scene={"kind": "preset", "style": "island"}, params={}))["success"]  # INFINITIX catalog photo for a switch


async def test_upload_rejects_bad_input_and_technician_save_config_keeps_pictures(hass, hass_client, hass_ws_client, tmp_path):
    await _setup(hass, tmp_path)
    c, ws = await hass_client(), await hass_ws_client(hass)
    assert (await c.post("/api/infinitix/image/upload", data=_form(ctype="text/html"))).status == 415
    assert (await c.post("/api/infinitix/image/upload", data=_form(key="room:../x"))).status == 400
    assert (await c.post("/api/infinitix/image/upload", data=_form(data=b"not a picture"))).status == 422
    assert (await c.post("/api/infinitix/image/upload", data=_form(data=b"0" * (images.MAX_BYTES + 10)))).status == 413
    assert list((tmp_path / images.SUBDIR).glob("*")) == [] if (tmp_path / images.SUBDIR).exists() else True
    await c.post("/api/infinitix/image/upload", data=_form(key="scenario:movie"))
    cfg = (await _call(ws, 1, type="infinitix/get_config"))["result"]["config"]
    cfg["images"] = {}  # a client cannot wipe or forge pictures through save_config
    assert (await _call(ws, 2, type="infinitix/save_config", config=cfg))["success"]
    assert "scenario:movie" in (await _call(ws, 3, type="infinitix/get_config"))["result"]["config"]["images"]


async def test_subscribers_are_told_when_pictures_change(hass, hass_client, hass_ws_client, hass_read_only_access_token, tmp_path):
    await _setup(hass, tmp_path)
    user_ws, c = await hass_ws_client(hass, hass_read_only_access_token), await hass_client()
    assert (await _call(user_ws, 1, type="infinitix/image/subscribe"))["success"]  # any signed-in user
    await c.post("/api/infinitix/image/upload", data=_form())
    ev = await user_ws.receive_json()
    assert ev["type"] == "event" and ev["event"] == {"changed": True}


async def test_upload_reports_unwritable_storage_instead_of_pretending(hass, hass_client, tmp_path, monkeypatch):
    await _setup(hass, tmp_path)

    def boom(blob, dest):
        raise OSError("read-only file system")

    monkeypatch.setattr(images, "process", boom)
    r = await (await hass_client()).post("/api/infinitix/image/upload", data=_form())
    body = await r.json()
    assert r.status == 507 and body["code"] == "storage_failed" and str(tmp_path) not in str(body)
    assert "room:living" not in hass.data[DOMAIN]["manager"].data["images"]


async def test_an_uploaded_picture_can_be_reused_for_another_room(hass, hass_client, hass_ws_client, tmp_path):
    await _setup(hass, tmp_path)
    c, ws = await hass_client(), await hass_ws_client(hass)
    first = (await (await c.post("/api/infinitix/image/upload", data=_form(key="room:living"))).json())["file"]
    folder = tmp_path / images.SUBDIR
    assert (await _call(ws, 1, type="infinitix/image/use_file", key="room:kitchen", file=f"{first}.webp", params={"zoom": 1.2}))["success"]
    imgs = hass.data[DOMAIN]["manager"].data["images"]
    assert imgs["room:kitchen"]["file"] == first and imgs["room:kitchen"]["zoom"] == 1.2
    # clearing a room keeps the file: the library still offers it, so it can be given to any room again
    assert (await _call(ws, 2, type="infinitix/image/clear", key="room:living"))["success"]
    assert (folder / f"{first}.webp").exists()
    assert (await _call(ws, 3, type="infinitix/image/clear", key="room:kitchen"))["success"]
    assert (folder / f"{first}.webp").exists()
    lib = await _call(ws, 6, type="infinitix/image/library")
    assert first in [x["file"] for x in lib["result"]["files"]]
    assert (await _call(ws, 7, type="infinitix/image/use_file", key="room:garden", file=f"{first}.webp"))["success"]  # nobody uses it now, it can still be assigned
    # only pictures that really were uploaded can be reused
    bad = await _call(ws, 8, type="infinitix/image/use_file", key="room:kitchen", file="0" * 32 + ".webp")
    assert bad["error"]["code"] == "invalid_image"
    bad = await _call(ws, 9, type="infinitix/image/use_file", key="room:kitchen", file="../../x")
    assert bad["error"]["code"] == "invalid_image"


def test_every_catalog_picture_id_is_accepted_by_the_server():
    """The catalog ids live in the frontend (scenes.js); a too strict id check once rejected "tv" and the picture could not be saved."""
    import pathlib
    import re as _re
    src = (pathlib.Path(images.__file__).parent / "frontend/js/scenes.js").read_text(encoding="utf-8")
    ids = _re.findall(r'"(\w+)"', _re.search(r"PRESETS = \[(.*?)\]", src, _re.S).group(1))
    assert len(ids) >= 19 and "tv" in ids
    for i in ids:
        assert images.valid_scene({"kind": "preset", "style": i}) == {"kind": "preset", "style": i}
