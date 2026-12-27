"""Adding an INFINITIX wall panel that was found on the network, without typing a password.

Both sides show the same six digits and a person compares them, so nobody else on the network can take the panel's
place: this side commits to its key (X25519) before it sees the panel's.  The broker's details go to the panel
encrypted with the agreed key, and the panel takes them only after a tap on its own screen.

Every panel gets its own login for the broker when the broker is Home Assistant's own add-on: a user that is
deactivated, so its password opens the broker and not Home Assistant.  With another broker the panel gets the login
that Home Assistant itself uses.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import re
import secrets
import socket
from typing import Any

from aiohttp import ClientError, ClientTimeout
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from homeassistant.auth.const import GROUP_ID_READ_ONLY
from homeassistant.auth.providers import homeassistant as auth_ha
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession

PANEL_ID = re.compile(r"[0-9a-f]{6}")
INTERNAL = frozenset({"core-mosquitto", "localhost", "127.0.0.1", "::1"})
TIMEOUT = ClientTimeout(total=8)
MAX_ANSWER = 2048
APPROVAL_S = 20  # how long one press of Submit waits for the tap on the panel
ONLINE_S = 40


class PairingError(Exception):
    """``reason`` is a key of the texts in strings.json."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


def _hash(*parts: bytes) -> bytes:
    return hashlib.sha256(b"".join(parts)).digest()


class Pairing:
    """One conversation with one panel."""

    def __init__(self, hass: HomeAssistant, host: str, port: int) -> None:
        self.hass = hass
        self._url = f"http://{host}:{port}/pair/"
        self._key = self._transcript = b""
        self.panel_id = ""
        self.code = ""

    async def _post(self, step: str, data: dict[str, Any]) -> dict[str, Any]:
        try:
            async with async_get_clientsession(self.hass).post(self._url + step, json=data, timeout=TIMEOUT, allow_redirects=False) as answer:
                if answer.status != 200:  # the body of a refusal may be plain text
                    raise PairingError({403: "panel_closed", 409: "panel_busy"}.get(answer.status, "panel_error"))
                raw = b""
                async for part in answer.content.iter_chunked(1024):  # one read may return only the first piece
                    raw += part
                    if len(raw) > MAX_ANSWER:
                        raise PairingError("panel_error")
                body = json.loads(raw.decode())
                if not isinstance(body, dict):
                    raise PairingError("panel_error")
                return body
        except (ClientError, TimeoutError, ValueError, RecursionError) as err:
            raise PairingError("cannot_connect") from err

    async def start(self, name: str) -> str:
        """Agree on a key. Returns the six digits that must also be on the panel."""
        private = X25519PrivateKey.generate()
        public, nonce = private.public_key().public_bytes_raw(), secrets.token_bytes(16)
        answer = await self._post("start", {"commit": _hash(b"infinitix-commit", public, nonce).hex(), "name": name[:32]})
        try:
            self.panel_id = str(answer["id"])
            theirs, their_nonce = bytes.fromhex(answer["pk"]), bytes.fromhex(answer["nonce"])
            if len(their_nonce) != 16 or not PANEL_ID.fullmatch(self.panel_id):
                raise ValueError
            shared = private.exchange(X25519PublicKey.from_public_bytes(theirs))  # refuses a key that would make the result zero
        except (KeyError, TypeError, ValueError) as err:
            raise PairingError("panel_error") from err
        await self._post("reveal", {"pk": public.hex(), "nonce": nonce.hex()})
        self._transcript = _hash(b"infinitix-pair-1", public, theirs, nonce, their_nonce)
        self._key = _hash(b"infinitix-key", shared, self._transcript)
        digits = int.from_bytes(_hash(b"infinitix-code", shared, self._transcript)[:4], "big") % 1_000_000
        self.code = f"{digits // 1000:03d} {digits % 1000:03d}"
        return self.code

    async def finish(self, login: dict[str, str]) -> str:
        """Offer the login. ``wait`` until someone taps the panel, then ``ok``, ``refused`` or ``expired``."""
        iv = secrets.token_bytes(12)
        sealed = AESGCM(self._key).encrypt(iv, json.dumps(login).encode(), self._transcript)
        answer = await self._post("finish", {"iv": iv.hex(), "data": sealed[:-16].hex(), "tag": sealed[-16:].hex()})
        return str(answer.get("state"))

    async def finish_when_approved(self, login: dict[str, str]) -> str:
        state = "wait"
        for _ in range(APPROVAL_S):
            if (state := await self.finish(login)) != "wait":
                break
            await asyncio.sleep(1)
        return state


# -- the broker


def _mqtt_entry(hass: HomeAssistant):
    return next((e for e in hass.config_entries.async_entries("mqtt") if e.state.value == "loaded"), None)


@callback
def broker_problem(hass: HomeAssistant) -> str | None:
    """Why a panel cannot be added now."""
    entry = _mqtt_entry(hass)
    if entry is None:
        return "mqtt_missing"
    data = entry.data
    if data.get("transport", "tcp") != "tcp" or data.get("certificate") or data.get("client_cert"):
        return "mqtt_unsupported"
    if data.get("port", 1883) != 1883:
        return "mqtt_unsupported"
    return None


async def async_login(hass: HomeAssistant, panel_id: str, panel_ip: str) -> dict[str, str]:
    """Address, user and password for this panel."""
    from homeassistant.components.network import async_get_source_ip

    data = _mqtt_entry(hass).data
    broker = str(data.get("broker", ""))
    internal = broker in INTERNAL
    if internal:
        host = await async_get_source_ip(hass, target_ip=panel_ip)
    elif broker.endswith(".local"):  # a panel cannot look these up
        try:
            host = await hass.async_add_executor_job(socket.gethostbyname, broker)
        except OSError as err:
            raise PairingError("mqtt_unsupported") from err
    else:
        host = broker
    if internal and "hassio" in hass.config.components:
        user, password = await _own_login(hass, panel_id)
    else:
        user, password = str(data.get("username") or ""), str(data.get("password") or "")
    if not host or len(host) > 63 or len(user.encode()) > 47 or len(password.encode()) > 63:
        raise PairingError("mqtt_unsupported")
    return {"host": host, "user": user, "pass": password}


def _username(panel_id: str) -> str:
    return f"infinitix_panel_{panel_id}"


async def _own_login(hass: HomeAssistant, panel_id: str) -> tuple[str, str]:
    provider = auth_ha.async_get_provider(hass)
    username, password = _username(panel_id), secrets.token_urlsafe(24)
    try:
        await provider.async_add_auth(username, password)
    except auth_ha.InvalidUser:  # added before: only the password changes
        await provider.async_change_password(username, password)
    credentials = await provider.async_get_or_create_credentials({"username": username})
    if credentials.is_new:
        # Without a user of its own, the first web login with this password would create one, and not a limited one.
        user = await hass.auth.async_create_user(f"INFINITIX panel {panel_id}", group_ids=[GROUP_ID_READ_ONLY], local_only=True)
        await hass.auth.async_link_user(user, credentials)
        await hass.auth.async_deactivate_user(user)
    return username, password


async def async_revoke(hass: HomeAssistant, panel_id: str) -> None:
    """Delete the login that was made for a panel that did not take it."""
    provider = auth_ha.async_get_provider(hass)
    for credentials in await provider.async_credentials():
        if credentials.data["username"] == _username(panel_id) and (user := await hass.auth.async_get_user_by_credentials(credentials)):
            await hass.auth.async_remove_user(user)


class OnlineWatch:
    """Notices the panel's "online" on the broker. Open it before the login is sent. An old retained message is not proof."""

    def __init__(self, hass: HomeAssistant, panel_id: str) -> None:
        self.hass = hass
        self._topic = f"infinitix/panel/{panel_id}/status"
        self._online = asyncio.Event()
        self._unsub: Any = None

    async def __aenter__(self) -> OnlineWatch:
        from homeassistant.components import mqtt

        self._unsub = await mqtt.async_subscribe(self.hass, self._topic, self._status, qos=1)
        return self

    async def __aexit__(self, *_: Any) -> None:
        self._unsub()

    @callback
    def _status(self, msg: Any) -> None:
        if msg.payload == "online" and not msg.retain:
            self._online.set()

    async def wait(self) -> bool:
        try:
            async with asyncio.timeout(ONLINE_S):
                await self._online.wait()
        except TimeoutError:
            return False
        return True
