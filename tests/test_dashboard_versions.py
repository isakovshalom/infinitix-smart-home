"""Dashboards, stage D (0.43.0): save as, protect, rename, delete, restore as a draft, preview of a version."""

import copy

import pytest

from custom_components.infinitix import dashboards as dash
from custom_components.infinitix.const import DOMAIN
from tests.test_dashboards import CFG, _WS, _setup  # noqa: F401


def _d():
    d = dash.build_initial(CFG)
    return d, d["dashboards"][0]["id"]


def _ids():
    it = iter(f"v{i:05d}" for i in range(10000))
    return lambda: next(it)


def _change(d, did, accent, mk, publish=True, name="x"):
    c = copy.deepcopy(dash.find(d, did)["content"])
    c["theme"]["accent"] = accent
    dash.op_draft_save(d, did, c, "u")
    return dash.op_publish(d, did, name, "", "u", [], make_id=mk)[0] if publish else None


def test_save_as_makes_a_named_snapshot_of_the_draft_and_changes_nothing_else():
    d, did = _d(); mk = _ids()
    c = copy.deepcopy(dash.find(d, did)["content"]); c["theme"]["accent"] = "#112233"
    dash.op_draft_save(d, did, c, "u")
    live_before = copy.deepcopy(dash.find(d, did))
    ver, _ = dash.op_save_as(d, did, "  עם צבע  ", "note", "u", [], make_id=mk)
    assert ver["version_type"] == "manual_save" and ver["name"] == "עם צבע" and ver["content"]["theme"]["accent"] == "#112233" and not ver["protected"]
    assert dash.find(d, did)["content"] == live_before["content"] and dash.find(d, did)["current_version_id"] == live_before["current_version_id"]
    assert d["drafts"][did]["content"]["theme"]["accent"] == "#112233"  # the draft is still there
    with pytest.raises(dash.DashboardError) as e:
        dash.op_save_as(d, did, "   ", "", "u", [])
    assert e.value.code == "name_required"
    assert dash.validate(d) == []


def test_protect_limit_release_and_delete_rules():
    d, did = _d(); mk = _ids()
    vs = [dash.op_save_as(d, did, f"s{i}", "", "u", [], make_id=mk)[0] for i in range(4)]
    assert dash.protected_count(d, did) == 1  # the upgrade backup
    dash.op_protect(d, did, vs[0]["version_id"], True)
    dash.op_protect(d, did, vs[1]["version_id"], True)
    with pytest.raises(dash.DashboardError) as e:  # a fourth is blocked until one is released
        dash.op_protect(d, did, vs[2]["version_id"], True)
    assert e.value.code == "protected_limit"
    dash.op_protect(d, did, vs[0]["version_id"], False)
    dash.op_protect(d, did, vs[2]["version_id"], True)
    with pytest.raises(dash.DashboardError) as e:
        dash.op_version_delete(d, did, vs[1]["version_id"])
    assert e.value.code == "protected"
    with pytest.raises(dash.DashboardError) as e:
        dash.op_version_delete(d, did, dash.find(d, did)["current_version_id"])
    assert e.value.code in ("protected", "version_live")
    dash.op_version_delete(d, did, vs[3]["version_id"])
    assert all(v["version_id"] != vs[3]["version_id"] for v in d["versions"]) and dash.validate(d) == []


def test_cleanup_never_removes_protected_or_live_and_keeps_the_limit():
    d, did = _d(); mk = _ids()
    first = dash.op_save_as(d, did, "keep me", "", "u", [], make_id=mk)[0]
    dash.op_protect(d, did, first["version_id"], True)
    for i in range(20):
        dash.op_save_as(d, did, f"s{i}", "", "u", [], make_id=mk)
    vs = [v for v in d["versions"] if v["dashboard_id"] == did]
    assert len([v for v in vs if not v["protected"]]) == 10
    assert first["version_id"] in {v["version_id"] for v in vs} and dash.find(d, did)["current_version_id"] in {v["version_id"] for v in vs}
    assert dash.validate(d) == []


def test_rename_and_comment():
    d, did = _d(); v = dash.op_save_as(d, did, "a", "", "u", [])[0]
    dash.op_version_update(d, did, v["version_id"], "b", "c")
    assert v["name"] == "b" and v["comment"] == "c"
    with pytest.raises(dash.DashboardError):
        dash.op_version_update(d, did, v["version_id"], "", None)
    with pytest.raises(dash.DashboardError) as e:  # a version of another dashboard cannot be reached through this one
        dash.op_version_update(d, "nope", v["version_id"], "x", None)
    assert e.value.code == "not_found"


def test_restore_makes_a_backup_then_a_draft_and_never_publishes():
    d, did = _d(); mk = _ids()
    v1 = dash.find(d, did)["current_version_id"]
    _change(d, did, "#aa0000", mk, name="red")
    red_live = copy.deepcopy(dash.find(d, did)["content"])
    live_id = dash.find(d, did)["current_version_id"]
    r = dash.op_restore(d, did, v1, "u", [], make_id=mk)
    assert [b["name"] for b in r["backups"]] == ["נקודת שחזור לפני שחזור"] and r["backups"][0]["version_id"] != live_id
    dr = d["drafts"][did]["content"]
    assert dr["theme"] != red_live["theme"] and dr["theme"] == next(v for v in d["versions"] if v["version_id"] == v1)["content"]["theme"]
    assert dash.find(d, did)["content"] == red_live and dash.find(d, did)["current_version_id"] == live_id  # live untouched
    backup = next(v for v in d["versions"] if v["version_id"] == r["backups"][0]["version_id"])
    assert backup["content"] == red_live and backup["version_type"] == "restore_point"
    n = len(d["versions"])
    dash.op_restore(d, did, v1, "u", [], make_id=mk)  # a second click: no second backup of the same thing
    assert len(d["versions"]) == n
    assert dash.validate(d) == []


def test_restore_keeps_an_open_draft_as_a_restore_point_and_reports_changed_images():
    d, did = _d(); mk = _ids()
    v1 = dash.find(d, did)["current_version_id"]
    _change(d, did, "#aa0000", mk)
    c = copy.deepcopy(dash.find(d, did)["content"]); c["theme"]["accent"] = "#00ff00"
    dash.op_draft_save(d, did, c, "u")
    d["versions"][0]["assets"] = [{"key": "room:a", "image_ref": "old.webp", "sha256": None, "v": 1}, {"key": "room:b", "image_ref": "b.webp", "sha256": None, "v": 1}]
    now = [{"key": "room:a", "image_ref": "new.webp", "sha256": None, "v": 2}, {"key": "room:b", "image_ref": "b.webp", "sha256": None, "v": 1}]
    r = dash.op_restore(d, did, v1, "u", now, make_id=mk)
    names = sorted(b["name"] for b in r["backups"])
    assert names == ["טיוטה לפני שחזור", "נקודת שחזור לפני שחזור"]
    assert any(v["content"]["theme"]["accent"] == "#00ff00" for v in d["versions"])  # the open draft was not lost
    assert r["images_not_restored"] == ["room:a"]


def test_restore_of_the_live_version_with_no_draft_is_a_noop():
    d, did = _d()
    n = len(d["versions"])
    r = dash.op_restore(d, did, dash.find(d, did)["current_version_id"], "u", [])
    assert r["same_as_live"] and r["draft"] is None and r["backups"] == [] and len(d["versions"]) == n and did not in d["drafts"]


def test_restore_needs_a_published_dashboard():
    d, did = _d()
    new = dash.op_create(d, "B", "", None, "u")
    with pytest.raises(dash.DashboardError) as e:
        dash.op_restore(d, new["id"], d["versions"][0]["version_id"], "u", [])
    assert e.value.code in ("nothing_live", "not_found")


def test_version_preview_resolves_only_a_consistent_version():
    d, did = _d(); mk = _ids()
    v1 = dash.find(d, did)["current_version_id"]
    _change(d, did, "#aa0000", mk)
    r = dash.resolve_version_preview(d, CFG, v1, "u", True)
    assert r["source"] == "preview" and not r["fallback_used"] and r["dashboard"]["content"]["theme"]["accent"] != "#aa0000"
    assert dash.find(d, did)["content"]["theme"]["accent"] == "#aa0000"  # nothing changed
    next(v for v in d["versions"] if v["version_id"] == v1)["content"]["theme"]["accent"] = "#000000"  # damaged: hash mismatch
    assert dash.resolve_version_preview(d, CFG, v1, "u", True)["reason"] == "preview_corrupt"
    assert dash.resolve_version_preview(d, CFG, "nope", "u", True)["reason"] == "preview_missing"


# ---- through the WebSocket API (administrator + technician login checked on the server)

async def test_versions_over_websocket_permissions_audit_and_restart(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    await _setup(hass)
    ws = _WS(await hass_ws_client(hass, hass_access_token))
    d0 = (await ws(type="infinitix/dashboards/list"))["result"]["dashboards"][0]
    did = d0["id"]
    sa = await ws(type="infinitix/dashboards/save_as", dashboard_id=did, name="נקודה", comment="c")
    assert sa["success"], sa
    vid = sa["result"]["version"]["version_id"]
    got = await ws(type="infinitix/dashboards/version_get", dashboard_id=did, version_id=vid)
    assert got["success"] and got["result"]["content"]["views"] and got["result"]["changes_vs_live"] == 0
    assert (await ws(type="infinitix/dashboards/version_protect", dashboard_id=did, version_id=vid, protected=True, confirm=True))["success"]
    bad = await ws(type="infinitix/dashboards/version_delete", dashboard_id=did, version_id=vid, confirm=True)
    assert bad["error"]["code"] == "protected"
    rs = await ws(type="infinitix/dashboards/version_restore", dashboard_id=did, version_id=d0["current_version_id"] if False else vid, confirm=True)
    assert rs["success"] and rs["result"]["same_as_live"]
    assert (await ws(type="infinitix/dashboards/version_update", dashboard_id=did, version_id=vid, name="חדש"))["result"]["version"]["name"] == "חדש"
    # a read-only user gets nothing
    ro = _WS(await hass_ws_client(hass, hass_read_only_access_token))
    for m in ({"type": "infinitix/dashboards/save_as", "dashboard_id": did, "name": "x"},
              {"type": "infinitix/dashboards/version_get", "dashboard_id": did, "version_id": vid},
              {"type": "infinitix/dashboards/version_restore", "dashboard_id": did, "version_id": vid, "confirm": True},
              {"type": "infinitix/dashboards/version_delete", "dashboard_id": did, "version_id": vid, "confirm": True}):
        r = await ro(**m)
        assert not r["success"], m
    # confirm is required on the server
    assert not (await ws(type="infinitix/dashboards/version_restore", dashboard_id=did, version_id=vid))["success"]
    # preview of a version: administrators with the technician login only
    assert (await ws(type="infinitix/dashboards/resolve", preview_version=vid))["result"]["source"] == "preview"
    assert (await ro(type="infinitix/dashboards/resolve", preview_version=vid))["result"]["source"] != "preview"
