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


# ================================================================ stage B (0.40.0)

def _data():
    return dash.build_initial(CFG)


def _views_payload(d, **tweak):
    c = copy.deepcopy(d["content"])
    return {"views": c["views"], **tweak}


def test_create_is_a_valid_draft_with_safe_permissions_and_unique_name():
    d = _data()
    new = dash.op_create(d, "  Kids  ", "desc", None, "u1")
    assert new["status"] == "draft" and not new["is_default"] and new["name"] == "Kids" and new["current_version_id"] is None
    assert new["content"]["permissions"] == {"view": []} and new["content"]["default_view"] in {v["id"] for v in new["content"]["views"]}
    assert dash.validate(d) == []
    with pytest.raises(dash.DashboardError) as e:
        dash.op_create(d, "kids", "", None, "u1")
    assert e.value.code == "duplicate_name"
    with pytest.raises(dash.DashboardError):
        dash.op_create(d, "   ", "", None, "u1")


def test_duplicate_gets_new_ids_no_history_no_assignments_not_default_and_tracks_base():
    d = _data()
    base = d["dashboards"][0]
    _asg(d, dashboard_id=base["id"], user_id="u9")
    copy_ = dash.op_create(d, "Copy", "", base["id"], "u1")
    assert copy_["id"] != base["id"] and copy_["base_dashboard_id"] == base["id"] and not copy_["is_default"]
    assert {v["id"] for v in copy_["content"]["views"]}.isdisjoint({v["id"] for v in base["content"]["views"]})
    assert copy_["content"]["default_view"] in {v["id"] for v in copy_["content"]["views"]}
    assert not [v for v in d["versions"] if v["dashboard_id"] == copy_["id"]]
    assert not [a for a in d["assignments"] if a["dashboard_id"] == copy_["id"]]


def test_view_rules():
    d = _data()
    base = d["dashboards"][0]["content"]
    ok = copy.deepcopy(base["views"])
    ok[0], ok[3] = ok[3], ok[0]
    ok[1]["title"], ok[1]["icon"] = "  My   floors ", "mdi:star"
    got = dash.clean_content({"views": ok}, base)
    assert [v["type"] for v in got["views"]][:1] == ["cameras"] and [v["order"] for v in got["views"]] == list(range(7))
    assert got["views"][1]["title"] == "My floors" and got["views"][1]["icon"] == "mdi:star"
    assert got["views"][1]["id"] == "floors"  # a rename never changes the id
    bad_icon = copy.deepcopy(base["views"]); bad_icon[0]["icon"] = "javascript:alert(1)"
    assert dash.clean_content({"views": bad_icon}, base)["views"][0]["icon"] == dash.DEFAULT_ICONS["home"]
    allhid = copy.deepcopy(base["views"])
    for v in allhid:
        v["visible"] = False
    with pytest.raises(dash.DashboardError):
        dash.clean_content({"views": allhid}, base)
    hide_default = copy.deepcopy(base["views"]); hide_default[0]["visible"] = False
    with pytest.raises(dash.DashboardError) as e:
        dash.clean_content({"views": hide_default}, base)
    assert e.value.code == "default_hidden"
    both = copy.deepcopy(hide_default)
    assert dash.clean_content({"views": both, "default_view": "floors"}, base)["default_view"] == "floors"
    with pytest.raises(dash.DashboardError):
        dash.clean_content({"views": both, "default_view": "home"}, base)  # hidden view as default
    dup = copy.deepcopy(base["views"]); dup[1]["type"] = "home"
    with pytest.raises(dash.DashboardError):
        dash.clean_content({"views": dup}, base)
    unk = copy.deepcopy(base["views"]); unk[1]["type"] = "weather"
    with pytest.raises(dash.DashboardError):
        dash.clean_content({"views": unk}, base)
    same_id = copy.deepcopy(base["views"]); same_id[1]["id"] = same_id[0]["id"]
    with pytest.raises(dash.DashboardError):
        dash.clean_content({"views": same_id}, base)


def test_autosave_makes_no_version_and_identical_draft_is_dropped():
    d = _data()
    did = d["dashboards"][0]["id"]
    n = len(d["versions"])
    c = copy.deepcopy(d["dashboards"][0]["content"]); c["views"][2]["visible"] = False
    for _ in range(5):
        assert dash.op_draft_save(d, did, c, "u")["content"]["views"][2]["visible"] is False
    assert len(d["versions"]) == n and d["dashboards"][0]["content"]["views"][2]["visible"] is True  # live content untouched
    assert dash.op_draft_save(d, did, d["dashboards"][0]["content"], "u") is None and did not in d["drafts"]


def test_publish_policy_backup_then_published_not_protected_and_limit_of_regular_versions():
    d = _data()
    did = d["dashboards"][0]["id"]
    ids = iter(f"id{i:04d}" for i in range(1000))
    for i in range(14):
        c = copy.deepcopy(d["dashboards"][0]["content"]); c["theme"]["accent"] = "#00caec" if i % 2 else "#00b6fe"
        dash.op_draft_save(d, did, c, "u")
        ver, _ = dash.op_publish(d, did, f"v{i}", "", "u", [], make_id=lambda: next(ids))
    vs = [v for v in d["versions"] if v["dashboard_id"] == did]
    assert ver["version_type"] == "published" and not ver["protected"] and ver["change_count"] == 1
    types = {v["version_type"] for v in vs}
    assert types <= {"pre_upgrade_backup", "pre_publish_backup", "published"} and "pre_publish_backup" in types
    regular = [v for v in vs if not v["protected"]]
    assert len(regular) == 10  # the backups count in the limit of 10
    protected = [v for v in vs if v["protected"]]
    assert len(protected) == 1 and protected[0]["name"] == "לפני שדרוג מערכת הדשבורדים"  # never pruned
    assert d["dashboards"][0]["current_version_id"] == ver["version_id"] and d["dashboards"][0]["current_version_id"] in {v["version_id"] for v in vs}
    assert dash.validate(d) == [] and did not in d["drafts"]
    with pytest.raises(dash.DashboardError) as e:  # nothing left to publish
        dash.op_publish(d, did, "", "", "u", [])
    assert e.value.code == "nothing_to_publish"


def test_first_publish_of_a_new_dashboard_has_no_backup():
    d = _data()
    new = dash.op_create(d, "Tab", "", None, "u")
    ver, _ = dash.op_publish(d, new["id"], "", "", "u", [])
    vs = [v for v in d["versions"] if v["dashboard_id"] == new["id"]]
    assert [v["version_type"] for v in vs] == ["published"] and new["status"] == "published" and new["current_version_id"] == ver["version_id"]


def test_delete_rules_and_soft_delete():
    d = _data()
    default = d["dashboards"][0]
    with pytest.raises(dash.DashboardError) as e:
        dash.op_delete(d, default["id"], default["name"], "u")
    assert e.value.code == "last_dashboard"  # also the only one
    other = dash.op_create(d, "Other", "", None, "u")
    with pytest.raises(dash.DashboardError) as e:
        dash.op_delete(d, default["id"], default["name"], "u")
    assert e.value.code == "is_default"
    with pytest.raises(dash.DashboardError) as e:
        dash.op_delete(d, other["id"], "wrong", "u")
    assert e.value.code == "confirm_name"
    _asg(d, dashboard_id=other["id"], user_id="u1")
    with pytest.raises(dash.DashboardError) as e:
        dash.op_delete(d, other["id"], "Other", "u")
    assert e.value.code == "assigned"
    d["assignments"].clear()
    other["current_version_id"] = None
    d["versions"].append({"version_id": "p", "dashboard_id": other["id"], "version_number": 1, "protected": True})
    with pytest.raises(dash.DashboardError) as e:
        dash.op_delete(d, other["id"], "Other", "u")
    assert e.value.code == "protected"
    d["versions"] = [v for v in d["versions"] if v["version_id"] != "p"]
    dash.op_delete(d, other["id"], "Other", "u")
    assert [x["name"] for x in d["dashboards"]] == [default["name"]] and d["deleted"][0]["dashboard"]["name"] == "Other" and dash.validate(d) == []


def test_set_default_keeps_exactly_one_default():
    d = _data()
    a = d["dashboards"][0]
    b = dash.op_create(d, "B", "", None, "u")
    with pytest.raises(dash.DashboardError) as e:
        dash.op_set_default(d, b["id"])
    assert e.value.code == "not_published"
    dash.op_publish(d, b["id"], "", "", "u", [])
    dash.op_set_default(d, b["id"])
    assert [x["name"] for x in d["dashboards"] if x["is_default"]] == ["B"] and not a["is_default"] and dash.validate(d) == []


def test_update_meta_rename_keeps_ids():
    d = _data()
    b = dash.op_create(d, "B", "", None, "u")
    vids = [v["id"] for v in b["content"]["views"]]
    dash.op_update_meta(d, b["id"], "B2", "new text")
    assert b["name"] == "B2" and b["description"] == "new text" and [v["id"] for v in b["content"]["views"]] == vids
    with pytest.raises(dash.DashboardError):
        dash.op_update_meta(d, b["id"], d["dashboards"][0]["name"], None)


def test_count_changes():
    assert dash.count_changes({"a": 1, "b": [1, 2]}, {"a": 1, "b": [1, 3, 4]}) == 2
    assert dash.count_changes({"a": 1}, {"a": 1}) == 0


# ---- through the WebSocket API

class _WS:
    def __init__(self, ws):
        self.ws, self.i = ws, 0

    async def __call__(self, **m):
        self.i += 1
        await self.ws.send_json({"id": self.i, **m})
        return await self.ws.receive_json()


async def test_full_flow_over_websocket_persists_across_restart(hass, hass_ws_client, hass_access_token, hass_storage):
    entry = await _setup(hass)
    ws = _WS(await hass_ws_client(hass, hass_access_token))
    default = (await ws(type="infinitix/dashboards/list"))["result"]["dashboards"][0]
    r = await ws(type="infinitix/dashboards/create", name="Tablet", description="wall")
    assert r["success"], r
    new = r["result"]["dashboard"]
    assert new["status"] == "draft" and r["result"]["default_id"] == default["id"]
    content = (await ws(type="infinitix/dashboards/get", dashboard_id=new["id"]))["result"]["content"]
    content["views"][3]["visible"] = False
    n0 = len(hass.data[DOMAIN]["dashboards"].data["versions"])
    for _ in range(3):
        assert (await ws(type="infinitix/dashboards/draft_save", dashboard_id=new["id"], content=content))["success"]
    assert len(hass.data[DOMAIN]["dashboards"].data["versions"]) == n0  # autosave: no version
    # a draft changes nothing for the users: resolve still gives the default dashboard
    assert (await ws(type="infinitix/dashboards/resolve"))["result"]["dashboard"]["id"] == default["id"]
    p1 = await ws(type="infinitix/dashboards/publish", dashboard_id=new["id"], confirm=True, request_id="req-0001")
    p2 = await ws(type="infinitix/dashboards/publish", dashboard_id=new["id"], confirm=True, request_id="req-0001")  # double click / retry
    assert p1["success"] and p2["result"].get("repeated") and p2["result"]["version"]["version_id"] == p1["result"]["version"]["version_id"]
    assert len([v for v in hass.data[DOMAIN]["dashboards"].data["versions"] if v["dashboard_id"] == new["id"]]) == 1
    p3 = await ws(type="infinitix/dashboards/publish", dashboard_id=new["id"], confirm=True, request_id="req-0002")  # a new request with nothing to publish
    assert p3["error"]["code"] == "nothing_to_publish"
    assert (await ws(type="infinitix/dashboards/set_default", dashboard_id=new["id"], confirm=True))["success"]
    lst = (await ws(type="infinitix/dashboards/list"))["result"]["dashboards"]
    assert sorted(d["is_default"] for d in lst) == [False, True] and next(d for d in lst if d["is_default"])["id"] == new["id"]
    # delete needs the name
    bad = await ws(type="infinitix/dashboards/delete", dashboard_id=default["id"], confirm=True, confirm_name="nope")
    assert bad["error"]["code"] == "confirm_name"
    # a draft that is still open survives a restart
    content["views"][4]["visible"] = False
    assert (await ws(type="infinitix/dashboards/draft_save", dashboard_id=new["id"], content=content))["success"]
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    e2 = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    e2.add_to_hass(hass)
    assert await hass.config_entries.async_setup(e2.entry_id)
    await hass.async_block_till_done()
    ws2 = _WS(await hass_ws_client(hass, hass_access_token))
    got = (await ws2(type="infinitix/dashboards/get", dashboard_id=new["id"], with_draft=True))["result"]
    assert got["status"] == "published" and got["is_default"] and got["draft"]["content"]["views"][4]["visible"] is False
    assert got["content"]["views"][3]["visible"] is False  # the published change survived


async def test_failed_write_during_publish_keeps_previous_version_live(hass, hass_ws_client, hass_access_token, monkeypatch):
    await _setup(hass)
    ws = _WS(await hass_ws_client(hass, hass_access_token))
    st = hass.data[DOMAIN]["dashboards"]
    did = (await ws(type="infinitix/dashboards/list"))["result"]["dashboards"][0]["id"]
    content = (await ws(type="infinitix/dashboards/get", dashboard_id=did))["result"]["content"]
    content["views"][2]["visible"] = False
    assert (await ws(type="infinitix/dashboards/draft_save", dashboard_id=did, content=content))["success"]
    before = copy.deepcopy(st.data)
    real = dash.Store.async_save

    async def boom(self, data, *a, **k):
        if self.key == DASHBOARDS_KEY:
            raise OSError("disk full")
        return await real(self, data, *a, **k)

    monkeypatch.setattr(dash.Store, "async_save", boom)
    r = await ws(type="infinitix/dashboards/publish", dashboard_id=did, confirm=True, request_id="req-fail1")
    assert not r["success"] and r["error"]["code"] == "save_failed"
    assert st.data == before and "req-fail1" not in st.requests  # nothing half-done; a retry is allowed
    monkeypatch.setattr(dash.Store, "async_save", real)
    assert (await ws(type="infinitix/dashboards/publish", dashboard_id=did, confirm=True, request_id="req-fail1"))["success"]


async def test_write_commands_are_refused_for_users_and_for_admins_without_technician_login(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    from custom_components.infinitix import technician

    await _setup(hass)
    admin = _WS(await hass_ws_client(hass, hass_access_token))
    did = (await admin(type="infinitix/dashboards/list"))["result"]["dashboards"][0]["id"]
    cmds = [("create", {"name": "x"}), ("update", {"dashboard_id": did, "name": "y"}), ("set_default", {"dashboard_id": did, "confirm": True}),
            ("delete", {"dashboard_id": did, "confirm": True, "confirm_name": "x"}), ("draft_save", {"dashboard_id": did, "content": {}}),
            ("draft_discard", {"dashboard_id": did, "confirm": True}), ("publish", {"dashboard_id": did, "confirm": True, "request_id": "req-00001"}),
            ("list", {}), ("get", {"dashboard_id": did}), ("versions", {"dashboard_id": did}), ("assignments", {}), ("status", {})]
    user = _WS(await hass_ws_client(hass, hass_read_only_access_token))
    for name, extra in cmds:
        r = await user(type=f"infinitix/dashboards/{name}", **extra)
        assert not r["success"] and r["error"]["code"] == "unauthorized", name
    # an administrator while the technician login is required but not entered
    mgr = hass.data[DOMAIN]["manager"]
    mgr.data["technician"] = technician.hash_password("secret-pass-1")
    assert technician.has_password(mgr.data)
    hass.data.setdefault("infinitix_technician", {"unlocked": {}, "fails": {}})["unlocked"].clear()
    for name, extra in cmds:
        r = await admin(type=f"infinitix/dashboards/{name}", **extra)
        assert not r["success"] and r["error"]["code"] == "unauthorized", name
    r = await admin(type="infinitix/dashboards/resolve")
    assert r["success"]  # the app itself keeps working for the administrator
