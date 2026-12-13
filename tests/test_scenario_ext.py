"""Toggle, device groups and extended scenarios (0.42.0)."""
import asyncio
import json
import os

import pytest
from homeassistant.core import ServiceCall
from homeassistant.helpers.storage import Store
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import scenario_ext as ext
from custom_components.infinitix.const import DOMAIN
from custom_components.infinitix.storage import default_config

E = ext.ExtError


def _d():
    return ext.default_data()


# ---------------------------------------------------------------- pure rules
def test_only_four_domains_may_be_toggled_or_grouped_and_excluded_entities_are_refused():
    d = _d()
    for ok in ("light.a", "switch.b", "fan.c", "input_boolean.d"):
        assert ext.check_entity(d, ok) == ok
    for bad in ("lock.door", "alarm_control_panel.home", "cover.garage", "climate.ac", "media_player.tv", "siren.s", "valve.v", "vacuum.r", "water_heater.w", "script.x"):
        with pytest.raises(E) as e:
            ext.check_entity(d, bad)
        assert e.value.code == "domain_not_allowed", bad
    ext.op_excluded_set(d, "switch.fridge", True, "fridge", "tech")
    with pytest.raises(E) as e:
        ext.check_entity(d, "switch.fridge")
    assert e.value.code == "entity_excluded"
    ext.op_excluded_set(d, "switch.fridge", False, "", "tech")
    assert ext.check_entity(d, "switch.fridge")


def test_group_rules():
    d = _d()
    g = ext.op_group_create(d, {"name": "  Stairs  ", "members": ["light.a", "light.b"]}, "u")
    assert g["name"] == "Stairs" and g["id"].startswith("g-")
    for raw, code in (({"name": "stairs", "members": ["light.c"]}, "name_taken"), ({"name": "S T A I R S", "members": ["light.c"]}, "name_taken"),
                      ({"name": "x", "members": []}, "invalid"), ({"name": "x", "members": ["light.a", "light.a"]}, "invalid"),
                      ({"name": "", "members": ["light.a"]}, "invalid"), ({"name": "x", "members": ["lock.a"]}, "domain_not_allowed"),
                      ({"name": "x", "members": [f"light.l{i}" for i in range(41)]}, "invalid"), ({"name": "x", "members": ["Light A"]}, "invalid"),
                      ({"name": "x", "members": ["group.mine"]}, "domain_not_allowed")):
        with pytest.raises(E) as e:
            ext.op_group_create(d, raw, "u")
        assert e.value.code == code, raw
    # renaming a group to its own name is fine, a group cannot contain a group (domain check) and members are unique
    ext.op_group_update(d, g["id"], {"name": "STAIRS", "members": ["light.a"]})
    assert d["groups"][0]["members"] == ["light.a"]


def test_toggle_plan_is_predictable():
    ex = set()
    mixed = {"light.a": "on", "light.b": "off", "light.c": "on"}
    p = ext.plan_group(mixed, list(mixed), ex, "toggle")
    assert p["resolved"] == "off" and p["targets"] == ["light.a", "light.c"] and not p["partial"]
    allo = {"light.a": "off", "light.b": "off"}
    p = ext.plan_group(allo, list(allo), ex, "toggle")
    assert p["resolved"] == "on" and p["targets"] == ["light.a", "light.b"]
    # an unavailable member that is "on" does not count as on, and is reported, so the run is partial
    st = {"light.a": "off", "light.b": "unavailable", "light.c": "unknown"}
    p = ext.plan_group(st, list(st), ex, "toggle")
    assert p["resolved"] == "on" and p["targets"] == ["light.a"] and p["partial"]
    assert {s["entity_id"]: s["reason"] for s in p["skipped"]} == {"light.b": "unavailable", "light.c": "unavailable"}
    # nobody available: no action
    none = {"light.a": "unavailable", "light.b": None}
    p = ext.plan_group(none, list(none), ex, "toggle")
    assert p["nothing"] and p["resolved"] is None and p["targets"] == []
    assert {s["reason"] for s in p["skipped"]} == {"unavailable", "missing"}
    # explicit on/off keep their meaning; members already there are skipped without making the run partial
    p = ext.plan_group({"light.a": "on", "light.b": "off"}, ["light.a", "light.b"], ex, "off")
    assert p["targets"] == ["light.a"] and not p["partial"] and p["skipped"] == [{"entity_id": "light.b", "reason": "already_off"}]
    p = ext.plan_group({"light.a": "on", "light.b": "off"}, ["light.a", "light.b"], {"light.b"}, "on")
    assert p["partial"] and p["targets"] == [] and {"entity_id": "light.b", "reason": "excluded"} in p["skipped"]


def test_confirmation_reasons():
    g = {"members": ["light.a", "light.b"], "whole_home": False, "confirm_off": False}
    room = lambda e: "r1"  # noqa: E731
    off = ext.plan_group({"light.a": "on", "light.b": "on"}, g["members"], set(), "toggle")
    assert ext.confirm_reasons(g, off, room) == []  # turning OFF a small one-room group needs nothing
    on = ext.plan_group({"light.a": "off", "light.b": "off"}, g["members"], set(), "toggle")
    assert ext.confirm_reasons(g, on, room) == ["turning_on"]
    assert ext.confirm_reasons({**g, "confirm_off": True}, on, room) == []  # the technician may relax a small, safe group
    assert ext.confirm_reasons({**g, "confirm_off": True, "whole_home": True}, on, room) == ["whole_home", "turning_on"]
    assert "several_rooms" in ext.confirm_reasons(g, off, lambda e: e)
    big = {**g, "members": [f"light.l{i}" for i in range(6)]}
    assert "many_members" in ext.confirm_reasons(big, ext.plan_group({m: "on" for m in big["members"]}, big["members"], set(), "off"), room)
    part = ext.plan_group({"light.a": "on", "light.b": "unavailable"}, g["members"], set(), "off")
    assert "partial" in ext.confirm_reasons({**g, "confirm_off": True}, part, room)


def test_extended_scenario_validation():
    d = _d()
    g = ext.op_group_create(d, {"name": "G", "members": ["light.a"]}, "u")
    base = {"id": "x-1", "name": "n", "trigger": {"type": "manual"}, "actions": [{"entity_id": "light.a", "op": "toggle"}]}
    sc = ext.clean_scenario(base, d, set(), set())
    assert sc["actions"] == [{"entity_id": "light.a", "op": "toggle"}] and sc["trigger"] == {"type": "manual"}
    ok = ext.clean_scenario({**base, "actions": [{"group_id": g["id"], "op": "toggle"}, {"entity_id": "lock.door", "op": "lock"}, {"entity_id": "light.b", "op": "on", "value": 30}]}, d, set(), set())
    assert len(ok["actions"]) == 3  # ordinary actions can sit next to extended ones (a lock can still only lock)
    for bad, code in (({**base, "id": "s-1"}, "invalid"), ({**base}, None), ({**base, "actions": [{"entity_id": "light.a", "op": "on"}]}, "not_extended"),
                      ({**base, "actions": [{"entity_id": "lock.door", "op": "toggle"}]}, "domain_not_allowed"),
                      ({**base, "actions": [{"group_id": "g-nope", "op": "on"}]}, "not_found"), ({**base, "actions": [{"group_id": g["id"], "op": "open"}]}, "invalid"),
                      ({**base, "actions": [{"entity_id": "lock.door", "op": "unlock"}, {"entity_id": "light.a", "op": "toggle"}]}, "invalid"),
                      ({**base, "behavior": "notify"}, "invalid"), ({**base, "trigger": {"type": "wat"}}, "invalid")):
        if code is None:
            with pytest.raises(E) as e:
                ext.clean_scenario(base, d, {"x-1"}, set())
            assert e.value.code == "invalid"  # clashes with an ordinary scenario id
            continue
        with pytest.raises(E) as e:
            ext.clean_scenario(bad, d, set(), set())
        assert e.value.code == code, bad


def test_group_in_use_cannot_be_deleted_and_downgrade_report_lists_everything():
    d = _d()
    g = ext.op_group_create(d, {"name": "G", "members": ["light.a"]}, "u")
    ext.op_scenarios_save(d, [{"id": "x-1", "name": "S", "trigger": {"type": "manual"}, "actions": [{"group_id": g["id"], "op": "off"}, {"entity_id": "light.b", "op": "toggle"}]}], set())
    with pytest.raises(E) as e:
        ext.op_group_delete(d, g["id"])
    assert e.value.code == "in_use" and "S" in e.value.message
    rep = ext.downgrade_report(d)
    assert rep["scenarios"] == [{"id": "x-1", "name": "S", "uses": ["group", "toggle"]}] and rep["groups"][0]["used_by"] == ["S"]


def test_normalize_keeps_what_exists_and_fills_the_rest():
    out = ext.normalize({"groups": [{"id": "g-1"}], "settings": {"enabled": 1}})
    assert out["groups"] == [{"id": "g-1"}] and out["settings"]["enabled"] is True and out["scenarios"] == [] and out["settings"]["excluded"] == []
    assert ext.normalize("junk") == ext.default_data()


# ---------------------------------------------------------------- with Home Assistant
class _WS:
    def __init__(self, ws):
        self.ws, self.i = ws, 0

    async def __call__(self, **m):
        self.i += 1
        await self.ws.send_json({"id": self.i, **m})
        return await self.ws.receive_json()


def _services(hass, calls, delay=None):
    async def handler(call: ServiceCall):
        if delay is not None:
            await delay.wait()
        for eid in call.data["entity_id"] if isinstance(call.data["entity_id"], list) else [call.data["entity_id"]]:
            calls.append((call.service, eid))
            hass.states.async_set(eid, "on" if call.service == "turn_on" else "off")

    for dom in ("light", "switch", "fan", "input_boolean"):
        hass.services.async_register(dom, "turn_on", handler)
        hass.services.async_register(dom, "turn_off", handler)


async def _setup(hass, config=None):
    if config is not None:
        await Store(hass, 11, "infinitix.config").async_save(config)
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="x")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _clients(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    return _WS(await hass_ws_client(hass, hass_access_token)), _WS(await hass_ws_client(hass, hass_read_only_access_token))


R = "infinitix/scenario_ext/"


async def test_flag_off_by_default_nothing_runs_and_users_cannot_manage(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    await _setup(hass)
    admin, user = await _clients(hass, hass_ws_client, hass_access_token, hass_read_only_access_token)
    assert (await admin(type=R + "state"))["result"]["enabled"] is False
    assert (await user(type=R + "state"))["result"] == {"enabled": False, "can_manage": False, "store": "created"}
    r = await user(type=R + "group_run", group_id="g-x", action="off")
    assert r["error"]["code"] == "disabled"
    for cmd, extra in (("group_save", {"group": {"name": "x", "members": ["light.a"]}}), ("flag_set", {"enabled": True, "confirm": True}), ("excluded_set", {"entity_id": "switch.a", "excluded": True}),
                       ("scenarios_save", {"scenarios": []}), ("downgrade_preview", {}), ("downgrade_prepare", {"confirm": True}), ("group_delete", {"group_id": "g", "confirm": True})):
        assert (await user(type=R + cmd, **extra))["error"]["code"] == "unauthorized", cmd
    assert (await admin(type=R + "scenarios_save", scenarios=[]))["error"]["code"] == "disabled"


async def test_group_flow_confirmation_partial_permissions_and_persistence(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    calls = []
    _services(hass, calls)
    for e, s in (("light.a", "on"), ("light.b", "off"), ("switch.c", "unavailable"), ("switch.fridge", "on")):
        hass.states.async_set(e, s)
    entry = await _setup(hass)
    admin, user = await _clients(hass, hass_ws_client, hass_access_token, hass_read_only_access_token)
    assert (await admin(type=R + "flag_set", enabled=True, confirm=True))["success"]
    # refused members
    assert (await admin(type=R + "group_save", group={"name": "bad", "members": ["lock.door"]}))["error"]["code"] == "domain_not_allowed"
    assert (await admin(type=R + "excluded_set", entity_id="switch.fridge", excluded=True, reason="fridge"))["success"]
    assert (await admin(type=R + "group_save", group={"name": "bad", "members": ["switch.fridge"]}))["error"]["code"] == "entity_excluded"
    r = await admin(type=R + "group_save", group={"name": "Hall", "members": ["light.a", "light.b", "switch.c"]})
    assert r["success"]
    gid = r["result"]["groups"][0]["id"]
    assert r["result"]["groups"][0]["on"] == 1 and r["result"]["groups"][0]["unavailable"] == 1 and r["result"]["groups"][0]["next"] == "off"
    assert (await admin(type=R + "group_save", group={"name": " hall ", "members": ["light.a"]}))["error"]["code"] == "name_taken"
    # preview says what a press would do; the server refuses an unconfirmed run that needs one
    pv = (await admin(type=R + "group_preview", group_id=gid, action="toggle"))["result"]
    assert pv["resolved"] == "off" and pv["partial"] and "partial" in pv["confirm"] and pv["on"] == 1 and pv["total"] == 3
    assert (await admin(type=R + "group_run", group_id=gid, action="toggle"))["error"]["code"] == "confirm_required"
    assert calls == []
    run = (await admin(type=R + "group_run", group_id=gid, action="toggle", confirm=True))["result"]["operation"]
    assert run["result"] == "partial" and run["counts"] == {"succeeded": 1, "failed": 0, "skipped": 2} and run["resolved"] == "off"
    assert calls == [("turn_off", "light.a")] and hass.states.get("light.a").state == "off"
    by = {m["entity_id"]: m for m in run["members"]}
    assert by["light.a"]["state_before"] == "on" and by["light.a"]["state_after"] == "off" and by["switch.c"]["skipped_reason"] == "unavailable" and by["light.b"]["skipped_reason"] == "already_off"
    # everything is off now: the next toggle turns on (and needs confirming because it turns on)
    assert (await admin(type=R + "group_run", group_id=gid, action="toggle"))["error"]["code"] == "confirm_required"
    # a read-only user may press, but only members they may control are touched: here none
    calls.clear()
    pv = (await user(type=R + "group_preview", group_id=gid, action="off"))["result"]
    r = (await user(type=R + "group_run", group_id=gid, action="on", confirm=True))["result"]["operation"]
    assert calls == [] and all(m["result"] == "skipped" for m in r["members"]) and {m["skipped_reason"] for m in r["members"] if m["entity_id"] in ("light.a", "light.b")} == {"not_permitted"}
    # an excluded member added later is skipped at run time
    await admin(type=R + "excluded_set", entity_id="light.b", excluded=True, reason="x")
    run = (await admin(type=R + "group_run", group_id=gid, action="on", confirm=True))["result"]["operation"]
    assert {m["entity_id"]: m["skipped_reason"] for m in run["members"] if m["result"] == "skipped"}["light.b"] == "excluded"
    # audit trail of members is kept in the store
    assert hass.data[DOMAIN]["scenario_ext"].data["log"][-1]["operation_id"] == run["operation_id"]
    # restart keeps everything
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    e2 = MockConfigEntry(domain=DOMAIN, data={}, title="x")
    e2.add_to_hass(hass)
    assert await hass.config_entries.async_setup(e2.entry_id)
    await hass.async_block_till_done()
    a2 = _WS(await hass_ws_client(hass, hass_access_token))
    st = (await a2(type=R + "state"))["result"]
    assert st["enabled"] and [g["name"] for g in st["groups"]] == ["Hall"] and any(x["entity_id"] == "switch.fridge" for x in st["excluded"])


async def test_double_press_runs_once_and_a_failing_service_is_never_success(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    calls, gate = [], asyncio.Event()
    _services(hass, calls, delay=gate)
    hass.states.async_set("light.a", "on")
    await _setup(hass)
    admin, _ = await _clients(hass, hass_ws_client, hass_access_token, hass_read_only_access_token)
    await admin(type=R + "flag_set", enabled=True, confirm=True)
    gid = (await admin(type=R + "group_save", group={"name": "One", "members": ["light.a"]}))["result"]["groups"][0]["id"]
    admin2 = _WS(await hass_ws_client(hass, hass_access_token))
    first = asyncio.create_task(admin(type=R + "group_run", group_id=gid, action="off"))
    await asyncio.sleep(0.05)
    assert (await admin2(type=R + "group_run", group_id=gid, action="off"))["error"]["code"] == "busy"
    gate.set()
    assert (await first)["result"]["operation"]["result"] == "ok" and len(calls) == 1
    # a service that raises: failed, reported, nothing rolled back
    hass.services.async_remove("light", "turn_on")

    async def boom(call):
        raise RuntimeError("device offline")

    hass.services.async_register("light", "turn_on", boom)
    hass.states.async_set("light.a", "off")
    op = (await admin(type=R + "group_run", group_id=gid, action="on", confirm=True))["result"]["operation"]
    assert op["result"] == "failed" and op["counts"]["failed"] == 1 and "device offline" in op["members"][0]["error"]


async def test_extended_scenario_runs_toggle_and_group_moves_an_ordinary_one_and_obeys_the_flag(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    calls = []
    _services(hass, calls)
    hass.states.async_set("light.a", "on")
    hass.states.async_set("light.b", "on")
    hass.states.async_set("light.gone", "unavailable")
    old = {"id": "old1", "name": "old", "enabled": True, "trigger": {"type": "manual"}, "days": [], "shabbat": "any", "actions": [{"entity_id": "light.a", "op": "off"}], "behavior": "run",
           "message": "", "condition": None, "alert": None, "dashboard": False, "owner": "", "icon": "", "last_run": None}
    await _setup(hass, {**default_config(), "scenarios": [old]})
    admin, user = await _clients(hass, hass_ws_client, hass_access_token, hass_read_only_access_token)
    await admin(type=R + "flag_set", enabled=True, confirm=True)
    gid = (await admin(type=R + "group_save", group={"name": "G", "members": ["light.b"]}))["result"]["groups"][0]["id"]
    sc = {"id": "x-1", "name": "moved", "enabled": True, "trigger": {"type": "manual"}, "dashboard": True,
          "actions": [{"entity_id": "light.a", "op": "toggle"}, {"group_id": gid, "op": "toggle"}, {"entity_id": "light.gone", "op": "toggle"}]}
    # refused save keeps the ordinary scenario where it was
    bad = await admin(type=R + "scenarios_save", scenarios=[{**sc, "actions": [{"entity_id": "lock.d", "op": "toggle"}]}], replaces=["old1"])
    assert bad["error"]["code"] == "domain_not_allowed" and [s["id"] for s in hass.data[DOMAIN]["manager"].data["scenarios"]] == ["old1"]
    ok = await admin(type=R + "scenarios_save", scenarios=[{**sc, "id": "x-1"}], replaces=["old1"])
    assert ok["success"] and hass.data[DOMAIN]["manager"].data["scenarios"] == []
    # a clash with a remaining ordinary id is refused
    assert (await admin(type=R + "scenarios_save", scenarios=[{**sc, "id": "old1"}]))["error"]["code"] == "invalid"
    r = await admin(type=R + "scenario_run", scenario_id="x-1")
    lr = r["result"]["last_run"]
    assert lr["ran"] and not lr["ok"] and "light.gone" in lr["note"]  # the unavailable one is an error; the others ran
    assert hass.states.get("light.a").state == "off" and hass.states.get("light.b").state == "off"
    assert hass.data[DOMAIN]["scenario_ext"].data["scenarios"][0]["last_run"]["ran"]
    # dashboard button for everyone, while the feature is on
    ql = (await user(type="infinitix/scenarios/quick_list"))["result"]["scenarios"]
    assert [x["id"] for x in ql] == ["x-1"]
    qr = await user(type="infinitix/scenarios/quick_run", scenario_id="x-1")
    assert qr["success"]
    # off: the scenario neither shows up on the dashboard nor runs; nothing is deleted
    await admin(type=R + "flag_set", enabled=False, confirm=True)
    assert (await user(type="infinitix/scenarios/quick_list"))["result"]["scenarios"] == []
    assert (await admin(type="infinitix/scenarios/quick_run", scenario_id="x-1"))["error"]["code"] == "not_found"
    assert len(hass.data[DOMAIN]["scenario_ext"].data["scenarios"]) == 1


async def test_toggle_entity_command_reads_state_now_and_checks_permission(hass, hass_ws_client, hass_access_token, hass_read_only_access_token):
    calls = []
    _services(hass, calls)
    hass.states.async_set("light.a", "on")
    hass.states.async_set("switch.dead", "unavailable")
    await _setup(hass)
    admin, user = await _clients(hass, hass_ws_client, hass_access_token, hass_read_only_access_token)
    await admin(type=R + "flag_set", enabled=True, confirm=True)
    assert (await admin(type=R + "toggle_entity", entity_id="light.a"))["result"]["requested"] == "off"
    assert (await admin(type=R + "toggle_entity", entity_id="light.a"))["result"]["requested"] == "on"
    r = (await admin(type=R + "toggle_entity", entity_id="switch.dead"))["result"]
    assert r["ok"] is False and r["error"] == "unavailable"
    assert (await admin(type=R + "toggle_entity", entity_id="lock.door"))["result"]["error"] == "domain_not_allowed"
    assert (await user(type=R + "toggle_entity", entity_id="light.a"))["error"]["code"] == "unauthorized"
    assert [c[0] for c in calls] == ["turn_off", "turn_on"]


async def test_downgrade_tool_backs_up_switches_off_and_leaves_the_old_data_valid(hass, hass_ws_client, hass_access_token, hass_read_only_access_token, tmp_path):
    from custom_components.infinitix.validation import validate_scenarios

    hass.config.config_dir = str(tmp_path)
    hass.states.async_set("light.a", "on")
    old = {"id": "old1", "name": "old", "enabled": True, "trigger": {"type": "manual"}, "days": [], "shabbat": "any", "actions": [{"entity_id": "light.a", "op": "off"}], "behavior": "run",
           "message": "", "condition": None, "alert": None, "dashboard": False, "owner": "", "icon": "", "last_run": None}
    await _setup(hass, {**default_config(), "scenarios": [old]})
    admin, _ = await _clients(hass, hass_ws_client, hass_access_token, hass_read_only_access_token)
    await admin(type=R + "flag_set", enabled=True, confirm=True)
    await admin(type=R + "scenarios_save", scenarios=[{"id": "x-1", "name": "S", "trigger": {"type": "manual"}, "actions": [{"entity_id": "light.a", "op": "toggle"}]}])
    pv = (await admin(type=R + "downgrade_preview"))["result"]
    assert pv["scenarios"][0]["uses"] == ["toggle"] and pv["config_scenarios_valid_for_older_versions"] is True and pv["enabled"] is True
    assert (await admin(type=R + "downgrade_prepare", confirm=False))["success"] is False  # needs the explicit confirmation
    r = (await admin(type=R + "downgrade_prepare", confirm=True))["result"]
    saved = json.loads(open(os.path.join(str(tmp_path), "infinitix_backups", r["file"]), encoding="utf-8").read())
    assert saved["scenario_ext"]["scenarios"][0]["id"] == "x-1" and saved["config_scenarios"][0]["id"] == "old1" and json.loads(r["content"])["report"]["scenarios"]
    st = (await admin(type=R + "state"))["result"]
    assert st["enabled"] is False and st["downgrade"]["last_backup"]["file"] == r["file"] and len(st["scenarios"]) == 1  # nothing deleted
    assert [s["id"] for s in validate_scenarios(hass.data[DOMAIN]["manager"].data["scenarios"])] == ["old1"]  # what an older version reads is untouched and valid
