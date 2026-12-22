"""Branding of Home Assistant's sign-in page and manifest (0.55.0): the page transform, the safety fallbacks, the admin switch."""

from pathlib import Path

import hass_frontend
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.infinitix import login_brand
from custom_components.infinitix.const import DOMAIN

ORIGINAL = (Path(hass_frontend.where()) / "authorize.html").read_text(encoding="utf-8")


def test_transform_swaps_logo_title_icon_and_keeps_the_login_scripts():
    out = login_brand.transform_authorize(ORIGINAL, "https://www.infinitix.co.il")
    assert out is not None
    assert "<title>INFINITIX PRO</title>" in out
    assert "Home Assistant" not in out  # no name of the other product left on the page
    assert "favicon-192x192.png" not in out and "favicon.ico" not in out
    assert "/infinitix_static/brand/infinitix-logo.png" in out and "prefers-color-scheme: dark" in out
    assert '"https://www.infinitix.co.il"' in out
    assert "<ha-authorize>" in out and "/auth/providers" in out  # the page's own sign-in code is untouched
    for script in __import__("re").findall(r"<script[^>]*>(.*?)</script>", ORIGINAL, flags=16):
        assert script in out


def test_transform_gives_up_when_the_layout_changed():
    assert login_brand.transform_authorize("<html><head></head><body>nothing known</body></html>") is None
    assert login_brand.transform_authorize(ORIGINAL.replace('<div class="header">', '<div class="head">')) is None


def test_support_url_is_checked_and_help_link_can_be_hidden():
    assert login_brand.clean_support_url("www.infinitix.co.il") == "https://www.infinitix.co.il"
    assert login_brand.clean_support_url("http://example.com/help") == "http://example.com/help"
    assert login_brand.clean_support_url("") == ""
    for bad in ("javascript:alert(1)", "ftp://x.y", "https://a b", "x" * 400, "not an address"):
        with pytest.raises(ValueError):
            login_brand.clean_support_url(bad)
    hidden = login_brand.transform_authorize(ORIGINAL, "")
    assert 'var S=""' in hidden
    tricky = login_brand.transform_authorize(ORIGINAL, 'https://x.y/"></script><script>alert(1)')
    assert "</script><script>alert(1)" not in tricky  # cannot break out of the script tag


def test_manifest_values():
    m = login_brand.brand_manifest()
    assert m["name"] == "INFINITIX PRO" and "Home Assistant" not in str(m)
    assert all(i["src"].startswith("/infinitix_static/") for i in m["icons"])


async def _setup(hass, tmp_path):
    hass.config.config_dir = str(tmp_path)
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def test_sign_in_page_is_branded_and_the_original_stays_reachable(hass, hass_client_no_auth, tmp_path):
    await _setup(hass, tmp_path)
    client = await hass_client_no_auth()
    page = await (await client.get("/auth/authorize")).text()
    assert "<title>INFINITIX PRO</title>" in page
    original = await (await client.get("/auth/authorize?infinitix_original=1")).text()
    assert "<title>Home Assistant</title>" in original
    (tmp_path / login_brand.OFF_FILE).write_text("")  # the emergency switch file
    assert "<title>Home Assistant</title>" in await (await client.get("/auth/authorize")).text()
    (tmp_path / login_brand.OFF_FILE).unlink()
    assert "<title>INFINITIX PRO</title>" in await (await client.get("/auth/authorize")).text()
    manifest = await (await client.get("/manifest.json")).json()
    assert manifest["name"] == "INFINITIX PRO"


async def test_a_failure_falls_back_to_the_original_page(hass, hass_client_no_auth, tmp_path, monkeypatch):
    await _setup(hass, tmp_path)
    client = await hass_client_no_auth()
    monkeypatch.setattr(login_brand.LoginBrand, "_build", lambda self: (_ for _ in ()).throw(OSError("disk")))
    resp = await client.get("/auth/authorize")
    assert resp.status == 200 and "<title>Home Assistant</title>" in await resp.text()


async def test_admin_switch_turns_branding_off_and_restores_the_manifest(hass, hass_client_no_auth, hass_ws_client, tmp_path):
    await _setup(hass, tmp_path)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "infinitix/login_brand/get"})
    r = await ws.receive_json()
    assert r["success"] and r["result"]["enabled"] is True and r["result"]["hook"] is True
    assert r["result"]["support_url"] == "https://www.infinitix.co.il"
    await ws.send_json({"id": 2, "type": "infinitix/login_brand/set", "enabled": False})
    assert (await ws.receive_json())["success"]
    client = await hass_client_no_auth()
    assert "<title>Home Assistant</title>" in await (await client.get("/auth/authorize")).text()
    assert (await (await client.get("/manifest.json")).json())["name"] == "Home Assistant"
    await ws.send_json({"id": 3, "type": "infinitix/login_brand/set", "enabled": True, "support_url": "javascript:alert(1)"})
    assert (await ws.receive_json())["success"] is False
    await ws.send_json({"id": 4, "type": "infinitix/login_brand/set", "enabled": True, "support_url": ""})
    assert (await ws.receive_json())["result"]["support_url"] == ""


async def test_switch_is_admin_only(hass, hass_ws_client, hass_read_only_access_token, tmp_path):
    await _setup(hass, tmp_path)
    ws = await hass_ws_client(hass, hass_read_only_access_token)
    await ws.send_json({"id": 1, "type": "infinitix/login_brand/set", "enabled": False})
    assert (await ws.receive_json())["success"] is False
    await ws.send_json({"id": 2, "type": "infinitix/login_brand/get"})
    assert (await ws.receive_json())["success"] is False
