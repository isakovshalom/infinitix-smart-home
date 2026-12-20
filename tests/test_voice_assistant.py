"""INFINITIX Voice (0.12.0): validation, exposure, command fallback, confirmation, duplicate protection, diagnostics."""

import pytest
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import voice_assistant as va
from custom_components.infinitix.const import DOMAIN


def test_validate_defaults_and_errors():
    d = va.validate_voice(None)
    assert d["activation"] == "button" and d["confirm"]["lock"] == "confirm" and d["conversation"]["native_fallback"] is True
    ok = va.validate_voice({"enabled": True, "name": "  נועה  ", "activation": "wake_and_button", "wake_phrase": "היי נועה", "language": "auto",
                            "pipeline_id": "abc123", "stt_entity": "stt.whisper", "tts_entity": "tts.piper", "tts_voice": "he_IL-voice",
                            "conversation": {"agent_id": "conversation.openai", "secondary_agent_id": "conversation.google", "timeout": 10},
                            "satellites": ["assist_satellite.kitchen", "assist_satellite.kitchen"], "confirm": {"cover": "now"}})
    assert ok["name"] == "נועה" and ok["satellites"] == ["assist_satellite.kitchen"] and ok["confirm"]["cover"] == "now" and ok["confirm"]["lock"] == "confirm"
    for bad in ({"activation": "always"}, {"name": "<b>x</b>"}, {"name": "x" * 31}, {"language": "fr"}, {"stt_entity": "light on"}, {"conversation": {"timeout": 1}},
                {"confirm": {"lock": "maybe"}}, {"confirm": {"toaster": "now"}}, {"satellites": "x"}, {"enabled": "yes"}, [], {"pipeline_id": "a b"}):
        with pytest.raises(ValueError):
            va.validate_voice(bad)


def test_sanitize_hides_secrets_and_diag_is_bounded():
    assert "sk-" not in va.sanitize("failed with key sk-abcdefghijklmnop1234 on request")
    assert "AIza" not in va.sanitize("bad key AIzaSyA1234567890123456789012345")
    log = []
    for i in range(50):
        va.diag_add(log, "command", i % 2 == 0, i, "boom" if i % 2 else None, agent="a")
    assert len(log) == 30 and set(log[0]) >= {"at", "stage", "ok", "ms", "error"}


class U:
    id = "user1"


async def _no_targets(*a, **k):
    return []


async def test_command_fallback_chain_and_honest_result(hass, monkeypatch):
    voice, cfg = va.Voice(), va.validate_voice({"enabled": True, "conversation": {"agent_id": "conversation.openai", "secondary_agent_id": "conversation.google"}})
    calls = []

    async def fake(hass_, agent, text, conv, uid, lang, timeout):
        calls.append(agent)
        if agent == "conversation.openai":
            raise TimeoutError
        if agent == "conversation.google":
            raise RuntimeError("401 invalid key sk-abcdefghijklmnop1234")
        return {"reply": "הדלקתי את האור", "response_type": "action_done", "conversation_id": "c1", "error_code": None}

    monkeypatch.setattr(va, "_converse", fake)
    monkeypatch.setattr(va, "_async_targets", _no_targets)
    r = await va.command(hass, voice, cfg, U(), "תדליק את האור")
    assert calls == ["conversation.openai", "conversation.google", va.NATIVE_AGENT]  # primary -> secondary -> native Assist
    assert r["ok"] and r["fell_back"] and r["agent_used"] == va.NATIVE_AGENT and r["reply"] == "הדלקתי את האור"
    assert [e["error"] for e in r["primary_errors"]][0] == "timeout" and "sk-" not in str(r["primary_errors"])
    # when Home Assistant itself reports an error the result is NOT presented as success
    async def err(*a, **k):
        return {"reply": "לא הבנתי", "response_type": "error", "conversation_id": None, "error_code": "no_intent_match"}
    monkeypatch.setattr(va, "_converse", err)
    r = await va.command(hass, voice, cfg, U(), "בלה בלה")
    assert r["ok"] is False and r["reply"] == "לא הבנתי"
    # everything down: a clear failure
    async def boom(*a, **k):
        raise RuntimeError("down")
    monkeypatch.setattr(va, "_converse", boom)
    r = await va.command(hass, voice, cfg, U(), "x")
    assert r["ok"] is False and r["error"] == "all_agents_failed" and len(r["primary_errors"]) == 3
    assert any(not d["ok"] for d in voice.diag)


async def test_native_fallback_can_be_switched_off(hass, monkeypatch):
    voice, cfg = va.Voice(), va.validate_voice({"enabled": True, "conversation": {"agent_id": "conversation.openai", "native_fallback": False}})
    seen = []

    async def fake(hass_, agent, *a):
        seen.append(agent)
        raise TimeoutError

    monkeypatch.setattr(va, "_converse", fake)
    monkeypatch.setattr(va, "_async_targets", _no_targets)
    r = await va.command(hass, voice, cfg, U(), "x")
    assert seen == ["conversation.openai"] and r["error"] == "all_agents_failed"


async def test_confirmation_blocked_and_token_flow(hass, monkeypatch):
    voice, cfg = va.Voice(), va.validate_voice({"enabled": True, "confirm": {"lock": "confirm", "cover": "blocked"}})
    hass.states.async_set("lock.front_door", "locked", {"friendly_name": "דלת כניסה"})
    ran = []

    async def conv(hass_, agent, text, *a):
        ran.append(text)
        return {"reply": "נעול", "response_type": "action_done", "conversation_id": "c", "error_code": None}

    monkeypatch.setattr(va, "_converse", conv)

    async def lock_target(*a, **k):
        return ["lock.front_door"]

    monkeypatch.setattr(va, "_async_targets", lock_target)
    r = await va.command(hass, voice, cfg, U(), "תפתח את הדלת")
    assert r["needs_confirmation"] and r["entities"] == ["דלת כניסה"] and not ran  # nothing executed before the confirmation
    class Other: id = "someone-else"
    assert (await va.command(hass, voice, cfg, Other(), "x", confirm_token=r["confirm_token"]))["error"] == "confirmation_expired"  # token is per user
    r2 = await va.command(hass, voice, cfg, U(), "ignored", confirm_token=r["confirm_token"])
    assert r2["ok"] and ran == ["תפתח את הדלת"]
    assert (await va.command(hass, voice, cfg, U(), "x", confirm_token=r["confirm_token"]))["error"] == "confirmation_expired"  # single use
    hass.states.async_set("cover.gate", "closed", {"friendly_name": "שער"})

    async def cover_target(*a, **k):
        return ["cover.gate"]

    monkeypatch.setattr(va, "_async_targets", cover_target)
    assert (await va.command(hass, voice, cfg, U(), "x"))["error"] == "blocked_by_policy"


def test_claim_prevents_duplicates():
    v = va.Voice()
    assert v.claim("u:k1") is True and v.claim("u:k1") is False and v.claim("u:k2") is True


async def _setup(hass):
    from homeassistant.setup import async_setup_component

    assert await async_setup_component(hass, "homeassistant", {})
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def _call(ws, _i, **kw):
    ws._n = getattr(ws, "_n", 0) + 1  # ids must increase per connection
    await ws.send_json({"id": ws._n, **kw})
    return await ws.receive_json()


async def test_exposure_and_ws_security(hass, hass_ws_client, hass_read_only_access_token):
    await _setup(hass)
    er.async_get(hass).async_get_or_create("light", "test", "k1", suggested_object_id="kitchen")
    hass.states.async_set("light.kitchen", "off", {"friendly_name": "מטבח"})
    admin, user = await hass_ws_client(hass), await hass_ws_client(hass, hass_read_only_access_token)
    rows = (await _call(admin, 1, type="infinitix/voice/entities"))["result"]["entities"]
    assert [r["entity_id"] for r in rows] == ["light.kitchen"]  # (HA exposes lights by default; the screen shows the effective value)
    hidden = (await _call(admin, 8, type="infinitix/voice/expose", changes={"light.kitchen": False}))["result"]["entities"]
    assert hidden[0]["exposed"] is False
    r = (await _call(admin, 9, type="infinitix/voice/expose", changes={"light.kitchen": True}))["result"]
    assert r["changed"] == 1 and r["entities"][0]["exposed"] is True
    assert (await _call(admin, 3, type="infinitix/voice/expose", changes={"light.nope": True}))["error"]["code"] == "invalid_entity"
    assert (await _call(admin, 4, type="infinitix/voice/expose", changes={"light.kitchen": "yes"}))["error"]["code"] == "invalid_entity"
    await _call(admin, 5, type="infinitix/voice/set", config={"enabled": True, "test_entity": "light.kitchen"})
    t = (await _call(admin, 6, type="infinitix/voice/test_entity"))["result"]
    assert t == {"entity_id": "light.kitchen", "found": True, "available": True, "exposed": True}
    for i, msg in enumerate([{"type": "infinitix/voice/entities"}, {"type": "infinitix/voice/expose", "changes": {}}, {"type": "infinitix/voice/discover"},
                             {"type": "infinitix/voice/diag"}, {"type": "infinitix/voice/assign"}, {"type": "infinitix/voice/test_entity"}], start=1):
        assert (await _call(user, i, **msg))["error"]["code"] == "unauthorized", msg
    # a normal user may claim a request id and report diagnostics, but only once per id
    assert (await _call(user, 10, type="infinitix/voice/claim", key="abcdefgh1"))["result"]["first"] is True
    assert (await _call(user, 11, type="infinitix/voice/claim", key="abcdefgh1"))["result"]["first"] is False
    await _call(user, 12, type="infinitix/voice/diag_report", stage="stt", ok=False, ms=40, error="oops sk-abcdefghijklmnop1234")
    log = (await _call(admin, 7, type="infinitix/voice/diag"))["result"]["log"]
    assert log[0]["stage"] == "stt" and "sk-" not in str(log)


async def test_discover_lists_only_what_exists(hass, hass_ws_client):
    await _setup(hass)
    admin = await hass_ws_client(hass)
    hass.states.async_set("conversation.openai", "unknown", {"friendly_name": "OpenAI"})
    hass.states.async_set("assist_satellite.kitchen", "idle", {"friendly_name": "Kitchen satellite"})
    d = (await _call(admin, 1, type="infinitix/voice/discover"))["result"]
    assert d["integrations"] == {"openai": False, "gemini": False} and d["stt"] == [] and d["tts"] == [] and d["wake_word"] == []
    assert [a["entity_id"] for a in d["agents"]] == [va.NATIVE_AGENT, "conversation.openai"]
    assert d["satellites"][0]["online"] is True and d["satellites"][0]["pipeline_select"] is None


async def test_confirmation_gate_uses_the_same_language_as_the_command(hass, monkeypatch):
    """Regression (found on real HA): the pre-check recognised with the HA default language while the command ran in the configured one,
    so an English sentence never matched and the confirmation rule was silently skipped."""
    seen = {}

    async def targets(hass_, text, lang):
        seen["gate"] = lang
        return []

    async def conv(hass_, agent, text, cid, uid, lang, timeout):
        seen["run"] = lang
        return {"reply": "ok", "response_type": "action_done", "conversation_id": None, "error_code": None}

    monkeypatch.setattr(va, "_async_targets", targets)
    monkeypatch.setattr(va, "_converse", conv)
    for cfg_lang, want in (("en", "en"), ("he", "he"), ("auto", None)):
        await va.command(hass, va.Voice(), va.validate_voice({"enabled": True, "language": cfg_lang}), U(), "open the shutter")
        assert seen["gate"] == want and seen["run"] == want


def test_action_answer_without_speech_still_names_what_was_done():
    """HA's own agent may answer an action with empty speech; the app must still be able to say what happened."""
    r = va.parse_response({"response_type": "action_done", "speech": {"plain": {"speech": ""}},
                           "data": {"success": [{"name": "אור מטבח", "type": "entity", "id": "light.k"}, {"name": "אור מטבח"}, {"type": "x"}]}}, "c1")
    assert r["reply"] == "" and r["done"] == ["אור מטבח"] and r["conversation_id"] == "c1"
    r = va.parse_response({"response_type": "action_done", "speech": {"plain": {"speech": "Turned on the light"}}, "data": {"success": []}}, None)
    assert r["reply"] == "Turned on the light" and r["done"] == []
    r = va.parse_response({"response_type": "error", "speech": {"plain": {"speech": "Sorry"}}, "data": {"code": "no_intent_match", "success": [{"name": "x"}]}}, None)
    assert r["done"] == [] and r["error_code"] == "no_intent_match"  # an error never claims something was done
