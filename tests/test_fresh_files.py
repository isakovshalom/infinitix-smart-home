"""After an update every browser file must come from a new address, so old files in a phone are never used."""
import re
from pathlib import Path

from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import FRONTEND_DIR, VERSIONED_URL
from custom_components.infinitix.const import DOMAIN, FRONTEND_VERSION


async def test_all_modules_are_served_from_the_address_of_this_version(hass, hass_client_no_auth):
    entry = MockConfigEntry(domain=DOMAIN, data={}, options={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    url = hass.data["frontend_panels"]["infinitix"].config["_panel_custom"]["module_url"]
    assert url == f"/infinitix_static/v{FRONTEND_VERSION}/infinitix-panel.js" and url.startswith(VERSIONED_URL)
    client = await hass_client_no_auth()
    for path in (url, f"{VERSIONED_URL}/js/nvrmax.js", f"{VERSIONED_URL}/fonts/fonts.css", "/infinitix_static/brand/infinitix-logo.png"):
        assert (await client.get(path)).status == 200, path


def test_modules_import_each_other_only_by_relative_path():
    seen = 0
    for file in Path(FRONTEND_DIR).rglob("*.js"):
        for target in re.findall(r"""^(?:import\s*|(?:import|export)\b[^"';=]*\bfrom\s*)["']([^"'\n]+)["'];""", file.read_text(encoding="utf-8"), re.M):
            assert target.startswith("."), f"{file.name}: {target}"
            seen += 1
    assert seen > 300
