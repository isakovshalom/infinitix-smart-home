"""0.33.0 energy guard: the decision rules and the settings cleaning (no Home Assistant needed)."""

from custom_components.infinitix import energy_guard as eg

S = eg.valid({"enabled": True, "after_min": 120, "grace_sec": 120})
H = 3600


def run(now, lights, sensors=(), presence=None, snooze=None, pending=None, settings=S):
    return eg.evaluate(now, lights, set(sensors), presence or {}, settings, snooze or {}, pending or {})


def test_settings_are_clamped_and_off_by_default():
    assert eg.valid(None)["enabled"] is False
    v = eg.valid({"enabled": "yes", "after_min": 1, "grace_sec": 99999, "keep_min": "x", "exclude": ["light.a", "switch.b", 5]})
    assert v == {"enabled": False, "after_min": 10, "grace_sec": 600, "keep_min": 60, "exclude": ["light.a"]}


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
