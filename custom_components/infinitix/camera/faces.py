"""The people that the cameras know by face: adding, correcting and forgetting them.

Frigate keeps a folder of pictures per person and a folder of faces it saw lately; this side only asks it to move, add and delete them.
The pictures never leave the home.  Only administrators and extended members get here (see permissions.may_manage_faces), and a face that
a camera saw is shown only to somebody who may see the recordings of that camera.

Frigate learns who somebody is.  It cannot be taught who somebody is not.
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import re
import secrets
import time
from typing import Any
import unicodedata
from urllib.parse import quote

from . import model
from .client import FrigateError

GROUPS = ("", "family", "staff", "guest")
TRAIN = "train"
RESERVED = {TRAIN, "unknown", "none", "all"}
LATELY = 7 * model.DAY
MOST_SEEN = 200
BIGGEST = 2_500_000  # bytes of one picture; the browser makes it smaller before it sends it
_NAME = re.compile(r"^[\w' ]{1,40}$")
_FILE = re.compile(r"^[^/\\\x00-\x1f]{1,200}\.(webp|png|jpg|jpeg)$", re.IGNORECASE)
_SEEN = re.compile(r"^(\d+\.\d+-[a-z0-9]+)-(\d+\.\d+)-([^-]*)-([\d.e-]+)\.webp$")
_WHEN = re.compile(r"[-_](\d{9,}(?:\.\d+)?)\.\w+$")


def clean_name(raw: Any) -> str:
    """A name that Frigate takes as the name of a folder; raises ValueError.  No "-": Frigate takes its own file names apart at it."""
    name = " ".join(unicodedata.normalize("NFC", str(raw or "")).replace("׳", "'").replace("’", "'").split())
    if not _NAME.match(name) or not any(c.isalnum() for c in name) or name.lower() in RESERVED:
        raise ValueError("bad name")
    return name


def valid(raw: Any) -> dict[str, dict[str, Any]]:
    """name -> who added this person (and so confirmed the consent), when, and the group."""
    return {k: {"group": v.get("group") if v.get("group") in GROUPS else "", "by": str(v.get("by") or "")[:80], "at": float(v["at"]) if isinstance(v.get("at"), (int, float)) else 0.0} for k, v in (raw.items() if isinstance(raw, dict) else []) if isinstance(k, str) and isinstance(v, dict)}


def seen(files: Any) -> list[dict[str, Any]]:
    """What Frigate writes into the names of the faces it saw lately, the newest first."""
    out = []
    for f in files if isinstance(files, list) else []:
        if (m := _SEEN.match(str(f))) is None:
            continue
        try:
            at, score = float(m[2]), float(m[4])
        except ValueError:
            continue
        out.append({"id": str(f), "event": m[1], "at": at, "name": "" if m[3] == "unknown" else m[3], "match": round(max(0.0, min(1.0, score)) * 100)})
    return sorted(out, key=lambda x: -x["at"])


def picture(raw: str) -> bytes:
    """A JPEG that the browser made; raises ValueError."""
    try:
        data = base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError) as err:
        raise ValueError("not a picture") from err
    if not data.startswith(b"\xff\xd8\xff") or len(data) > BIGGEST:
        raise ValueError("not a picture")
    return data


class Faces:
    def __init__(self, hub: Any, manager: Any) -> None:
        self._hub, self._manager = hub, manager
        self.names: list[str] = []  # for the choice in "My notifications"
        self._busy = asyncio.Lock()

    async def _library(self) -> tuple[dict[str, list[str]], list[str]]:
        got = await self._hub.need().json("GET", "/api/faces")
        if not isinstance(got, dict):
            raise FrigateError("answer", "no list of faces")
        rows = {str(k): [str(f) for f in v if _FILE.match(str(f))] for k, v in got.items() if isinstance(v, list)}
        lately = rows.pop(TRAIN, [])
        self.names = sorted(rows)
        return rows, lately

    async def refresh(self) -> None:
        try:
            await self._library()
        except FrigateError:
            self.names = []

    async def _cameras(self, rows: list[dict[str, Any]]) -> None:
        """Learns for all these events at once which camera they belong to."""
        ids = list(dict.fromkeys(r["event"] for r in rows if self._hub.owner(r["event"]) is None))
        for i in range(0, len(ids), 40):
            try:
                got = await self._hub.need().json("GET", "/api/event_ids", params={"ids": ",".join(ids[i : i + 40])})
            except FrigateError as err:
                if err.code != "refused":
                    raise
                got = []
            for e in got if isinstance(got, list) else []:
                if isinstance(e, dict) and e.get("id") and e.get("camera"):
                    self._hub.remember(str(e["id"]), str(e["camera"]))

    def _may(self, user: Any, event: str) -> bool:
        """A face whose event is gone belongs to no camera any more: only for administrators."""
        cam = self._hub.owner(event)
        return bool(user.is_admin) if cam is None else self._hub.may_rewind(user, cam)

    async def _lately(self, user: Any, files: list[str]) -> list[dict[str, Any]]:
        rows = seen(files)[:MOST_SEEN]
        await self._cameras(rows)
        return [{**r, "camera": self._hub.owner(r["event"]) or ""} for r in rows if self._may(user, r["event"])]

    async def view(self, user: Any) -> dict[str, Any]:
        hub = self._hub
        people, files = await self._library()
        last: dict[str, dict[str, Any]] = {}
        if plain := [n for n in people if "," not in n]:
            for e in (await hub.events(user, {"name": ",".join(plain), "after": time.time() - LATELY, "limit": 200}))["events"]:
                last.setdefault(e["name"], {"at": e["start"], "camera": e["camera"]})
        when = lambda f: float(m[1]) if (m := _WHEN.search(f)) else 0.0  # noqa: E731
        kept = hub.data["people"]
        return {
            "on": hub.faces, "need": hub.need_match,
            "people": [{"name": n, "group": kept.get(n, {}).get("group", ""), "images": sorted(v, key=when, reverse=True), "last": last.get(n)} for n, v in sorted(people.items(), key=lambda x: x[0].casefold())],
            "seen": await self._lately(user, files),
        }

    async def path(self, user: Any, person: str, file: str) -> str:
        """Where Frigate serves this picture; "" for somebody who may not see it."""
        if not self._hub.may_faces(user) or not _FILE.match(file):
            return ""
        if person == TRAIN:
            rows = seen([file])
            if not rows:
                return ""
            await self._cameras(rows)
            if not self._may(user, rows[0]["event"]):
                return ""
        elif "/" in person or person in (".", "..") or person not in self.names and person not in (await self._library())[0]:
            return ""
        return f"/clips/faces/{quote(person, safe='')}/{quote(file, safe='')}"

    async def _ask(self, method: str, path: str, **kw: Any) -> Any:
        """What Frigate says when it refuses is turned into something a person can act on."""
        try:
            return await self._hub.need().json(method, path, **kw)
        except FrigateError as err:
            if err.code != "refused":
                raise
            said = str(err)
            raise FrigateError("noface" if "No face was detected" in said else "nobody" if "No face was recognized" in said else "facesoff" if "not enabled" in said else "faces", said) from err

    async def _send(self, path: str, data: bytes) -> Any:
        mark = secrets.token_hex(16)  # made by hand, because it may have to be sent twice: before and after signing in
        body = f'--{mark}\r\nContent-Disposition: form-data; name="file"; filename="face.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'.encode() + data + f"\r\n--{mark}--\r\n".encode()
        return await self._ask("POST", path, data=body, headers={"Content-Type": f"multipart/form-data; boundary={mark}"})

    async def test(self, raw: str) -> dict[str, Any]:
        """Who is on this picture?  Nothing is kept."""
        got = await self._send("/api/faces/recognize", picture(raw))
        name, score = str(got.get("face_name") or ""), got.get("score")
        return {"name": "" if name == "unknown" else name[:60], "match": round(max(0.0, min(1.0, float(score))) * 100) if isinstance(score, (int, float)) else None, "need": self._hub.need_match}

    # -- changes: one after another, always from what is in Frigate at that moment
    async def edit(self, user: Any, job: dict[str, Any]) -> str:
        """Does one thing and returns what to write in the log."""
        async with self._busy:
            people, lately = await self._library()
            what = job["do"]
            out = await getattr(self, f"_do_{what}")(user, job, people, lately)
            await self.refresh()
            return out

    @staticmethod
    def _one(people: dict[str, Any], name: Any) -> str:
        if name not in people or "/" in name or name in (".", ".."):
            raise ValueError("no such person")
        return name

    def _target(self, user: Any, job: dict[str, Any], people: dict[str, Any]) -> tuple[str, bool]:
        """The person who gets the pictures, and whether this person is new.  Somebody new has to have agreed."""
        name = job.get("name")
        if name in people:
            return self._one(people, name), False
        name = clean_name(name)
        if same := next((p for p in people if p.casefold() == name.casefold()), None):
            return self._one(people, same), False
        if not job.get("agreed"):
            raise ValueError("this person has to agree first")
        return name, True

    async def _added(self, user: Any, job: dict[str, Any], name: str) -> None:
        self._hub.data["people"][name] = {"group": job.get("group") or "", "by": user.name or "", "at": time.time()}
        await self._hub.save()

    async def _mine(self, user: Any, files: list[str], lately: list[str]) -> list[str]:
        rows = {r["id"] for r in await self._lately(user, [f for f in files if f in lately])}
        if not files or any(f not in rows for f in files):
            raise ValueError("a picture is gone")
        return files

    async def _do_learn(self, user, job, people, lately) -> str:
        """Faces that the cameras saw go to a person."""
        name, new = self._target(user, job, people)
        files = await self._mine(user, job["files"], lately)
        for i, f in enumerate(files):
            await self._ask("POST", f"/api/faces/train/{quote(name, safe='')}/classify", json={"training_file": f})
            if new and not i:
                await self._added(user, job, name)
        return f"{name}: +{len(files)}"

    async def _do_photo(self, user, job, people, _lately) -> str:
        name, new = self._target(user, job, people)
        await self._send(f"/api/faces/{quote(name, safe='')}/register", picture(job["image"]))
        if new:
            await self._added(user, job, name)
        return f"{name}: +1"

    async def _do_move(self, _user, job, people, _lately) -> str:
        name, to = self._one(people, job.get("name")), self._one(people, job.get("to"))
        files = job["files"]
        if name == to or not files or any(f not in people[name] for f in files):
            raise ValueError("a picture is gone")
        for f in files:
            await self._ask("POST", f"/api/faces/{quote(name, safe='')}/reclassify", json={"id": f, "new_name": to})
        if len(files) == len(people[name]):
            await self._forgotten(name)
        return f"{name} -> {to}: {len(files)}"

    async def _do_drop(self, user, job, people, lately) -> str:
        """Deletes pictures: of a person, or (without a name) faces that the cameras saw."""
        if not job.get("name"):
            files = await self._mine(user, job["files"], lately)
            await self._ask("POST", f"/api/faces/{TRAIN}/delete", json={"ids": files})
            return f"-{len(files)}"
        name = self._one(people, job["name"])
        if not job["files"] or any(f not in people[name] for f in job["files"]):
            raise ValueError("a picture is gone")
        await self._ask("POST", f"/api/faces/{quote(name, safe='')}/delete", json={"ids": job["files"]})
        if len(job["files"]) == len(people[name]):
            await self._forgotten(name)
        return f"{name}: -{len(job['files'])}"

    async def _do_forget(self, _user, job, people, _lately) -> str:
        """The person and every picture."""
        name = self._one(people, job.get("name"))
        # asked again from Frigate itself, so also a file with an unusual name goes
        every = [str(f) for f in (await self._hub.need().json("GET", "/api/faces")).get(name, [])]
        await self._ask("POST", f"/api/faces/{quote(name, safe='')}/delete", json={"ids": every})
        if (await self._library())[0].get(name):
            raise FrigateError("faces", "pictures are left")
        await self._forgotten(name)
        return f"{name}: deleted"

    async def _do_rename(self, _user, job, people, _lately) -> str:
        name, to = self._one(people, job.get("name")), clean_name(job.get("to"))
        if any(p.casefold() == to.casefold() for p in people if p != name):
            raise ValueError("name taken")
        if to != name:
            await self._ask("PUT", f"/api/faces/{quote(name, safe='')}/rename", json={"new_name": to})
            if old := self._hub.data["people"].pop(name, None):
                self._hub.data["people"][to] = old
                await self._hub.save()
            await self._in_choices(name, to)
        return f"{name} -> {to}"

    async def _do_group(self, _user, job, people, _lately) -> str:
        name = self._one(people, job.get("name"))
        self._hub.data["people"][name] = {"by": "", "at": 0.0, **self._hub.data["people"].get(name, {}), "group": job.get("group") or ""}
        await self._hub.save()
        return f"{name}: {job.get('group') or '-'}"

    async def _do_fix(self, user, job, people, _lately) -> str:
        """Corrects who an event was.  Its faces are not learned from by that: they wait among the faces that were seen."""
        event = await self._hub.event(user, str(job.get("event") or ""))
        name = self._one(people, job["name"]) if job.get("name") else ""
        path = f"/api/events/{event['id']}/sub_label"
        await self._ask("POST", path, json={"subLabel": ""})  # first, because the old percentage would stay with the new name
        if name:
            await self._ask("POST", path, json={"subLabel": name})
        return f"{event['id']}: {event['name'] or '?'} -> {name or '?'}"

    async def _forgotten(self, name: str) -> None:
        if self._hub.data["people"].pop(name, None) is not None:
            await self._hub.save()
        await self._in_choices(name, None)

    async def _in_choices(self, name: str, to: str | None) -> None:
        """People who chose to hear about this person go on hearing about them under the new name; scenarios go on as well."""
        await self._hub.scenes.person(name, to)
        changed = False
        for conf in (self._manager.data.get("user_notify") or {}).values():
            chosen = (conf.get("nvr") or {}).get("people")
            if chosen and name in chosen:
                conf["nvr"]["people"] = sorted({to if x == name else x for x in chosen} - {None})
                changed = True
        if changed:
            await self._manager.async_save()
