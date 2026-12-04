"""Brand-first camera adding: pick Hikvision / Uniview / Provision-ISR / Reolink / Nx Witness / Dahua.

INFINITIX bundles no vendor SDK and speaks no camera protocol itself.  "Connect with the brand's
own SDK" means: use the integration Home Assistant ships for that brand when one exists, and the
open standards (ONVIF, RTSP) that all of these vendors support when not.

* ``native`` - HA's own integration for the brand (Reolink, Hikvision) - driven through its config flow.
* ``onvif``  - HA's ONVIF integration (cameras.py).  Uniview, Provision-ISR, Dahua and the rest.
* ``rtsp``   - HA's "Generic camera" flow with a vendor-documented stream address (Nx Witness, and an
               alternative for Dahua / Uniview).  The address - with the login inside it - is stored by HA.

Credentials go straight into HA's flow and are never kept or logged here.  Admin-only.
Nothing here has been verified against a physical camera (docs/TEST_REPORT.md).
"""

from __future__ import annotations

import logging
from typing import Any
from urllib.parse import quote

from homeassistant.config_entries import SOURCE_USER
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType

from .cameras import CameraError, _async_wait_for_camera_entities, _clean, async_add_camera
from .media import _serialize

_LOGGER = logging.getLogger(__name__)

# id -> definition.  ``methods`` is ordered; the first is the recommended one.
BRANDS: dict[str, dict[str, Any]] = {
    "hikvision": {"name": "Hikvision", "methods": ["native", "onvif"], "domain": "hikvision", "port": 80, "match": ("hikvision", "hik-", "hikvis")},
    "reolink": {"name": "Reolink", "methods": ["native", "onvif"], "domain": "reolink", "port": 80, "match": ("reolink",)},
    "uniview": {"name": "Uniview", "methods": ["onvif", "rtsp"], "port": 80, "match": ("uniview", "unv ", "unv-", "zhejiang uniview")},
    "provision": {"name": "Provision-ISR", "methods": ["onvif"], "port": 80, "match": ("provision", "provisionisr")},
    "dahua": {"name": "Dahua", "methods": ["onvif", "rtsp"], "port": 80, "match": ("dahua", "amcrest", "lorex", "imou")},
    "nx": {"name": "Nx Witness", "methods": ["rtsp"], "port": 7001, "match": ("nx witness", "network optix", "networkoptix")},
}
# Fields each method needs from the user (the panel renders exactly these).
METHOD_FIELDS = {
    "native": ("host", "username", "password"),
    "onvif": ("host", "port", "username", "password"),
    "rtsp": ("host", "port", "username", "password", "channel"),
}
NX_FIELDS = ("host", "port", "username", "password", "camera_id")


def detect_brand(*texts: str | None) -> str | None:
    """Best-effort brand from ONVIF discovery text (name / hardware).  A hint, never a promise."""
    blob = " ".join(t for t in texts if t).lower() + " "
    for brand_id, b in BRANDS.items():
        if any(m in blob for m in b["match"]):
            return brand_id
    return None


def rtsp_urls(brand: str, host: str, port: int, username: str, password: str, channel: int = 1, camera_id: str = "") -> dict[str, str]:
    """Vendor-documented RTSP addresses ({"stream": ..., "still": ...}); raises CameraError if unsupported.

    Patterns (sources in docs/TEST_REPORT.md): Dahua ``/cam/realmonitor?channel=N&subtype=0``;
    Uniview NVR ``/unicast/cN/s0/live``; Nx Witness ``rtsp://server:7001/<cameraId>?stream=0``
    (+ thumbnail ``/ec2/cameraThumbnail``).  Credentials are percent-encoded.
    """
    if brand not in BRANDS or "rtsp" not in BRANDS[brand]["methods"]:
        raise CameraError("method_unsupported")
    if not isinstance(channel, int) or isinstance(channel, bool) or not 1 <= channel <= 128:
        raise CameraError("invalid_channel")
    auth = f"{quote(username, safe='')}:{quote(password, safe='')}@" if username else ""
    hostport = f"{host}:{port}"
    if brand == "dahua":
        return {"stream": f"rtsp://{auth}{hostport}/cam/realmonitor?channel={channel}&subtype=0"}
    if brand == "uniview":
        return {"stream": f"rtsp://{auth}{hostport}/unicast/c{channel}/s0/live"}
    cid = camera_id.strip().strip("{}")  # nx
    if not cid or any(c in cid for c in " /\\?#&"):
        raise CameraError("invalid_camera_id")
    return {
        "stream": f"rtsp://{auth}{hostport}/{cid}?stream=0",
        "still": f"https://{hostport}/ec2/cameraThumbnail?cameraId={quote(cid)}&time=now",
    }


def _core_has(domain: str) -> bool:
    from homeassistant.generated.config_flows import FLOWS

    return any(domain in group for group in FLOWS.values())


def _integration_exists(hass: HomeAssistant, domain: str) -> bool:
    return domain in hass.config.components or _core_has(domain)


def catalogue(hass: HomeAssistant) -> list[dict[str, Any]]:
    """Brands for the picker; the dedicated method is offered only if this HA ships the integration."""
    out = []
    for bid, b in BRANDS.items():
        native = b.get("domain")
        available = bool(native) and _integration_exists(hass, native)
        methods = [m for m in b["methods"] if m != "native" or available]
        out.append({"id": bid, "name": b["name"], "methods": methods, "port": b["port"], "native": bool(native), "native_available": available,
                    "fields": {m: list(NX_FIELDS if (bid == "nx" and m == "rtsp") else METHOD_FIELDS[m]) for m in methods}})
    return out


async def _drive(hass: HomeAssistant, domain: str, answers: dict[str, Any]) -> dict[str, Any]:
    """Start HA's config flow for ``domain`` and answer each form from ``answers`` by field name."""
    flow = hass.config_entries.flow
    result = await flow.async_init(domain, context={"source": SOURCE_USER})
    flow_id = result["flow_id"]
    try:
        for _ in range(4):
            if result["type"] == FlowResultType.CREATE_ENTRY:
                entry_id = result["result"].entry_id
                return {"entry_id": entry_id, "title": result.get("title"), "entity_ids": await _async_wait_for_camera_entities(hass, entry_id)}
            if result["type"] == FlowResultType.ABORT:
                raise CameraError(result.get("reason", "unknown"))
            if result["type"] != FlowResultType.FORM:
                raise CameraError("unexpected_flow", str(result["type"]))
            if result.get("errors"):
                raise CameraError(next(iter(result["errors"].values()), "unknown"))
            fields = _serialize(result.get("data_schema"))
            names = {f["name"] for f in fields}
            if "confirmed_ok" in names:  # generic camera: the preview-confirm step
                payload = {"confirmed_ok": True}
            else:
                payload = {n: answers[n] for n in names if n in answers}
                missing = [f["name"] for f in fields if f.get("required") and "default" not in f and f["name"] not in payload]
                if missing:
                    raise CameraError("needs_more_info", ", ".join(missing))
            result = await flow.async_configure(flow_id, payload)
        raise CameraError("unexpected_flow", "too many steps")
    except CameraError:
        flow.async_abort(flow_id)
        raise
    except Exception as err:  # noqa: BLE001
        flow.async_abort(flow_id)
        _LOGGER.warning("%s flow failed: %s", domain, err)
        raise CameraError("flow_failed", str(err)) from err


async def async_add_brand(hass: HomeAssistant, data: dict[str, Any]) -> dict[str, Any]:
    brand = data.get("brand")
    method = data.get("method")
    if brand not in BRANDS or method not in BRANDS[brand]["methods"]:
        raise CameraError("method_unsupported")
    b = BRANDS[brand]
    conf = _clean({**data, "port": data.get("port") or b["port"]})
    if method == "onvif":
        return await async_add_camera(hass, conf)
    if method == "native":
        if not _integration_exists(hass, b["domain"]):
            raise CameraError("integration_missing")
        answers = {"host": conf["host"], "username": conf["username"], "password": conf["password"]}
        if data.get("port"):
            answers["port"] = conf["port"]
        return await _drive(hass, b["domain"], answers)
    # rtsp -> HA "Generic camera"
    urls = rtsp_urls(brand, conf["host"], conf["port"], conf["username"], conf["password"], int(data.get("channel") or 1), str(data.get("camera_id") or ""))
    # HA's generic flow keeps these in a collapsed "advanced" section (framerate and verify_ssl are required there)
    advanced: dict[str, Any] = {"framerate": 2, "verify_ssl": False, "rtsp_transport": "tcp"}
    answers = {"stream_source": urls["stream"], "advanced": advanced}
    if "still" in urls:
        answers["still_image_url"] = urls["still"]
        advanced["authentication"] = "digest"  # Nx Witness digest user (see Nx's own HA instructions)
        answers["username"], answers["password"] = conf["username"], conf["password"]
    return await _drive(hass, "generic", answers)
