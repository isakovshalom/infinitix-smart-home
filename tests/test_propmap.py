"""0.31.0 property map: storage cleaning and the admin-only save command."""

from custom_components.infinitix import propmap


def test_valid_drops_bad_rows_and_clamps():
    raw = {
        "floor1": {"plan": {"light.a": {"x": 12.345, "y": 250, "ang": 400}, "switch.s": {"x": 1, "y": 1}, "sun.sun": {"x": 1, "y": 1}, "light.b": {"x": "1", "y": 2},
                            "../x": {"x": 1, "y": 1}, "cover.c": {"x": True, "y": 1}}, "img": {"camera.c": {"x": 50, "y": -5, "ang": 90}}},
        "bad floor!": {"plan": {}},
        "f2": "nope",
    }
    v = propmap.valid(raw)
    assert set(v) == {"floor1", "f2"}
    assert v["floor1"]["plan"] == {"light.a": {"x": 12.35, "y": 100.0, "ang": 359.0}, "switch.s": {"x": 1.0, "y": 1.0}}
    assert v["floor1"]["img"] == {"camera.c": {"x": 50.0, "y": 0.0, "ang": 90.0}}
    assert v["f2"] == {"plan": {}, "img": {}}
    assert propmap.valid("x") == {} and propmap.valid(None) == {}


def test_limits():
    many = {f"light.l{i}": {"x": 1, "y": 1} for i in range(propmap.MAX_ITEMS + 50)}
    assert len(propmap.valid_floor({"plan": many})["plan"]) == propmap.MAX_ITEMS
    assert len(propmap.valid({f"f{i}": {} for i in range(propmap.MAX_FLOORS + 5)})) == propmap.MAX_FLOORS


def test_map_image_key_is_accepted():
    from custom_components.infinitix import images

    assert images.valid_key("map:floor_1") == "map:floor_1"
    for bad in ("map:", "maps:x", "map:../x"):
        try:
            images.valid_key(bad)
        except Exception:
            continue
        raise AssertionError(bad)
