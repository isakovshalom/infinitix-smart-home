"""Dashboards, stage A (0.39.0): safe first-run migration, resolve order, read-only API with server-side permissions."""

import copy
import hashlib
import json

import pytest
from homeassistant.helpers.storage import Store
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import dashboards as dash
from custom_components.infinitix.const import DASHBOARDS_CORRUPT_KEY, DASHBOARDS_KEY, DASHBOARDS_PRE_INIT_KEY, DOMAIN
from custom_components.infinitix.storage import default_config

CFG = {**default_config(), "template": "pro", "theme": {"mode": "dark", "accent": "#00caec", "layout": "rail"},
       "tablet": {"hide_nav": True}, "home": {"name": "Home", "language": "he", "screen": "tablet"},
       "images": {"room:a": {"file": "f" * 32 + ".webp", "v": 3}, "map:f1": {"file": "e" * 32 + ".webp", "v": 1}, "room:x": {"v": 1}}}


# ---------------------------------------------------------------- pure

def test_initial_dashboard_mirrors_current_settings_and_keeps_references_only():
    d = dash.build_initial(CFG, now="t", make_id=iter("abcdef").__next__)
    assert dash.validate(d) == []
    only = d["dashboards"][0]
    assert only["name"] == "ברירת מחדל" and only["is_default"] and only["status"] == "published"
    c = only["content"]
    assert c["theme"] == {"template": "pro", "mode": "dark", "accent": "#00caec", "layout": "rail"}
    assert c["kiosk"] == {"enabled": False, "hide_nav": True}
    assert [v["type"] for v in c["views"]] == list(dash.VIEW_TYPES)
    v = d["versions"][0]
    assert v["protected"] and v["name"] == "לפני שדרוג מערכת הדשבורדים" and v["version_type"] == "pre_upgrade_backup"
    assert v["content_hash"] == hashlib.sha256(json.dumps(v["content"], sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
    assert v["assets"] == [{"key": "map:f1", "image_ref": "e" * 32 + ".webp", "sha256": None, "v": 1},
                           {"key": "room:a", "image_ref": "f" * 32 + ".webp", "sha256": None, "v": 3}]
    assert "image" not in json.dumps(v["content"]).replace("image_ref", "")  # no picture data inside the version


def test_build_does_not_modify_the_config():
    before = copy.deepcopy(CFG)
    dash.build_initial(CFG)
    assert CFG == before


@pytest.mark.parametrize("bad", [None, [], {}, {"schema": 2}, {"schema": 1, "property": {"id": "p"}, "dashboards": "x", "versions": [], "assignments": [], "drafts": {}}])
def test_validate_rejects_garbage(bad):
    assert dash.validate(bad)


def test_validate_finds_orphans_and_duplicates():
    d = dash.build_initial(CFG)
    d["versions"].append({**d["versions"][0]})
    assert any("duplicate version" in e for e in dash.validate(d))
    d = dash.build_initial(CFG)
    d["assignments"].append({"dashboard_id": "nope"})
    assert dash.validate(d)
    d = dash.build_initial(CFG)
    d["dashboards"][0]["is_default"] = False
    assert "no default dashboard" in dash.validate(d)


def _two():
    d = dash.build_initial(CFG)
    base = d["dashboards"][0]
    other = copy.deepcopy(base)
    other.update(id="other", name="Tablet", is_default=False)
    other["content"]["device_profiles"] = ["tablet"]
    d["dashboards"].append(other)
    return d


def _asg(d, **kw):
    d["assignments"].append({"assignment_id": "a%d" % len(d["assignments"]), "dashboard_id": "other", "user_id": None, "browser_id": None, "role": None, **kw})


def test_resolve_priority_device_then_user_then_role_then_default():
    d = _two()
    base = d["dashboards"][0]["id"]
    ask = lambda **kw: dash.resolve(d, CFG, user_id=kw.pop("uid", "u1"), is_admin=kw.pop("admin", False), **kw)
    assert ask()["source"] == "property_default" and ask()["dashboard"]["id"] == base
    _asg(d, role="user")
    assert ask()["source"] == "role" and ask()["dashboard"]["id"] == "other"
    d["assignments"][0]["dashboard_id"] = base
    _asg(d, user_id="u1")
    assert ask()["source"] == "user" and ask()["dashboard"]["id"] == "other"
    _asg(d, browser_id="b1", dashboard_id=base)
    assert ask(browser_id="b1")["source"] == "device" and ask(browser_id="b1")["dashboard"]["id"] == base
    assert ask(browser_id="zzz")["source"] == "user"


def test_resolve_skips_missing_draft_or_forbidden_dashboards_and_never_locks_anyone_out():
    d = _two()
    _asg(d, user_id="u1")
    d["dashboards"][1]["status"] = "draft"
    assert dash.resolve(d, CFG, user_id="u1", is_admin=True)["source"] == "property_default"
    d["dashboards"][1]["status"] = "published"
    d["dashboards"][1]["content"]["permissions"]["view"] = ["role:admin"]
    assert dash.resolve(d, CFG, user_id="u1", is_admin=False)["source"] == "property_default"
    assert dash.resolve(d, CFG, user_id="u1", is_admin=True)["source"] == "user"
    d["dashboards"][0]["status"] = "draft"  # even the default is unusable: built-in safe default
    r = dash.resolve(d, CFG, user_id="u1", is_admin=False)
    assert r["source"] == "safe_default" and r["degraded"] and r["dashboard"]["content"]["theme"]["template"] == "pro"


def test_resolve_with_no_or_damaged_data_returns_safe_default():
    for bad in (None, {}, {"schema": 1}):
        r = dash.resolve(bad, CFG, user_id="u", is_admin=True)
        assert r["degraded"] and r["source"] == "safe_default" and r["dashboard"]["content"]["views"]


def test_screen_traits_only_suggest_and_never_switch():
    d = _two()
    r = dash.resolve(d, CFG, user_id="u1", is_admin=False, traits={"width": 800, "pointer": "coarse", "hover": False})
    assert r["source"] == "property_default" and r["dashboard"]["id"] != "other"
    assert r["suggestion"] == {"profile": "tablet", "dashboard_id": "other", "dashboard_name": "Tablet"}
    # the same device after rotation / resize: the dashboard does not change, only the (ignorable) suggestion may
    r2 = dash.resolve(d, CFG, user_id="u1", is_admin=False, traits={"width": 1180, "pointer": "coarse", "hover": False})
    assert r2["dashboard"]["id"] == r["dashboard"]["id"]
    _asg(d, browser_id="b1")
    r3 = dash.resolve(d, CFG, user_id="u1", is_admin=False, browser_id="b1", traits={"width": 300})
    assert r3["dashboard"]["id"] == "other" and r3["suggestion"] is None  # a manual assignment is never second-guessed


@pytest.mark.parametrize("traits,expected", [({"width": 390}, "mobile"), ({"width": 600}, "mobile"), ({"width": 601}, "tablet"), ({"width": 1024}, "tablet"),
                                             ({"width": 1025}, "desktop"), ({"width": 1280, "pointer": "coarse", "hover": False}, "tablet"),
                                             ({"width": 1920, "pointer": "fine", "hover": True}, "desktop"), ({"width": 0}, None), ({"width": True}, None), (None, None)])
def test_profile_breakpoints(traits, expected):
    assert dash.profile_from_traits(traits) == expected


def test_settings_are_clamped():
    assert dash.clamp_settings({"versions_keep": 1, "protected_max": 9}) == {"versions_keep": 5, "protected_max": 3}
    assert dash.clamp_settings({"versions_keep": 99}) == {"versions_keep": 30, "protected_max": 3}
    assert dash.clamp_settings({"versions_keep": True, "protected_max": "x"}) == {"versions_keep": 10, "protected_max": 3}


def test_list_summaries_carry_no_content():
    d = dash.build_initial(CFG)
    assert "content" not in dash.summary(d["dashboards"][0], d)
    vs = dash.version_summary(d["versions"][0])
    assert "content" not in vs and "assets" not in vs and vs["asset_count"] == 2


# ---------------------------------------------------------------- with Home Assistant

async def _setup(hass, config_data=None):
    if config_data is not None:
        await Store(hass, 11, "infinitix.config").async_save(config_data)
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _stored(hass, key=DASHBOARDS_KEY):
    return await Store(hass, 1, key).async_load()


async def test_first_run_creates_file_backup_and_leaves_main_config_alone(hass, hass_storage):
    hass_storage["infinitix.config"] = {"version": 11, "minor_version": 1, "key": "infinitix.config", "data": copy.deepcopy(CFG)}
    before = json.dumps(hass_storage["infinitix.config"], sort_keys=True)
    await _setup(hass)
    st = hass.data[DOMAIN]["dashboards"]
    assert st.state == "created" and len(st.data["dashboards"]) == 1
    stored = hass_storage[DASHBOARDS_KEY]["data"]
    assert stored["dashboards"][0]["content"]["theme"]["template"] == "pro"
    assert hass_storage[DASHBOARDS_PRE_INIT_KEY]["data"]["template"] == "pro"
    assert json.dumps(hass_storage["infinitix.config"], sort_keys=True) == before  # not changed, version not raised


async def test_second_start_is_idempotent(hass, hass_storage):
    entry = await _setup(hass)
    first = copy.deepcopy(hass_storage[DASHBOARDS_KEY]["data"])
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    entry2 = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry2.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry2.entry_id)
    await hass.async_block_till_done()
    st = hass.data[DOMAIN]["dashboards"]
    assert st.state == "ok"
    assert hass_storage[DASHBOARDS_KEY]["data"] == first
    assert len(st.data["dashboards"]) == 1 and len(st.data["versions"]) == 1


async def test_damaged_file_is_kept_not_overwritten_and_app_still_loads(hass, hass_storage):
    bad = {"schema": 1, "property": {}, "dashboards": "oops"}
    hass_storage[DASHBOARDS_KEY] = {"version": 1, "minor_version": 1, "key": DASHBOARDS_KEY, "data": copy.deepcopy(bad)}
    await _setup(hass)
    st = hass.data[DOMAIN]["dashboards"]
    assert st.state == "degraded" and st.problems
    assert hass_storage[DASHBOARDS_KEY]["data"] == bad  # untouched
    assert hass_storage[DASHBOARDS_CORRUPT_KEY]["data"]["data"] == bad  # copy kept
    assert hass.data[DOMAIN]["manager"].data is not None  # the old structure works


async def test_failed_creation_leaves_the_old_structure_working(hass, hass_storage, monkeypatch):
    real = dash.Store.async_save

    async def boom(self, data, *a, **k):
        if self.key == DASHBOARDS_KEY:
            raise OSError("disk full")
        return await real(self, data, *a, **k)

    monkeypatch.setattr(dash.Store, "async_save", boom)
    await _setup(hass)
    st = hass.data[DOMAIN]["dashboards"]
    assert st.state == "degraded" and st.data is None
    assert DASHBOARDS_KEY not in hass_storage
    assert hass.data[DOMAIN]["manager"] is not None


async def test_api_permissions_and_resolve(hass, hass_ws_client, hass_access_token):
    await _setup(hass)
    admin = await hass_ws_client(hass, hass_access_token)

    async def call(ws, i, **m):
        await ws.send_json({"id": i, **m})
        return await ws.receive_json()

    r = await call(admin, 1, type="infinitix/dashboards/resolve", traits={"width": 390})
    assert r["success"] and r["result"]["source"] == "property_default" and not r["result"]["degraded"]
    assert r["result"]["suggestion"]["profile"] == "mobile" and r["result"]["suggestion"]["dashboard_id"] is None
    assert "versions" not in json.dumps(r["result"])  # one dashboard, no history
    lst = await call(admin, 2, type="infinitix/dashboards/list")
    did = lst["result"]["dashboards"][0]["id"]
    assert lst["success"] and "content" not in lst["result"]["dashboards"][0] and lst["result"]["dashboards"][0]["versions"] == 1
    assert (await call(admin, 3, type="infinitix/dashboards/get", dashboard_id=did, with_draft=True))["result"]["content"]["views"]
    ver = await call(admin, 4, type="infinitix/dashboards/versions", dashboard_id=did)
    assert ver["result"]["versions"][0]["protected"] and "content" not in ver["result"]["versions"][0]
    assert (await call(admin, 5, type="infinitix/dashboards/assignments"))["result"] == {"assignments": []}
    assert (await call(admin, 6, type="infinitix/dashboards/status"))["result"]["state"] == "created"
    assert (await call(admin, 7, type="infinitix/dashboards/get", dashboard_id="nope"))["error"]["code"] == "not_found"


async def test_normal_user_can_only_resolve(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    ws = await hass_ws_client(hass, hass_read_only_access_token)

    async def call(i, **m):
        await ws.send_json({"id": i, **m})
        return await ws.receive_json()

    assert (await call(1, type="infinitix/dashboards/resolve"))["success"]
    for i, cmd in enumerate(("list", "status", "assignments"), start=2):
        r = await call(i, type=f"infinitix/dashboards/{cmd}")
        assert not r["success"] and r["error"]["code"] == "unauthorized", cmd
    r = await call(9, type="infinitix/dashboards/get", dashboard_id="x")
    assert not r["success"] and r["error"]["code"] == "unauthorized"
    r = await call(10, type="infinitix/dashboards/versions", dashboard_id="x")
    assert not r["success"] and r["error"]["code"] == "unauthorized"


async def test_resolve_degraded_when_store_failed(hass, hass_ws_client, hass_access_token, hass_storage):
    hass_storage[DASHBOARDS_KEY] = {"version": 1, "minor_version": 1, "key": DASHBOARDS_KEY, "data": {"schema": 7}}
    await _setup(hass, None)
    ws = await hass_ws_client(hass, hass_access_token)
    await ws.send_json({"id": 1, "type": "infinitix/dashboards/resolve"})
    r = await ws.receive_json()
    assert r["success"] and r["result"]["degraded"] and r["result"]["source"] == "safe_default" and r["result"]["dashboard"]["content"]["views"]
    await ws.send_json({"id": 2, "type": "infinitix/dashboards/list"})
    assert (await ws.receive_json())["error"]["code"] == "dashboards_unavailable"


async def test_file_set_aside_by_home_assistant_is_reported_not_hidden(hass, hass_storage, tmp_path):
    import pathlib

    folder = pathlib.Path(hass.config.path(".storage"))
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{DASHBOARDS_KEY}.corrupt.2026-12-13T10:00:00").write_text("{broken")
    try:
        await _setup(hass)
        st = hass.data[DOMAIN]["dashboards"]
        assert st.state == "recovered" and "set aside" in st.problems[0] and len(st.data["dashboards"]) == 1
    finally:
        (folder / f"{DASHBOARDS_KEY}.corrupt.2026-12-13T10:00:00").unlink()
