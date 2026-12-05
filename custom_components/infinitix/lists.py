"""Shopping lists: which Home Assistant to-do lists INFINITIX shows, and which one is the default.

Home Assistant stays the source of truth: the lists and their items live in `todo.*` entities.  INFINITIX only
stores *references*, by entity-registry id (survives a rename of the entity id or the display name), with the
entity id as a fallback for entities that have no registry entry.

Creating a list uses HA's own Local To-do config flow (`local_todo`), the same flow the HA frontend runs.
Renaming sets the entity's name in the entity registry (and the Local To-do entry title), exactly what HA's
entity settings dialog does.  Nothing here deletes a list or its items.
"""

from __future__ import annotations

import asyncio
import re
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

MAX_LISTS = 20
LEGACY_DEFAULT = "todo.shopping_list"
_TODO_RE = re.compile(r"^todo\.[a-z0-9_]{1,80}$")


class ListError(Exception):
    def __init__(self, code: str, detail: str = "") -> None:
        super().__init__(detail or code)
        self.code, self.detail = code, detail or code


def valid_ref(ref: Any) -> bool:
    return isinstance(ref, dict) and isinstance(ref.get("entity_id"), str) and bool(_TODO_RE.match(ref["entity_id"])) \
        and (ref.get("id") is None or (isinstance(ref["id"], str) and 0 < len(ref["id"]) <= 64))


def _entry(hass: HomeAssistant, ref: dict[str, Any]) -> er.RegistryEntry | None:
    reg = er.async_get(hass)
    if ref.get("id"):
        found = reg.async_get(ref["id"])  # registry id: survives entity-id changes
        if found:
            return found
    return reg.async_get(ref["entity_id"])


def describe(hass: HomeAssistant, ref: dict[str, Any]) -> dict[str, Any]:
    """Current facts about one stored reference (never raises)."""
    entry = _entry(hass, ref)
    eid = entry.entity_id if entry else ref["entity_id"]
    state = hass.states.get(eid)
    name = (state.attributes.get("friendly_name") if state else None) or (entry.name or entry.original_name if entry else None) or eid
    return {
        "registry_id": entry.id if entry else ref.get("id"),
        "entity_id": eid,
        "name": name,
        "available": bool(state) and state.state != "unavailable",
        "resolved": bool(entry) or bool(state),  # False: the entity is gone, the admin must reconnect the list
        "moved": eid != ref["entity_id"],
    }


def overview(hass: HomeAssistant, data: dict[str, Any]) -> dict[str, Any]:
    """What the dashboard needs: connected lists, the default one and any problem with it."""
    cfg = data.get("shopping_lists") or {}
    refs = [r for r in cfg.get("connected", []) if valid_ref(r)]
    lists = [describe(hass, r) for r in refs]
    managed = bool(refs)
    default_ref = cfg.get("default")
    default = next((l for l in lists if default_ref and default_ref in (l["registry_id"], l["entity_id"])), None)
    issue = None
    if managed:
        if default_ref and default is None:
            issue = "missing"
        elif default is not None and (not default["resolved"] or not default["available"]):
            issue = "unavailable"
        if default is None and not default_ref and lists:
            default = lists[0]  # nothing chosen yet: the first connected list
    return {"managed": managed, "lists": lists, "default": default["registry_id"] or default["entity_id"] if default else None,
            "default_entity": default["entity_id"] if default else None, "issue": issue}


def connected_entity_ids(hass: HomeAssistant, data: dict[str, Any]) -> set[str]:
    return {l["entity_id"] for l in overview(hass, data)["lists"]}


def discover(hass: HomeAssistant, data: dict[str, Any]) -> list[dict[str, Any]]:
    """Every to-do list HA offers (for the administrator's picker)."""
    reg = er.async_get(hass)
    taken = connected_entity_ids(hass, data)
    out = []
    for state in hass.states.async_all("todo"):
        entry = reg.async_get(state.entity_id)
        out.append({
            "entity_id": state.entity_id, "registry_id": entry.id if entry else None,
            "name": state.attributes.get("friendly_name") or state.entity_id,
            "platform": entry.platform if entry else None, "connected": state.entity_id in taken,
            "available": state.state != "unavailable",
        })
    return sorted(out, key=lambda x: x["name"].casefold())


def _ref_for(hass: HomeAssistant, entity_id: str) -> dict[str, Any]:
    entry = er.async_get(hass).async_get(entity_id)
    if entry is None and hass.states.get(entity_id) is None:
        raise ListError("not_found", "no such to-do list in Home Assistant")
    return {"id": entry.id if entry else None, "entity_id": entity_id}


def _cfg(data: dict[str, Any]) -> dict[str, Any]:
    return data.setdefault("shopping_lists", {"connected": [], "default": None})


def connect(hass: HomeAssistant, data: dict[str, Any], entity_id: str, make_default: bool = False) -> None:
    cfg = _cfg(data)
    ref = _ref_for(hass, entity_id)
    if not any(r.get("entity_id") == entity_id or (ref["id"] and r.get("id") == ref["id"]) for r in cfg["connected"]):
        if len(cfg["connected"]) >= MAX_LISTS:
            raise ListError("too_many", f"at most {MAX_LISTS} lists")
        cfg["connected"].append(ref)
    if make_default or not cfg.get("default"):
        cfg["default"] = ref["id"] or ref["entity_id"]


def disconnect(hass: HomeAssistant, data: dict[str, Any], key: str) -> None:
    """Remove the reference only; the list and its items stay in Home Assistant."""
    cfg = _cfg(data)
    keep = [r for r in cfg["connected"] if key not in (r.get("id"), r.get("entity_id"))]
    if len(keep) == len(cfg["connected"]):
        raise ListError("not_found", "that list is not connected")
    cfg["connected"] = keep
    if cfg.get("default") == key or cfg.get("default") not in {x for r in keep for x in (r.get("id"), r.get("entity_id"))}:
        cfg["default"] = (keep[0].get("id") or keep[0]["entity_id"]) if keep else None


def set_default(hass: HomeAssistant, data: dict[str, Any], key: str) -> None:
    cfg = _cfg(data)
    for r in cfg["connected"]:
        if key in (r.get("id"), r.get("entity_id")):
            cfg["default"] = r.get("id") or r["entity_id"]
            return
    raise ListError("not_found", "that list is not connected")


def reconnect(hass: HomeAssistant, data: dict[str, Any], old_key: str, new_entity_id: str) -> None:
    """The entity id changed and could not be resolved: point the existing slot at another list."""
    cfg = _cfg(data)
    new = _ref_for(hass, new_entity_id)
    for i, r in enumerate(cfg["connected"]):
        if old_key in (r.get("id"), r.get("entity_id")):
            was_default = cfg.get("default") in (r.get("id"), r.get("entity_id"))
            if any(o is not r and (o.get("entity_id") == new["entity_id"] or (new["id"] and o.get("id") == new["id"])) for o in cfg["connected"]):
                del cfg["connected"][i]  # the target list is already connected: drop the dead slot, no duplicate
            else:
                cfg["connected"][i] = new
            if was_default:
                cfg["default"] = new["id"] or new["entity_id"]
            return
    raise ListError("not_found", "that list is not connected")


def clean_name(name: str) -> str:
    name = " ".join(str(name).split())
    if not 1 <= len(name) <= 60:
        raise ListError("bad_name", "the list name must be 1-60 characters")
    return name


async def async_create(hass: HomeAssistant, name: str) -> dict[str, Any]:
    """Create a real Local To-do list through HA's own config flow and return the entity HA generated."""
    name = clean_name(name)
    if "local_todo" not in hass.config.components and not hass.config_entries.async_entries("local_todo"):
        pass  # the integration is loaded on demand by the flow
    try:
        result = await hass.config_entries.flow.async_init("local_todo", context={"source": "user"})
        if result.get("type") != "form":
            raise ListError("flow_failed", "Home Assistant's Local To-do is not available")
        result = await hass.config_entries.flow.async_configure(result["flow_id"], {"todo_list_name": name})
    except ListError:
        raise
    except Exception as err:  # noqa: BLE001 - unknown flow / not installed / invalid
        raise ListError("flow_failed", f"could not start Home Assistant's Local To-do: {err}"[:300]) from err
    if result.get("type") == "abort":
        reason = result.get("reason", "")
        raise ListError("exists" if reason == "already_configured" else "flow_failed",
                        "a list with this name already exists in Home Assistant" if reason == "already_configured" else f"Home Assistant refused: {reason}")
    entry = result.get("result")
    if result.get("type") != "create_entry" or entry is None:
        raise ListError("flow_failed", "Home Assistant did not create the list")
    reg = er.async_get(hass)
    for _ in range(40):  # the entity appears a moment after the entry is set up
        found = [e for e in er.async_entries_for_config_entry(reg, entry.entry_id) if e.domain == "todo"]
        if found:
            await hass.async_block_till_done()
            return {"entity_id": found[0].entity_id, "registry_id": found[0].id, "name": name}
        await asyncio.sleep(0.25)
    raise ListError("not_ready", "the list was created but its entity did not appear yet; refresh in a moment")


def rename(hass: HomeAssistant, entity_id: str, name: str) -> dict[str, Any]:
    """Rename through the entity registry (what HA's entity settings do); also the Local To-do entry title."""
    name = clean_name(name)
    reg = er.async_get(hass)
    entry = reg.async_get(entity_id)
    if entry is None:
        raise ListError("no_registry", "this list has no registry entry, so Home Assistant cannot rename it from here; rename it in Home Assistant")
    reg.async_update_entity(entity_id, name=name)
    if entry.platform == "local_todo" and entry.config_entry_id:
        ce = hass.config_entries.async_get_entry(entry.config_entry_id)
        if ce is not None:
            hass.config_entries.async_update_entry(ce, title=name)
    return {"entity_id": entity_id, "registry_id": entry.id, "name": name}
