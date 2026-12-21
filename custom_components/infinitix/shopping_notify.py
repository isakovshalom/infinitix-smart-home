"""Tell other people in the home when someone changes the shopping list.

Home Assistant's `todo` entity changes state (the number of open items) when an item is added,
completed or removed.  We watch that, work out who did it from the state change's context
(`user_id`, set when the change came from a signed-in user's frontend/app), diff the open items
before/after to name them, and then

* push an event to every open INFINITIX panel (they show a toast), and
* optionally call the `notify.<service>` entries the admin selected (for phones).

Limits (by design, nothing is guessed): a change made by an automation or voice assistant has no
user, so it is reported as "someone"; editing an item's text does not change the count and is not
reported; there is no user-to-phone mapping, so a phone push goes to every selected service,
including the phone of the person who made the change.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
import logging
from typing import Any

from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.util import dt as dt_util

from . import lists
from .user_notify import async_send, recipients

_LOGGER = logging.getLogger(__name__)

DEFAULT_LIST = "todo.shopping_list"
_TEXT = {
    "he": ("מישהו", "עדכן את רשימת הקניות", "נוסף", "הוסר/סומן"),
    "en": ("Someone", "updated the shopping list", "added", "removed/ticked"),
    "ru": ("Кто-то", "обновил(а) список покупок", "добавлено", "убрано/отмечено"),
}


def diff_items(old: set[str] | None, new: set[str]) -> tuple[list[str], list[str]]:
    """(added, removed) open items; unknown before-state means we cannot name anything."""
    if old is None:
        return [], []
    return sorted(new - old), sorted(old - new)


def push_message(lang: str, who: str | None, added: list[str], removed: list[str]) -> str:
    someone, updated, a_word, r_word = _TEXT.get(lang, _TEXT["en"])
    parts = []
    if added:
        parts.append(f"{a_word}: {', '.join(added[:5])}")
    if removed:
        parts.append(f"{r_word}: {', '.join(removed[:5])}")
    return f"{who or someone} {updated}" + (f" – {' · '.join(parts)}" if parts else "")


class ShoppingWatcher:
    def __init__(self, hass: HomeAssistant, manager) -> None:
        self.hass = hass
        self._manager = manager
        self._subs: dict[int, Callable[[dict[str, Any]], None]] = {}
        self._next_sub = 0
        self._snap: dict[str, set[str]] = {}
        self._lock = asyncio.Lock()
        self._unsub: Callable[[], None] | None = None

    # -- lifecycle
    @callback
    def async_start(self) -> None:
        self._unsub = self.hass.bus.async_listen(
            "state_changed", self._on_state, event_filter=self._filter
        )
        self.hass.async_create_task(self._snapshot_all())

    @callback
    def async_stop(self) -> None:
        if self._unsub:
            self._unsub()
            self._unsub = None

    @callback
    def subscribe(self, cb: Callable[[dict[str, Any]], None]) -> Callable[[], None]:
        self._next_sub += 1
        key = self._next_sub
        self._subs[key] = cb
        return lambda: self._subs.pop(key, None)

    # -- which lists count as shopping lists
    def is_shopping(self, entity_id: str) -> bool:
        if not entity_id.startswith("todo."):
            return False
        if lists.overview(self.hass, self._manager.data)["managed"]:  # the administrator chose the lists in Settings
            return entity_id in lists.connected_entity_ids(self.hass, self._manager.data)
        pref = self._manager.data.get("entities", {}).get(entity_id)
        if pref is not None:
            return pref.get("card") == "shopping" and not pref.get("hidden")
        return entity_id == DEFAULT_LIST

    @callback
    def _filter(self, data: dict[str, Any]) -> bool:
        return str(data.get("entity_id", "")).startswith("todo.")

    async def _open_items(self, entity_id: str) -> set[str] | None:
        try:
            resp = await self.hass.services.async_call(
                "todo", "get_items", {"entity_id": entity_id, "status": "needs_action"},
                blocking=True, return_response=True,
            )
        except Exception as err:  # noqa: BLE001
            _LOGGER.debug("Could not read items of %s: %s", entity_id, err)
            return None
        items = (resp or {}).get(entity_id, {}).get("items", [])
        return {str(i.get("summary", "")).strip() for i in items if i.get("summary")}

    async def _snapshot_all(self) -> None:
        for state in self.hass.states.async_all("todo"):
            if self.is_shopping(state.entity_id) and state.entity_id not in self._snap:
                items = await self._open_items(state.entity_id)
                if items is not None:
                    self._snap[state.entity_id] = items

    # -- change handling
    @callback
    def _on_state(self, event: Event) -> None:
        eid = event.data["entity_id"]
        old, new = event.data.get("old_state"), event.data.get("new_state")
        if not self.is_shopping(eid) or new is None:
            return
        if old is None or old.state == new.state:
            return  # first appearance, or an edit that did not change the open-item count
        self.hass.async_create_task(self._handle(eid, event.context.user_id, new))

    async def _handle(self, eid: str, user_id: str | None, new_state) -> None:
        async with self._lock:
            current = await self._open_items(eid)
            added, removed = diff_items(self._snap.get(eid), current) if current is not None else ([], [])
            if current is not None:
                self._snap[eid] = current
            who = None
            if user_id:
                user = await self.hass.auth.async_get_user(user_id)
                who = user.name if user else None
            event = {
                "at": dt_util.utcnow().isoformat(),
                "entity_id": eid,
                "list": new_state.attributes.get("friendly_name") or eid,
                "user_id": user_id,
                "user_name": who,
                "added": added[:20],
                "removed": removed[:20],
            }
            for cb in list(self._subs.values()):
                try:
                    cb(event)
                except Exception:  # noqa: BLE001 - one broken connection must not stop the rest
                    _LOGGER.debug("shopping subscriber failed", exc_info=True)
            await self._push(who, added, removed, user_id)

    async def _push(self, who: str | None, added: list[str], removed: list[str], actor_id: str | None = None) -> None:
        # shared devices the admin picked, plus the phones of every other person who switched shopping alerts on
        services = set((self._manager.data.get("shopping") or {}).get("push_services", []))
        services |= set(recipients(self.hass, self._manager.data, "shopping", exclude_user=actor_id))
        if not services:
            return
        lang = self._manager.data.get("home", {}).get("language", "he")
        message = push_message(lang, who, added, removed)
        await async_send(self.hass, sorted(services), {"title": "INFINITIX", "message": message}, "shopping")
