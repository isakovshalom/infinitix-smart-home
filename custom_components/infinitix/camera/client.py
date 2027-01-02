"""Talks to one Frigate server (0.18) over its own API.

Only what the source of Frigate 0.18.4 offers is used here.  The address, the user and the password stay on this side: the browser
never gets them and never reaches Frigate itself.  Frigate makes its own certificate, so the first one seen is remembered by its
fingerprint and any other is refused until the technician accepts it.
"""

from __future__ import annotations

import asyncio
import hashlib
import ssl
from typing import Any

import aiohttp
from yarl import URL

TIMEOUT = aiohttp.ClientTimeout(total=20, connect=8)
MEDIA_TIMEOUT = aiohttp.ClientTimeout(total=None, connect=8, sock_read=120)  # a clip is assembled before its first byte


class FrigateError(Exception):
    """`code`: address | network | plain | certificate | login | role | old | answer | refused"""

    def __init__(self, code: str, detail: str = "") -> None:
        super().__init__(detail or code)
        self.code = code


def clean_url(raw: Any) -> str:
    """scheme://host:port and nothing else; raises FrigateError."""
    text = str(raw or "").strip()
    if "://" not in text:
        text = f"https://{text}"
    try:
        url = URL(text)
        port = url.port
    except ValueError as err:
        raise FrigateError("address") from err
    if url.scheme not in ("http", "https") or not url.host or url.user or url.password or url.query_string or url.fragment or url.path not in ("", "/") or len(text) > 200:
        raise FrigateError("address")
    if URL(text).explicit_port is None:
        port = 8971
    return str(URL.build(scheme=url.scheme, host=url.host, port=port)).rstrip("/")


async def fingerprint(url: str) -> str:
    """SHA-256 of the certificate the server shows now; "" without encryption."""
    u = URL(url)
    if u.scheme != "https":
        return ""
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
    try:
        async with asyncio.timeout(8):
            _reader, writer = await asyncio.open_connection(u.host, u.port, ssl=ctx)
    except ssl.SSLError as err:  # something answers there, but without encryption
        raise FrigateError("plain", str(err)) from err
    except (OSError, TimeoutError) as err:
        raise FrigateError("network", str(err)) from err
    try:
        cert = writer.get_extra_info("ssl_object").getpeercert(True)
    finally:
        writer.close()
    return hashlib.sha256(cert).hexdigest()


class FrigateClient:
    def __init__(self, session: aiohttp.ClientSession, url: str, user: str, password: str, pin: str) -> None:
        self._session, self.url, self._user, self._password = session, url, user, password
        self._ssl: Any = aiohttp.Fingerprint(bytes.fromhex(pin)) if pin else True
        self._token = ""
        self._lock = asyncio.Lock()

    async def _login(self, old: str) -> None:
        async with self._lock:
            if self._token != old:  # somebody else has just signed in
                return
            try:
                async with self._session.post(f"{self.url}/api/login", json={"user": self._user, "password": self._password}, ssl=self._ssl, timeout=TIMEOUT) as r:
                    if r.status == 404:
                        raise FrigateError("answer", "sign-in is switched off on that server")
                    if r.status != 200:
                        raise FrigateError("login")
                    # the cookie has a name of the owner's choice; its value is the only one set by this answer
                    token = next((m.value for m in r.cookies.values() if m.value), "")
            except aiohttp.ServerFingerprintMismatch as err:
                raise FrigateError("certificate") from err
            except (aiohttp.ClientError, TimeoutError) as err:
                raise FrigateError("network", str(err)) from err
            if not token:
                raise FrigateError("answer", "no session in the answer")
            self._token = token

    async def open(self, method: str, path: str, *, timeout: aiohttp.ClientTimeout = TIMEOUT, headers: dict[str, str] | None = None, **kw: Any) -> aiohttp.ClientResponse:
        """One request, signing in when needed.  The caller releases the answer."""
        for attempt in (0, 1):
            used = self._token
            if not used:
                await self._login(used)
                used = self._token
            try:
                r = await self._session.request(method, f"{self.url}{path}", ssl=self._ssl, timeout=timeout, allow_redirects=False, headers={**(headers or {}), "Authorization": f"Bearer {used}"}, **kw)
            except aiohttp.ServerFingerprintMismatch as err:
                raise FrigateError("certificate") from err
            except (aiohttp.ClientError, TimeoutError) as err:
                raise FrigateError("network", str(err)) from err
            if r.status in (401, 302) and not attempt:
                r.release()
                await self._login(used)
                continue
            return r
        raise FrigateError("login")

    async def json(self, method: str, path: str, **kw: Any) -> Any:
        r = await self.open(method, path, **kw)
        try:
            if r.status == 403:
                raise FrigateError("role")
            if r.status in (401, 302):
                raise FrigateError("login")
            body = await r.json(content_type=None)
            if r.status >= 400:
                raise FrigateError("refused", str(body.get("message", r.status) if isinstance(body, dict) else r.status)[:300])
            return body
        except (aiohttp.ClientError, TimeoutError, ValueError) as err:
            raise FrigateError("answer", str(err)) from err
        finally:
            r.release()

    async def version(self) -> str:
        r = await self.open("GET", "/api/version")
        try:
            return (await r.text()).strip().strip('"')[:40] if r.status == 200 else ""
        finally:
            r.release()

    async def socket(self, path: str) -> aiohttp.ClientWebSocketResponse:
        for attempt in (0, 1):
            used = self._token
            if not used:
                await self._login(used)
                used = self._token
            try:
                return await self._session.ws_connect(f"{self.url}{path}", ssl=self._ssl, headers={"Authorization": f"Bearer {used}"}, heartbeat=30, max_msg_size=32 * 1024 * 1024)
            except aiohttp.WSServerHandshakeError as err:
                if err.status in (401, 302) and not attempt:
                    await self._login(used)
                    continue
                raise FrigateError("role" if err.status == 403 else "answer", str(err.status)) from err
            except aiohttp.ServerFingerprintMismatch as err:
                raise FrigateError("certificate") from err
            except (aiohttp.ClientError, TimeoutError) as err:
                raise FrigateError("network", str(err)) from err
        raise FrigateError("login")
