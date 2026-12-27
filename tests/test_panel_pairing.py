"""Adding a wall panel that was found on the network (panel_pairing.py, config_flow.py), against a simulated panel over real HTTP."""

import json
from ipaddress import ip_address
from pathlib import Path
from types import MappingProxyType
from unittest.mock import patch

import pytest
from aiohttp import web
from aiohttp.test_utils import TestServer
from homeassistant.auth.providers import homeassistant as auth_ha
from homeassistant.config_entries import SOURCE_IGNORE, SOURCE_USER, SOURCE_ZEROCONF
from homeassistant.helpers.service_info.zeroconf import ZeroconfServiceInfo
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_mqtt_message

from custom_components.infinitix import panel_pairing
from custom_components.infinitix.const import DOMAIN

from panel_sim import PanelSim

USER = "infinitix_panel_a1b2c3"


@pytest.fixture
def quick(monkeypatch):
    monkeypatch.setattr(panel_pairing, "APPROVAL_S", 1)
    monkeypatch.setattr(panel_pairing, "ONLINE_S", 0.05)
    real = panel_pairing.asyncio.sleep
    monkeypatch.setattr(panel_pairing.asyncio, "sleep", lambda _s: real(0))


@pytest.fixture
async def panel(socket_enabled):
    sim = PanelSim()
    async with TestServer(sim.app(), host="127.0.0.1") as server:
        sim.port = server.port
        yield sim


@pytest.fixture
async def home(hass, mqtt_mock, quick, request):
    """INFINITIX set up, and a broker like the Home Assistant add-on's."""
    assert await async_setup_component(hass, "auth", {})
    await hass.auth.async_create_user("Owner", group_ids=["system-admin"])
    entry = MockConfigEntry(domain=DOMAIN, data={}, title="INFINITIX Smart Home")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    broker(hass, {"broker": "core-mosquitto", "port": 1883, "username": "addons", "password": "the-system-login"})
    hass.config.components.add("hassio")
    with patch("homeassistant.components.network.async_get_source_ip", return_value="192.168.1.10"):
        yield entry
    hass.config.components.remove("hassio")


@pytest.fixture
def auth_providers(hass):
    """The harness has no password provider by default."""


def broker(hass, data):
    """Other connection details, without the reload that would drop the mocked client."""
    object.__setattr__(hass.config_entries.async_entries("mqtt")[0], "data", MappingProxyType(data))


def found(sim, **props):
    return ZeroconfServiceInfo(
        ip_address=ip_address("127.0.0.1"), ip_addresses=[ip_address("127.0.0.1")], port=getattr(sim, "port", 80), hostname="p.local.", type="_infinitix._tcp.local.",
        name="p._infinitix._tcp.local.", properties={"id": "a1b2c3", "v": "1", "paired": "0", "model": "L9", **props},
    )


async def discover(hass, sim, **props):
    return await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_ZEROCONF}, data=found(sim, **props))


async def go(hass, flow):
    return await hass.config_entries.flow.async_configure(flow["flow_id"], {})


async def users(hass):
    return [u for u in await hass.auth.async_get_users() if u.name == "INFINITIX panel a1b2c3"]


async def opens(hass, user, password):
    try:
        await auth_ha.async_get_provider(hass).async_validate_login(user, password)
    except auth_ha.InvalidAuth:
        return False
    return True


@pytest.fixture(autouse=True)
async def provider(hass, local_auth):
    """Home Assistant's own username and password provider."""


async def test_a_panel_is_added_and_nothing_secret_is_readable_on_the_network(hass, home, panel):
    async def online(login):
        async_fire_mqtt_message(hass, "infinitix/panel/a1b2c3/status", "online")

    panel.approved, panel.on_login = True, online
    r = await discover(hass, panel)
    assert (r["type"], r["step_id"]) == ("form", "panel") and panel.seen == []  # nothing is sent before a person asks for it
    r = await go(hass, r)
    assert r["step_id"] == "panel_code"
    code = r["description_placeholders"]["code"]
    assert code == f"\u2066{panel.code[:3]} {panel.code[3:]}\u2069"  # the same digits, and kept left to right in Hebrew
    r = await go(hass, r)
    assert (r["type"], r["reason"]) == ("abort", "panel_added")
    assert panel.login["host"] == "192.168.1.10" and panel.login["user"] == USER and len(panel.login["pass"]) >= 32
    assert not any(panel.login["pass"] in text or USER in text for text in panel.seen)
    assert await opens(hass, USER, panel.login["pass"])
    (user,) = await users(hass)
    assert not user.is_active and user.local_only and not user.is_admin and not user.is_owner
    assert hass.data[DOMAIN]["wall_panel"].on
    assert len(hass.config_entries.async_entries(DOMAIN)) == 1  # the panel is an MQTT device, not a second INFINITIX


async def test_a_retained_online_is_not_proof(hass, home, panel):
    async def old(login):
        async_fire_mqtt_message(hass, "infinitix/panel/a1b2c3/status", "online", retain=True)

    panel.approved, panel.on_login = True, old
    r = await go(hass, await go(hass, await discover(hass, panel)))
    assert r["reason"] == "panel_not_online"
    assert len(await users(hass)) == 1  # the panel has the details; the login stays


@pytest.mark.parametrize("answer", ["refused", "expired"])
async def test_a_refused_or_expired_request_leaves_no_login(hass, home, panel, answer):
    setattr(panel, answer, True)
    r = await go(hass, await go(hass, await discover(hass, panel)))
    await hass.async_block_till_done()
    assert r["reason"] == f"panel_{answer}" and await users(hass) == []
    assert USER not in [u["username"] for u in auth_ha.async_get_provider(hass).data.users]
    assert not hass.data[DOMAIN]["wall_panel"].on


async def test_waiting_keeps_one_login_and_closing_the_window_deletes_it(hass, home, panel):
    r = await go(hass, await go(hass, await discover(hass, panel)))
    assert r["errors"] == {"base": "panel_waiting"}
    first = dict(hass.config_entries.flow._progress[r["flow_id"]]._login)  # noqa: SLF001
    r = await go(hass, r)
    assert hass.config_entries.flow._progress[r["flow_id"]]._login == first and len(await users(hass)) == 1  # noqa: SLF001
    hass.config_entries.flow.async_abort(r["flow_id"])
    await hass.async_block_till_done()
    assert await users(hass) == [] and not await opens(hass, USER, first["pass"])


async def test_a_lost_answer_does_not_delete_a_login_the_panel_may_have(hass, home, panel):
    r = await go(hass, await discover(hass, panel))
    with patch.object(panel_pairing.Pairing, "finish", side_effect=panel_pairing.PairingError("cannot_connect")):
        r = await go(hass, r)
    assert r["errors"] == {"base": "cannot_connect"}
    hass.config_entries.flow.async_abort(r["flow_id"])
    await hass.async_block_till_done()
    assert len(await users(hass)) == 1


async def test_adding_again_changes_the_password_and_makes_no_second_user(hass, home, panel):
    panel.approved = True
    await go(hass, await go(hass, await discover(hass, panel)))
    old = panel.login["pass"]
    await go(hass, await go(hass, await discover(hass, panel)))
    assert panel.login["pass"] != old and len(await users(hass)) == 1
    assert await opens(hass, USER, panel.login["pass"]) and not await opens(hass, USER, old)


async def test_somebody_in_the_middle_gives_different_digits(hass, socket_enabled):
    """The attacker is a panel for Home Assistant and a Home Assistant for the panel."""
    evil, real = PanelSim(), PanelSim()
    async with TestServer(evil.app(), host="127.0.0.1") as a, TestServer(real.app(), host="127.0.0.1") as b:
        code = await panel_pairing.Pairing(hass, "127.0.0.1", a.port).start("x")
        await panel_pairing.Pairing(hass, "127.0.0.1", b.port).start("x")
    assert code.replace(" ", "") == evil.code != real.code


@pytest.mark.parametrize(
    ("status", "body", "reason"),
    [
        (403, "text, not JSON", "panel_closed"), (409, "", "panel_busy"), (500, "{}", "panel_error"), (302, "", "panel_error"),
        (200, "[]", "panel_error"), (200, "{", "cannot_connect"), (200, "{}", "panel_error"), (200, "x" * 5000, "panel_error"),
        (200, json.dumps({"id": "a1b2c3", "pk": "00" * 32, "nonce": "00" * 16}), "panel_error"),  # a key that would make the secret known
        (200, json.dumps({"id": "../../x", "pk": "09" + "00" * 31, "nonce": "00" * 16}), "panel_error"),
        (200, json.dumps({"id": "a1b2c3", "pk": 5, "nonce": None}), "panel_error"),
    ],
)
async def test_bad_answers(hass, socket_enabled, status, body, reason):
    async def handler(_request):
        return web.Response(status=status, text=body, headers={"Location": "http://127.0.0.1:1/"} if status == 302 else None)

    app = web.Application()
    app.router.add_post("/pair/start", handler)
    async with TestServer(app, host="127.0.0.1") as server:
        with pytest.raises(panel_pairing.PairingError) as err:
            await panel_pairing.Pairing(hass, "127.0.0.1", server.port).start("x")
    assert err.value.reason == reason


async def test_an_answer_in_pieces_is_read_whole(hass, socket_enabled):
    async def handler(request):
        out = web.StreamResponse()
        await out.prepare(request)
        for piece in (b'{"state":', b' "wait"', b"}"):
            await out.write(piece)
            await panel_pairing.asyncio.sleep(0.02)
        return out

    app = web.Application()
    app.router.add_post("/pair/x", handler)
    async with TestServer(app, host="127.0.0.1") as server:
        assert await panel_pairing.Pairing(hass, "127.0.0.1", server.port)._post("x", {}) == {"state": "wait"}  # noqa: SLF001


@pytest.mark.parametrize(("props", "reason"), [({"v": "2"}, "panel_unsupported"), ({"id": "A1B2C3"}, "panel_unsupported"), ({"id": "a1b2c3\n"}, "panel_unsupported"), ({"paired": "1"}, "panel_paired")])
async def test_panels_that_are_not_offered(hass, home, panel, props, reason):
    assert (await discover(hass, panel, **props))["reason"] == reason


async def test_the_model_cannot_carry_a_link(hass, home, panel):
    r = await discover(hass, panel, model="[x](//evil.co)")
    assert r["description_placeholders"]["model"] == "xevil.co"


async def test_a_panel_with_another_number_than_announced(hass, home, panel):
    panel.id = "ffffff"
    assert (await go(hass, await discover(hass, panel)))["errors"] == {"base": "panel_error"}


async def test_brokers_a_panel_cannot_use(hass, home, panel):
    r = await discover(hass, panel)
    for change in ({"port": 8883}, {"certificate": "auto"}, {"transport": "websockets"}):
        broker(hass, {"broker": "core-mosquitto", **change})
        r = await go(hass, r)
        assert r["errors"] == {"base": "mqtt_unsupported"}
    assert panel.seen == []


async def test_another_broker_gets_home_assistants_own_login(hass, home, panel):
    broker(hass, {"broker": "192.168.1.5", "username": "u", "password": "p"})
    panel.approved = True
    await go(hass, await go(hass, await discover(hass, panel)))
    assert panel.login == {"host": "192.168.1.5", "user": "u", "pass": "p"} and await users(hass) == []


async def test_infinitix_cannot_be_added_twice(hass, home):
    r = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert (r["type"], r["reason"]) == ("abort", "single_instance_allowed")


async def test_ignoring_a_panel_keeps_infinitix_and_undoing_it_keeps_the_configuration(hass, home, panel):
    r = await discover(hass, panel)
    await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_IGNORE}, data={"unique_id": "panel_a1b2c3", "title": "L9 a1b2c3"})
    assert (await discover(hass, panel))["reason"] == "already_configured"
    assert (await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER}))["reason"] == "single_instance_allowed"
    ignored = next(e for e in hass.config_entries.async_entries(DOMAIN) if e.source == SOURCE_IGNORE)
    with patch("custom_components.infinitix.ConfigManager.async_remove") as removed:
        await hass.config_entries.async_remove(ignored.entry_id)
        removed.assert_not_called()
    assert home.state.value == "loaded" and r


async def test_a_panel_before_infinitix_is_set_up(hass, panel):
    assert (await discover(hass, panel))["reason"] == "setup_first"


def test_every_language_has_the_same_texts():
    root = Path(panel_pairing.__file__).parent

    def keys(d, at=""):
        return {k for name, v in d.items() for k in (keys(v, f"{at}{name}.") if isinstance(v, dict) else {at + name})}

    base = keys(json.loads((root / "strings.json").read_text()))
    for f in (root / "translations").glob("*.json"):
        assert keys(json.loads(f.read_text())) == base, f.name
