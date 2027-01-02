"""App permissions for HA users, photo scan for normal users, voice-command setting (0.11.0)."""

import aiohttp
import pytest
from homeassistant.core import SupportsResponse
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import permissions
from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.validation import ConfigError, validate_config, validate_voice_assistant


class U:
    def __init__(self, uid="u1", admin=False):
        self.id, self.is_admin = uid, admin


def test_effective_and_validation():
    assert permissions.effective({}, U()) == {"scan": True, "finance": False, "voice": True, "design": False, "layout": True, "rooms": True, "scenes": True, "car": False, "car_location": False, "cameras": False, "recordings": False, "camera_download": False, "camera_keep": False}
    assert permissions.effective({}, U(admin=True)) == {"scan": True, "finance": True, "voice": True, "design": True, "layout": True, "rooms": True, "scenes": True, "car": True, "car_location": True, "cameras": True, "recordings": True, "camera_download": True, "camera_keep": True}
    cfg = {"permissions": {"defaults": {"scan": False}, "users": {"u1": {"finance": True}}}}
    assert permissions.effective(cfg, U()) == {"scan": False, "finance": True, "voice": True, "design": False, "layout": True, "rooms": True, "scenes": True, "car": False, "car_location": False, "cameras": False, "recordings": False, "camera_download": False, "camera_keep": False}
    assert permissions.effective(cfg, U("u2")) == {"scan": False, "finance": False, "voice": True, "design": False, "layout": True, "rooms": True, "scenes": True, "car": False, "car_location": False, "cameras": False, "recordings": False, "camera_download": False, "camera_keep": False}
    for bad in ({"defaults": {"admin": True}}, {"defaults": {"scan": "yes"}}, {"users": {"": {}}}, {"users": []}, "x"):
        with pytest.raises(ValueError):
            permissions.valid(bad)
    assert permissions.valid(None)["defaults"] == permissions.DEFAULTS


def test_voice_validation_basic():
    assert validate_voice_assistant(None)["enabled"] is False and validate_voice_assistant(None)["name"] == "INFINITIX"
    old = validate_voice_assistant({"enabled": True, "agent_id": "conversation.openai"})  # the 0.11 shape still loads
    assert old["conversation"]["agent_id"] == "conversation.openai"
    assert validate_config({})["permissions"]["defaults"]["finance"] is False


async def _setup(hass):
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _call(ws, i, **kw):
    await ws.send_json({"id": i, **kw})
    return await ws.receive_json()


async def test_permissions_ws_flow(hass, hass_ws_client, hass_read_only_access_token, hass_read_only_user):
    await _setup(hass)
    admin, user = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    mine = (await _call(user, 1, type="infinitix/permissions/get"))["result"]
    assert mine["mine"] == {"scan": True, "finance": False, "voice": True, "design": False, "layout": True, "rooms": True, "scenes": True, "car": False, "car_location": False, "cameras": False, "recordings": False, "camera_download": False, "camera_keep": False} and "users" not in mine  # a normal user never sees the table
    assert (await _call(user, 2, type="infinitix/permissions/set", defaults={"finance": True}))["error"]["code"] == "unauthorized"
    table = (await _call(admin, 1, type="infinitix/permissions/get"))["result"]
    assert any(u["id"] == hass_read_only_user.id and not u["is_admin"] for u in table["users"])
    # money information is withheld by default ...
    assert (await _call(user, 3, type="infinitix/prices/list"))["result"] == {"prices": {}, "hidden": True}
    cfg = (await _call(user, 4, type="infinitix/get_config"))["result"]
    assert cfg["perms"]["finance"] is False and "prices" not in cfg["config"] and "permissions" not in cfg["config"]
    # ... until the administrator grants it to that one user
    r = await _call(admin, 2, type="infinitix/permissions/set", user_id=hass_read_only_user.id, perms={"finance": True, "scan": False})
    assert r["result"]["users"][hass_read_only_user.id] == {"finance": True, "scan": False}
    assert (await _call(user, 5, type="infinitix/prices/list"))["result"]["hidden"] is False
    assert (await _call(user, 6, type="infinitix/receipt/status"))["error"]["code"] == "unauthorized"  # scan switched off for this user
    assert (await _call(admin, 3, type="infinitix/permissions/set", user_id="nope", perms={}))["error"]["code"] == "invalid_permissions"
    assert (await _call(admin, 4, type="infinitix/permissions/set", user_id=hass_read_only_user.id, perms={"root": True}))["error"]["code"] == "invalid_permissions"
    await _call(admin, 5, type="infinitix/permissions/set", user_id=hass_read_only_user.id, perms=None)  # back to the defaults
    assert (await _call(user, 7, type="infinitix/receipt/status"))["success"]
    # a general config save must not overwrite what the permission commands own
    full = hass.data[DOMAIN]["manager"].data | {"permissions": {"defaults": {"scan": True, "finance": True, "voice": True, "design": True, "layout": True, "rooms": True, "scenes": True, "car": False, "car_location": False, "cameras": False, "recordings": False, "camera_download": False, "camera_keep": False}, "users": {}}}
    assert (await _call(admin, 6, type="infinitix/save_config", config=full))["success"]
    assert hass.data[DOMAIN]["manager"].data["permissions"]["defaults"]["finance"] is False


async def test_voice_setting(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    admin, user = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    got = (await _call(user, 1, type="infinitix/voice/get"))["result"]
    assert got["enabled"] is False and got["allowed"] is True and "config" not in got  # a normal user never gets the technician record
    assert (await _call(user, 2, type="infinitix/voice/set", config={"enabled": True}))["error"]["code"] == "unauthorized"
    r = await _call(admin, 1, type="infinitix/voice/set", config={"enabled": True, "name": "רוני", "conversation": {"agent_id": "conversation.openai"}})
    assert r["result"]["name"] == "רוני" and r["result"]["config"]["conversation"]["agent_id"] == "conversation.openai"
    await _call(admin, 2, type="infinitix/permissions/set", defaults={"voice": False})
    assert (await _call(user, 3, type="infinitix/voice/get"))["result"]["allowed"] is False
    assert (await _call(user, 4, type="infinitix/voice/command", text="hi"))["error"]["code"] == "unauthorized"


async def _scan_setup(hass, tmp_path):
    await _setup(hass)
    hass.config.media_dirs = {"local": str(tmp_path)}
    seen = {}

    def fake(call):
        seen.update(call.data)
        import os
        seen["existed_during_scan"] = os.path.exists(str(tmp_path / "infinitix_tmp" / call.data["attachments"][0]["media_content_id"].rsplit("/", 1)[1]))
        return {"data": {"image_type": "receipt", "store": "Shufersal", "items": [{"name": "חלב 3%", "quantity": 2, "price": 6.9, "confidence": 0.9}]}}

    hass.services.async_register("ai_task", "generate_data", fake, supports_response=SupportsResponse.ONLY)
    hass.states.async_set("ai_task.fake", "unknown", {"supported_features": 1, "friendly_name": "Fake"})
    return seen


def _form(data=b"\xff\xd8\xff fake jpeg", ctype="image/jpeg", smart="1"):
    f = aiohttp.FormData()
    f.add_field("smart", smart)
    f.add_field("file", data, filename="r.jpg", content_type=ctype)
    return f


async def test_normal_user_can_scan_and_the_photo_is_deleted(hass, hass_client, hass_read_only_access_token, tmp_path):
    seen = await _scan_setup(hass, tmp_path)
    client = await hass_client(hass_read_only_access_token)  # NOT an administrator: HA's own media upload would answer 401
    resp = await client.post("/api/infinitix/receipt/scan", data=_form())
    body = await resp.json()
    assert resp.status == 200 and body["image_type"] == "receipt" and body["items"][0]["name"] == "חלב 3%"
    assert seen["existed_during_scan"] is True and seen["entity_id"] == "ai_task.fake"
    assert list((tmp_path / "infinitix_tmp").iterdir()) == []  # nothing is kept


async def test_scan_is_refused_without_permission_ai_or_image(hass, hass_client, hass_ws_client, hass_read_only_access_token, hass_read_only_user, tmp_path):
    await _scan_setup(hass, tmp_path)
    client = await hass_client(hass_read_only_access_token)
    assert (await client.post("/api/infinitix/receipt/scan", data=_form(ctype="text/html"))).status == 415
    assert (await client.post("/api/infinitix/receipt/scan", data=_form(data=b"x" * (12 * 1024 * 1024 + 1)))).status == 413
    hass.data[DOMAIN]["manager"].data["permissions"]["users"][hass_read_only_user.id] = {"scan": False}
    assert (await client.post("/api/infinitix/receipt/scan", data=_form())).status == 403
    del hass.data[DOMAIN]["manager"].data["permissions"]["users"][hass_read_only_user.id]
    hass.states.async_remove("ai_task.fake")
    assert (await client.post("/api/infinitix/receipt/scan", data=_form())).status == 409


def test_levels_and_forgetting_a_deleted_user():
    """0.27.2: ready-made levels match exactly, and a deleted Home Assistant user leaves nothing behind."""
    for name, lv in permissions.LEVELS.items():
        assert set(lv) == set(permissions.KEYS)
        assert permissions.level_of(lv) == name
    assert permissions.level_of({**permissions.LEVELS["member"], "finance": True}) is None  # customised
    assert permissions.LEVELS["guest"]["scenes"] is False and permissions.LEVELS["trusted"]["finance"] is True
    data = {"permissions": {"defaults": {}, "users": {"u1": {"finance": True}, "u2": {}}}, "user_prefs": {"u1": {"name": "x"}}}
    assert permissions.forget_user(data, "u1") is True
    assert "u1" not in data["permissions"]["users"] and "u1" not in data["user_prefs"]
    assert permissions.forget_user(data, "u1") is False


async def test_level_command_and_cleanup_on_removal(hass, hass_admin_user, hass_ws_client):
    """The administrator applies a level by name; deleting the user through Home Assistant clears INFINITIX's records of them."""
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    user = await hass.auth.async_create_user("Guesty", group_ids=["system-users"])
    ws = await hass_ws_client(hass)
    from custom_components.infinitix import technician  # noqa: F401  (the manager commands need an unlocked administrator session)

    manager = hass.data[DOMAIN]["manager"]
    manager.data.setdefault("permissions", permissions.valid(None))["users"][user.id] = {"finance": True}
    manager.data.setdefault("user_prefs", {})[user.id] = {"name": "g"}
    await ws.send_json({"id": 1, "type": "infinitix/permissions/get"})
    res = (await ws.receive_json())["result"]
    row = next(u for u in res["users"] if u["id"] == user.id)
    assert res["levels"]["guest"]["scenes"] is False and row["level"] is None and row["me"] is False
    await hass.auth.async_remove_user(user)
    await hass.async_block_till_done()
    assert user.id not in manager.data["permissions"]["users"] and user.id not in manager.data["user_prefs"]
