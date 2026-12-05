"""Shopping budget (0.9.9): stored with the shopping settings, validated on the server."""

import pytest

from custom_components.infinitix.validation import ConfigError, validate_shopping


def test_budget_roundtrip_and_defaults():
    assert validate_shopping(None) == {"push_services": [], "budget": None}
    assert validate_shopping({"push_services": []})["budget"] is None
    assert validate_shopping({"push_services": [], "budget": 450})["budget"] == 450.0
    assert validate_shopping({"push_services": ["notify.mobile_app_x"], "budget": 99.999})["budget"] == 100.0


@pytest.mark.parametrize("bad", [0, -5, "100", True, 1_000_001, [1]])
def test_budget_rejects_nonsense(bad):
    with pytest.raises(ConfigError):
        validate_shopping({"push_services": [], "budget": bad})
