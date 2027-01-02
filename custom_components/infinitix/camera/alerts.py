"""Messages to phones about what the cameras recognised: a person, a car or a pet, never movement alone, and a camera that went silent.

Every person chooses the kinds, the cameras and the times in "My notifications"; nothing is sent to a person who may not see the
recordings of that camera.  A tap opens the recording.  The phone fetches the picture from the home itself, with an address that holds a
random ticket; only the words and that address travel through the notification service of Google or Apple.
"""

from __future__ import annotations

from collections import deque
import logging
import time
from typing import Any

from homeassistant.util import dt as dt_util

from ..user_notify import async_send, camera_choice, for_camera, recipients
from . import model
from .zones import inside

_LOGGER = logging.getLogger(__name__)

KIND_OF = {"person": "person", "car": "car", "truck": "car", "motorcycle": "car", "bus": "car", "dog": "pet", "cat": "pet"}
FACE_TIME = 8.0  # seconds that the recognition of a face gets before a person counts as unknown
OLD = 120  # seconds: what has been there for longer is not news (Frigate repeats it after a break)
HOLD = 60.0  # an unreachable camera is "online" for a moment whenever Frigate tries again; only what lasts this long counts
AWAY, SILENT = 90.0, 180.0  # a camera without a picture; the whole server without an answer
_T = {
    "he": {"unknown": "אדם לא מוכר", "person": "זוהה אדם", "car": "רכב", "truck": "משאית", "motorcycle": "אופנוע", "bus": "אוטובוס", "dog": "כלב", "cat": "חתול", "off": "המצלמה התנתקה", "server": "שרת המצלמות לא עונה", "norec": "המצלמה הפסיקה להקליט", "full": "הדיסק של ההקלטות כמעט מלא", "left": "נשארו {n} ג׳יגה־בייט", "lost": "ההקלטות כבר לא נשמרות בכונן הרשת", "gone": "הדיסק של ההקלטות התנתק", "stopped": "ההקלטות לא נשמרות עכשיו", "local": "הן נשמרות בדיסק המקומי", "channel": "מצלמות"},
    "en": {"unknown": "Unknown person", "person": "Person", "car": "Car", "truck": "Truck", "motorcycle": "Motorcycle", "bus": "Bus", "dog": "Dog", "cat": "Cat", "off": "Camera disconnected", "server": "The camera server does not answer", "norec": "Camera stopped recording", "full": "The disk of the recordings is almost full", "left": "{n} GB left", "lost": "Recordings no longer go to the network drive", "gone": "The disk of the recordings is gone", "stopped": "Nothing is recorded now", "local": "They go to the local disk", "channel": "Cameras"},
    "ru": {"unknown": "Незнакомый человек", "person": "Человек", "car": "Машина", "truck": "Грузовик", "motorcycle": "Мотоцикл", "bus": "Автобус", "dog": "Собака", "cat": "Кошка", "off": "Камера отключилась", "server": "Сервер камер не отвечает", "norec": "Камера перестала записывать", "full": "Диск записей почти заполнен", "left": "Осталось {n} ГБ", "lost": "Записи больше не идут на сетевой диск", "gone": "Диск записей отключился", "stopped": "Запись сейчас не сохраняется", "local": "Они идут на локальный диск", "channel": "Камеры"},
}


TROUBLE = ("off", "norec", "disk")


class Watch:
    """Decides, from Frigate's feed, when something is news.  Pure: gets the time, returns what to tell."""

    def __init__(self) -> None:
        self.open: dict[str, dict[str, Any]] = {}  # event -> what is known of it
        self.bad: dict[tuple[str, str], list[float]] = {}  # (camera, role) -> [since when, last time it was bad]
        self.told_bad: set[tuple[str, str]] = set()
        self.last: dict[str, Any] | None = None  # the event of the newest message, also when it is over

    def take(self, payload: Any, now: float, faces: bool) -> list[dict[str, Any]]:
        self.last = None
        after = payload.get("after") if isinstance(payload, dict) else None
        if not isinstance(after, dict) or not (eid := str(after.get("id") or "")):
            return []
        what, ended = KIND_OF.get(str(after.get("label"))), payload.get("type") == "end" or bool(after.get("end_time"))
        e = self.open.get(eid)
        if e is None:
            if what is None or ended and payload.get("type") != "end":
                return []
            start, seen = float(after.get("start_time") or 0), float(after.get("frame_time") or after.get("start_time") or 0)
            e = self.open[eid] = {"id": eid, "camera": str(after.get("camera") or ""), "label": str(after["label"]), "what": what, "start": start, "name": "", "since": now, "told": "", "moved": False, "old": seen - start > OLD, "zones": [], "fresh": False}
        e["moved"] = e["moved"] or int(after.get("position_changes") or 0) > 0  # a parked car never moved
        e["real"] = not after.get("false_positive")
        entered = [str(z) for z in after.get("entered_zones") or [] if str(z) not in e["zones"]][:30]
        e["zones"], e["fresh"] = [*e["zones"], *entered], e["fresh"] or bool(entered)
        name, match = model.label_of(after.get("sub_label"))
        if name:
            e["name"], e["match"] = name[:60], match
        e["ended"], self.last = ended, e
        out = self._judge(e, now, faces, ended)
        if ended:
            self.open.pop(eid, None)
        return out

    def wait(self, now: float, faces: bool) -> list[dict[str, Any]]:
        """Called every few seconds: people whose face was not recognised in time."""
        for eid in [k for k, e in self.open.items() if now - e["since"] > 3600]:
            self.open.pop(eid)
        return [x for e in list(self.open.values()) for x in self._judge(e, now, faces, False)]

    @staticmethod
    def _judge(e: dict[str, Any], now: float, faces: bool, ended: bool) -> list[dict[str, Any]]:
        if e["old"] or not e["moved"] or not e["real"]:
            return []
        if e["what"] != "person":
            kind = e["what"]
        elif e["name"]:
            kind = "known"
        elif not faces or ended or now - e["since"] >= FACE_TIME:
            kind = "unknown"
        else:
            return []
        again = e["told"] == "unknown" and kind == "known"  # a name that came late corrects the first message
        if e["told"] and not again and not e["fresh"]:  # once more when it enters another area: somebody may wait for just that one
            return []
        e["told"], e["fresh"] = kind, False
        return [{"id": e["id"], "camera": e["camera"], "label": e["label"], "name": e["name"], "start": e["start"], "kind": kind, "again": again, "zones": list(e["zones"])}]

    def health(self, cam: str, role: str, state: str, now: float) -> None:
        key = (cam, role)
        if state == "offline":
            self.bad.setdefault(key, [now, now])[1] = now
        elif state == "disabled":  # switched off on purpose
            self.bad.pop(key, None)

    def gone(self, now: float) -> list[tuple[str, str]]:
        """Cameras whose picture or recording has been missing for a while and of which nobody was told yet."""
        for key in [k for k, (_since, last) in self.bad.items() if now - last > HOLD]:
            self.bad.pop(key)
        self.told_bad &= set(self.bad)
        new = [k for k, (since, last) in self.bad.items() if last - since > AWAY and k not in self.told_bad]
        self.told_bad.update(new)
        return [k for k in new if k[1] == "detect" or (k[0], "detect") not in self.bad]  # without a picture it does not record either: one message


class Alerts:
    def __init__(self, hub: Any, manager: Any) -> None:
        self._hub, self._manager = hub, manager
        self.watch = Watch()
        self.recent: deque[dict[str, Any]] = deque(maxlen=60)  # for the bell in the app
        self._got: dict[str, dict[str, str]] = {}  # event -> who was told already, and what
        self._down: float | None = None
        self._told_down = False

    def fresh(self) -> None:
        """After a break nothing from before is believed."""
        self.watch.open.clear()
        self.watch.bad.clear()
        self._down, self._told_down = None, False

    async def feed(self, payload: Any) -> None:
        for news in self.watch.take(payload, time.monotonic(), self._hub.faces):
            await self.tell(news)

    async def tick(self) -> None:
        """Every few seconds, connected or not."""
        hub, now = self._hub, time.monotonic()
        if hub.disks.busy:  # Frigate is stopped on purpose
            self._down = None
            return
        if hub.online:
            self._down = None
            for news in self.watch.wait(now, hub.faces):
                await self.tell(news)
            for cam, role in self.watch.gone(now):
                if cam in hub.cams and (role == "detect" or hub.cams[cam]["record"]):
                    await self.trouble("off" if role == "detect" else "norec", cam=cam)
            return
        self._down = self._down or now
        if hub.cams and not self._told_down and now - self._down > SILENT:
            self._told_down = True
            await self.trouble("server")

    def status(self, topic: str, payload: Any) -> None:
        cam, _, what = topic.partition("/")
        if what in ("status/detect", "status/record"):
            self.watch.health(cam, what.partition("/")[2], str(payload), time.monotonic())

    async def trouble(self, what: str, number: float | None = None, cam: str = "") -> None:
        """Not about what a camera saw: off | norec (one camera), server, full, lost."""
        kind = {"server": "off", "full": "disk", "lost": "disk", "gone": "disk"}.get(what, what)
        await self.tell({"id": f"{what}-{cam}-{int(time.time())}", "camera": cam, "label": what, "name": "" if number is None else f"{number:g}", "start": time.time(), "kind": kind, "again": False})

    def words(self, news: dict[str, Any], lang: str, area: str = "") -> tuple[str, str]:
        t = _T.get(lang, _T["en"])
        at = dt_util.as_local(dt_util.utc_from_timestamp(news["start"])).strftime("%H:%M")
        if news["kind"] in TROUBLE:
            where = self._hub.cams[news["camera"]]["name"] if news["camera"] else t["left"].format(n=news["name"]) if news["label"] == "full" else t["local"] if news["label"] == "lost" else t["stopped"] if news["label"] == "gone" else ""
            return t[news["label"]], ", ".join(x for x in (where, at) if x)
        who = news["name"] if news["kind"] == "known" else t["unknown" if self._hub.faces else "person"] if news["kind"] == "unknown" else t.get(news["label"], news["label"])
        return who, ", ".join(x for x in (self._hub.cams[news["camera"]]["name"], area, at) if x)

    async def tell(self, news: dict[str, Any]) -> None:
        hub, data = self._hub, self._manager.data
        cam, kind = news["camera"], news["kind"]
        if cam and cam not in hub.cams:
            return
        wanted: set[str] = set()
        known, entered, had = (hub.cams[cam]["zones"] if cam else {}), news.get("zones", []), {} if kind in TROUBLE else self._got.get(news["id"], {})
        for uid, conf in list((data.get("user_notify") or {}).items()):
            if not conf.get("categories", {}).get("nvr"):
                continue
            choice = camera_choice(conf)
            corrected = news["again"] and had.get(uid) == "unknown"
            if uid in had and not corrected:
                continue
            kinds, areas = for_camera(choice, cam)
            if not corrected and (kind not in kinds or kind not in TROUBLE and not inside(areas, known, entered)):
                continue
            user = await hub.hass.auth.async_get_user(uid)
            if user is None or not user.is_active or not (hub.may_rewind(user, cam) if cam else user.is_admin):
                continue
            if not corrected and kind == "known" and choice["people"] is not None and news["name"] not in choice["people"]:
                continue
            wanted.add(uid)
            title, text = self.words(news, data.get("home", {}).get("language", "he"), next((known[z] for z in areas if z in known and z in entered), ""))
            # the correction of a message goes out at once: it takes the place of the first one
            phones = recipients(hub.hass, data, "nvr", only={uid}, urgent=corrected, scope=f"{cam}:{news['label']}" if kind in TROUBLE else cam)
            if not phones:
                continue
            extra: dict[str, Any] = {"tag": f"infinitix_nvr_{news['id']}", "group": "infinitix_cameras", "channel": _T.get(data.get("home", {}).get("language", "he"), _T["en"])["channel"], "importance": "high", "ttl": 0, "priority": "high"}
            if kind not in TROUBLE:
                extra |= {"clickAction": f"/infinitix?nvr={news['id']}", "url": f"/infinitix?nvr={news['id']}"}
                if choice["picture"]:
                    url = f"/api/infinitix/nvr/alert/{hub.ticket(user, cam, event=news['id'])}/alert.jpg"
                    extra |= {"image": url, "attachment": {"url": url, "content-type": "jpeg"}}
            hub.hass.async_create_task(async_send(hub.hass, phones, {"title": title, "message": text, "data": extra}, "nvr"))
        if wanted:
            self._got[news["id"]] = had | dict.fromkeys(wanted, kind)
            while len(self._got) > 200:
                self._got.pop(next(iter(self._got)))
        if wanted:
            for was in [r for r in self.recent if r["id"] == news["id"]] if news["again"] else []:
                self.recent.remove(was)
                wanted |= was["users"]
            self.recent.append({"id": news["id"], "camera": cam, "kind": kind, "label": news["label"], "name": news["name"], "start": news["start"], "at": time.time(), "users": wanted})
            hub.changed()

    def mine(self, user: Any) -> list[dict[str, Any]]:
        """What the bell of this person shows."""
        rows = [r for r in self.recent if user.id in r["users"] and (not r["camera"] or self._hub.may_rewind(user, r["camera"]))]
        return [{k: v for k, v in r.items() if k != "users"} for r in rows[-20:]]
