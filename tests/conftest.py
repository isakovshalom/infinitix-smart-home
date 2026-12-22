"""Test configuration: runs against a real Home Assistant core."""

import pytest

pytest_plugins = "pytest_homeassistant_custom_component"

# tests/legacy/ holds tests for code that no longer exists (see tests/legacy/README.md); they are kept, not run.
collect_ignore_glob = ["legacy/*"]


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield


from homeassistant.components import frontend as _frontend  # noqa: E402

_PRISTINE_MANIFEST = dict(_frontend.MANIFEST_JSON.manifest)


@pytest.fixture(autouse=True)
def _pristine_frontend_manifest():
    """Home Assistant's manifest.json is module-wide; the sign-in branding changes it, so every test starts from the original and puts it back."""
    from custom_components.infinitix import login_brand

    def reset():
        _frontend.MANIFEST_JSON.manifest.clear()
        _frontend.MANIFEST_JSON.manifest.update(_PRISTINE_MANIFEST)
        _frontend.MANIFEST_JSON._serialize()  # noqa: SLF001
        login_brand._ORIGINALS = None  # noqa: SLF001

    reset()
    yield
    reset()
