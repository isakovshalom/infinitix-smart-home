"""Catch-up after a restart: scheduled scenarios missed while Home Assistant was down run once, late."""

from datetime import timedelta

from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import CoreState
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix.const import DOMAIN, STORAGE_KEY, STORAGE_VERSION
from custom_components.infinitix.scenarios import CATCHUP_WINDOW, plan_catchup

T0 = dt_util.parse_datetime("2026-12-11T14:12:00+00:00")


def _due(sid, minutes, *actions):
    return {"id": sid, "when": T0 + timedelta(minutes=minutes), "actions": [dict(a) for a in actions]}


ON = {"entity_id": "light.lamp", "op": "on"}
OFF = {"entity_id": "light.lamp", "op": "off"}
BOILER = {"entity_id": "switch.boiler", "op": "off"}


# ---------------------------------------------------------------- pure planning
def test_plan_runs_oldest_first_so_the_latest_state_wins():
    assert plan_catchup([_due("late", 5, OFF), _due("early", 0, ON)]) == (["early", "late"], [])


def test_plan_leaves_out_same_minute_conflicts_only():
    order, conflicts = plan_catchup([_due("a", 0, ON), _due("b", 0, OFF), _due("c", 0, BOILER)])
    assert conflicts == ["a", "b"] and order == ["c"]


def test_plan_same_minute_same_action_is_not_a_conflict():
    assert plan_catchup([_due("a", 0, ON), _due("b", 0, dict(ON))]) == (["a", "b"], [])


def test_plan_seconds_do_not_split_a_minute():
    late = {"id": "b", "when": T0 + timedelta(seconds=40), "actions": [OFF]}
    assert plan_catchup([_due("a", 0, ON), late])[1] == ["a", "b"]


# ---------------------------------------------------------------- inside Home Assistant
def _sc(sid, at, state="off", **over):
    base = {
        "id": sid, "name": sid, "enabled": True, "trigger": {"type": "time", "at": at},
        "days": [], "shabbat": "any", "actions": [{"entity_id": "light.lamp", "op": state}],
    }
    base.update(over)
    return base


def _ago(minutes):
    return (dt_util.now() - timedelta(minutes=minutes)).strftime("%H:%M")


async def _boot(hass, hass_storage, scenarios):
    """Set INFINITIX up while Home Assistant is still starting, then announce the start."""
    hass_storage[STORAGE_KEY] = {"version": STORAGE_VERSION, "minor_version": 1, "key": STORAGE_KEY,
                                 "data": {"wizard": {"completed": True, "step": 0, "draft": {}}, "scenarios": scenarios}}
    calls = []
    hass.services.async_register("light", "turn_on", lambda c: calls.append(("on", c.data["entity_id"])))
    hass.services.async_register("light", "turn_off", lambda c: calls.append(("off", c.data["entity_id"])))
    hass.states.async_set("light.lamp", "on")
    hass.set_state(CoreState.not_running)
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert calls == [], "nothing may run before Home Assistant has started"
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    return calls


def _scenario(hass, sid):
    return next(s for s in hass.data[DOMAIN]["manager"].data["scenarios"] if s["id"] == sid)


def _audit(hass):
    return [e for e in hass.data[DOMAIN]["audit"].entries if e["action"].startswith("scenario_catchup")]


async def test_missed_scenario_runs_once_when_ha_starts(hass, hass_storage):
    calls = await _boot(hass, hass_storage, [_sc("s1", _ago(5))])
    assert calls == [("off", "light.lamp")]
    last = _scenario(hass, "s1")["last_run"]
    assert last["ran"] and last["ok"] and last["reason"] == "catch-up" and last["occurrence"]
    log = _audit(hass)
    assert len(log) == 1 and log[0]["action"] == "scenario_catchup" and log[0]["ok"] and log[0]["user"] == "INFINITIX"
    # a second start signal (or a second call) never repeats it
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    assert (await hass.data[DOMAIN]["runner"].async_recover()) == {"caught_up": [], "conflicts": []}
    assert calls == [("off", "light.lamp")]


async def test_miss_older_than_the_window_is_not_caught_up(hass, hass_storage):
    minutes = int(CATCHUP_WINDOW.total_seconds() // 60) + 5
    assert await _boot(hass, hass_storage, [_sc("s1", _ago(minutes))]) == []
    assert _scenario(hass, "s1").get("last_run") is None and _audit(hass) == []


async def test_run_recorded_before_the_restart_is_not_repeated(hass, hass_storage):
    sc = _sc("s1", _ago(5))
    sc["last_run"] = {"at": (dt_util.utcnow() - timedelta(minutes=2)).isoformat(), "ok": True, "ran": True, "note": "ok"}
    assert await _boot(hass, hass_storage, [sc]) == []


async def test_disabled_and_manual_scenarios_are_ignored(hass, hass_storage):
    calls = await _boot(hass, hass_storage, [
        _sc("off_one", _ago(5), enabled=False),
        _sc("manual", "00:00", trigger={"type": "manual"}),
    ])
    assert calls == []


async def test_several_misses_end_in_the_latest_state(hass, hass_storage):
    calls = await _boot(hass, hass_storage, [_sc("late", _ago(3), "off"), _sc("early", _ago(9), "on")])
    assert calls == [("on", "light.lamp"), ("off", "light.lamp")]


async def test_same_minute_conflict_runs_neither_and_says_why(hass, hass_storage):
    at = _ago(5)
    calls = await _boot(hass, hass_storage, [_sc("a", at, "on"), _sc("b", at, "off")])
    assert calls == []
    for sid in ("a", "b"):
        last = _scenario(hass, sid)["last_run"]
        assert not last["ran"] and last["note"] == "catchup_conflict" and last["reason"] == "catch-up"
    assert {e["action"] for e in _audit(hass)} == {"scenario_catchup_conflict"}


async def test_day_rule_uses_the_missed_time(hass, hass_storage):
    when = dt_util.now() - timedelta(minutes=5)
    other_day = (when.weekday() + 1) % 7
    calls = await _boot(hass, hass_storage, [
        _sc("today", when.strftime("%H:%M"), days=[when.weekday()]),
        _sc("other", when.strftime("%H:%M"), "off", days=[other_day]),
    ])
    assert calls == [("off", "light.lamp")]
    assert _scenario(hass, "other")["last_run"]["note"] == "skipped_day"


async def test_shabbat_rule_still_applies_and_never_guesses(hass, hass_storage):
    calls = await _boot(hass, hass_storage, [_sc("s1", _ago(5), shabbat="only")])
    assert calls == []  # no Shabbat sensor: never act on a guess
    assert _scenario(hass, "s1")["last_run"]["note"] == "shabbat_sensor_unavailable"


async def test_candle_lighting_missed_during_restart_is_caught_up(hass, hass_storage):
    reg = er.async_get(hass)
    candle = reg.async_get_or_create("sensor", "jewish_calendar", "abc-upcoming_candle_lighting", suggested_object_id="candle")
    havdalah = reg.async_get_or_create("sensor", "jewish_calendar", "abc-upcoming_havdalah", suggested_object_id="havdalah")
    # During Shabbat HA's sensors keep this Shabbat's times until havdalah.
    hass.states.async_set(candle.entity_id, (dt_util.utcnow() - timedelta(minutes=4)).isoformat())
    hass.states.async_set(havdalah.entity_id, (dt_util.utcnow() + timedelta(hours=25)).isoformat())
    calls = await _boot(hass, hass_storage, [
        _sc("candles", "00:00", trigger={"type": "jewish", "event": "candle_lighting", "offset_min": 0}),
        _sc("after", "00:00", "on", trigger={"type": "jewish", "event": "havdalah", "offset_min": 0}),
    ])
    assert calls == [("off", "light.lamp")]
    assert _scenario(hass, "after").get("last_run") is None


async def test_integration_reload_does_not_catch_up(hass, hass_storage):
    hass_storage[STORAGE_KEY] = {"version": STORAGE_VERSION, "minor_version": 1, "key": STORAGE_KEY,
                                 "data": {"wizard": {"completed": True, "step": 0, "draft": {}}, "scenarios": [_sc("s1", _ago(5))]}}
    calls = []
    hass.services.async_register("light", "turn_off", lambda c: calls.append(1))
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)  # Home Assistant is already running
    await hass.async_block_till_done()
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert calls == []


async def test_skipped_catch_up_is_audited_as_a_skip_not_as_a_run(hass, hass_storage):
    calls = await _boot(hass, hass_storage, [_sc("s1", _ago(5), shabbat="only")])
    assert calls == []
    log = _audit(hass)
    assert [e["action"] for e in log] == ["scenario_catchup_skipped"]  # nothing ran, so it is not "caught up"


async def test_one_failing_catch_up_does_not_stop_the_others(hass, hass_storage):
    from unittest.mock import patch

    from custom_components.infinitix.scenarios import ScenarioRunner

    original = ScenarioRunner.async_run

    async def flaky(self, sid, *args, **kwargs):
        if sid == "bad":
            raise RuntimeError("boom")
        return await original(self, sid, *args, **kwargs)

    with patch.object(ScenarioRunner, "async_run", flaky):
        calls = await _boot(hass, hass_storage, [_sc("bad", _ago(6), "on"), _sc("good", _ago(5), "off")])
    assert calls == [("off", "light.lamp")]
    assert _scenario(hass, "good")["last_run"]["ran"]
    assert any(e["action"] == "scenario_catchup" and not e["ok"] for e in _audit(hass))
