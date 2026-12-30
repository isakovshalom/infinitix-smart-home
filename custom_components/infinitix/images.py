"""Room / scenario / home pictures (0.14.0, INFINITIX SIGNATURE).

Pictures are stored on the INFINITIX server (not in the browser), optimised to WebP with a thumbnail, and attached to the
STABLE id of a room or scenario, so they appear on every signed-in device of the household and survive a rename.
Who may change them: administrators and users with the INFINITIX `design` permission.  Anyone signed in may view them."""

from __future__ import annotations

import io
import logging
import re
import uuid
from http import HTTPStatus
from pathlib import Path
from typing import Any

from aiohttp import web
from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.helpers.dispatcher import async_dispatcher_send

from . import permissions
from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)
SUBDIR = "infinitix_images"
MAX_BYTES = 12 * 1024 * 1024
MAX_SIDE, THUMB_SIDE = 1920, 480
MAX_PIXELS = 60_000_000  # refuses decompression bombs
TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}
KINDS = ("room", "scenario", "home")
KEY_RE = re.compile(r"^(room|scenario|home|map|light|car):[A-Za-z0-9_.\-]{1,64}$")
FILE_RE = re.compile(r"^[0-9a-f]{32}(_t)?\.webp$")
MAX_ENTRIES = 300
SIGNAL = "infinitix_images_changed"


def valid_key(key: Any) -> str:
    if not isinstance(key, str) or not KEY_RE.match(key):
        raise ValueError("key must look like room:<id>, scenario:<id>, light:<entity>, car:<id>, map:<floor> or home:main")
    return key


def _num(v: Any, lo: float, hi: float, default: float) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return default
    return max(lo, min(hi, float(v)))


def valid_params(raw: Any) -> dict[str, Any]:
    """The adjustments the editor produces: zoom, position, brightness, overlay strength (all clamped)."""
    raw = raw if isinstance(raw, dict) else {}
    return {"zoom": _num(raw.get("zoom"), 1, 3, 1), "x": _num(raw.get("x"), -1, 1, 0), "y": _num(raw.get("y"), -1, 1, 0),
            "bright": _num(raw.get("bright"), 0.5, 1.5, 1), "overlay": _num(raw.get("overlay"), 0, 0.9, 0.35)}


def valid_scene(raw: Any) -> dict[str, str]:
    if not isinstance(raw, dict):
        raise ValueError("scene must be an object")
    kind, style = raw.get("kind"), raw.get("style")
    if not isinstance(kind, str) or not re.fullmatch(r"[a-z]{2,12}", kind) or not isinstance(style, str) or not re.fullmatch(r"[a-z]{2,12}", style):
        raise ValueError("scene needs a kind and a style")
    return {"kind": kind, "style": style}


def public(entries: dict[str, Any]) -> dict[str, Any]:
    """What the browser may see: file ids and adjustments only (never server paths)."""
    out = {}
    for k, v in (entries or {}).items():
        if not isinstance(v, dict):
            continue
        item = {**valid_params(v), "v": v.get("v", 1)}
        if v.get("file"):
            item["file"] = v["file"]
        elif v.get("scene"):
            item["scene"] = v["scene"]
        else:
            continue
        out[k] = item
    return out


def folder(hass: HomeAssistant) -> Path:
    return Path(hass.config.path(SUBDIR))


def process(blob: bytes, dest: Path) -> str:
    """Decode, fix orientation, shrink, and write `<id>.webp` + `<id>_t.webp`.  Returns the id.  Raises ValueError for bad pictures."""
    try:
        from PIL import Image, ImageOps, UnidentifiedImageError
    except ImportError as err:  # pragma: no cover - INFINITIX ships Pillow
        raise ValueError("image support (Pillow) is not available") from err
    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    try:
        with Image.open(io.BytesIO(blob)) as probe:
            probe.verify()
        img = Image.open(io.BytesIO(blob))
        if img.width * img.height > MAX_PIXELS:
            raise ValueError("the picture has too many pixels")
        img = ImageOps.exif_transpose(img)
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGB")
        if img.mode == "RGBA":  # transparency becomes a neutral background so the gradient stays readable
            bg = Image.new("RGB", img.size, (15, 23, 43))
            bg.paste(img, mask=img.getchannel("A"))
            img = bg
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError) as err:
        raise ValueError("this file is not a readable JPEG, PNG or WebP picture (HEIC needs a INFINITIX with HEIC support)") from err
    name = uuid.uuid4().hex
    dest.mkdir(parents=True, exist_ok=True)
    big = img.copy()
    big.thumbnail((MAX_SIDE, MAX_SIDE))
    big.save(dest / f"{name}.webp", "WEBP", quality=82, method=4)
    small = img.copy()
    small.thumbnail((THUMB_SIDE, THUMB_SIDE))
    small.save(dest / f"{name}_t.webp", "WEBP", quality=76, method=4)
    return name


def remove_files(dest: Path, name: str | None) -> None:
    if not name or not re.fullmatch(r"[0-9a-f]{32}", name):
        return
    for suffix in (".webp", "_t.webp"):
        try:
            (dest / f"{name}{suffix}").unlink(missing_ok=True)
        except OSError:
            pass


def library(dest: Path, limit: int = 60) -> list[dict[str, Any]]:
    """Every uploaded picture that is really on disk, newest first.  This is the library the editor offers: it does not depend on
    which room or scenario currently uses a picture, so an upload can always be given to another place (0.46.2)."""
    found = []
    try:
        for p in dest.glob("*.webp"):
            name = p.name.removesuffix(".webp")
            if re.fullmatch(r"[0-9a-f]{32}", name) and (dest / f"{name}_t.webp").is_file():
                found.append({"file": name, "ts": int(p.stat().st_mtime)})
    except OSError:
        return []
    found.sort(key=lambda x: x["ts"], reverse=True)
    return found[:limit]


def read_file(dest: Path, fname: str) -> bytes | None:
    if not FILE_RE.match(fname):
        return None
    p = dest / fname
    try:
        return p.read_bytes() if p.is_file() else None
    except OSError:
        return None


async def set_entry(hass: HomeAssistant, key: str, entry: dict[str, Any] | None) -> None:
    """Store (or clear) the picture of `key`; the replaced file is deleted."""
    manager = hass.data[DOMAIN]["manager"]
    images = manager.data.setdefault("images", {})
    old = images.get(key) or {}
    if entry is None:
        images.pop(key, None)
    else:
        if key not in images and len(images) >= MAX_ENTRIES:
            raise ValueError("too many pictures")
        images[key] = {**entry, "v": int(old.get("v", 0)) + 1}
    await manager.async_save()
    async_dispatcher_send(hass, SIGNAL)  # other open panels re-read the pictures
    # The replaced file stays on disk and in the library (0.46.2): clearing or replacing a room's picture must never destroy an upload.


class ImageUploadView(HomeAssistantView):
    url = "/api/infinitix/image/upload"
    name = "api:infinitix:image_upload"
    requires_auth = True

    async def post(self, request: web.Request) -> web.Response:
        hass: HomeAssistant = request.app[KEY_HASS]
        manager = hass.data.get(DOMAIN, {}).get("manager")
        if manager is None or not permissions.allowed(manager.data, request["hass_user"], "design"):
            return self.json_message("changing pictures is not allowed for this user", HTTPStatus.FORBIDDEN, "forbidden")
        key, params, blob, ctype = None, {}, b"", ""
        try:
            reader = await request.multipart()
            async for part in reader:
                if part.name == "file":
                    ctype = (part.headers.get("Content-Type") or "").split(";")[0].strip().lower()
                    while chunk := await part.read_chunk(256 * 1024):
                        blob += chunk
                        if len(blob) > MAX_BYTES:
                            return self.json_message("the picture is too large (max 12 MB)", HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "too_large")
                elif part.name == "key":
                    key = valid_key((await part.text()).strip())
                elif part.name == "params":
                    import json

                    params = valid_params(json.loads(await part.text()))
        except (ValueError, TypeError):
            return self.json_message("invalid upload", HTTPStatus.BAD_REQUEST, "bad_request")
        except Exception:  # noqa: BLE001 - malformed multipart
            return self.json_message("invalid upload", HTTPStatus.BAD_REQUEST, "bad_request")
        if key is None or not blob:
            return self.json_message("key and file are required", HTTPStatus.BAD_REQUEST, "bad_request")
        if ctype not in TYPES:
            return self.json_message("send a JPEG, PNG, WebP or HEIC picture", HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "bad_type")
        try:
            name = await hass.async_add_executor_job(process, blob, folder(hass))
            if not await hass.async_add_executor_job(lambda: (folder(hass) / f"{name}.webp").is_file() and (folder(hass) / f"{name}_t.webp").is_file()):
                raise OSError("the picture files are not on disk after writing")
            await set_entry(hass, key, {"file": name, **params})
        except ValueError as err:
            return self.json_message(str(err), HTTPStatus.UNPROCESSABLE_ENTITY, "bad_image")
        except OSError as err:  # read-only or full storage: say so instead of showing a picture that will vanish
            _LOGGER.error("INFINITIX could not store the picture for %s in %s: %s", key, folder(hass), err)
            return self.json_message("the server could not store the picture (storage folder not writable or full); see the system log", HTTPStatus.INSUFFICIENT_STORAGE, "storage_failed")
        _LOGGER.info("INFINITIX stored the picture for %s as %s in %s", key, name, folder(hass))
        return self.json({"key": key, "file": name, **params})


class ImageFileView(HomeAssistantView):
    url = "/api/infinitix/image/{fname}"
    name = "api:infinitix:image_file"
    requires_auth = True

    async def get(self, request: web.Request, fname: str) -> web.Response:
        hass: HomeAssistant = request.app[KEY_HASS]
        data = await hass.async_add_executor_job(read_file, folder(hass), fname)
        if data is None:
            return self.json_message("not found", HTTPStatus.NOT_FOUND, "not_found")
        # the file name is a random id and never reused, so the browser may keep it for a year
        return web.Response(body=data, content_type="image/webp", headers={"Cache-Control": "private, max-age=31536000, immutable"})
