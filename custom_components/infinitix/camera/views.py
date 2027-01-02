"""Pictures, live video and recordings on their way from Frigate to the browser.  Every request is checked here, camera by camera."""

from __future__ import annotations

import asyncio
import json
import re
from urllib.parse import quote

from aiohttp import WSMsgType, web
import aiohttp
from homeassistant.components.http import KEY_HASS, HomeAssistantView

from ..const import DOMAIN
from .client import MEDIA_TIMEOUT, FrigateError

PASS = ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges")
FILE = re.compile(r"^[A-Za-z0-9_-]{1,80}\.(m3u8|m4s|mp4|ts|webp)$")
SMALL = re.compile(r"^(p(?=\d+\.mp4$)|f(?=\d+\.webp$))(\d{1,5})\.")
EVENT = re.compile(r"^[\w.-]{1,80}$")


def _hub(request: web.Request):
    return request.app[KEY_HASS].data.get(DOMAIN, {}).get("camera")


async def _relay(request: web.Request, hub, path: str, cache: str, name: str = "", **kw) -> web.StreamResponse:
    """Hands an answer of Frigate on as it arrives; only the headers a player needs go along."""
    headers = {"Range": request.headers["Range"]} if "Range" in request.headers else None
    try:
        up = await hub.client.open("GET", path, timeout=MEDIA_TIMEOUT, headers=headers, **kw)
    except FrigateError:
        return web.Response(status=502)
    out: web.StreamResponse | None = None
    try:
        if up.status not in (200, 206):
            return web.Response(status=416 if up.status == 416 else 404 if up.status < 500 else 502)
        out = web.StreamResponse(status=up.status, headers={k: up.headers[k] for k in PASS if k in up.headers} | {"Cache-Control": cache, "X-Content-Type-Options": "nosniff"} | ({"Content-Disposition": f'attachment; filename="{name}"'} if name else {}))
        if "Content-Encoding" in up.headers:  # it was unpacked on the way
            out.headers.pop("Content-Length", None)
        await out.prepare(request)
        async for chunk in up.content.iter_chunked(64 * 1024):
            await out.write(chunk)
        await out.write_eof()
        return out
    except (aiohttp.ClientError, ConnectionError, TimeoutError):  # the viewer or the server went away in the middle
        return out if out is not None and out.prepared else web.Response(status=502)
    finally:
        up.close()


class CameraPictureView(HomeAssistantView):
    """The newest picture of a camera: where live video does not work, and before it starts."""

    url = "/api/infinitix/nvr/now/{camera}"
    name = "api:infinitix:nvr:now"
    requires_auth = True

    async def get(self, request: web.Request, camera: str) -> web.StreamResponse:
        hub = _hub(request)
        if hub is None or hub.client is None or not hub.may(request["hass_user"], camera):
            return web.Response(status=404)
        return await _relay(request, hub, f"/api/{camera}/latest.jpg", "no-store", params={"height": "720" if request.query.get("big") else "360"})


class EventPictureView(HomeAssistantView):
    url = "/api/infinitix/nvr/event/{event}"
    name = "api:infinitix:nvr:event"
    requires_auth = True

    async def get(self, request: web.Request, event: str) -> web.StreamResponse:
        hub = _hub(request)
        if hub is None or hub.client is None or not EVENT.match(event) or not (cam := await hub.event_camera(event)) or not hub.may_rewind(request["hass_user"], cam):
            return web.Response(status=404)
        return await _relay(request, hub, f"/api/events/{event}/{'snapshot' if request.query.get('big') else 'thumbnail'}.jpg", "private, max-age=300")


class KeptPictureView(HomeAssistantView):
    url = "/api/infinitix/nvr/kept/{key}"
    name = "api:infinitix:nvr:kept"
    requires_auth = True

    async def get(self, request: web.Request, key: str) -> web.StreamResponse:
        hub = _hub(request)
        try:
            path = await hub.kept.thumb(request["hass_user"], key) if hub and hub.client else ""
        except FrigateError:
            return web.Response(status=502)
        return await _relay(request, hub, path, "private, max-age=3600") if path else web.Response(status=404)


class FacePictureView(HomeAssistantView):
    """A face that a camera saw ("train"), or a picture from which a person is recognised."""

    url = "/api/infinitix/nvr/face/{person}/{file}"
    name = "api:infinitix:nvr:face"
    requires_auth = True

    async def get(self, request: web.Request, person: str, file: str) -> web.StreamResponse:
        hub = _hub(request)
        try:
            path = await hub.library.path(request["hass_user"], person, file) if hub and hub.client else ""
        except FrigateError:
            return web.Response(status=502)
        return await _relay(request, hub, path, "private, max-age=3600") if path else web.Response(status=404)


class AlertPictureView(HomeAssistantView):
    """The picture of a message on a phone: the best one so far, for a quarter of an hour."""

    url = "/api/infinitix/nvr/alert/{ticket}/alert.jpg"
    name = "api:infinitix:nvr:alert"
    requires_auth = False

    async def get(self, request: web.Request, ticket: str) -> web.StreamResponse:
        hub = _hub(request)
        t = await hub.redeem(ticket) if hub else None
        if t is None or not EVENT.match(str(t.get("event") or "")):
            return web.Response(status=404)
        out = await _relay(request, hub, f"/api/events/{t['event']}/snapshot.jpg", "no-store", params={"height": "720", "bbox": "0"})
        return out if out.status == 200 else await _relay(request, hub, f"/api/events/{t['event']}/thumbnail.jpg", "no-store")


class PlayView(HomeAssistantView):
    """A recording.  The address holds a random ticket, because a player cannot sign in."""

    url = "/api/infinitix/nvr/play/{ticket}/{file}"
    name = "api:infinitix:nvr:play"
    requires_auth = False

    async def get(self, request: web.Request, ticket: str, file: str) -> web.StreamResponse:
        hub = _hub(request)
        t = await hub.redeem(ticket) if hub and FILE.match(file) else None
        if t is None or "start" not in t or (t.get("file") and file != "clip.mp4"):
            return web.Response(status=404)
        if "path" in t:  # a locked recording: a file of its own
            return await _relay(request, hub, t["path"], "no-store", t.get("file", "")) if file == "clip.mp4" else web.Response(status=404)
        if "previews" in t:
            m = SMALL.match(file)
            names = t["previews" if m and m[1] == "p" else "frames"]
            if not m or int(m[2]) >= len(names):
                return web.Response(status=404)
            name = names[int(m[2])]
            return await _relay(request, hub, name if m[1] == "p" else f"/api/preview/{name}/thumbnail.webp", "private, max-age=3600")
        when = f"{t['camera']}/start/{t['start']}/end/{t['end']}"
        return await _relay(request, hub, f"/api/{when}/clip.mp4" if file == "clip.mp4" else f"/vod/{when}/{file}", "no-store", t.get("file", ""))


class LiveView(HomeAssistantView):
    """Live video (MSE) of Frigate's go2rtc.  A ticket opens one connection; the browser may say nothing but which codecs it knows."""

    url = "/api/infinitix/nvr/live/{ticket}"
    name = "api:infinitix:nvr:live"
    requires_auth = False

    async def get(self, request: web.Request, ticket: str) -> web.StreamResponse:
        hub = _hub(request)
        t = await hub.redeem(ticket, once=True) if hub else None
        if t is None or not t.get("stream"):
            return web.Response(status=404)
        try:
            up = await hub.client.socket(f"/live/mse/api/ws?src={quote(t['stream'], safe='')}")
        except FrigateError:
            return web.Response(status=502)
        down = web.WebSocketResponse(heartbeat=30, max_msg_size=4096)

        async def ask() -> None:
            async for msg in down:
                if msg.type is not WSMsgType.TEXT:
                    continue
                try:
                    m = json.loads(msg.data)
                except ValueError:
                    continue
                if isinstance(m, dict) and m.get("type") == "mse" and isinstance(m.get("value"), str):
                    await up.send_str(json.dumps({"type": "mse", "value": m["value"][:500]}))

        async def show() -> None:
            async for msg in up:
                if msg.type is WSMsgType.BINARY:
                    await down.send_bytes(msg.data)
                elif msg.type is WSMsgType.TEXT:
                    await down.send_str(msg.data)

        try:
            await down.prepare(request)
            tasks = [asyncio.create_task(ask()), asyncio.create_task(show())]
            try:
                await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            finally:
                for task in tasks:
                    task.cancel()
                await asyncio.gather(*tasks, return_exceptions=True)
        finally:
            await up.close()
            if down.prepared:
                await down.close()
        return down


VIEWS = (CameraPictureView, EventPictureView, KeptPictureView, FacePictureView, AlertPictureView, PlayView, LiveView)
