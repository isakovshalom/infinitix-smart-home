"""Toggle and device groups for scenarios (0.42.0).

Everything that older versions cannot read lives in its OWN store, ``infinitix.scenario_ext``.  ``infinitix.config`` (schema 11) and its
``scenarios`` list are never touched, so going back to an older version simply hides the extended scenarios instead of breaking
the scenario screen (checked against 0.41.0: a ``toggle``/``group_id``/``state_change`` entry inside ``scenarios`` made it fail).

Rules enforced HERE, on the server (the screens only mirror them):
* only light, switch, fan and input_boolean can be toggled or grouped - never locks, alarms, covers, climate, media, valves, sirens...
* an entity the technician marked "excluded" (fridge, server, router...) is refused even when it is a plain switch;
* a group toggle is predictable: if any AVAILABLE member is on, every available member goes off; otherwise every one goes on;
* a group never rolls back by itself: a partly failed run is reported as partial.
"""

from __future__ import annotations

import asyncio
import copy
import re
import secrets
from typing import Any

from homeassistant.core import Context, HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

SCHEMA = 1
STORE_KEY = "infinitix.scenario_ext"
ALLOWED_DOMAINS = ("light", "switch", "fan", "input_boolean")
OPS = ("on", "off", "toggle")
MAX_GROUPS = 50
MAX_MEMBERS = 40
MAX_SCENARIOS = 50
MAX_LOG = 50
CONCURRENCY = 5
UNAVAILABLE = ("unavailable", "unknown", "")
_EID = re.compile(r"^[a-z0-9_]+\.[a-z0-9_]+$")


class ExtError(Exception):
    def __init__(self, code: str, message: str = "") -> None:
        super().__init__(message or code)
        self.code = code
        self.message = message or code


def now() -> str:
    return dt_util.utcnow().isoformat()


def name_key(name: str) -> str:
    """Names that differ only by case or spacing are the same name."""
    return re.sub(r"\s+", "", str(name or "")).casefold()


def default_data() -> dict[str, Any]:
    return {"schema": SCHEMA, "settings": {"enabled": False, "excluded": []}, "groups": [], "scenarios": [], "log": [],
            "downgrade": {"last_backup": None}}


def normalize(raw: Any) -> dict[str, Any]:
    """Fill what is missing, keep what is there (a half-written file never loses its groups)."""
    base = default_data()
    if not isinstance(raw, dict):
        return base
    out = {**base, **copy.deepcopy(raw)}
    out["settings"] = {**base["settings"], **(out.get("settings") if isinstance(out.get("settings"), dict) else {})}
    for key in ("groups", "scenarios", "log"):
        if not isinstance(out.get(key), list):
            out[key] = []
    if not isinstance(out["settings"].get("excluded"), list):
        out["settings"]["excluded"] = []
    out["settings"]["enabled"] = bool(out["settings"].get("enabled"))
    return out


def excluded_ids(data: dict[str, Any]) -> set[str]:
    return {x.get("entity_id") for x in data["settings"]["excluded"] if isinstance(x, dict)}


def domain_of(eid: str) -> str:
    return eid.split(".", 1)[0]


def check_entity(data: dict[str, Any], eid: Any, *, for_membership: bool = True) -> str:
    """Return the clean entity id, or raise ExtError.  The one place that decides what may be toggled or grouped."""
    eid = str(eid or "").strip().lower()
    if not _EID.match(eid):
        raise ExtError("invalid", "bad entity id")
    if domain_of(eid) not in ALLOWED_DOMAINS:
        raise ExtError("domain_not_allowed", f"{domain_of(eid)} cannot be toggled or grouped")
    if for_membership and eid in excluded_ids(data):
        raise ExtError("entity_excluded", f"{eid} is marked as not for groups")
    return eid


# ---------------------------------------------------------------- groups
def clean_group(raw: Any, data: dict[str, Any], *, existing_id: str | None = None) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise ExtError("invalid", "group must be an object")
    name = re.sub(r"\s+", " ", str(raw.get("name") or "")).strip()[:40]
    if not name:
        raise ExtError("invalid", "a group needs a name")
    key = name_key(name)
    if any(g["name_key"] == key and g["id"] != existing_id for g in data["groups"]):
        raise ExtError("name_taken", "a group with this name already exists")
    members_raw = raw.get("members")
    if not isinstance(members_raw, list) or not 1 <= len(members_raw) <= MAX_MEMBERS:
        raise ExtError("invalid", f"a group needs 1-{MAX_MEMBERS} members")
    members: list[str] = []
    for m in members_raw:
        eid = check_entity(data, m)
        if eid in members:
            raise ExtError("invalid", f"{eid} is listed twice")
        members.append(eid)
    return {"name": name, "name_key": key, "icon": str(raw.get("icon") or "")[:40], "members": members,
            "whole_home": bool(raw.get("whole_home", False)), "confirm_off": bool(raw.get("confirm_off", False))}


def op_group_create(data: dict[str, Any], raw: Any, user: str) -> dict[str, Any]:
    if len(data["groups"]) >= MAX_GROUPS:
        raise ExtError("limit", f"at most {MAX_GROUPS} groups")
    g = {"id": "g-" + secrets.token_hex(5), **clean_group(raw, data), "created_by": user, "created_at": now(), "updated_at": now()}
    data["groups"].append(g)
    return g


def op_group_update(data: dict[str, Any], gid: str, raw: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    g = find_group(data, gid)
    before = {"name": g["name"], "members": list(g["members"])}
    g.update(clean_group(raw, data, existing_id=gid))
    g["updated_at"] = now()
    return g, before


def find_group(data: dict[str, Any], gid: Any) -> dict[str, Any]:
    g = next((x for x in data["groups"] if x["id"] == gid), None)
    if g is None:
        raise ExtError("not_found", "no such group")
    return g


def users_of_group(data: dict[str, Any], gid: str) -> list[str]:
    return [s["name"] for s in data["scenarios"] if any(a.get("group_id") == gid for a in s["actions"])]


def op_group_delete(data: dict[str, Any], gid: str) -> dict[str, Any]:
    g = find_group(data, gid)
    used = users_of_group(data, gid)
    if used:
        raise ExtError("in_use", "used by: " + ", ".join(used))
    data["groups"].remove(g)
    return g


def op_excluded_set(data: dict[str, Any], eid: Any, excluded: bool, reason: str, user: str) -> None:
    eid = str(eid or "").strip().lower()
    if not _EID.match(eid):
        raise ExtError("invalid", "bad entity id")
    lst = [x for x in data["settings"]["excluded"] if x.get("entity_id") != eid]
    if excluded:
        lst.append({"entity_id": eid, "reason": str(reason or "")[:80], "added_by": user, "added_at": now()})
    data["settings"]["excluded"] = lst[-500:]


# ---------------------------------------------------------------- planning (pure)
def plan_group(states: dict[str, str | None], members: list[str], excluded: set[str], action: str) -> dict[str, Any]:
    """What a run of ``action`` would do now.  ``states``: entity id -> state string (None: the entity does not exist)."""
    if action not in OPS:
        raise ExtError("invalid", "unknown action")
    available: list[str] = []
    skipped: list[dict[str, str]] = []
    for eid in members:
        st = states.get(eid)
        if eid in excluded:
            skipped.append({"entity_id": eid, "reason": "excluded"})
        elif domain_of(eid) not in ALLOWED_DOMAINS:
            skipped.append({"entity_id": eid, "reason": "domain_not_allowed"})
        elif st is None:
            skipped.append({"entity_id": eid, "reason": "missing"})
        elif st in UNAVAILABLE:
            skipped.append({"entity_id": eid, "reason": "unavailable"})
        else:
            available.append(eid)
    on = [e for e in available if states[e] == "on"]
    resolved = None if not available else ("off" if on else "on") if action == "toggle" else action
    targets: list[str] = []
    for eid in available:
        if resolved is None:
            break
        if states[eid] == resolved:
            skipped.append({"entity_id": eid, "reason": f"already_{resolved}"})
        else:
            targets.append(eid)
    problems = [s for s in skipped if not s["reason"].startswith("already_")]
    return {"action": action, "resolved": resolved, "targets": targets, "skipped": skipped, "available": len(available),
            "on": len(on), "total": len(members), "partial": bool(problems), "nothing": resolved is None}


def confirm_reasons(group: dict[str, Any], plan: dict[str, Any], room_of) -> list[str]:
    """Why the run needs an explicit confirmation (the server enforces it; the screen asks)."""
    why: list[str] = []
    if len(group["members"]) > 5:
        why.append("many_members")
    if len({room_of(e) for e in group["members"]}) > 1:
        why.append("several_rooms")
    if group.get("whole_home"):
        why.append("whole_home")
    if plan["resolved"] == "on":
        why.append("turning_on")
    if plan["partial"]:
        why.append("partial")
    if group.get("confirm_off") and why == ["turning_on"]:
        return []  # a small, single-room group the technician allowed to run without asking
    return why


# ---------------------------------------------------------------- scenario actions
def is_ext_action(a: dict[str, Any]) -> bool:
    return "group_id" in a or a.get("op") == "toggle"


def clean_action(a: Any, data: dict[str, Any]) -> dict[str, Any]:
    """Validate an action of an extended scenario: a toggle, a group action, or any ordinary action."""
    from .validation import ConfigError, _scenario_action

    if not isinstance(a, dict):
        raise ExtError("invalid", "action must be an object")
    if "group_id" in a:
        g = find_group(data, a.get("group_id"))
        if a.get("op") not in OPS:
            raise ExtError("invalid", "a group can be turned on, off or toggled")
        return {"group_id": g["id"], "op": a["op"]}
    if a.get("op") == "toggle":
        return {"entity_id": check_entity(data, a.get("entity_id")), "op": "toggle"}
    try:
        return _scenario_action(a)
    except ConfigError as err:
        raise ExtError("invalid", str(err)) from err


def clean_scenario(raw: Any, data: dict[str, Any], config_ids: set[str], existing_ids: set[str]) -> dict[str, Any]:
    """Use the ordinary scenario validator for everything but the actions, so triggers, days, Shabbat and conditions stay identical."""
    from .validation import ConfigError, validate_scenarios

    if not isinstance(raw, dict):
        raise ExtError("invalid", "scenario must be an object")
    sid = str(raw.get("id") or "")
    if not sid.startswith("x-") or len(sid) > 40:
        raise ExtError("invalid", "extended scenario ids start with x-")
    if sid in config_ids:
        raise ExtError("invalid", "id already used by an ordinary scenario")
    actions_raw = raw.get("actions")
    if not isinstance(actions_raw, list) or not 1 <= len(actions_raw) <= 50 or raw.get("behavior", "run") != "run":
        raise ExtError("invalid", "an extended scenario runs 1-50 actions")
    actions = [clean_action(a, data) for a in actions_raw]
    if not any(is_ext_action(a) for a in actions):
        raise ExtError("not_extended", "no toggle or group action: keep it an ordinary scenario")
    if raw.get("camera") is not None and any(str(a.get("entity_id") or "").startswith(("scene.", "script.")) for a in actions):
        raise ExtError("invalid", "a camera scenario cannot run a scene or a script")
    stub = {**raw, "id": sid, "actions": [{"entity_id": "light.stub", "op": "off"}], "behavior": "run"}
    try:
        base = validate_scenarios([stub])[0]
    except ConfigError as err:
        raise ExtError("invalid", str(err)) from err
    base["actions"] = actions
    return base


def op_scenarios_save(data: dict[str, Any], raw_list: Any, config_ids: set[str]) -> None:
    if not isinstance(raw_list, list) or len(raw_list) > MAX_SCENARIOS:
        raise ExtError("limit", f"at most {MAX_SCENARIOS} extended scenarios")
    out, seen = [], set()
    old = {s["id"]: s for s in data["scenarios"]}
    for raw in raw_list:
        sc = clean_scenario(raw, data, config_ids, seen)
        if sc["id"] in seen:
            raise ExtError("invalid", "duplicate scenario id")
        seen.add(sc["id"])
        sc["last_run"] = (old.get(sc["id"]) or {}).get("last_run")  # owned by the server
        sc["owner"] = (old.get(sc["id"]) or {}).get("owner", "")
        out.append(sc)
    data["scenarios"] = out


def downgrade_report(data: dict[str, Any]) -> dict[str, Any]:
    return {"scenarios": [{"id": s["id"], "name": s["name"], "uses": sorted({("group" if "group_id" in a else "toggle") for a in s["actions"] if is_ext_action(a)})}
                          for s in data["scenarios"]],
            "groups": [{"id": g["id"], "name": g["name"], "members": len(g["members"]), "used_by": users_of_group(data, g["id"])} for g in data["groups"]]}


# ---------------------------------------------------------------- the store and the runner
class ExtStore:
    """Persistent state plus execution.  One lock serialises writes; a run that is already in flight refuses a second identical press."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, 1, STORE_KEY)
        self.data: dict[str, Any] = default_data()
        self.state = "new"
        self._lock = asyncio.Lock()
        self._busy: set[str] = set()

    async def async_load(self) -> None:
        try:
            stored = await self._store.async_load()
        except Exception:  # noqa: BLE001 - never stop the integration for this
            stored = None
            self.state = "recovered"
        self.data = normalize(stored)
        if self.state == "new":
            self.state = "loaded" if stored is not None else "created"

    async def async_mutate(self, fn):
        """Run ``fn(data)`` on a copy; save; swap.  A failed validation or write leaves the live data untouched."""
        async with self._lock:
            work = copy.deepcopy(self.data)
            result = fn(work)
            await self._store.async_save(work)
            self.data = work
            return result

    async def set_last_run(self, sid: str, entry: dict[str, Any]) -> None:
        def fn(d: dict[str, Any]) -> None:
            for sc in d["scenarios"]:
                if sc["id"] == sid:
                    sc["last_run"] = entry

        await self.async_mutate(fn)

    @property
    def enabled(self) -> bool:
        return bool(self.data["settings"]["enabled"])

    def active_scenarios(self) -> list[dict[str, Any]]:
        return self.data["scenarios"] if self.enabled else []

    def states(self, eids: list[str]) -> dict[str, str | None]:
        out = {}
        for e in eids:
            st = self.hass.states.get(e)
            out[e] = st.state if st else None
        return out

    # -- execution
    async def _call(self, eid: str, want: str, context: Context | None) -> str | None:
        """Returns an error text or None.  Home Assistant's answer decides: a failed service is never reported as success."""
        try:
            await self.hass.services.async_call(domain_of(eid), "turn_on" if want == "on" else "turn_off", {"entity_id": eid}, blocking=True, context=context)
        except Exception as err:  # noqa: BLE001
            return str(err)[:160] or type(err).__name__
        return None

    async def toggle_entity(self, eid: str, context: Context | None = None) -> dict[str, Any]:
        """One entity, read NOW.  unknown/unavailable is skipped with an error, never guessed."""
        try:
            eid = check_entity(self.data, eid)
        except ExtError as err:
            return {"ok": False, "error": err.code, "entity_id": eid}
        st = self.hass.states.get(eid)
        if st is None or st.state in UNAVAILABLE:
            return {"ok": False, "error": "unavailable", "entity_id": eid}
        want = "off" if st.state == "on" else "on"
        err = await self._call(eid, want, context)
        return {"ok": err is None, "error": err, "entity_id": eid, "requested": want}

    async def run_group(self, gid: str, action: str, *, who: str, context: Context | None = None, allowed=None) -> dict[str, Any]:
        """Run a group.  ``allowed(eid) -> bool``: which members this caller may control (others are skipped and reported)."""
        g = find_group(self.data, gid)
        key = f"group:{gid}"
        if key in self._busy:
            raise ExtError("busy", "this group is already running")
        self._busy.add(key)
        try:
            ex = excluded_ids(self.data)
            members = list(g["members"])  # snapshot: a parallel edit cannot change a run that has started
            states = self.states(members)
            plan = plan_group(states, members, ex, action)
            denied = [e for e in plan["targets"] if allowed is not None and not allowed(e)]
            targets = [e for e in plan["targets"] if e not in denied]
            sem = asyncio.Semaphore(CONCURRENCY)
            rows: dict[str, dict[str, Any]] = {}

            async def one(eid: str) -> None:
                async with sem:
                    err = await self._call(eid, plan["resolved"], context)
                    st = self.hass.states.get(eid)
                    rows[eid] = {"entity_id": eid, "state_before": states[eid], "requested_action": plan["resolved"],
                                 "result": "failed" if err else "ok", "state_after": st.state if st else None, "error": err, "skipped_reason": None}

            if not plan["nothing"]:
                await asyncio.gather(*(one(e) for e in targets))
            for s in plan["skipped"]:
                rows[s["entity_id"]] = {"entity_id": s["entity_id"], "state_before": states.get(s["entity_id"]), "requested_action": plan["resolved"],
                                        "result": "skipped", "state_after": states.get(s["entity_id"]), "error": None, "skipped_reason": s["reason"]}
            for e in denied:
                rows[e] = {"entity_id": e, "state_before": states.get(e), "requested_action": plan["resolved"], "result": "skipped",
                           "state_after": states.get(e), "error": None, "skipped_reason": "not_permitted"}
            counts = {"succeeded": sum(r["result"] == "ok" for r in rows.values()), "failed": sum(r["result"] == "failed" for r in rows.values()),
                      "skipped": sum(r["result"] == "skipped" for r in rows.values())}
            problems = counts["failed"] or any(r["skipped_reason"] and not r["skipped_reason"].startswith("already_") for r in rows.values())
            result = "skipped" if plan["nothing"] else "failed" if counts["succeeded"] == 0 and counts["failed"] else "partial" if problems else "ok"
            op = {"operation_id": "op-" + secrets.token_hex(6), "group_id": gid, "requested_by": who, "started_at": now(), "action": action,
                  "resolved": plan["resolved"], "result": result, "counts": counts, "members": [rows[m] for m in members if m in rows]}
            def _log(d: dict[str, Any]) -> None:
                d["log"].append(op)
                d["log"] = d["log"][-MAX_LOG:]

            await self.async_mutate(_log)
            return op
        finally:
            self._busy.discard(key)

    async def run_action(self, action: dict[str, Any], *, who: str = "scenario") -> str | None:
        """One extended action of a scenario.  Returns an error text, or None when everything asked for succeeded."""
        try:
            if "group_id" in action:
                op = await self.run_group(action["group_id"], action["op"], who=who)
                if op["result"] == "ok":
                    return None
                return f"group {action['group_id']}: {op['result']} ({op['counts']['succeeded']} ok, {op['counts']['failed']} failed, {op['counts']['skipped']} skipped)"
            res = await self.toggle_entity(action["entity_id"])
            return None if res["ok"] else f"{action['entity_id']}: {res['error']}"
        except ExtError as err:
            return f"{action.get('group_id') or action.get('entity_id')}: {err.code}"
