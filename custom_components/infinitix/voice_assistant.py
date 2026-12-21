"""INFINITIX Voice (0.12.0): settings, discovery of Home Assistant voice parts, command handling with provider fallback.

Nothing here talks to an AI provider directly: OpenAI / Gemini / Assist all run as Home Assistant *conversation agents*, so
API keys stay inside Home Assistant.  Home control is done by the agent through Home Assistant's own intents / LLM tools and
only for entities exposed to the `conversation` assistant (HA's exposed-entities mechanism) – INFINITIX never string-matches
sentences to control devices.  Diagnostics hold no audio, tokens or entity attributes."""

from __future__ import annotations

import asyncio
import logging
import re
import secrets
import time
from typing import Any

from homeassistant.core import Context, HomeAssistant
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er

_LOGGER = logging.getLogger(__name__)
ACTIVATION = ("button", "wake_and_button", "wake_only")
LANGUAGES = ("he", "en", "auto")
POLICY = ("now", "confirm", "blocked")
CONFIRM_DOMAINS = ("light", "switch", "climate", "media_player", "lock", "alarm_control_panel", "cover", "scene", "todo")
DEFAULT_POLICY = {"light": "now", "switch": "now", "climate": "now", "media_player": "now", "lock": "confirm", "alarm_control_panel": "confirm", "cover": "confirm", "scene": "now", "todo": "now"}
NATIVE_AGENT = "conversation.home_assistant"
_ENTITY = re.compile(r"^[a-z_]+\.[a-z0-9_]{1,100}$")
_ID = re.compile(r"^[A-Za-z0-9_.\-]{1,100}$")
PROVIDERS = {"openai_conversation": "openai", "google_generative_ai_conversation": "gemini", "homeassistant": "assist"}
SETUP_DOMAIN = {"openai": "openai_conversation", "gemini": "google_generative_ai_conversation"}
_SECRET = re.compile(r"(sk-[A-Za-z0-9_\-]{8,}|AIza[0-9A-Za-z_\-]{20,}|eyJ[0-9A-Za-z_\-\.]{20,}|[A-Za-z0-9+/=_\-]{40,})")


def default_voice() -> dict[str, Any]:
    return {
        "enabled": False, "name": "INFINITIX", "activation": "button", "wake_phrase": "",
        "wake_model": {"entity_id": None, "wake_word_id": None}, "language": "he",
        "conversation": {"agent_id": None, "secondary_agent_id": None, "native_fallback": True, "timeout": 20},
        "pipeline_id": None, "stt_entity": None, "tts_entity": None, "tts_voice": None, "tts_enabled": True, "continuous": True, "voice_shopping": True, "voice_secretary": True, "speaker_boost": True,
        "satellites": [], "test_entity": None, "confirm": dict(DEFAULT_POLICY),
    }


def _text(v: Any, n: int) -> str:
    if not isinstance(v, str):
        raise ValueError("expected text")
    v = " ".join(v.split())
    if len(v) > n or re.search(r"[<>\x00-\x1f]", v):
        raise ValueError("text too long or has forbidden characters")
    return v


def _opt(v: Any, pattern: re.Pattern) -> str | None:
    if v in (None, ""):
        return None
    if not isinstance(v, str) or not pattern.match(v):
        raise ValueError("invalid identifier")
    return v


def validate_voice(raw: Any) -> dict[str, Any]:
    """Validate the stored/sent voice-assistant config; accepts the older {enabled, agent_id} shape."""
    out = default_voice()
    if raw is None:
        return out
    if not isinstance(raw, dict):
        raise ValueError("voice settings must be an object")
    if not isinstance(raw.get("enabled", False), bool):
        raise ValueError("enabled must be true/false")
    out["enabled"] = bool(raw.get("enabled", False))
    if "name" in raw:
        name = _text(raw["name"], 30)
        out["name"] = name or "INFINITIX"
    act = raw.get("activation", "button")
    if act not in ACTIVATION:
        raise ValueError("invalid activation mode")
    out["activation"] = act
    out["wake_phrase"] = _text(raw.get("wake_phrase", ""), 40)
    wm = raw.get("wake_model") or {}
    if not isinstance(wm, dict):
        raise ValueError("wake_model must be an object")
    out["wake_model"] = {"entity_id": _opt(wm.get("entity_id"), _ENTITY), "wake_word_id": _opt(wm.get("wake_word_id"), _ID)}
    lang = raw.get("language", "he")
    if lang not in LANGUAGES:
        raise ValueError("invalid language")
    out["language"] = lang
    conv = raw.get("conversation") or {}
    if not isinstance(conv, dict):
        raise ValueError("conversation must be an object")
    old_agent = raw.get("agent_id")  # 0.11 shape
    timeout = conv.get("timeout", 20)
    if isinstance(timeout, bool) or not isinstance(timeout, (int, float)) or not 3 <= timeout <= 120:
        raise ValueError("timeout must be 3-120 seconds")
    out["conversation"] = {
        "agent_id": _opt(conv.get("agent_id", old_agent), _ID), "secondary_agent_id": _opt(conv.get("secondary_agent_id"), _ID),
        "native_fallback": bool(conv.get("native_fallback", True)), "timeout": int(timeout),
    }
    out["pipeline_id"] = _opt(raw.get("pipeline_id"), _ID)
    out["stt_entity"] = _opt(raw.get("stt_entity"), _ENTITY)
    out["tts_entity"] = _opt(raw.get("tts_entity"), _ENTITY)
    out["tts_voice"] = _opt(raw.get("tts_voice"), re.compile(r"^[\w .\-:()]{1,80}$"))
    out["tts_enabled"] = bool(raw.get("tts_enabled", True))
    out["voice_shopping"] = bool(raw.get("voice_shopping", True))  # "add X to the shopping list" by voice
    out["voice_secretary"] = bool(raw.get("voice_secretary", True))  # reminders / tasks / appointments by voice
    out["speaker_boost"] = bool(raw.get("speaker_boost", True))  # phone loudspeaker fix: no echo cancellation + short pause before the answer
    out["continuous"] = bool(raw.get("continuous", True))  # conversation mode: listen again after a spoken answer
    sats = raw.get("satellites", [])
    if not isinstance(sats, list) or len(sats) > 20 or any(not isinstance(s, str) or not _ENTITY.match(s) for s in sats):
        raise ValueError("satellites must be a list of entity ids")
    out["satellites"] = list(dict.fromkeys(sats))
    out["test_entity"] = _opt(raw.get("test_entity"), _ENTITY)
    pol = raw.get("confirm") or {}
    if not isinstance(pol, dict) or any(k not in CONFIRM_DOMAINS or v not in POLICY for k, v in pol.items()):
        raise ValueError("confirm must map known domains to now/confirm/blocked")
    out["confirm"] = {**DEFAULT_POLICY, **pol}
    return out


def public(cfg: dict[str, Any]) -> dict[str, Any]:
    """What every signed-in user may know (no entity lists, no provider internals)."""
    # settings added in later versions are missing from a config saved by an older one: they default to on (never a KeyError)
    return {k: cfg[k] for k in ("enabled", "name", "activation", "language", "tts_enabled")} | {k: bool(cfg.get(k, True)) for k in ("continuous", "voice_shopping", "voice_secretary", "speaker_boost")} | {
        "pipeline_id": cfg.get("pipeline_id"), "has_wake": bool(cfg["wake_model"]["entity_id"]), "tts_voice": cfg.get("tts_voice")}


# ------------------------------------------------------------------ discovery
def provider_of(hass: HomeAssistant, entity_id: str) -> str:
    if entity_id == NATIVE_AGENT:
        return "assist"
    entry = er.async_get(hass).async_get(entity_id)
    return PROVIDERS.get(entry.platform, "other") if entry else "other"


def _named(hass: HomeAssistant, domain: str) -> list[dict[str, Any]]:
    reg = er.async_get(hass)
    out = []
    for s in hass.states.async_all(domain):
        e = reg.async_get(s.entity_id)
        out.append({"entity_id": s.entity_id, "name": s.attributes.get("friendly_name") or s.entity_id, "platform": e.platform if e else None,
                    "available": s.state != "unavailable"})
    return sorted(out, key=lambda x: x["name"].casefold())


async def discover(hass: HomeAssistant) -> dict[str, Any]:
    pipelines: list[dict[str, Any]] = []
    if "assist_pipeline" in hass.config.components:
        from homeassistant.components.assist_pipeline.pipeline import async_get_pipelines

        pipelines = [{"id": p.id, "name": p.name, "language": p.language, "conversation_engine": p.conversation_engine, "stt_engine": p.stt_engine,
                      "tts_engine": p.tts_engine, "tts_voice": p.tts_voice, "wake_word_entity": p.wake_word_entity, "wake_word_id": p.wake_word_id}
                     for p in async_get_pipelines(hass)]
    agents = [{"entity_id": NATIVE_AGENT, "name": "INFINITIX", "provider": "assist", "available": True}]
    for a in _named(hass, "conversation"):
        if a["entity_id"] != NATIVE_AGENT:
            agents.append({**a, "provider": provider_of(hass, a["entity_id"])})
    stt = []
    for s in hass.states.async_all("stt"):
        ent = hass.data.get("stt")
        stt.append({"entity_id": s.entity_id, "name": s.attributes.get("friendly_name") or s.entity_id, "available": s.state != "unavailable",
                    "languages": list(getattr(ent.get_entity(s.entity_id), "supported_languages", []) or []) if ent and hasattr(ent, "get_entity") else []})
    tts = []
    for t in _named(hass, "tts"):
        ent = hass.data.get("tts")
        obj = ent.get_entity(t["entity_id"]) if ent and hasattr(ent, "get_entity") else None
        voices = []
        try:
            if obj is not None:
                voices = [{"id": v.voice_id, "name": v.name} for v in (obj.async_get_supported_voices(hass.config.language) or [])]
        except Exception:  # noqa: BLE001 - engines without a voice list
            voices = []
        tts.append({**t, "languages": list(getattr(obj, "supported_languages", []) or []), "voices": voices})
    wake = []
    for w in _named(hass, "wake_word"):
        ents = hass.data.get("wake_word")
        obj = ents.get_entity(w["entity_id"]) if ents and hasattr(ents, "get_entity") else None
        words = []
        try:
            if obj is not None:
                words = [{"id": x.wake_word, "name": x.name} for x in await obj.get_supported_wake_words()]
        except Exception:  # noqa: BLE001
            words = []
        wake.append({**w, "wake_words": words})
    areas, devs, reg = ar.async_get(hass), dr.async_get(hass), er.async_get(hass)
    sats = []
    for s in _named(hass, "assist_satellite"):
        e = reg.async_get(s["entity_id"])
        dev = devs.async_get(e.device_id) if e and e.device_id else None
        area = areas.async_get_area(e.area_id or (dev.area_id if dev else None)) if e and (e.area_id or (dev and dev.area_id)) else None
        sel = _pipeline_select(hass, e)
        sats.append({**s, "area": area.name if area else None, "online": s["available"], "pipeline_select": sel,
                     "pipeline": hass.states.get(sel).state if sel and hass.states.get(sel) else None})
    integrations = {p: bool(hass.config_entries.async_entries(d)) for p, d in SETUP_DOMAIN.items()}
    return {"pipelines": pipelines, "agents": agents, "stt": stt, "tts": tts, "wake_word": wake, "satellites": sats,
            "integrations": integrations, "setup_domain": SETUP_DOMAIN, "assist_pipeline": "assist_pipeline" in hass.config.components}


def _pipeline_select(hass: HomeAssistant, entry: er.RegistryEntry | None) -> str | None:
    """The satellite's 'Assistant' select entity (same device) – what HA offers for choosing its pipeline."""
    if entry is None or not entry.device_id:
        return None
    for e in er.async_entries_for_device(er.async_get(hass), entry.device_id):
        if e.domain == "select" and (e.translation_key == "pipeline" or e.entity_id.endswith("_assistant") or e.unique_id.endswith("-pipeline")):
            return e.entity_id
    return None


async def assign_satellites(hass: HomeAssistant, cfg: dict[str, Any], pipeline_name: str | None) -> list[dict[str, Any]]:
    """Point the selected satellites at the chosen pipeline through their own select entity."""
    results = []
    reg = er.async_get(hass)
    for sat in cfg["satellites"]:
        sel = _pipeline_select(hass, reg.async_get(sat))
        if not sel or not pipeline_name:
            results.append({"entity_id": sat, "ok": False, "reason": "no pipeline selector on this satellite" if not sel else "no pipeline chosen"})
            continue
        try:
            await hass.services.async_call("select", "select_option", {"entity_id": sel, "option": pipeline_name}, blocking=True)
            results.append({"entity_id": sat, "ok": True})
        except Exception as err:  # noqa: BLE001
            results.append({"entity_id": sat, "ok": False, "reason": sanitize(err)})
    return results


# ------------------------------------------------------------------ exposure (HA's own mechanism)
def entity_rows(hass: HomeAssistant) -> list[dict[str, Any]]:
    from homeassistant.components.homeassistant.exposed_entities import async_should_expose

    reg, areas, devs = er.async_get(hass), ar.async_get(hass), dr.async_get(hass)
    domains = {"light", "switch", "climate", "media_player", "lock", "alarm_control_panel", "cover", "scene", "todo", "fan", "vacuum", "script", "input_boolean", "sensor", "binary_sensor", "camera"}
    rows = []
    for s in hass.states.async_all():
        d = s.entity_id.split(".")[0]
        if d not in domains:
            continue
        e = reg.async_get(s.entity_id)
        dev = devs.async_get(e.device_id) if e and e.device_id else None
        area_id = (e.area_id if e else None) or (dev.area_id if dev else None)
        area = areas.async_get_area(area_id) if area_id else None
        rows.append({"entity_id": s.entity_id, "name": s.attributes.get("friendly_name") or s.entity_id, "domain": d, "area_id": area_id,
                     "area": area.name if area else None, "available": s.state != "unavailable", "exposed": async_should_expose(hass, "conversation", s.entity_id),
                     "policy": None})
    return sorted(rows, key=lambda r: ((r["area"] or "~").casefold(), r["name"].casefold()))


def expose(hass: HomeAssistant, changes: dict[str, bool]) -> int:
    from homeassistant.components.homeassistant.exposed_entities import async_expose_entity

    n = 0
    for eid, on in changes.items():
        if not (isinstance(eid, str) and _ENTITY.match(eid) and isinstance(on, bool)) or hass.states.get(eid) is None:
            raise ValueError(f"cannot change {eid!r}")
        async_expose_entity(hass, "conversation", eid, on)
        n += 1
    return n


# ------------------------------------------------------------------ diagnostics
def sanitize(err: Any) -> str:
    return _SECRET.sub("***", " ".join(str(err).split()))[:200]


def diag_add(store: list[dict[str, Any]], stage: str, ok: bool, ms: int | None, error: Any = None, **extra: Any) -> None:
    store.append({"at": time.time(), "stage": str(stage)[:30], "ok": bool(ok), "ms": ms, "error": sanitize(error) if error else None,
                  **{k: str(v)[:60] for k, v in extra.items()}})
    del store[:-30]


# ------------------------------------------------------------------ command with fallback and confirmation
async def _async_targets(hass: HomeAssistant, text: str, language: str | None) -> list[str]:
    try:
        from homeassistant.components.conversation import ConversationInput
        from homeassistant.components.conversation.agent_manager import async_get_agent

        agent = async_get_agent(hass, NATIVE_AGENT)
        if agent is None or not hasattr(agent, "async_recognize_intent"):
            _LOGGER.debug("native recognition unavailable: no confirmation gate for this command")
            return []
        res = await agent.async_recognize_intent(ConversationInput(text=text, context=Context(), conversation_id=None, device_id=None, satellite_id=None,
                                                                    language=language or hass.config.language, agent_id=NATIVE_AGENT))
        if res is None:
            _LOGGER.debug("native recognition: no match for the sentence, no confirmation gate applied")
            return []
        values = {str(v).casefold() for e in (res.entities_list or list(res.entities.values())) for v in (e.value, e.text) if v is not None and e.name in ("name", "area", "floor")}
        names = {str(e.value).casefold() for e in (res.entities_list or []) if e.name == "name"} | {str(e.text).casefold() for e in (res.entities_list or []) if e.name == "name"}
        areas = {str(v).casefold() for e in (res.entities_list or []) if e.name == "area" for v in (e.value, e.text)}
        domains = {str(e.value) for e in (res.entities_list or []) if e.name == "domain"}
        _LOGGER.debug("native recognition: intent=%s names=%s areas=%s domains=%s", res.intent.name, names, areas, domains)
        found = []
        for row in entity_rows(hass):
            if not row["exposed"]:
                continue
            if names and (row["name"].casefold() in names or row["entity_id"].casefold() in names):
                found.append(row["entity_id"])
            elif not names and areas and (row["area"] or "").casefold() in areas and (not domains or row["domain"] in domains):
                found.append(row["entity_id"])
        del values
        return found
    except Exception as err:  # noqa: BLE001 - recognition API differs between HA versions; no gate rather than a crash
        _LOGGER.warning("INFINITIX Voice: could not pre-check the command for confirmation rules (%s)", sanitize(err))
        return []


class Voice:
    """Holds pending confirmations, request claims (duplicate protection) and the diagnostics ring buffer."""

    def __init__(self) -> None:
        self.pending: dict[str, dict[str, Any]] = {}
        self.claims: dict[str, float] = {}
        self.diag: list[dict[str, Any]] = []

    def claim(self, key: str) -> bool:
        now = time.time()
        for k in [k for k, t in self.claims.items() if now - t > 600]:
            del self.claims[k]
        if key in self.claims:
            return False
        self.claims[key] = now
        return True


async def _converse(hass: HomeAssistant, agent: str, text: str, conv_id: str | None, user_id: str | None, language: str | None, timeout: int) -> dict[str, Any]:
    from homeassistant.components.conversation.agent_manager import async_converse

    async with asyncio.timeout(timeout):
        res = await async_converse(hass, text, conv_id, Context(user_id=user_id), language=language, agent_id=agent)
    return parse_response(res.response.as_dict(), res.conversation_id)


def parse_response(resp: dict[str, Any], conversation_id: str | None) -> dict[str, Any]:
    """What the screen needs from a conversation answer.  Home Assistant's own agent often answers an action with no spoken text
    (it depends on the language), so the names of what it actually changed are returned too: the app then says what was done."""
    speech = ((resp.get("speech") or {}).get("plain") or {}).get("speech") or ""
    data = resp.get("data") or {}
    done = []
    if resp.get("response_type") == "action_done":
        for x in (data.get("success") or []):
            n = x.get("name") if isinstance(x, dict) else None
            if isinstance(n, str) and n.strip() and n.strip() not in done:
                done.append(n.strip()[:60])
    return {"reply": speech, "response_type": resp.get("response_type"), "conversation_id": conversation_id, "done": done[:10],
            "error_code": data.get("code") if resp.get("response_type") == "error" else None}


async def command(hass: HomeAssistant, voice: Voice, cfg: dict[str, Any], user, text: str, conversation_id: str | None = None,
                  language: str | None = None, confirm_token: str | None = None) -> dict[str, Any]:
    t0 = time.monotonic()
    text = " ".join(str(text).split())[:400]
    if not text:
        return {"ok": False, "error": "empty", "reply": ""}
    if confirm_token:
        pend = voice.pending.get(confirm_token)
        if not pend or pend["user"] != user.id or time.time() - pend["at"] > 60:
            return {"ok": False, "error": "confirmation_expired", "reply": ""}
        voice.pending.pop(confirm_token, None)  # single use, and only the user who was asked can burn it
        text = pend["text"]
    else:
        policy = cfg["confirm"]
        eff_lang = None if cfg["language"] == "auto" else (language or cfg["language"])
        targets = await _async_targets(hass, text, eff_lang)
        for eid in targets:
            pol = policy.get(eid.split(".")[0], "now")
            if pol == "blocked":
                return {"ok": False, "error": "blocked_by_policy", "reply": "", "entity_id": eid}
        needs = [e for e in targets if policy.get(e.split(".")[0], "now") == "confirm"]
        if needs:
            token = secrets.token_urlsafe(12)
            voice.pending[token] = {"user": user.id, "text": text, "at": time.time()}
            for k in [k for k, v in voice.pending.items() if time.time() - v["at"] > 120]:
                voice.pending.pop(k, None)
            names = [hass.states.get(e).attributes.get("friendly_name", e) if hass.states.get(e) else e for e in needs]
            return {"ok": True, "needs_confirmation": True, "confirm_token": token, "entities": names, "reply": ""}
    conv = cfg["conversation"]
    chain = [a for a in (conv["agent_id"] or NATIVE_AGENT, conv["secondary_agent_id"]) if a]
    if conv["native_fallback"] and NATIVE_AGENT not in chain:
        chain.append(NATIVE_AGENT)
    errors, used = [], None
    for i, agent in enumerate(dict.fromkeys(chain)):
        try:
            r = await _converse(hass, agent, text, conversation_id, user.id, None if cfg["language"] == "auto" else (language or cfg["language"]), conv["timeout"])
            used = agent
            ms = int((time.monotonic() - t0) * 1000)
            diag_add(voice.diag, "command", r["response_type"] != "error", ms, None, agent=agent, fallback=i > 0)
            return {"ok": r["response_type"] != "error", "reply": r["reply"], "conversation_id": r["conversation_id"], "agent_used": used,
                    "fell_back": i > 0, "primary_errors": errors, "response_type": r["response_type"], "done": r.get("done") or [], "ms": ms}
        except TimeoutError:
            errors.append({"agent": agent, "error": "timeout"})
        except Exception as err:  # noqa: BLE001 - provider down, key invalid, agent removed
            errors.append({"agent": agent, "error": sanitize(err)})
    ms = int((time.monotonic() - t0) * 1000)
    diag_add(voice.diag, "command", False, ms, errors[-1]["error"] if errors else "no agent")
    return {"ok": False, "reply": "", "error": "all_agents_failed", "primary_errors": errors, "ms": ms}
