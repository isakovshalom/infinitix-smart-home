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
    assert 'href="/static/third-party-licenses.txt">' in out and 'third-party-licenses.txt" target' not in out  # same window: a new window shows a black page in the INFINITIX Pro app
    assert "INFINITIXPro" in out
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


INDEX = (Path(hass_frontend.where()) / "index.html").read_text(encoding="utf-8")


def test_index_transform_brands_the_loading_screen_and_keeps_the_application():
    out = login_brand.transform_index(INDEX)
    assert out is not None
    assert "<title>INFINITIX PRO</title>" in out
    assert "Home Assistant" not in out and "home-assistant-logo-loading" not in out and "app-id=1099568401" not in out
    assert "/infinitix_static/brand/infinitix-logo.png" in out
    assert "<home-assistant></home-assistant>" in out and 'id="ha-launch-screen-info-box"' in out  # the application and its start-up hooks stay
    assert out.count('class="ix-launch-logo"') == 1 and "infinitix-logo-dark" not in out  # one logo, on white, whatever the computer's own theme is
    assert "#ha-launch-screen{background-color:#fff" in out and "ix-launch-bar" in out
    assert "ohf-logo{display:none" in out  # the foundation logo is hidden, its markup remains for the start-up script
    assert "Could not load INFINITIX PRO." in out
    for script in __import__("re").findall(r"<script[^>]*>(.*?)</script>", INDEX, flags=16):
        if "Home Assistant" not in script:
            assert script in out


def test_index_transform_gives_up_when_the_layout_changed():
    assert login_brand.transform_index("<html><head></head><body></body></html>") is None
    assert login_brand.transform_index(INDEX.replace('class="ha-lockup"', 'class="lockup"').replace("ha-launch-screen-spacer-top", "other")) is None


async def test_main_page_loading_screen_is_branded_and_can_be_switched_off(hass, hass_client, hass_ws_client, tmp_path, monkeypatch):
    monkeypatch.setattr("homeassistant.components.onboarding.async_is_onboarded", lambda _hass: True)
    await _setup(hass, tmp_path)
    client = await hass_client()
    page = await (await client.get("/")).text()
    assert "<title>INFINITIX PRO</title>" in page and "ix-launch-logo" in page and "<home-assistant>" in page
    original = await (await client.get("/?infinitix_original=1")).text()
    assert "<title>Home Assistant</title>" in original
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "infinitix/login_brand/set", "launch_screen": False})
    r = await ws.receive_json()
    assert r["success"] and r["result"]["launch_screen"] is False and r["result"]["launch_hook"] is True
    assert "<title>Home Assistant</title>" in await (await client.get("/")).text()
    # the sign-in page is a separate switch position: still branded
    anon = await (await client.get("/auth/authorize")).text()
    assert "<title>INFINITIX PRO</title>" in anon
    await ws.send_json({"id": 2, "type": "infinitix/login_brand/set", "launch_screen": True, "enabled": False})
    assert (await ws.receive_json())["success"]
    assert "<title>Home Assistant</title>" in await (await client.get("/")).text()  # the main switch turns both off
    (tmp_path / login_brand.OFF_FILE).write_text("")
    await ws.send_json({"id": 3, "type": "infinitix/login_brand/set", "enabled": True})
    assert (await ws.receive_json())["success"]
    assert "<title>Home Assistant</title>" in await (await client.get("/")).text()  # the emergency file wins


async def test_a_failure_in_the_index_hook_keeps_the_original_page(hass, hass_client, tmp_path, monkeypatch):
    monkeypatch.setattr("homeassistant.components.onboarding.async_is_onboarded", lambda _hass: True)
    await _setup(hass, tmp_path)
    client = await hass_client()
    monkeypatch.setattr(login_brand, "transform_index", lambda html: (_ for _ in ()).throw(RuntimeError("boom")))
    resp = await client.get("/")
    assert resp.status == 200 and "<title>Home Assistant</title>" in await resp.text()


def test_sign_in_page_script_renames_the_app_access_notice():
    out = login_brand.transform_authorize(ORIGINAL, "https://www.infinitix.co.il")
    assert "HA-ALERT" in out and "Home Assistant" not in out  # the notice "this lets <app> access your server" names the brand, not the other product


def test_sign_in_page_has_the_light_and_dark_design():
    out = login_brand.transform_authorize(ORIGINAL, "")
    assert "--infinitix-radius-card:28px" in out and "radial-gradient" in out and "prefers-color-scheme:dark" in out
    assert 'class="ix-house" aria-hidden="true"' in out  # the smart-home picture is decoration only
    assert "prefers-reduced-motion:reduce" in out and "max-height:780px" in out  # calm for people who ask for it; hidden on short screens
    assert "Home Assistant" not in out


def test_index_page_translates_the_cannot_connect_screen_without_naming_the_other_product():
    out = login_brand.transform_index(INDEX)
    assert "ha-init-page" in out and "Retry now" in out and "Retrying in" in out
    assert "Home Assistant" not in out  # the patterns are written so that the name never appears as text
