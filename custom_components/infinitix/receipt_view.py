"""Photo upload + AI reading for users who are not administrators (0.11.0).

Home Assistant's own media upload is administrator-only, so a normal user could never send a receipt photo.  This view
accepts the image from any signed-in user who has the INFINITIX `scan` permission, keeps it in a temporary file only
while the AI Task reads it, deletes it, and returns the proposed lines.  The reading itself still goes through the AI
integration the administrator configured in Home Assistant (nothing is sent anywhere else)."""

from __future__ import annotations

import asyncio
import os
import uuid
from http import HTTPStatus
from pathlib import Path

from aiohttp import web
from homeassistant.components.http import HomeAssistantView, KEY_HASS
from homeassistant.core import HomeAssistant

from . import permissions, receipts
from .const import DOMAIN

MAX_BYTES = 12 * 1024 * 1024
TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/heic": ".heic", "image/heif": ".heif"}
SUBDIR = "infinitix_tmp"
_LIMIT = asyncio.Semaphore(2)  # at most two photos are read at a time


def _write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def _remove(path: Path) -> None:
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass


class ReceiptScanView(HomeAssistantView):
    url = "/api/infinitix/receipt/scan"
    name = "api:infinitix:receipt_scan"
    requires_auth = True

    async def post(self, request: web.Request) -> web.Response:
        hass: HomeAssistant = request.app[KEY_HASS]
        user = request["hass_user"]
        data = hass.data.get(DOMAIN, {}).get("manager")
        cfg = data.data if data is not None else {}
        if not permissions.allowed(cfg, user, "scan"):
            return self.json_message("scanning is not allowed for this user", HTTPStatus.FORBIDDEN, "forbidden")
        if not receipts.ai_entities(hass):
            return self.json_message("Home Assistant's AI Task is not set up", HTTPStatus.CONFLICT, "no_ai")
        dirs = hass.config.media_dirs
        if not dirs:
            return self.json_message("Home Assistant has no media folder configured", HTTPStatus.CONFLICT, "no_media_dir")
        key, base = next(iter(dirs.items()))
        smart, entity_id, blob, ctype = False, None, b"", ""
        try:
            reader = await request.multipart()
            async for part in reader:
                if part.name == "file":
                    ctype = (part.headers.get("Content-Type") or "").split(";")[0].strip().lower()
                    while chunk := await part.read_chunk(256 * 1024):
                        blob += chunk
                        if len(blob) > MAX_BYTES:
                            return self.json_message("the image is too large (max 12 MB)", HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "too_large")
                elif part.name == "smart":
                    smart = (await part.text()).strip().lower() in ("1", "true", "yes")
                elif part.name == "entity_id":
                    entity_id = (await part.text()).strip() or None
        except Exception:  # noqa: BLE001 - malformed multipart
            return self.json_message("invalid upload", HTTPStatus.BAD_REQUEST, "bad_request")
        if ctype not in TYPES or not blob:
            return self.json_message("send a JPEG, PNG, WebP or HEIC image", HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "bad_type")
        if entity_id and entity_id not in {e["entity_id"] for e in receipts.ai_entities(hass)}:
            entity_id = None
        name = f"{uuid.uuid4().hex}{TYPES[ctype]}"
        path = Path(base) / SUBDIR / name
        media_id = f"media-source://media_source/{key}/{SUBDIR}/{name}"
        await hass.async_add_executor_job(_write, path, blob)
        try:
            async with _LIMIT:
                result = await receipts.scan(hass, media_id, entity_id, smart)
        except ValueError as err:
            return self.json({"error": str(err)}, HTTPStatus.BAD_GATEWAY)
        finally:
            await hass.async_add_executor_job(_remove, path)  # the photo is never kept
        return self.json(result)
