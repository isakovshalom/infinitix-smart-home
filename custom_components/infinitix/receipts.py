"""Last paid price per product, and reading prices from a photo of a receipt.

Prices are stored by INFINITIX (not in the Home Assistant to-do item, which has no price field)
under the product name, case- and spacing-insensitive.  Anyone signed in may set a price by hand.

Reading a receipt uses Home Assistant's own `ai_task.generate_data` service (HA 2025.8+): it needs an
AI integration that exposes an AI Task entity and accepts images.  The photo is uploaded through HA's
media-source upload (admin only), sent to the AI provider the admin configured in HA, and deleted by
the panel afterwards.  Nothing is saved automatically: the panel shows the extracted lines for review
first.  We never claim the text is right; receipts are often misread.
"""

from __future__ import annotations

import uuid

import mimetypes
from typing import Any

from homeassistant.core import HomeAssistant

MAX_PRICES = 3000
MAX_ITEMS = 100
MAX_PURCHASES = 500  # receipts kept in the history
MAX_HISTORY = 12  # price points kept per product
GENERATE_DATA_FEATURE = 1  # AITaskEntityFeature.GENERATE_DATA

INSTRUCTIONS = (
    "This is a photo of a shopping receipt. List every purchased product line: the product name "
    "exactly as printed (keep the original language) and the price paid for that line as a plain "
    "number, after any discount printed on that line. Do not include totals, subtotals, tax, "
    "payment lines, change, loyalty points or the store address as products. Also give the store "
    "name if it is printed. Do not invent products; skip any line you cannot read."
)

STRUCTURE = {
    "store": {"description": "Store name printed on the receipt", "selector": {"text": {}}},
    "items": {
        "description": "Purchased product lines",
        "required": True,
        "selector": {
            "object": {
                "multiple": True,
                "fields": {
                    "name": {"label": "Product name", "required": True, "selector": {"text": {}}},
                    "price": {"label": "Price paid", "required": True, "selector": {"number": {"min": 0, "max": 100000, "mode": "box", "step": "any"}}},
                },
            }
        },
    },
}


SMART_INSTRUCTIONS = (
    "You are reading a photo for a household shopping app. First decide what kind of image it is and put it in image_type: "
    "receipt (a supermarket receipt), printed_list (a printed shopping list), handwritten_list (a handwritten shopping list), "
    "screenshot (a screenshot or digital document with a product list) or unknown. Then list every product line. "
    "For a receipt give each purchased product with its quantity, unit and the price paid for the line after any line discount; "
    "do not list totals, subtotals, tax, payment, change, points or the address as products. For a shopping list give one entry per "
    "product, WITHOUT bullets, checkboxes, numbering, prices or other text, and with quantity and unit when written. Keep the original language. "
    "Give each entry a confidence from 0 to 1 for how sure you are that you read it correctly (low for blurry or handwritten text). "
    "Also give the store name, purchase date (YYYY-MM-DD) and the receipt total if printed. Never invent products; skip what you cannot read."
)
SMART_STRUCTURE = {
    "image_type": {"description": "receipt, printed_list, handwritten_list, screenshot or unknown", "required": True, "selector": {"text": {}}},
    "store": {"description": "Store name if printed", "selector": {"text": {}}},
    "date": {"description": "Purchase date YYYY-MM-DD if printed", "selector": {"text": {}}},
    "total": {"description": "Receipt total if printed", "selector": {"number": {"min": 0, "max": 1000000, "mode": "box", "step": "any"}}},
    "items": {
        "description": "Product lines",
        "required": True,
        "selector": {
            "object": {
                "multiple": True,
                "fields": {
                    "name": {"label": "Product name", "required": True, "selector": {"text": {}}},
                    "quantity": {"label": "Quantity", "selector": {"number": {"min": 0, "max": 1000, "mode": "box", "step": "any"}}},
                    "unit": {"label": "Unit as written (kg, bottle, pack ...)", "selector": {"text": {}}},
                    "price": {"label": "Price paid for the line", "selector": {"number": {"min": 0, "max": 100000, "mode": "box", "step": "any"}}},
                    "confidence": {"label": "Confidence 0-1", "selector": {"number": {"min": 0, "max": 1, "mode": "box", "step": "any"}}},
                },
            }
        },
    },
}
IMAGE_TYPES = ("receipt", "printed_list", "handwritten_list", "screenshot", "unknown")


def clean_lines(raw: Any) -> list[dict[str, Any]]:
    """Validate the AI's lines (untrusted): name, optional quantity/price, confidence clamped to 0..1."""
    out: list[dict[str, Any]] = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        name = " ".join(str(item.get("name", "")).split())[:100]
        if not name:
            continue

        def num(key: str, hi: float) -> float | None:
            v = item.get(key)
            return round(float(v), 2) if isinstance(v, (int, float)) and not isinstance(v, bool) and 0 < v <= hi else None

        conf = item.get("confidence")
        conf = min(1.0, max(0.0, float(conf))) if isinstance(conf, (int, float)) and not isinstance(conf, bool) else 0.5  # unknown = medium, never "high"
        out.append({"name": name, "quantity": num("quantity", 1000), "unit": " ".join(str(item.get("unit") or "").split())[:20], "price": num("price", 100000), "confidence": round(conf, 2)})
        if len(out) >= MAX_ITEMS:
            break
    return out


def normalize(name: str) -> str:
    """Key of a product: lower-case, single spaces (same rule as the panel)."""
    return " ".join(str(name).casefold().split())[:100]


def clean_items(raw: Any) -> list[dict[str, Any]]:
    """Keep only well-formed {name, price>0} lines (the AI output is untrusted)."""
    out: list[dict[str, Any]] = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        name = " ".join(str(item.get("name", "")).split())[:100]
        price = item.get("price")
        if isinstance(price, bool) or not isinstance(price, (int, float)) or not 0 < price < 100000 or not name:
            continue
        out.append({"name": name, "price": round(float(price), 2)})
        if len(out) >= MAX_ITEMS:
            break
    return out


def set_price(prices: dict[str, dict[str, Any]], name: str, price: float | None, at: str, store: str = "") -> None:
    key = normalize(name)
    if not key:
        return
    if price is None:
        prices.pop(key, None)
        return
    history = [h for h in prices.get(key, {}).get("history", []) if h.get("at", "")[:10] != at[:10]]  # one point per day
    history.append({"at": at, "price": round(float(price), 2), "store": store[:60]})
    prices[key] = {"name": " ".join(str(name).split())[:100], "price": round(float(price), 2), "at": at, "store": store[:60], "history": history[-MAX_HISTORY:]}
    if len(prices) > MAX_PRICES:  # drop the oldest
        for old in sorted(prices, key=lambda k: prices[k]["at"])[: len(prices) - MAX_PRICES]:
            del prices[old]


def ai_entities(hass: HomeAssistant) -> list[dict[str, str]]:
    return [
        {"entity_id": s.entity_id, "name": s.attributes.get("friendly_name") or s.entity_id}
        for s in hass.states.async_all("ai_task")
        if int(s.attributes.get("supported_features", 0) or 0) & GENERATE_DATA_FEATURE
    ]


async def scan(hass: HomeAssistant, media_content_id: str, entity_id: str | None, smart: bool = False) -> dict[str, Any]:
    """Ask the configured AI Task entity to read the receipt photo.  Raises ValueError with a readable message."""
    if not media_content_id.startswith("media-source://media_source/"):
        raise ValueError("the image must be uploaded to Home Assistant's media folder first")
    if not hass.services.has_service("ai_task", "generate_data"):
        raise ValueError("Home Assistant's AI Task is not set up (add an AI integration such as Google, OpenAI or Anthropic)")
    data: dict[str, Any] = {
        "task_name": "INFINITIX image import" if smart else "INFINITIX receipt",
        "instructions": SMART_INSTRUCTIONS if smart else INSTRUCTIONS,
        "structure": SMART_STRUCTURE if smart else STRUCTURE,
        "attachments": [{"media_content_id": media_content_id, "media_content_type": mimetypes.guess_type(media_content_id)[0] or "image/jpeg"}],  # HA requires the type
    }
    if not entity_id:  # HA requires an entity unless a preferred one is set: use the only one we can find
        found = ai_entities(hass)
        entity_id = found[0]["entity_id"] if len(found) == 1 else None
    if entity_id:
        data["entity_id"] = entity_id
    try:
        resp = await hass.services.async_call("ai_task", "generate_data", data, blocking=True, return_response=True)
    except Exception as err:  # noqa: BLE001
        raise ValueError(f"the AI task failed: {err}"[:300]) from err
    payload = (resp or {}).get("data")
    if not isinstance(payload, dict):
        raise ValueError("the AI task did not return structured data")
    if smart:
        kind = str(payload.get("image_type") or "unknown").strip().lower()
        total = payload.get("total")
        return {
            "image_type": kind if kind in IMAGE_TYPES else "unknown",
            "store": str(payload.get("store") or "")[:60],
            "date": str(payload.get("date") or "")[:10],
            "total": round(float(total), 2) if isinstance(total, (int, float)) and not isinstance(total, bool) and 0 < total <= 1_000_000 else None,
            "items": clean_lines(payload.get("items")),
        }
    return {"store": str(payload.get("store") or "")[:60], "items": clean_items(payload.get("items"))}


def add_purchase(purchases: list[dict[str, Any]], items: list[dict[str, Any]], store: str, at: str, who: str = "") -> dict[str, Any]:
    """Remember one scanned receipt (what was bought, where, when, total) so it can be looked at later."""
    entry = {
        "id": uuid.uuid4().hex[:12], "at": at, "store": store[:60], "who": who[:60],
        "items": [{"name": i["name"], "price": i["price"]} for i in items],
        "total": round(sum(i["price"] for i in items), 2),
    }
    purchases.append(entry)
    del purchases[: max(0, len(purchases) - MAX_PURCHASES)]
    return entry
