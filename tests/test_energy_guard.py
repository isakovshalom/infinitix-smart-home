"""0.33.0 energy guard: the decision rules and the settings cleaning (no Home Assistant needed)."""

from custom_components.infinitix import energy_guard as eg

S = eg.valid({"enabled": True, "after_min": 120, "grace_sec": 120})
H = 3600


def run(now, lights, sensors=(), presence=None, snooze=None, pending=None, settings=S):
    return eg.evaluate(now, lights, set(sensors), presence or {}, settings, snooze or {}, pending or {})


def test_settings_are_clamped_and_off_by_default():
    assert eg.valid(None)["enabled"] is False and eg.valid({"push": False})["push"] is False
    v = eg.valid({"enabled": "yes", "after_min": 1, "grace_sec": 99999, "keep_min": "x", "exclude": ["light.a", "fan.b", 5]})
    assert v == {"enabled": False, "after_min": 10, "grace_sec": 600, "keep_min": 60, "push": True, "learn": True, "exclude": ["light.a"]}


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

    async def fake_send(hass, services, payload, kind=""):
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


def test_learning_thresholds_and_session_rules():
    store = {}
    assert not eg.record_session(store, "light.a", 20, 0.5) and not eg.record_session(store, "light.a", 20, 2000)
    for m in [30, 40, 35, 45, 20, 50, 38, 42, 36]:
        assert eg.record_session(store, "light.a", 19, m)
    assert eg.learned_minutes(store["light.a"]) is None  # 9 sessions: not enough yet
    eg.record_session(store, "light.a", 19, 60)
    assert 60 <= eg.learned_minutes(store["light.a"]) <= 90
    eg.record_session(store, "light.b", 8, 1)
    for _ in range(80):
        eg.record_session(store, "light.b", 8, 5)
    assert len(store["light.b"]) == eg.KEEP_SESSIONS
    assert eg.learned_minutes(store["light.b"]) == 15  # floor


def test_learned_threshold_overrides_the_general_one():
    L = {"light.k": {"on_since": 0, "room": ""}}
    assert run(3600 + 1, L)["warn"] == []  # general threshold is 2 h
    assert eg.evaluate(3600 + 1, L, set(), {}, S, {}, {}, {"light.k": 3600.0})["warn"] == ["light.k"]


def test_tariff_and_learn_cleaning():
    t = eg.valid_tariff({"price": "x", "currency": "", "watts": {"light.a": 9, "fan.b": 5, "light.c": 99999}})
    assert t == {"price": None, "currency": "₪", "watts": {"light.a": 9}, "sources": {"grid": [], "power": [], "cats": {}}}
    assert eg.valid_tariff({"price": 0.62, "currency": "NIS"})["price"] == 0.62
    assert eg.valid_learn({"light.a": [[25, 30], [1, 0.1], "x"], "sensor.s": [[1, 5]]}) == {"light.a": [[1, 30.0]]}


def test_switch_with_light_card_counts_as_a_light():
    assert eg.is_light("light.a", None) and eg.is_light("light.a", {"card": "generic"})
    assert eg.is_light("switch.panel_1", {"card": "light"})
    assert not eg.is_light("switch.boiler", {"card": "switch"}) and not eg.is_light("switch.x", None) and not eg.is_light("fan.f", {"card": "light"})
    assert eg.valid({"exclude": ["switch.panel_1", "fan.f"]})["exclude"] == ["switch.panel_1"]
    assert eg.valid_tariff({"watts": {"switch.panel_1": 20}})["watts"] == {"switch.panel_1": 20}
    store = eg.valid_learn({"switch.panel_1": [[7, 30]]})
    assert store == {"switch.panel_1": [[7, 30.0]]}


def test_sources_are_validated():
    from custom_components.infinitix.energy_guard import valid_tariff
    t = valid_tariff({"price": 0.6, "sources": {"grid": ["sensor.grid_kwh", "bad id", "sensor.grid_kwh", 5], "power": ["sensor.p1"], "cats": {"sensor.a": "ac", "sensor.b": "nope", "x": "ac"}}})
    assert t["sources"] == {"grid": ["sensor.grid_kwh"], "power": ["sensor.p1"], "cats": {"sensor.a": "ac"}}
    assert valid_tariff(None)["sources"] == {"grid": [], "power": [], "cats": {}}
