"""INFINITIX Knob: a round wall or table knob that connects straight to this integration (docs/KNOB_PROTOCOL.md).

The knob opens a web socket to ``/api/infinitix/knob``. That address needs no Home Assistant login, because a knob has none, so
everything else here guards it: it answers only while the technician's switch is on and only to addresses in the home, a new knob
is accepted only by an administrator who compared six digits with the knob's screen, and every message after that is encrypted
with the key agreed then. A knob can move only the devices chosen for it, and only kinds that are safe: never a gate, a door, a
lock or an alarm. The choice itself is made on the knob's own page, which shows the list that this module allows.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import ipaddress
import json
import logging
import re
import secrets
from dataclasses import dataclass, field
from typing import Any, Callable

from aiohttp import WSMsgType, web
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from homeassistant.components import persistent_notification
from homeassistant.components.http import HomeAssistantView
from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import HomeAssistant, State, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .wall_panel import BLOCKED, LISTED, _clip

_LOGGER = logging.getLogger(__name__)

URL = "/api/infinitix/knob"
STORE_KEY = "infinitix.knobs"
NOTE_ID = "infinitix_knob"
KNOB_ID = re.compile(r"[0-9a-f]{12}")
MAX_KNOBS = 32
MAX_ITEMS = 12
MAX_ENTITY = 95  # bytes the knob keeps
MAX_NAME = 47
PAGE = 12  # devices per catalogue message
MAX_MSG = 4096
MAX_OPEN = 40  # connections, all kinds
PAIR_S = 180
HELLO_S = 10
# A relay behind one of these words may open the house or silence its alarm, and nothing in Home Assistant marks it.
UNSAFE = re.compile(r"שער|דלת|מנעול|אזעק|סירנ|ворот|двер|замок|сигнализ|\b(gates?|garage|doors?|locks?|alarm|siren)\b", re.IGNORECASE)
COVER_POSITION = 4  # CoverEntityFeature.SET_POSITION
_BAD = (STATE_UNAVAILABLE, STATE_UNKNOWN)


class Refused(Exception):
    """The connection ends; ``reason`` is sent to the knob while the conversation is not encrypted yet."""

    def __init__(self, reason: str = "") -> None:
        super().__init__(reason)
        self.reason = reason


def _mac(key: bytes, *parts: bytes) -> bytes:
    return hmac.new(key, b"".join(parts), hashlib.sha256).digest()


class Channel:
    """Encrypted messages over one connection. A key and counter for each direction, so nothing can be repeated or reordered."""

    def __init__(self, ws: web.WebSocketResponse, key: bytes, knob_nonce: bytes, our_nonce: bytes) -> None:
        self._ws = ws
        self._in = AESGCM(_mac(key, b"infinitix-knob up", knob_nonce, our_nonce))
        self._out = AESGCM(_mac(key, b"infinitix-knob down", knob_nonce, our_nonce))
        self._got = self._sent = 0
        self._lock = asyncio.Lock()

    async def send(self, data: dict[str, Any]) -> None:
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        async with self._lock:
            sealed = self._out.encrypt(self._sent.to_bytes(12, "big"), raw, None)
            self._sent += 1
            await self._ws.send_bytes(sealed)

    async def receive(self) -> dict[str, Any]:
        msg = await self._ws.receive()
        if msg.type is not WSMsgType.BINARY:
            raise Refused
        try:
            data = json.loads(self._in.decrypt(self._got.to_bytes(12, "big"), msg.data, None))
        except (InvalidTag, ValueError, RecursionError) as err:
            raise Refused from err
        self._got += 1
        if not isinstance(data, dict):
            raise Refused
        return data


@dataclass
class Waiting:
    """A knob that asks to join, with the digits its screen shows."""

    knob_id: str
    name: str
    model: str
    code: str
    answer: asyncio.Future[bool]


@dataclass(eq=False)
class Link:
    """A connected knob."""

    knob_id: str
    channel: Channel
    version: str
    ip: str
    dirty: set[str] = field(default_factory=set)
    timer: Callable[[], None] | None = None
    unsub: Callable[[], None] | None = None
    tasks: set[asyncio.Task] = field(default_factory=set)


def valid(raw: Any) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    knobs = {}
    for knob_id, k in (raw.get("knobs") if isinstance(raw.get("knobs"), dict) else {}).items():
        if KNOB_ID.fullmatch(str(knob_id)) and isinstance(k, dict) and re.fullmatch(r"[0-9a-f]{64}", str(k.get("key"))):
            items = k.get("items") if isinstance(k.get("items"), list) else []
            knobs[knob_id] = {
                "name": _clip(str(k.get("name") or ""), MAX_NAME),
                "model": _clip(str(k.get("model") or ""), 31),
                "key": k["key"],
                "items": [e for e in items if isinstance(e, str)][:MAX_ITEMS],
                "seen": k.get("seen") if isinstance(k.get("seen"), str) else None,
            }
    return {"enabled": raw.get("enabled") is True, "knobs": knobs}


class KnobHub:
    def __init__(self, hass: HomeAssistant, manager: Any, chosen_covers: Callable[[], set[str]] = set) -> None:
        self.hass = hass
        self.settings = valid(None)
        self.waiting: Waiting | None = None
        self.links: dict[str, Link] = {}
        self._manager = manager
        self._chosen_covers = chosen_covers  # covers without a type that the technician marked as shutters
        self._store: Store = Store(hass, 1, STORE_KEY, private=True)
        self._open: set[web.WebSocketResponse] = set()
        self._stopped = False

    # -- settings
    async def async_load(self) -> None:
        try:
            self.settings = valid(await self._store.async_load())
        except Exception:  # noqa: BLE001 - a damaged file means off; it never stops the integration
            _LOGGER.warning("Knob settings could not be read; knobs stay off", exc_info=True)

    async def async_remove(self) -> None:
        await self._store.async_remove()

    async def _save(self) -> None:
        await self._store.async_save(self.settings)

    @property
    def on(self) -> bool:
        return self.settings["enabled"] and not self._stopped

    async def async_enable(self, on: bool) -> None:
        self.settings["enabled"] = on
        if not on:
            await self._close_all()
        await self._save()

    async def async_forget(self, knob_id: str) -> bool:
        if self.settings["knobs"].pop(knob_id, None) is None:
            return False
        await self._save()
        if link := self.links.get(knob_id):
            await link.channel._ws.close()  # noqa: SLF001
        return True

    @callback
    def async_answer(self, code: str, yes: bool) -> bool:
        """The administrator's decision about the knob that shows ``code``."""
        w = self.waiting
        if w is None or w.answer.done() or w.code != code:
            return False
        w.answer.set_result(yes)
        return True

    async def async_stop(self) -> None:
        self._stopped = True
        await self._close_all()

    async def _close_all(self) -> None:
        if self.waiting and not self.waiting.answer.done():
            self.waiting.answer.cancel()
        for ws in list(self._open):
            await ws.close()

    def status(self) -> dict[str, Any]:
        """For the technician settings. The keys stay here."""
        w = self.waiting
        return {
            "enabled": self.settings["enabled"],
            "waiting": {"code": w.code, "name": w.name, "model": w.model, "known": w.knob_id in self.settings["knobs"]} if w and not w.answer.done() else None,
            "knobs": [
                {
                    "id": i,
                    "name": k["name"],
                    "model": k["model"],
                    "items": len(k["items"]),
                    "seen": k["seen"],
                    "online": i in self.links,
                    "version": self.links[i].version if i in self.links else None,
                    "ip": self.links[i].ip if i in self.links else None,
                }
                for i, k in self.settings["knobs"].items()
            ],
        }

    # -- which devices a knob may have
    def _prefs(self, entity_id: str) -> dict[str, Any]:
        return (self._manager.data.get("entities") or {}).get(entity_id) or {}

    def _name(self, state: State) -> str:
        return _clip(str(self._prefs(state.entity_id).get("name") or state.name), MAX_NAME)

    def _kind(self, state: State, seen: frozenset[str] = frozenset()) -> str:
        """light, switch or cover; "blocked" when it may open the house; "untyped" for a cover that may be a gate; "" for anything else."""
        eid = state.entity_id
        domain = eid.partition(".")[0]
        if domain not in ("light", "switch", "cover"):
            return ""
        entry = er.async_get(self.hass).async_get(eid)
        if domain != "light":
            names = [eid.partition(".")[2].replace("_", " "), state.name, str(self._prefs(eid).get("name") or "")]
            if entry:
                names += [str(entry.name or ""), str(entry.original_name or "")]
                if entry.device_id and (device := dr.async_get(self.hass).async_get(entry.device_id)):
                    names += [str(device.name_by_user or ""), str(device.name or "")]
            if any(UNSAFE.search(n) for n in names):
                return "blocked"
        kind = domain
        if domain == "cover":
            cls = str(state.attributes.get("device_class") or (entry and (entry.device_class or entry.original_device_class)) or "").lower()
            if cls in BLOCKED:
                return "blocked"
            if cls not in LISTED and eid not in self._chosen_covers():
                kind = "untyped"
        members = state.attributes.get("entity_id")
        if domain != "light" and isinstance(members, (list, tuple)):  # a group is as safe as what is in it
            seen = seen | {eid}
            for member in members:
                other = self.hass.states.get(member) if isinstance(member, str) and member not in seen else None
                if other and self._kind(other, seen) in ("blocked", ""):
                    return "blocked"
        return kind

    def _allowed(self, entity_id: str) -> str | None:
        state = self.hass.states.get(entity_id)
        kind = self._kind(state) if state else ""
        return kind if kind in ("light", "switch", "cover") else None

    def catalog(self) -> tuple[list[dict[str, Any]], list[str], int]:
        """Everything that may be chosen, the names of what never may, and how many covers wait for a type."""
        registry, devices = er.async_get(self.hass), dr.async_get(self.hass)
        areas = ar.async_get(self.hass)
        items, blocked, untyped = [], [], 0
        for state in self.hass.states.async_all(("light", "switch", "cover")):
            eid = state.entity_id
            entry = registry.async_get(eid)
            if len(eid) > MAX_ENTITY or self._prefs(eid).get("hidden") or (entry and (entry.hidden_by or entry.entity_category)):
                continue
            kind = self._kind(state)
            if kind == "blocked":
                blocked.append(self._name(state))
            elif kind == "untyped":
                untyped += 1
            else:
                device = devices.async_get(entry.device_id) if entry and entry.device_id else None
                area_id = (entry and entry.area_id) or (device and device.area_id)
                area = areas.async_get_area(area_id) if area_id else None
                items.append({"e": eid, "k": kind, "n": self._name(state), "r": _clip(area.name, MAX_NAME) if area else ""})
        items.sort(key=lambda i: (not i["r"], i["r"], i["n"], i["e"]))
        return items, sorted(blocked), untyped

    def _item(self, entity_id: str) -> dict[str, Any] | None:
        """What the knob shows. ``v`` is a percentage, or -1 when there is none; ``r`` is whether it can be set."""
        kind = self._allowed(entity_id)
        if kind is None:
            return None
        state = self.hass.states.get(entity_id)
        a = state.attributes
        out = {"e": entity_id, "k": kind, "n": self._name(state), "a": state.state not in _BAD, "on": state.state == "on", "v": -1, "r": False}
        if kind == "light":
            modes = a.get("supported_color_modes") or []
            out["r"] = any(m not in ("onoff", "unknown") for m in modes)
            if out["on"] and isinstance(b := a.get("brightness"), (int, float)):
                out["v"] = max(1, min(100, round(b * 100 / 255)))
        elif kind == "cover":
            features = a.get("supported_features")
            out["r"] = bool(int(features if isinstance(features, int) else 0) & COVER_POSITION)
            pos = a.get("current_position")
            out["v"] = max(0, min(100, int(pos))) if isinstance(pos, (int, float)) else {"open": 100, "closed": 0}.get(state.state, -1)
            out["on"] = state.state in ("opening", "closing")
        return out

    def _items(self, knob_id: str) -> list[dict[str, Any]]:
        """Devices that are gone or no longer allowed are left out, and come back by themselves if that changes."""
        return [i for e in self.settings["knobs"][knob_id]["items"] if (i := self._item(e))]

    # -- connections
    async def serve(self, ws: web.WebSocketResponse, ip: str) -> None:
        if not self.on or len(self._open) >= MAX_OPEN:
            await ws.send_json({"error": "off" if not self.on else "busy"})
            await ws.close()
            return
        self._open.add(ws)
        try:
            hello = await self._plain(ws, HELLO_S)
            if hello.get("v") != 1 or not isinstance(knob_id := hello.get("id"), str) or not KNOB_ID.fullmatch(knob_id):
                raise Refused("version")
            if hello.get("op") == "pair":
                await self._pair(ws, knob_id, hello)
            elif hello.get("op") == "link":
                await self._link(ws, knob_id, hello, ip)
            else:
                raise Refused("version")
        except Refused as err:
            if err.reason and not ws.closed:
                await ws.send_json({"error": err.reason})
        except (ConnectionError, TimeoutError):
            pass  # the knob went away
        finally:
            self._open.discard(ws)
            await ws.close()

    async def _plain(self, ws: web.WebSocketResponse, seconds: float) -> dict[str, Any]:
        async with asyncio.timeout(seconds):
            msg = await ws.receive()
        try:
            data = json.loads(msg.data) if msg.type is WSMsgType.TEXT else None
        except (ValueError, RecursionError):
            data = None
        if not isinstance(data, dict):
            raise Refused
        return data

    async def _pair(self, ws: web.WebSocketResponse, knob_id: str, hello: dict[str, Any]) -> None:
        if self.waiting is not None:
            raise Refused("busy")
        if knob_id not in self.settings["knobs"] and len(self.settings["knobs"]) >= MAX_KNOBS:
            raise Refused("full")
        name, model = (_clip(str(hello.get(k) or ""), n) for k, n in (("name", MAX_NAME), ("model", 31)))
        answer: asyncio.Future[bool] = self.hass.loop.create_future()
        self.waiting = Waiting(knob_id, name, model, "", answer)  # one at a time, from here on
        tasks: list[asyncio.Future] = []
        try:
            private = X25519PrivateKey.generate()
            ours, our_nonce = private.public_key().public_bytes_raw(), secrets.token_bytes(16)
            await ws.send_json({"pk": ours.hex(), "nonce": our_nonce.hex()})
            reveal = await self._plain(ws, HELLO_S)
            try:
                theirs, nonce = bytes.fromhex(str(reveal["pk"])), bytes.fromhex(str(reveal["nonce"]))
                commit = bytes.fromhex(str(hello["commit"]))
                # The knob fixed its key before it saw ours, so nobody between us can search for a pair of keys with equal digits.
                if len(nonce) != 16 or not hmac.compare_digest(hashlib.sha256(b"infinitix-knob commit" + theirs + nonce).digest(), commit):
                    raise ValueError
                shared = private.exchange(X25519PublicKey.from_public_bytes(theirs))
            except (KeyError, ValueError) as err:
                raise Refused("version") from err
            transcript = hashlib.sha256(b"infinitix-knob pair 1" + knob_id.encode() + theirs + ours + nonce + our_nonce).digest()
            key = _mac(transcript, b"key", shared)
            digits = int.from_bytes(_mac(transcript, b"code", shared)[:4], "big") % 1_000_000
            channel = Channel(ws, key, nonce, our_nonce)
            self.waiting.code = f"{digits:06d}"
            await channel.send({"t": "hello"})  # the knob shows its digits
            self._notify(name)

            confirmed = False
            async with asyncio.timeout(PAIR_S):
                while not (confirmed and answer.done()):  # a person has to agree on each side; the first "no" ends it
                    if not tasks:  # listening goes on after the knob agreed, to notice when it goes away
                        tasks = [asyncio.ensure_future(channel.receive())]
                    await asyncio.wait([*tasks, *([] if answer.done() else [answer])], return_when=asyncio.FIRST_COMPLETED)
                    if tasks[0].done():
                        confirmed = tasks.pop().result().get("t") == "confirm"
                        if not confirmed:
                            return
                    if answer.done() and not answer.result():
                        await channel.send({"t": "refused"})
                        return
            old = self.settings["knobs"].get(knob_id) or {}
            self.settings["knobs"][knob_id] = {"name": old.get("name") or name, "model": model, "key": key.hex(), "items": old.get("items", []), "seen": None}
            await self._save()
            if link := self.links.get(knob_id):
                await link.channel._ws.close()  # noqa: SLF001 - it was opened with the old key
            await channel.send({"t": "paired"})
            async with asyncio.timeout(HELLO_S):
                await asyncio.wait(tasks or [asyncio.ensure_future(ws.receive())])  # the knob closes when it has stored the key
        except asyncio.CancelledError:
            if (task := asyncio.current_task()) and task.cancelling():
                raise
        finally:
            for t in tasks:
                t.cancel()
            self.waiting = None
            persistent_notification.async_dismiss(self.hass, NOTE_ID)

    def _notify(self, name: str) -> None:
        he = (self.hass.config.language or "").startswith("he")
        # The name comes from a device that is not trusted yet, so it is not repeated here.
        text = (
            "כפתור INFINITIX חדש מבקש להתחבר. כדי לאשר, פתחו ב-INFINITIX את הגדרות הטכנאי והשוו את שש הספרות למסך הכפתור."
            if he
            else "A new INFINITIX knob asks to connect. To approve it, open the technician settings in INFINITIX and compare the six digits with the knob's screen."
        )
        persistent_notification.async_create(self.hass, text, "INFINITIX", NOTE_ID)

    async def _link(self, ws: web.WebSocketResponse, knob_id: str, hello: dict[str, Any], ip: str) -> None:
        knob = self.settings["knobs"].get(knob_id)
        if knob is None:
            raise Refused("unknown")
        try:
            nonce = bytes.fromhex(str(hello["nonce"]))
            if len(nonce) != 16:
                raise ValueError
        except (KeyError, ValueError) as err:
            raise Refused("version") from err
        our_nonce = secrets.token_bytes(16)
        channel = Channel(ws, bytes.fromhex(knob["key"]), nonce, our_nonce)
        await ws.send_json({"nonce": our_nonce.hex()})
        async with asyncio.timeout(HELLO_S):
            if (await channel.receive()).get("t") != "hello":  # only the real knob can write this
                raise Refused
        if self.settings["knobs"].get(knob_id) is not knob:
            raise Refused
        link = Link(knob_id, channel, _clip(str(hello.get("sw") or ""), 15), ip)
        if old := self.links.pop(knob_id, None):
            await old.channel._ws.close()  # noqa: SLF001
        self.links[knob_id] = link
        knob["seen"] = dt_util.utcnow().isoformat()
        self._store.async_delay_save(lambda: self.settings, 60)
        try:
            await self._send_items(link)
            while self.on:
                await self._message(link, await channel.receive())
        finally:
            if self.links.get(knob_id) is link:
                del self.links[knob_id]
            for stop in (link.unsub, link.timer):
                if stop:
                    stop()
            for t in list(link.tasks):
                t.cancel()

    async def _send_items(self, link: Link) -> None:
        if link.unsub:
            link.unsub()

        @callback
        def changed(event: Any) -> None:
            link.dirty.add(event.data["entity_id"])
            if link.timer is None:
                link.timer = async_call_later(self.hass, 0.1, flush)  # a fading light reports many steps

        @callback
        def flush(_now: Any) -> None:
            link.timer = None
            task = self.hass.async_create_background_task(self._send_dirty(link), "infinitix_knob")
            link.tasks.add(task)
            task.add_done_callback(link.tasks.discard)

        link.unsub = async_track_state_change_event(self.hass, self.settings["knobs"][link.knob_id]["items"], changed)
        await link.channel.send({"t": "items", "name": self.settings["knobs"][link.knob_id]["name"], "items": self._items(link.knob_id)})

    async def _send_dirty(self, link: Link) -> None:
        dirty, link.dirty = link.dirty, set()
        try:
            for entity_id in dirty:
                if item := self._item(entity_id):
                    await link.channel.send({"t": "state", "item": item})
                else:  # it is gone, or was marked as a gate meanwhile
                    await link.channel.send({"t": "items", "name": self.settings["knobs"][link.knob_id]["name"], "items": self._items(link.knob_id)})
                    return
        except (ConnectionError, KeyError):
            pass  # disconnected or removed

    # -- messages from a knob
    async def _message(self, link: Link, m: dict[str, Any]) -> None:
        knob = self.settings["knobs"].get(link.knob_id)
        if knob is None:
            raise Refused
        kind = m.get("t")
        if kind == "do":
            await self._do(knob, m)
        elif kind == "catalog":
            items, blocked, untyped = self.catalog()
            start = m.get("from") if isinstance(m.get("from"), int) and m["from"] >= 0 else 0
            out = {"t": "catalog", "from": start, "total": len(items), "items": items[start : start + PAGE]}
            if start == 0:
                out |= {"blocked": blocked[:12], "blocked_n": len(blocked), "untyped": untyped, "chosen": knob["items"]}
            await link.channel.send(out)
        elif kind == "choose":
            wanted = m.get("items")
            if not isinstance(wanted, list) or len(wanted) > MAX_ITEMS or len({str(e) for e in wanted}) != len(wanted) or not all(isinstance(e, str) and self._allowed(e) for e in wanted):
                await link.channel.send({"t": "chosen", "ok": False})
                return
            knob["items"] = wanted
            if isinstance(name := m.get("name"), str) and name.strip():
                knob["name"] = _clip(name.strip(), MAX_NAME)
            await self._save()
            await link.channel.send({"t": "chosen", "ok": True})
            await self._send_items(link)
        # anything else comes from a newer knob and is ignored

    async def _do(self, knob: dict[str, Any], m: dict[str, Any]) -> None:
        entity_id, act, value = m.get("e"), m.get("a"), m.get("v")
        kind = self._allowed(entity_id) if entity_id in knob["items"] else None  # checked again on every command
        if kind is None:
            _LOGGER.warning("A knob asked for a device that is not on its list")
            return
        level = max(0, min(100, value)) if type(value) is int else None
        data: dict[str, Any] = {"entity_id": entity_id}
        if kind == "cover":
            service = {"open": "open_cover", "close": "close_cover", "stop": "stop_cover"}.get(str(act))
            if act == "level" and level is not None:
                service, data["position"] = "set_cover_position", level
        else:
            service = {"on": "turn_on", "off": "turn_off"}.get(str(act))
            if act == "level" and level is not None and kind == "light":
                service = "turn_on" if level else "turn_off"
                if level:
                    data["brightness_pct"] = level
        if service is None:
            return
        try:
            await self.hass.services.async_call(kind, service, data, blocking=False)
        except HomeAssistantError:
            _LOGGER.warning("A command from a knob failed", exc_info=True)


def _in_home(remote: str | None) -> bool:
    try:
        ip = ipaddress.ip_address(remote or "")
    except ValueError:
        return False
    ip = getattr(ip, "ipv4_mapped", None) or ip
    return ip.is_private and not ip.is_unspecified


class KnobView(HomeAssistantView):
    """Always registered; the hub decides whether to talk."""

    url = URL
    name = "api:infinitix:knob"
    requires_auth = False

    async def get(self, request: web.Request) -> web.StreamResponse:
        hub: KnobHub | None = request.app["hass"].data.get(DOMAIN, {}).get("knobs")
        ws = web.WebSocketResponse(heartbeat=25, max_msg_size=MAX_MSG, compress=False)
        # A browser always sends Origin, a knob never does: a web page somebody visits at home cannot talk to this address.
        if hub is None or "Origin" in request.headers or not _in_home(request.remote) or not ws.can_prepare(request):
            return web.Response(status=404)
        await ws.prepare(request)
        await hub.serve(ws, str(request.remote))
        return ws
