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
    import itertools

    d = dash.build_initial(CFG)
    ids = itertools.chain(["other"], (f"x{i:04d}" for i in itertools.count()))
    other = dash.op_create(d, "Tablet", "", None, "u", make_id=lambda: next(ids))
    other["content"]["device_profiles"] = ["tablet"]
    dash.op_publish(d, "other", "", "", "u", [], make_id=lambda: next(ids))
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


def test_resolve_skips_unusable_dashboards_and_never_locks_anyone_out():
    d = _two()
    _asg(d, user_id="u1")
    d["dashboards"][1]["status"] = "draft"  # unpublished: never applied, the person falls back to the property default
    r = dash.resolve(d, CFG, user_id="u1", is_admin=True)
    assert r["source"] == "property_default" and r["fallback_used"] and r["reason"] == "assignment_no_published_version"
    d["dashboards"][1]["status"] = "published"
    d["dashboards"][1]["content"]["permissions"]["view"] = ["role:admin"]
    d["versions"][-1]["content_hash"] = dash.content_hash(d["dashboards"][1]["content"])
    assert dash.resolve(d, CFG, user_id="u1", is_admin=False)["source"] == "property_default"
    assert dash.resolve(d, CFG, user_id="u1", is_admin=True)["source"] == "user"
    d["dashboards"][0]["status"] = "draft"  # even the default is unusable: the existing INFINITIX layout, nothing applied
    r = dash.resolve(d, CFG, user_id="u1", is_admin=False)
    assert r["source"] == "legacy_layout" and r["degraded"] and r["fallback_used"]


def test_resolve_refuses_damaged_unsupported_or_unusable_dashboards():
    for tweak, why in ((lambda d: d["versions"][0].update(content_hash="bad"), "corrupt"),
                       (lambda d: d["dashboards"][0]["content"].update(schema_version=9), "corrupt"),
                       (lambda d: d["dashboards"][0].update(current_version_id=None), "no_published_version"),
                       (lambda d: d["dashboards"][0]["content"]["views"][0].update(type="weather"), "corrupt")):
        d = dash.build_initial(CFG)
        tweak(d)
        assert dash.dashboard_health(d, d["dashboards"][0], "u", False) == why
        assert dash.resolve(d, CFG, user_id="u", is_admin=False)["source"] == "legacy_layout"
    # schema and view problems with a matching hash are caught on their own
    d = dash.build_initial(CFG)
    c = d["dashboards"][0]["content"]; c["schema_version"] = 9
    d["versions"][0]["content_hash"] = dash.content_hash(c)
    assert dash.dashboard_health(d, d["dashboards"][0], "u", False) == "schema_unsupported"
    d = dash.build_initial(CFG)
    c = d["dashboards"][0]["content"]
    for v in c["views"]:
        v["visible"] = False
    d["versions"][0]["content_hash"] = dash.content_hash(c)
    assert dash.dashboard_health(d, d["dashboards"][0], "u", False) == "no_visible_view"
    d = dash.build_initial(CFG)
    c = d["dashboards"][0]["content"]; c["views"][0]["visible"] = False
    d["versions"][0]["content_hash"] = dash.content_hash(c)
    assert dash.dashboard_health(d, d["dashboards"][0], "u", False) == "default_view_invalid"


def test_resolve_with_no_or_damaged_data_uses_the_existing_layout():
    for bad in (None, {}, {"schema": 1}):
        r = dash.resolve(bad, CFG, user_id="u", is_admin=True)
        assert r["degraded"] and r["source"] == "legacy_layout" and r["dashboard"]["content"]["views"]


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
    assert r["success"] and r["result"]["source"] == "disabled" and r["result"]["applied"] is False and r["result"]["content"] is None  # flag is off after an update
    lst = await call(admin, 2, type="infinitix/dashboards/list")
    did = lst["result"]["dashboards"][0]["id"]
    assert lst["success"] and "content" not in lst["result"]["dashboards"][0] and lst["result"]["dashboards"][0]["versions"] == 1
    assert (await call(admin, 3, type="infinitix/dashboards/get", dashboard_id=did, with_draft=True))["result"]["content"]["views"]
    ver = await call(admin, 4, type="infinitix/dashboards/versions", dashboard_id=did)
    assert ver["result"]["versions"][0]["protected"] and "content" not in ver["result"]["versions"][0]
    assert (await call(admin, 5, type="infinitix/dashboards/assignments"))["result"]["assignments"] == []
    st = (await call(admin, 6, type="infinitix/dashboards/status"))["result"]
    assert st["state"] == "created" and st["settings"]["runtime_enabled"] is False
    assert (await call(admin, 7, type="infinitix/dashboards/get", dashboard_id="nope"))["error"]["code"] == "not_found"
    assert (await call(admin, 8, type="infinitix/dashboards/runtime_set", enabled=True, confirm=True))["success"]
    r = await call(admin, 9, type="infinitix/dashboards/resolve", traits={"width": 390})
    res = r["result"]
    assert res["applied"] and res["source"] == "property_default" and res["dashboard_id"] == did and res["published_version_id"] and res["schema_version"] == 1
    assert res["content"]["views"] and res["suggestion"]["profile"] == "mobile" and not res["fallback_used"] and res["kiosk_mode"] is False
    assert "versions" not in json.dumps(res) and "drafts" not in json.dumps(res)  # one dashboard, no history, no drafts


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
    assert r["success"] and r["result"]["applied"] is False and r["result"]["source"] == "disabled"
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
    assert (await ws(type="infinitix/dashboards/runtime_set", enabled=True, confirm=True))["success"]
    assert (await ws(type="infinitix/dashboards/resolve"))["result"]["dashboard_id"] == default["id"]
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


# ================================================================ stage C (0.41.0)

BID = "b" * 24
BID2 = "c" * 24


def _with_device(d, bid=BID, now="2026-12-13T10:00:00+00:00"):
    assert dash.touch_device(d, bid, {"width": 820, "pointer": "coarse", "hover": False}, now=now)
    return d


def test_touch_device_registers_once_and_throttles_last_seen():
    d = _data()
    assert dash.device_due(d, BID, now="2026-12-13T10:00:00+00:00")
    assert dash.touch_device(d, BID, {"width": 820, "pointer": "coarse", "hover": False}, now="2026-12-13T10:00:00+00:00")
    dev = d["devices"][0]
    assert dev["suggested_profile"] == "tablet" and dev["name"] == "" and dev["active"] and dev["registered_at"] == "2026-12-13T10:00:00+00:00"
    for later in ("2026-12-13T10:00:05+00:00", "2026-12-13T10:14:59+00:00"):  # within 15 minutes: no write at all
        assert not dash.device_due(d, BID, now=later) and not dash.touch_device(d, BID, None, now=later)
    assert dev["last_seen"] == "2026-12-13T10:00:00+00:00"
    assert dash.touch_device(d, BID, None, now="2026-12-13T10:15:00+00:00") and dev["last_seen"] == "2026-12-13T10:15:00+00:00"
    assert len(d["devices"]) == 1


def test_device_registration_is_capped_and_id_is_validated():
    d = _data()
    for i in range(dash.MAX_DEVICES):
        assert dash.touch_device(d, f"id{i:020d}", None)
    assert not dash.touch_device(d, "z" * 24, None) and len(d["devices"]) == dash.MAX_DEVICES
    for bad in ("short", "has space 1234567890", "x" * 80, None, 5):
        with pytest.raises(dash.DashboardError):
            dash.valid_browser_id(bad)


def test_assignment_rules():
    d = _with_device(_two())
    r = dash.op_assign(d, {"type": "device", "id": BID}, "other", "u", kiosk_mode=True, locked=True, orientation="landscape")
    a = r["assignment"]
    assert r["created"] and a["browser_id"] == BID and a["kiosk_mode"] and a["locked"] and a["orientation_preference"] == "landscape" and "warning" not in r
    again = dash.op_assign(d, {"type": "device", "id": BID}, d["dashboards"][0]["id"], "u")  # one assignment per device: updated, not duplicated
    assert not again["created"] and len(d["assignments"]) == 1 and d["assignments"][0]["kiosk_mode"] is True
    for bad in ({"type": "device", "id": BID2}, {"type": "role", "id": "boss"}, {"type": "nope", "id": "x"}, {"type": "user", "id": " "}):
        with pytest.raises(dash.DashboardError):
            dash.op_assign(d, bad, "other", "u")
    with pytest.raises(dash.DashboardError):  # kiosk belongs to devices only
        dash.op_assign(d, {"type": "role", "id": "user"}, "other", "u", kiosk_mode=True)
    new = dash.op_create(d, "Draft only", "", None, "u")
    r = dash.op_assign(d, {"type": "user", "id": "u7"}, new["id"], "u")
    assert r["warning"] == "no_published_version"  # saved, but not applied
    res = dash.resolve(d, CFG, user_id="u7", is_admin=False)
    assert res["source"] == "property_default" and res["fallback_used"] and res["reason"] == "assignment_no_published_version"


def test_transfer_never_matches_by_name_and_refuses_conflicts():
    d = _with_device(_two())
    dash.touch_device(d, BID2, None)
    dash.op_device_update(d, BID, "Kitchen", None)
    dash.op_device_update(d, BID2, "Kitchen", None)  # the same name on purpose
    dash.op_assign(d, {"type": "device", "id": BID}, "other", "u", kiosk_mode=True)
    assert dash.resolve(d, CFG, user_id="u", is_admin=False, browser_id=BID2)["source"] == "property_default"  # same name: nothing is carried over
    dash.op_transfer(d, BID, BID2, "u")
    assert dash.resolve(d, CFG, user_id="u", is_admin=False, browser_id=BID2)["source"] == "device"
    assert dash.resolve(d, CFG, user_id="u", is_admin=False, browser_id=BID)["source"] == "property_default"
    with pytest.raises(dash.DashboardError):
        dash.op_transfer(d, BID, BID2, "u")  # the old one has nothing left


def test_kiosk_recovery_modes_and_delete_device():
    d = _with_device(_two())
    dash.op_assign(d, {"type": "device", "id": BID}, "other", "u", kiosk_mode=True, locked=True)
    dash.op_kiosk_reset(d, BID, "disable_kiosk", "adm")
    a = d["assignments"][0]
    assert a["kiosk_mode"] is False and a["locked"] is False and a["dashboard_id"] == "other"
    dash.op_assign(d, {"type": "device", "id": BID}, "other", "u", kiosk_mode=True)
    dash.op_kiosk_reset(d, BID, "remove_assignment", "adm")
    assert d["assignments"] == []
    with pytest.raises(dash.DashboardError):
        dash.op_kiosk_reset(d, BID, "remove_assignment", "adm")
    with pytest.raises(dash.DashboardError):
        dash.op_kiosk_reset(d, BID, "format_disk", "adm")
    dash.op_assign(d, {"type": "device", "id": BID}, "other", "u")
    dev, removed = dash.op_device_delete(d, BID)
    assert d["devices"] == [] and len(removed) == 1 and d["assignments"] == []


def test_delete_dashboard_names_who_is_affected():
    d = _with_device(_two())
    dash.op_device_update(d, BID, "Wall tablet", None)
    dash.op_assign(d, {"type": "device", "id": BID}, "other", "u")
    dash.op_assign(d, {"type": "role", "id": "user"}, "other", "u")
    with pytest.raises(dash.DashboardError) as e:
        dash.op_delete(d, "other", "Tablet", "u")
    assert e.value.code == "assigned" and "Wall tablet" in str(e.value) and "role user" in str(e.value)


def test_runtime_flag_requires_a_usable_default():
    d = _data()
    assert d["settings"]["runtime_enabled"] is False
    assert dash.op_runtime(d, True) is True and dash.op_runtime(d, False) is False
    d["dashboards"][0]["current_version_id"] = None
    with pytest.raises(dash.DashboardError) as e:
        dash.op_runtime(d, True)
    assert e.value.code == "not_ready"
    assert dash.op_runtime(d, False) is False  # switching OFF is always possible


def test_older_file_without_stage_c_fields_loads_and_gets_the_flag_off():
    d = _data()
    for k in ("devices", "deleted"):
        d.pop(k, None)
    d["settings"].pop("runtime_enabled")
    dash.normalize(d)
    assert d["devices"] == [] and d["settings"]["runtime_enabled"] is False and dash.validate(d) == []


def test_rotation_and_resize_never_change_the_assignment():
    d = _with_device(_two())
    dash.op_assign(d, {"type": "device", "id": BID}, "other", "u", kiosk_mode=True)
    ids = {dash.resolve(d, CFG, user_id="u", is_admin=False, browser_id=BID, traits={"width": w, "pointer": "coarse", "hover": False})["dashboard"]["id"]
           for w in (360, 820, 1180, 1920, 600, 601)}
    assert ids == {"other"}


async def _ws_pair(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    admin = _WS(await hass_ws_client(hass, hass_access_token))
    user = _WS(await hass_ws_client(hass, hass_read_only_access_token))
    return admin, user


async def test_runtime_flow_device_assignment_kiosk_preview_and_recovery(hass, hass_ws_client, hass_access_token, hass_read_only_access_token, hass_storage):
    await _setup(hass)
    admin, user = await _ws_pair(hass, hass_ws_client, hass_access_token, hass_read_only_access_token)
    R = "infinitix/dashboards/"
    default = (await admin(type=R + "list"))["result"]["dashboards"][0]
    # a second dashboard with a visible change, published
    new = (await admin(type=R + "create", name="Wall"))["result"]["dashboard"]
    c = (await admin(type=R + "get", dashboard_id=new["id"]))["result"]["content"]
    c["views"][3]["visible"] = False
    c["theme"] = {"template": "night", "mode": "dark", "accent": "#00caec", "layout": "rail"}
    assert (await admin(type=R + "draft_save", dashboard_id=new["id"], content=c))["success"]
    # a draft is not applied; nothing is applied while the flag is off
    r = await user(type=R + "resolve", browser_id=BID)
    assert r["result"]["source"] == "disabled" and r["result"]["content"] is None
    # the device registered itself by calling resolve
    dev = (await admin(type=R + "devices"))["result"]["devices"]
    assert [x["browser_id"] for x in dev] == [BID] and dev[0]["short_id"] == "bbbbbb…" and dev[0]["assignment"] is None
    assert (await admin(type=R + "device_update", browser_id=BID, name="Hall tablet"))["success"]
    # assigning a dashboard that is only a draft: saved with a warning, not applied
    r = await admin(type=R + "assign", target={"type": "device", "id": BID}, dashboard_id=new["id"], kiosk_mode=True, locked=True)
    assert r["success"] and r["result"]["warning"] == "no_published_version"
    assert (await admin(type=R + "runtime_set", enabled=True, confirm=True))["success"]
    got = (await user(type=R + "resolve", browser_id=BID))["result"]
    assert got["applied"] and got["dashboard_id"] == default["id"] and got["fallback_used"] and got["reason"] == "fallback"  # the person is not told why
    ad = (await admin(type=R + "resolve", browser_id=BID))["result"]
    assert ad["reason"] == "assignment_no_published_version"  # the administrator is
    # publish it: now the device gets it, with kiosk on; the administrator is exempt from the lock
    assert (await admin(type=R + "publish", dashboard_id=new["id"], confirm=True, request_id="req-c-0001"))["success"]
    got = (await user(type=R + "resolve", browser_id=BID))["result"]
    assert got["source"] == "device" and got["dashboard_id"] == new["id"] and got["kiosk_mode"] is True and got["permissions"]["can_change_dashboard"] is False
    assert got["content"]["theme"]["template"] == "night" and got["content"]["views"][3]["visible"] is False
    assert got["published_version_id"] and got["schema_version"] == 1 and got["permissions"]["can_exit_kiosk"] is False
    adm = (await admin(type=R + "resolve", browser_id=BID))["result"]
    assert adm["source"] == "device" and adm["kiosk_mode"] is False and adm["kiosk_exempt"] is True and adm["permissions"]["can_exit_kiosk"] is True
    # preview: administrator only, one browser, no assignment or version changes
    n_assign = len(hass.data[DOMAIN]["dashboards"].data["assignments"])
    pv = (await admin(type=R + "resolve", preview=default["id"]))["result"]
    assert pv["preview"] and pv["source"] == "preview" and pv["dashboard_id"] == default["id"]
    pu = (await user(type=R + "resolve", preview=new["id"], browser_id=BID))["result"]
    assert pu["preview"] is False and pu["preview_denied"] is True and pu["dashboard_id"] == new["id"]  # ignored: it just got its own dashboard
    assert len(hass.data[DOMAIN]["dashboards"].data["assignments"]) == n_assign
    # deleting an assigned dashboard is refused and names the device
    de = await admin(type=R + "delete", dashboard_id=new["id"], confirm=True, confirm_name="Wall")
    assert de["error"]["code"] == "assigned" and "Hall tablet" in de["error"]["message"]
    # recovery by the administrator: kiosk off, then the assignment goes
    assert (await admin(type=R + "kiosk_reset", browser_id=BID, mode="disable_kiosk", confirm=True))["success"]
    assert (await user(type=R + "resolve", browser_id=BID))["result"]["kiosk_mode"] is False
    assert (await admin(type=R + "kiosk_reset", browser_id=BID, mode="remove_assignment", confirm=True))["success"]
    assert (await user(type=R + "resolve", browser_id=BID))["result"]["source"] == "property_default"
    # switching the runtime off returns everybody to the existing layout at once; nothing is deleted
    assert (await admin(type=R + "runtime_set", enabled=False, confirm=True))["success"]
    off = (await user(type=R + "resolve", browser_id=BID))["result"]
    assert off["applied"] is False and off["content"] is None
    assert len(hass.data[DOMAIN]["dashboards"].data["dashboards"]) == 2


async def test_new_commands_are_refused_for_users_and_for_admins_without_technician_login(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    from custom_components.infinitix import technician

    await _setup(hass)
    admin, user = await _ws_pair(hass, hass_ws_client, hass_access_token, hass_read_only_access_token)
    R = "infinitix/dashboards/"
    did = (await admin(type=R + "list"))["result"]["dashboards"][0]["id"]
    cmds = [("devices", {}), ("assign", {"target": {"type": "role", "id": "user"}, "dashboard_id": did}), ("unassign", {"assignment_id": "x", "confirm": True}),
            ("device_update", {"browser_id": BID, "name": "x"}), ("device_delete", {"browser_id": BID, "confirm": True}),
            ("device_transfer", {"from_browser_id": BID, "to_browser_id": BID2, "confirm": True}),
            ("kiosk_reset", {"browser_id": BID, "mode": "remove_assignment", "confirm": True}), ("runtime_set", {"enabled": True, "confirm": True})]
    for name, extra in cmds:
        r = await user(type=R + name, **extra)
        assert not r["success"] and r["error"]["code"] == "unauthorized", name
    mgr = hass.data[DOMAIN]["manager"]
    mgr.data["technician"] = technician.hash_password("secret-pass-1")
    hass.data.setdefault("infinitix_technician", {"unlocked": {}, "fails": {}})["unlocked"].clear()
    for name, extra in cmds:
        r = await admin(type=R + name, **extra)
        assert not r["success"] and r["error"]["code"] == "unauthorized", name
    # an administrator without the technician login is also not exempt from a kiosk
    # and the preview request is ignored for them
    r = await admin(type=R + "resolve", preview=did)
    assert r["success"] and r["result"]["preview"] is False and r["result"]["preview_denied"] is True


async def test_kiosk_exit_needs_the_technician_password_and_is_locked_out_after_failures(hass, hass_ws_client, hass_read_only_access_token):
    from custom_components.infinitix import technician

    await _setup(hass)
    user = _WS(await hass_ws_client(hass, hass_read_only_access_token))
    R = "infinitix/dashboards/kiosk_exit"
    assert (await user(type=R, password=""))["success"]  # no technician password set: nothing to check
    mgr = hass.data[DOMAIN]["manager"]
    mgr.data["technician"] = technician.hash_password("secret-pass-1")
    assert (await user(type=R, password="nope"))["error"]["code"] == "wrong_password"
    assert (await user(type=R, password="secret-pass-1"))["success"]
    for _ in range(technician.MAX_FAILS):
        await user(type=R, password="bad")
    assert (await user(type=R, password="secret-pass-1"))["error"]["code"] == "locked_out"  # same lock-out as the rest of the technician area


async def test_last_seen_is_not_written_on_every_resolve(hass, hass_ws_client, hass_access_token, monkeypatch):
    await _setup(hass)
    admin = _WS(await hass_ws_client(hass, hass_access_token))
    st = hass.data[DOMAIN]["dashboards"]
    saves = []
    real = st._store.async_save

    async def counting(data, *a, **k):
        saves.append(1)
        return await real(data, *a, **k)

    monkeypatch.setattr(st._store, "async_save", counting)
    for _ in range(6):
        await admin(type="infinitix/dashboards/resolve", browser_id=BID)
    assert len(saves) == 1  # registration only; the five other calls wrote nothing


async def test_assignments_survive_a_restart(hass, hass_ws_client, hass_access_token):
    entry = await _setup(hass)
    admin = _WS(await hass_ws_client(hass, hass_access_token))
    R = "infinitix/dashboards/"
    await admin(type=R + "resolve", browser_id=BID)
    did = (await admin(type=R + "list"))["result"]["dashboards"][0]["id"]
    assert (await admin(type=R + "assign", target={"type": "device", "id": BID}, dashboard_id=did, kiosk_mode=True))["success"]
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    e2 = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    e2.add_to_hass(hass)
    assert await hass.config_entries.async_setup(e2.entry_id)
    await hass.async_block_till_done()
    admin2 = _WS(await hass_ws_client(hass, hass_access_token))
    devs = (await admin2(type=R + "devices"))["result"]["devices"]
    assert devs[0]["assignment"]["kiosk_mode"] is True and devs[0]["assignment"]["dashboard_id"] == did
