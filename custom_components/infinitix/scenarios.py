"""Time-based scenarios: Shabbat timer, lights/switches by sunset/sunrise, Jewish calendar.

Scenarios run inside Home Assistant (not in the browser), so they work while the
dashboard is closed.  They are stored in INFINITIX's managed storage and do not
touch the user's own automations.

Time sources are Home Assistant's built-in integrations only; this module computes
no halachic times itself:

* fixed time               -> ``async_track_time_change``
* sunrise / sunset +- N min -> ``async_track_sunrise`` / ``async_track_sunset``
                              (the ``sun`` integration, enabled by default)
* candle lighting / havdalah -> the ``upcoming_candle_lighting`` / ``upcoming_havdalah``
                              timestamp sensors of HA's ``jewish_calendar`` integration
                              (its own candle-lighting/havdalah offsets apply)
* Shabbat/Yom Tov condition -> its ``issur_melacha_in_effect`` binary sensor

Safety rules: a scenario whose time source or condition sensor is unavailable does
NOT run (it never acts on a stale or guessed time); every run is recorded.

Catch-up after a restart: when Home Assistant starts (not on a reload of the integration),
a scheduled scenario whose time passed less than ``CATCHUP_WINDOW`` ago and that has no
run recorded since then runs once, late, with the same day / Shabbat / condition checks.
Missed runs are applied oldest first, so each device ends in the state of the latest one;
two runs due in the same minute that set one device differently are both left out.
A havdalah time that already passed cannot be known (HA's sensor has moved on), so it is
not caught up.  Every catch-up and every refusal is written to the run record and the audit log.
Whether a given device or action is appropriate on Shabbat is the user's decision.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import (
    async_track_point_in_utc_time,
    async_track_state_change_event,
    async_track_sunrise,
    async_track_sunset,
    async_track_time_change,
)
from homeassistant.helpers.sun import get_astral_event_date, get_astral_event_next
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .scenario_ops import service_call

_LOGGER = logging.getLogger(__name__)

JEWISH_DOMAIN = "jewish_calendar"
JEWISH_SENSOR_KEY = {
    "candle_lighting": ("sensor", "upcoming_candle_lighting"),
    "havdalah": ("sensor", "upcoming_havdalah"),
}
ISSUR_KEY = ("binary_sensor", "issur_melacha_in_effect")
UNKNOWN_STATES = ("unavailable", "unknown", None, "")
CATCHUP_WINDOW = timedelta(minutes=15)  # missed by more than this: too late to act, the household may have moved on
SCHEDULED_TRIGGERS = ("time", "sun", "jewish")


# ---------------------------------------------------------------- pure helpers
def day_allowed(days: list[int], weekday: int) -> bool:
    """``days`` uses Python weekday numbers (Mon=0 ... Sun=6); empty = every day."""
    return not days or weekday in days


def shabbat_allowed(mode: str, state: str | None) -> tuple[bool, str]:
    """Evaluate the Shabbat/Yom Tov condition against the sensor state.

    Returns (allowed, note).  With a condition set and an unavailable sensor the
    scenario is skipped: we never guess.
    """
    if mode == "any":
        return True, ""
    if state in UNKNOWN_STATES:
        return False, "shabbat_sensor_unavailable"
    in_effect = state == "on"
    if mode == "only":
        return (in_effect, "" if in_effect else "not_shabbat")
    return (not in_effect, "" if not in_effect else "shabbat")  # mode == "not"


def state_holds(spec: dict[str, Any], raw: str | None) -> bool:
    """Does a state satisfy {mode, value}?  Unknown/unavailable never satisfies."""
    if raw in UNKNOWN_STATES:
        return False
    if spec["mode"] == "equals":
        return raw == spec["value"]
    try:
        num, limit = float(raw), float(spec["value"])  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return False
    return num > limit if spec["mode"] == "above" else num < limit


def state_crossed(trigger: dict[str, Any], old: str | None, new: str | None) -> bool:
    """Edge detection for state triggers: fire only when the condition becomes true."""
    if trigger.get("mode") == "changes":  # any real change; coming back from unavailable / unknown is not a press
        return old not in UNKNOWN_STATES and new not in UNKNOWN_STATES and old != new
    return state_holds(trigger, new) and not state_holds(trigger, old)


def plan_catchup(due: list[dict[str, Any]]) -> tuple[list[str], list[str]]:
    """Order missed runs and find the ones that cannot be applied safely.

    ``due``: [{"id", "when": datetime, "actions": [...]}].  Returns (ids to run, oldest
    first; ids left out).  Two runs due in the same minute that set one device to
    different things are both left out: which one should win is not known.
    """
    by_minute: dict[datetime, list[dict[str, Any]]] = {}
    for item in due:
        by_minute.setdefault(item["when"].replace(second=0, microsecond=0), []).append(item)
    conflicts: set[str] = set()
    for items in by_minute.values():
        wanted: dict[str, set[tuple[Any, ...]]] = {}
        owners: dict[str, set[str]] = {}
        for item in items:
            for action in item["actions"]:
                eid = action["entity_id"]
                wanted.setdefault(eid, set()).add((action.get("op"), action.get("value")))
                owners.setdefault(eid, set()).add(item["id"])
        for eid, ops in wanted.items():
            if len(ops) > 1:
                conflicts |= owners[eid]
    order = sorted((i for i in due if i["id"] not in conflicts), key=lambda i: (i["when"], i["id"]))
    return [i["id"] for i in order], sorted(conflicts)


def describe_trigger(trigger: dict[str, Any]) -> str:
    """Short machine-readable summary used in logs."""
    t = trigger["type"]
    if t == "time":
        return f"time {trigger['at']}"
    if t == "state":
        return f"{trigger['entity_id']} {trigger['mode']} {trigger['value']}"
    if t == "manual":
        return "manual"
    return f"{trigger['event']} {trigger.get('offset_min', 0):+d}min"


# ---------------------------------------------------------------- runner
class ScenarioRunner:
    """Arms every enabled scenario and executes it when its trigger fires."""

    def __init__(self, hass: HomeAssistant, manager) -> None:
        self.hass = hass
        self._manager = manager
        self._unsubs: dict[str, list[Callable[[], None]]] = {}
        self._recovered = False
        self.ext = None  # ExtStore (0.42.0): toggle, groups and the extended scenarios; None or disabled -> ordinary scenarios only

    def _all(self) -> list[dict[str, Any]]:
        """Ordinary scenarios plus, only while the feature is switched on, the extended ones."""
        return [*self._manager.data.get("scenarios", []), *(self.ext.active_scenarios() if self.ext is not None else [])]

    def all(self) -> list[dict[str, Any]]:
        return self._all()

    async def async_change(self, change: Callable[[list[dict[str, Any]]], bool]) -> None:
        """Lets ``change`` edit the scenarios of both stores; what it touched is saved."""
        if change(self._manager.data.get("scenarios", [])):
            await self._manager.async_save()
        if self.ext is not None and any(s.get("camera") for s in self.ext.data["scenarios"]):
            await self.ext.async_mutate(lambda d: change(d["scenarios"]))

    # -- lifecycle
    @callback
    def async_reload(self) -> None:
        self.async_stop()
        for scenario in self._all():
            if scenario.get("enabled"):
                try:
                    self._arm(scenario)
                except Exception:  # noqa: BLE001 - one bad scenario must not stop the others
                    _LOGGER.exception("Could not arm scenario %s", scenario.get("id"))

    @callback
    def async_stop(self) -> None:
        for unsubs in self._unsubs.values():
            for unsub in unsubs:
                unsub()
        self._unsubs.clear()

    def _add(self, sid: str, unsub: Callable[[], None]) -> None:
        self._unsubs.setdefault(sid, []).append(unsub)

    # -- source lookup (entity ids are resolved from the registry, never guessed)
    def jewish_entity(self, domain: str, key: str) -> str | None:
        registry = er.async_get(self.hass)
        for entry in registry.entities.values():
            if (
                entry.platform == JEWISH_DOMAIN
                and entry.domain == domain
                and entry.unique_id.endswith(f"-{key}")
                and not entry.disabled
            ):
                return entry.entity_id
        return None

    def sources(self) -> dict[str, bool]:
        return {
            "sun": bool(self.hass.config.latitude or self.hass.config.longitude),  # sunrise/sunset need a home location
            "candle_lighting": self.jewish_entity(*JEWISH_SENSOR_KEY["candle_lighting"]) is not None,
            "havdalah": self.jewish_entity(*JEWISH_SENSOR_KEY["havdalah"]) is not None,
            "issur_melacha": self.jewish_entity(*ISSUR_KEY) is not None,
        }

    # -- arming
    def _arm(self, scenario: dict[str, Any]) -> None:
        sid, trigger = scenario["id"], scenario["trigger"]
        kind = trigger["type"]

        @callback
        def fire(*_args: Any) -> None:
            self.hass.async_create_task(self.async_run(sid, reason=describe_trigger(trigger)))

        if kind == "time":
            hour, minute = (int(x) for x in trigger["at"].split(":"))
            self._add(sid, async_track_time_change(self.hass, fire, hour=hour, minute=minute, second=0))
        elif kind == "sun":
            offset = timedelta(minutes=trigger.get("offset_min", 0))
            track = async_track_sunrise if trigger["event"] == "sunrise" else async_track_sunset
            self._add(sid, track(self.hass, fire, offset))
        elif kind == "jewish":
            self._arm_jewish(scenario, fire)
        elif kind == "state":
            @callback
            def changed(event: Event) -> None:
                new, old = event.data.get("new_state"), event.data.get("old_state")
                if state_crossed(trigger, old.state if old else None, new.state if new else None):
                    fire()

            self._add(sid, async_track_state_change_event(self.hass, [trigger["entity_id"]], changed))
        # "manual" scenarios have nothing to arm: they run from the dashboard button

    def _arm_jewish(self, scenario: dict[str, Any], fire: Callable[..., None]) -> None:
        sid, trigger = scenario["id"], scenario["trigger"]
        entity_id = self.jewish_entity(*JEWISH_SENSOR_KEY[trigger["event"]])
        if entity_id is None:
            _LOGGER.warning("Scenario %s needs HA's Jewish Calendar integration (not found); not armed", sid)
            return
        offset = timedelta(minutes=trigger.get("offset_min", 0))
        timer: dict[str, Callable[[], None] | None] = {"cancel": None}
        fired_for: dict[str, datetime | None] = {"at": None}

        def schedule() -> None:
            if timer["cancel"]:
                timer["cancel"]()
                timer["cancel"] = None
            target = self._sensor_time(entity_id)
            if target is None:
                return  # sensor unavailable: wait for it to report a time
            target = target + offset
            if target <= dt_util.utcnow() or fired_for["at"] == target:
                return  # past (or already fired): the sensor will move to the next event

            @callback
            def _fire(_now: datetime) -> None:
                fired_for["at"] = target
                timer["cancel"] = None
                fire()

            timer["cancel"] = async_track_point_in_utc_time(self.hass, _fire, target)

        @callback
        def _changed(_event: Event) -> None:
            schedule()

        schedule()
        self._add(sid, async_track_state_change_event(self.hass, [entity_id], _changed))
        self._add(sid, lambda: timer["cancel"] and timer["cancel"]())

    def _sensor_time(self, entity_id: str) -> datetime | None:
        state = self.hass.states.get(entity_id)
        if state is None or state.state in UNKNOWN_STATES:
            return None
        return dt_util.parse_datetime(state.state)

    # -- preview
    def next_run(self, scenario: dict[str, Any]) -> str | None:
        """Next time the trigger itself fires (conditions are evaluated at run time)."""
        trigger = scenario["trigger"]
        now = dt_util.utcnow()
        if trigger["type"] in ("manual", "state"):
            return None  # no scheduled time
        if trigger["type"] == "time":
            hour, minute = (int(x) for x in trigger["at"].split(":"))
            local = dt_util.now()
            nxt = local.replace(hour=hour, minute=minute, second=0, microsecond=0)
            if nxt <= local:
                nxt += timedelta(days=1)
            return nxt.isoformat()
        offset = timedelta(minutes=trigger.get("offset_min", 0))
        if trigger["type"] == "sun":
            when = get_astral_event_next(self.hass, trigger["event"], now, offset)
            return when.isoformat() if when else None
        entity_id = self.jewish_entity(*JEWISH_SENSOR_KEY[trigger["event"]])
        target = entity_id and self._sensor_time(entity_id)
        if not target:
            return None
        target += offset
        return target.isoformat() if target > now else None

    # -- catch-up after a restart
    def previous_occurrence(self, scenario: dict[str, Any], now: datetime | None = None) -> datetime | None:
        """Latest past time the trigger fired (UTC), or None when it cannot be known."""
        now = now or dt_util.utcnow()
        trigger = scenario["trigger"]
        if trigger["type"] == "time":
            hour, minute = (int(x) for x in trigger["at"].split(":"))
            local = dt_util.as_local(now)
            prev = local.replace(hour=hour, minute=minute, second=0, microsecond=0)
            if prev > local:
                prev -= timedelta(days=1)
            return dt_util.as_utc(prev)
        offset = timedelta(minutes=trigger.get("offset_min", 0))
        if trigger["type"] == "sun":
            if not (self.hass.config.latitude or self.hass.config.longitude):
                return None
            today = dt_util.as_local(now).date()
            for day in (today, today - timedelta(days=1)):
                event = get_astral_event_date(self.hass, trigger["event"], day)
                if event is not None and event + offset <= now:
                    return dt_util.as_utc(event + offset)
            return None
        if trigger["type"] == "jewish":
            entity_id = self.jewish_entity(*JEWISH_SENSOR_KEY[trigger["event"]])
            base = entity_id and self._sensor_time(entity_id)
            if not base:
                return None
            target = base + offset
            # HA's "upcoming" sensor keeps showing this Shabbat/holiday until havdalah;
            # a time in the past is therefore the occurrence that was just missed.
            return dt_util.as_utc(target) if target <= now else None
        return None  # manual / state triggers have no schedule

    async def async_recover(self, now: datetime | None = None) -> dict[str, Any]:
        """Once, after Home Assistant starts: run scheduled scenarios missed during the restart."""
        if self._recovered:
            return {"caught_up": [], "conflicts": []}
        self._recovered = True
        now = now or dt_util.utcnow()
        due: list[dict[str, Any]] = []
        for scenario in self._all():
            if not scenario.get("enabled") or scenario["trigger"]["type"] not in SCHEDULED_TRIGGERS:
                continue
            prev = self.previous_occurrence(scenario, now)
            if prev is None or now - prev > CATCHUP_WINDOW:
                continue
            last = dt_util.parse_datetime((scenario.get("last_run") or {}).get("at") or "")
            if last is not None and last >= prev:
                continue  # it ran (or was deliberately skipped) before the restart
            due.append({"id": scenario["id"], "when": prev, "actions": scenario["actions"], "name": scenario["name"]})
        order, conflicts = plan_catchup(due)
        by_id = {item["id"]: item for item in due}
        ran: list[str] = []
        for sid in order:
            item = by_id[sid]
            extra = {"reason": "catch-up", "occurrence": item["when"].isoformat()}
            try:
                entry = await self.async_run(sid, reason="catch-up", when=item["when"], extra=extra)
            except Exception as err:  # noqa: BLE001 - one broken scenario must not stop the others
                _LOGGER.exception("INFINITIX catch-up of scenario %s failed", sid)
                self._audit("scenario_catchup", item, False, f"error: {err}"[:200])
                continue
            if entry.get("ran"):
                ran.append(sid)
                self._audit("scenario_catchup", item, entry.get("ok", False), entry.get("note", ""))
            else:  # day / Shabbat / condition said no: written to the run record, and to the audit log as a skip
                self._audit("scenario_catchup_skipped", item, True, entry.get("note", ""))
        for sid in conflicts:
            item = by_id[sid]
            scenario = next(s for s in self._all() if s["id"] == sid)
            extra = {"reason": "catch-up", "occurrence": item["when"].isoformat()}
            await self._record(scenario, False, "catchup_conflict", executed=False, extra=extra)
            self._audit("scenario_catchup_conflict", item, False, "catchup_conflict")
        if ran or conflicts:
            _LOGGER.warning("INFINITIX caught up %d scenario(s) missed during the restart; left out %d (conflict)", len(ran), len(conflicts))
        return {"caught_up": ran, "conflicts": conflicts}

    def _audit(self, action: str, item: dict[str, Any], ok: bool, note: str) -> None:
        audit = self.hass.data.get(DOMAIN, {}).get("audit")
        if audit is None:
            return
        when = dt_util.as_local(item["when"]).strftime("%H:%M")
        audit.record("config", action, user_name="INFINITIX", detail=f"{item['name']} ({when}): {note}", ok=ok)

    # -- execution
    async def async_run(
        self,
        sid: str,
        reason: str = "manual",
        force: bool = False,
        *,
        when: datetime | None = None,
        extra: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Run a scenario now.  ``when``: the occurrence it belongs to (catch-up runs late, the
        weekday check uses that time); ``extra``: fields added to the run record."""
        scenario = next((s for s in self._all() if s["id"] == sid), None)
        if scenario is None:
            return {"ok": False, "note": "not_found"}

        note = ""
        if not force:
            if not day_allowed(scenario["days"], dt_util.as_local(when or dt_util.utcnow()).weekday()):
                return await self._record(scenario, True, "skipped_day", executed=False, extra=extra)
            issur = self.jewish_entity(*ISSUR_KEY)
            state = self.hass.states.get(issur).state if issur and self.hass.states.get(issur) else None
            allowed, note = shabbat_allowed(scenario["shabbat"], state)
            if not allowed:
                return await self._record(scenario, note.startswith("not_") or note == "shabbat", note, executed=False, extra=extra)

        cond = scenario.get("condition")
        if cond and not force:
            st = self.hass.states.get(cond["entity_id"])
            if not state_holds(cond, st.state if st else None):
                return await self._record(scenario, True, "skipped_condition", executed=False, extra=extra)

        if scenario.get("behavior") == "notify":
            return await self._raise_alert(scenario, extra)

        errors: list[str] = []
        openings = self.hass.data.get(DOMAIN, {}).get("openings")
        for action in scenario["actions"]:
            if openings is not None and (shut := openings.refused(action)):  # whatever was saved, by whom or when
                errors.append(f"blocked_opening: {', '.join(openings.name(e) for e in shut)}")
                continue
            if self.ext is not None and ("group_id" in action or action.get("op") == "toggle"):
                if (problem := await self.ext.run_action(action, who=f"scenario:{scenario['name']}")) is not None:
                    errors.append(problem)
                continue
            domain, service, data = service_call(action["entity_id"], action["op"], action.get("value"))
            try:
                await self.hass.services.async_call(domain, service, data, blocking=True)
            except Exception as err:  # noqa: BLE001
                errors.append(f"{action['entity_id']}: {err}")
        _LOGGER.info("INFINITIX scenario %s ran (%s): %d action(s), %d error(s)", sid, reason, len(scenario["actions"]), len(errors))
        return await self._record(scenario, not errors, "; ".join(errors)[:300] or "ok", executed=True, extra=extra)

    async def _raise_alert(self, scenario: dict[str, Any], extra: dict[str, Any] | None = None) -> dict[str, Any]:
        """Alert-only scenario: show it on the dashboard and in HA's notifications; control nothing."""
        message = scenario.get("message") or scenario["name"]
        scenario["alert"] = {"at": dt_util.utcnow().isoformat(), "message": message}
        note = "alert"
        try:
            await self.hass.services.async_call(
                "persistent_notification", "create",
                {"title": scenario["name"], "message": message, "notification_id": f"infinitix_{scenario['id']}"},
                blocking=True,
            )
        except Exception as err:  # noqa: BLE001 - the dashboard alert still stands
            note = f"alert (notification failed: {err})"[:300]
        _LOGGER.info("INFINITIX alert raised by scenario %s", scenario["id"])
        return await self._record(scenario, True, note, executed=True, extra=extra)

    async def async_dismiss(self, sid: str) -> bool:
        scenario = next((s for s in self._manager.data.get("scenarios", []) if s["id"] == sid), None)
        if scenario is None or not scenario.get("alert"):
            return False
        scenario["alert"] = None
        await self._manager.async_save()
        try:
            await self.hass.services.async_call(
                "persistent_notification", "dismiss", {"notification_id": f"infinitix_{sid}"}, blocking=True
            )
        except Exception:  # noqa: BLE001 - nothing to dismiss is fine
            pass
        return True

    async def _record(
        self, scenario: dict[str, Any], ok: bool, note: str, *, executed: bool, extra: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        entry = {"at": dt_util.utcnow().isoformat(), "ok": ok, "note": note, "ran": executed, **(extra or {})}
        scenario["last_run"] = entry
        if self.ext is not None and any(x["id"] == scenario["id"] for x in self.ext.data["scenarios"]):
            await self.ext.set_last_run(scenario["id"], entry)  # by id: a group run in the same scenario may have replaced the live objects
        else:
            await self._manager.async_save()
        return entry
