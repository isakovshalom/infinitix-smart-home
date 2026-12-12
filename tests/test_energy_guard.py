"""0.33.0 energy guard: the decision rules and the settings cleaning (no Home Assistant needed)."""

from custom_components.infinitix import energy_guard as eg

S = eg.valid({"enabled": True, "after_min": 120, "grace_sec": 120})
H = 3600


def run(now, lights, sensors=(), presence=None, snooze=None, pending=None, settings=S):
    return eg.evaluate(now, lights, set(sensors), presence or {}, settings, snooze or {}, pending or {})


def test_settings_are_clamped_and_off_by_default():
    assert eg.valid(None)["enabled"] is False and eg.valid({"push": False})["push"] is False
    v = eg.valid({"enabled": "yes", "after_min": 1, "grace_sec": 99999, "keep_min": "x", "exclude": ["light.a", "switch.b", 5]})
    assert v == {"enabled": False, "after_min": 10, "grace_sec": 600, "keep_min": 60, "push": True, "exclude": ["light.a"]}


def test_no_sensor_only_time_counts():
    L = {"light.k": {"on_since": 0, "room": "kitchen"}}
    assert run(2 * H - 1, L)["warn"] == []
    assert run(2 * H, L)["warn"] == ["light.k"]


def test_sensor_room_needs_no_presence():
    L = {"light.k": {"on_since": 0, "room": "kitchen"}}
    assert run(3 * H, L, ["kitchen"], {"kitchen": 3 * H})["warn"] == []        # motion now
    assert run(3 * H, L, ["kitchen"], {"kitchen": 3 * H - 600})["warn"] == []  # motion 10 minutes ago
    assert run(3 * H, L, ["kitchen"], {"kitchen": 0})["warn"] == ["light.k"]


def test_snooze_exclude_and_off_lights_are_skipped():
    L = {"light.a": {"on_since": 0, "room": ""}, "light.b": {"on_since": None, "room": ""}, "light.c": {"on_since": 0, "room": ""}}
    st = eg.valid({"enabled": True, "exclude": ["light.c"]})
    assert run(3 * H, L, snooze={"light.a": 4 * H}, settings=st)["warn"] == []
    assert run(3 * H, L, settings=st)["warn"] == ["light.a"]


def test_grace_then_off_and_clear_cases():
    L = {"light.a": {"on_since": 0, "room": "r"}}
    assert run(3 * H, L, pending={"light.a": 3 * H + 60})["off"] == []
    assert run(3 * H + 60, L, pending={"light.a": 3 * H + 60})["off"] == ["light.a"]
    assert run(3 * H, {"light.a": {"on_since": None, "room": "r"}}, pending={"light.a": 9 * H})["clear"] == ["light.a"]   # turned off by hand
    assert run(3 * H, L, ["r"], {"r": 3 * H - 10}, pending={"light.a": 9 * H})["clear"] == ["light.a"]                      # somebody came back
    assert run(3 * H, {}, pending={"light.a": 9 * H})["clear"] == ["light.a"]                                              # light gone


def test_push_has_two_actions_and_button_answers_are_routed(monkeypatch):
    import asyncio
    from types import SimpleNamespace
    from unittest.mock import MagicMock

    sent = []

    async def fake_send(hass, services, payload):
        sent.append((services, payload))
        return {s: "ok" for s in services}

    monkeypatch.setattr(eg, "async_send", fake_send)
    monkeypatch.setattr(eg, "recipients", lambda hass, data, cat, **k: ["notify.mobile_app_a"] if cat == "energy" else [])
    hass = MagicMock()
    hass.states.get.return_value = SimpleNamespace(attributes={"friendly_name": "Kitchen"})
    hass.services.async_call = MagicMock(side_effect=lambda *a, **k: asyncio.sleep(0))
    g = eg.EnergyGuard(hass, SimpleNamespace(data={"rooms": [{"id": "k", "name": "Kitchen room"}], "entities": {"light.k": {"room": "k"}}}))
    g.pending["light.k"] = 9e12

    async def go():
        await g._push("light.k", eg.valid({"grace_sec": 120}))
        services, payload = sent[0]
        assert services == ["notify.mobile_app_a"]
        assert [a["action"] for a in payload["data"]["actions"]] == ["IX_GUARD_OFF|light.k", "IX_GUARD_KEEP|light.k"]
        assert payload["data"]["tag"] == "ix_guard_light.k"
        await g._on_action(SimpleNamespace(data={"action": "IX_GUARD_OFF|light.k"}))
        assert "light.k" not in g.pending
        assert hass.services.async_call.call_args[0][:2] == ("light", "turn_off")
        assert sent[-1][1]["message"] == "clear_notification"
        g.pending["light.k"] = 9e12
        await g._on_action(SimpleNamespace(data={"action": "SOMETHING_ELSE|light.k"}))
        assert "light.k" in g.pending  # foreign actions are ignored
        await g._on_action(SimpleNamespace(data={"action": "IX_GUARD_KEEP|light.k"}))
        assert "light.k" not in g.pending and "light.k" in g.snooze

    asyncio.run(go())
