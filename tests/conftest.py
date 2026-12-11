"""Test configuration: runs against a real Home Assistant core."""

import pytest

pytest_plugins = "pytest_homeassistant_custom_component"

# tests/legacy/ holds tests for code that no longer exists (see tests/legacy/README.md); they are kept, not run.
collect_ignore_glob = ["legacy/*"]


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield
