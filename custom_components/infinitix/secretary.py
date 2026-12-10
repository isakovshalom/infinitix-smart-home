"""Smart secretary (0.24.0): the household organiser - family calendar, pickups and rides, tasks and reminders, home planning
(maintenance, warranties, contacts), family notices and the people of the household.

Stored in INFINITIX's own file (`.storage/infinitix.secretary`), never sent anywhere.  Every item has a visibility:
`family` (everybody), `selected` (the owner and the chosen family members) or `private` (the owner only - not even an
administrator reads it).  Only the owner or an administrator changes an item; anyone who can see it may tick it done."""

from __future__ import annotations

import re
import secrets
from datetime import date, datetime, timezone
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

STORAGE_KEY = "infinitix.secretary"
STORAGE_VERSION = 1
MAX_ITEMS, MAX_MEMBERS, MAX_AUDIENCE, MAX_COMPLETIONS = 2000, 30, 20, 400
MAX_POSTS, MAX_POST_LEN, MAX_IMPORT = 300, 1000, 500
CHATS = ("core", "extended")   # the household, and the wider family
WA_RE = re.compile(r"^https://chat\.whatsapp\.com/([A-Za-z0-9_\-]{12,80})/?$")

GROUPS = {
    "calendar": ("event", "birthday", "doctor", "school", "sport", "hosting", "vacation", "petvisit", "meal", "trip", "holiday", "pickup", "note"),
    "tasks": ("task", "health", "document", "pet", "checklist", "delivery", "bill", "care"),
    "home": ("maintenance", "contact", "routine"),
    "members": ("notice",),
}
KINDS = tuple(k for g in GROUPS.values() for k in g)
REPEATS = ("none", "daily", "weekly", "monthly", "yearly", "hebrew")
LEADS = (0, 15, 30, 60, 1440, 10080)
SCOPES = ("family", "selected", "private")
STATUSES = ("open", "progress", "waiting", "done", "canceled")
ROLES = ("adult", "child", "guest", "other")
ID_RE = re.compile(r"^[A-Za-z0-9_\-]{1,40}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def _text(v: Any, limit: int) -> str:
    return " ".join(v.split())[:limit] if isinstance(v, str) else ""


def _note_text(v: Any, limit: int = 800) -> str:
    return v.strip()[:limit] if isinstance(v, str) else ""


def _day(v: Any) -> str:
    if isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
        try:
            return date.fromisoformat(v).isoformat()
        except ValueError:
            return ""
    return ""


def new_id() -> str:
    return secrets.token_hex(6)


def clean_member(raw: Any, known_user_ids: set[str] | None = None) -> dict[str, Any] | None:
    """A person of the household, optionally linked to a Home Assistant user (so "my items" follow that user)."""
    if not isinstance(raw, dict) or not _text(raw.get("name"), 30):
        return None
    uid = raw.get("user_id") if isinstance(raw.get("user_id"), str) and raw["user_id"] else ""
    if uid and known_user_ids is not None and uid not in known_user_ids:
        uid = ""
    rid = raw.get("id") if isinstance(raw.get("id"), str) and ID_RE.match(raw["id"]) else new_id()
    return {"id": rid, "name": _text(raw["name"], 30), "role": raw.get("role") if raw.get("role") in ROLES else "adult", "user_id": uid[:64]}


def clean_item(raw: Any, *, owner: str, members: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Clean copy of an item a client sent.  `owner` is decided by the server, never by the client."""
    if not isinstance(raw, dict) or not _text(raw.get("title"), 140):
        return None
    kind = raw.get("kind") if raw.get("kind") in KINDS else "task"
    day = _day(raw.get("date"))
    start = raw.get("time") if isinstance(raw.get("time"), str) and TIME_RE.match(raw["time"]) else ""
    end = raw.get("end") if isinstance(raw.get("end"), str) and TIME_RE.match(raw["end"]) and start and raw["end"] > start else ""
    ids = {m["id"] for m in members}
    audience = [a for a in dict.fromkeys(raw.get("audience") if isinstance(raw.get("audience"), list) else []) if isinstance(a, str) and a in ids][:MAX_AUDIENCE]
    assignee = raw.get("assignee") if isinstance(raw.get("assignee"), str) and raw["assignee"] in ids else ""
    scope = raw.get("scope") if raw.get("scope") in SCOPES else "family"
    done = sorted({d for d in (_day(x) for x in (raw.get("completions") if isinstance(raw.get("completions"), list) else [])) if d})[-MAX_COMPLETIONS:]
    return {
        "id": raw.get("id") if isinstance(raw.get("id"), str) and ID_RE.match(raw["id"]) else new_id(),
        "kind": kind, "title": _text(raw["title"], 140), "date": day, "time": start, "end": end,
        "repeat": raw.get("repeat") if day and raw.get("repeat") in REPEATS else "none",
        "lead": int(raw["lead"]) if isinstance(raw.get("lead"), int) and not isinstance(raw.get("lead"), bool) and raw["lead"] in LEADS else 0,
        "scope": scope, "owner": owner, "audience": audience if scope == "selected" else [], "assignee": assignee,
        "place": _text(raw.get("place"), 140), "note": _note_text(raw.get("note")),
        "status": raw.get("status") if raw.get("status") in STATUSES else "open", "completions": done,
        "created": raw.get("created") if isinstance(raw.get("created"), str) and len(raw["created"]) <= 32 else datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }


def can_see(item: dict[str, Any], user_id: str, members: list[dict[str, Any]]) -> bool:
    if item["owner"] == user_id or item["scope"] == "family":
        return True
    if item["scope"] == "selected":
        mine = {m["id"] for m in members if m.get("user_id") == user_id}
        return bool(mine & set(item.get("audience") or []))
    return False  # private: the owner only


def can_edit(item: dict[str, Any], user_id: str, is_admin: bool) -> bool:
    if item["scope"] == "private":
        return item["owner"] == user_id
    return item["owner"] == user_id or is_admin


def clean_link(raw: Any) -> str | None:
    """A WhatsApp group invite link (https://chat.whatsapp.com/<code>), normalised; "" for none; None when it is not one."""
    if not raw:
        return ""
    m = WA_RE.match(raw.strip()) if isinstance(raw, str) else None
    return f"https://chat.whatsapp.com/{m.group(1)}" if m else None


def blank_chats() -> dict[str, dict[str, Any]]:
    return {k: {"members": [], "link": "", "posts": []} for k in CHATS}


def clean_chats(raw: Any, members: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    out, ids = blank_chats(), {m["id"] for m in members}
    for key in CHATS:
        c = raw.get(key) if isinstance(raw, dict) and isinstance(raw.get(key), dict) else {}
        out[key]["members"] = [m for m in dict.fromkeys(c.get("members") if isinstance(c.get("members"), list) else []) if isinstance(m, str) and m in ids]
        out[key]["link"] = clean_link(c.get("link")) or ""
        for p in (c.get("posts") if isinstance(c.get("posts"), list) else [])[-MAX_POSTS:]:
            if isinstance(p, dict) and isinstance(p.get("author"), str) and _note_text(p.get("text"), MAX_POST_LEN):
                out[key]["posts"].append({"id": p["id"] if isinstance(p.get("id"), str) and ID_RE.match(p["id"]) else new_id(), "author": p["author"][:64],
                                          "name": _text(p.get("name"), 30), "text": _note_text(p["text"], MAX_POST_LEN), "at": p["at"] if isinstance(p.get("at"), str) and len(p["at"]) <= 32 else ""})
    return out


def in_chat(chat: dict[str, Any], user_id: str, members: list[dict[str, Any]]) -> bool:
    """Participants are the household members linked to Home Assistant users; nobody else reads or writes the messages."""
    mine = {m["id"] for m in members if m.get("user_id") == user_id}
    return bool(mine & set(chat["members"]))


class Secretary:
    """The household organiser's storage."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.items: list[dict[str, Any]] = []
        self.members: list[dict[str, Any]] = []
        self.chats: dict[str, dict[str, Any]] = blank_chats()

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        self.members = [m for m in (clean_member(x) for x in data.get("members", [])) if m][:MAX_MEMBERS]
        items = [clean_item(x, owner=str(x.get("owner", ""))[:64], members=self.members) for x in data.get("items", []) if isinstance(x, dict)]
        self.items = [i for i in items if i][:MAX_ITEMS]
        self.chats = clean_chats(data.get("chats"), self.members)

    async def async_save(self) -> None:
        await self._store.async_save({"items": self.items, "members": self.members, "chats": self.chats})

    def visible_items(self, user_id: str) -> list[dict[str, Any]]:
        return [i for i in self.items if can_see(i, user_id, self.members)]

    def get(self, item_id: str) -> dict[str, Any] | None:
        return next((i for i in self.items if i["id"] == item_id), None)
