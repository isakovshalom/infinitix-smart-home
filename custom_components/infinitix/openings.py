"""What a scenario may never open: a gate, a garage or a door.

A scenario runs by itself, also when nobody is home.  Home Assistant often does not know that a relay or a cover is a gate, so the type and
the names of the device are both read.  What stays unclear is refused until the technician says that it is a shutter.  Closing and stopping are
always allowed.  This is checked when a scenario is saved and again, always, when it runs.
"""

from __future__ import annotations

from collections.abc import Callable
import re
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.storage import Store

from .wall_panel import BLOCKED, LISTED

STORE_KEY = "infinitix.openings"
_I = re.IGNORECASE
GATE = re.compile(r"שער|מחסום|ворот|калитк|гараж|шлагбаум|\b(gates?|garage|barrier)\b", _I)
DOOR = re.compile(r"דלת|מנעול|двер|замок|\b(doors?|locks?)\b", _I)
SHUTTER = re.compile(r"תריס|חלון|וילון|רולר|סוכך|штор|окно|жалюзи|рольст|\b(shutters?|blinds?|curtains?|shades?|rollers?|awning|windows?)\b", _I)
LIGHT = re.compile(r"תאור|מנור|פנס|(?<![א-ת])ה?אור(?:ות)?(?![א-ת])|свет|ламп|\b(lights?|lamps?|led)\b", _I)
CLOSING = re.compile(r"סגיר|סגור|נעיל|закры|\b(close|closing|lock)\b", _I)
RELAYS = frozenset({"switch", "input_boolean", "fan"})
ACTIVE = frozenset({"scene", "script"})
OPENS = {"cover": {"open"}, **{d: {"on", "toggle"} for d in RELAYS}, **{d: {"activate"} for d in ACTIVE}}


def classify(domain: str, kind: str, names: list[str]) -> str:
    """"gate": it opens the house; "unsure": nothing says what it is; "": harmless."""
    text = " | ".join(n for n in names if n)
    if domain == "cover":
        if kind in BLOCKED or GATE.search(text):
            return "gate"
        if kind in LISTED or SHUTTER.search(text):
            return ""
        return "gate" if DOOR.search(text) else "unsure"
    if domain in RELAYS and LIGHT.search(text):  # the light at the gate
        return ""
    if domain in ACTIVE and CLOSING.search(text):
        return ""
    return "gate" if GATE.search(text) or DOOR.search(text) else ""


class Openings:
    def __init__(self, hass: HomeAssistant, manager: Any, covers: Callable[[], set[str]]) -> None:
        self.hass, self._manager = hass, manager
        self._covers = covers  # marked as shutters for the wall panel
        self._store: Store = Store(hass, 1, STORE_KEY)
        self.ok: set[str] = set()

    async def async_load(self) -> None:
        raw = await self._store.async_load()
        self.ok = {str(x) for x in (raw or {}).get("ok") or []}

    async def async_remove(self) -> None:
        await self._store.async_remove()

    async def async_allow(self, entity_id: str, ok: bool) -> None:
        (self.ok.add if ok else self.ok.discard)(entity_id)
        await self._store.async_save({"ok": sorted(self.ok)})

    def name(self, entity_id: str) -> str:
        state = self.hass.states.get(entity_id)
        return str(((self._manager.data.get("entities") or {}).get(entity_id) or {}).get("name") or (state.name if state else entity_id))

    def kind(self, entity_id: str, seen: frozenset[str] = frozenset()) -> str:
        domain = entity_id.partition(".")[0]
        if domain not in OPENS or entity_id in self.ok:
            return ""
        state, entry = self.hass.states.get(entity_id), er.async_get(self.hass).async_get(entity_id)
        names = [entity_id.partition(".")[2].replace("_", " "), self.name(entity_id), state.name if state else ""]
        cls = str((state.attributes.get("device_class") if state else "") or "")
        if entry:
            cls = cls or str(entry.device_class or entry.original_device_class or "")
            names += [str(entry.name or ""), str(entry.original_name or "")]
            if entry.device_id and (device := dr.async_get(self.hass).async_get(entry.device_id)):
                names.append(str(device.name_by_user or device.name or ""))
        found = classify(domain, cls.lower(), names)
        if found == "unsure" and entity_id in self._covers():
            found = ""
        members = state.attributes.get("entity_id") if state else None
        if found != "gate" and isinstance(members, (list, tuple)):  # a group or a scene is as safe as what is in it
            seen = seen | {entity_id}
            inside = [self.kind(m, seen) for m in members if isinstance(m, str) and m not in seen]
            if domain == "cover" and members and not any(inside):
                return ""  # every member is a known shutter
            found = "gate" if "gate" in inside else found or next((x for x in inside if x), "")
        return found

    def refused(self, action: dict[str, Any]) -> list[str]:
        """The devices for which this action of a scenario is not allowed."""
        op = action.get("op")
        if gid := action.get("group_id"):
            ext = self.hass.data.get("infinitix", {}).get("scenario_ext")
            group = next((g for g in (ext.data.get("groups") or [] if ext else []) if g.get("id") == gid), None)
            ids = [str(m) for m in (group or {}).get("members") or []]
        else:
            ids = [str(action.get("entity_id") or "")]
        return [e for e in ids if op in OPENS.get(e.partition(".")[0], ()) and self.kind(e)]

    def fresh(self, new: list[dict[str, Any]], old: list[dict[str, Any]]) -> list[str]:
        """Refused devices that a save would add.  One that was there before the rule may stay in the list: it does not run any more, and
        the other scenarios can still be edited."""
        def pairs(s: dict[str, Any]) -> set[tuple[str, str]]:
            return {(e, str(a.get("op"))) for a in s.get("actions") or [] for e in self.refused(a)}

        before = {s.get("id"): pairs(s) for s in old}
        return sorted({self.name(e) for s in new for e, _op in pairs(s) - before.get(s.get("id"), set())})

    def table(self) -> dict[str, str]:
        """Everything that a scenario may not open, for the builder."""
        return {s.entity_id: k for s in self.hass.states.async_all(list(OPENS)) if (k := self.kind(s.entity_id))}

    def report(self, scenarios: list[dict[str, Any]]) -> list[dict[str, Any]]:
        out = []
        for s in scenarios:
            for a in s.get("actions") or []:
                out += [{"scenario": s["name"], "entity_id": e, "name": self.name(e), "kind": self.kind(e)} for e in self.refused(a)]
        return out
