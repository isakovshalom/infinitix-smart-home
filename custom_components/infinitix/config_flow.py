"""Config flow and options flow for INFINITIX Smart Home."""

from __future__ import annotations

import re
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.service_info.zeroconf import ZeroconfServiceInfo

from . import panel_pairing, technician
from .access import MIN_LEN as SUPER_MIN_LEN
from .const import (
    CONF_SHOW_IN_SIDEBAR,
    CONF_SIDEBAR_TITLE,
    DEFAULT_SIDEBAR_TITLE,
    DOMAIN,
    NAME,
)


CONF_SUPER_CODE = "super_code"
CONF_SUPER_CODE_REPEAT = "super_code_repeat"


class InfinitixConfigFlow(ConfigFlow, domain=DOMAIN):
    """One-step flow: confirm.  The rich setup happens in the INFINITIX wizard."""

    VERSION = 1

    _pairing: panel_pairing.Pairing | None = None
    _panel: dict[str, Any]
    _login: dict[str, str] | None = None
    _unused = False  # a login exists and the panel certainly did not take it
    _doubt = False  # an answer was lost, so the panel may have taken it

    @callback
    def async_remove(self) -> None:
        """The window was closed. A login that nobody uses does not stay behind."""
        if self._unused:
            self.hass.async_create_task(panel_pairing.async_revoke(self.hass, self._panel["id"]))

    # -- a wall panel found on the network.  It becomes an MQTT device, so this flow ends without an entry of its own.
    async def async_step_zeroconf(self, discovery_info: ZeroconfServiceInfo) -> ConfigFlowResult:
        info = discovery_info.properties
        panel_id = str(info.get("id") or "")
        if not panel_pairing.PANEL_ID.fullmatch(panel_id) or info.get("v") != "1" or not discovery_info.port:
            return self.async_abort(reason="panel_unsupported")
        await self.async_set_unique_id(f"panel_{panel_id}")
        self._abort_if_unique_id_configured()  # ignored by the person
        if info.get("paired") != "0":
            return self.async_abort(reason="panel_paired")
        if self.hass.data.get(DOMAIN, {}).get("wall_panel") is None:
            return self.async_abort(reason="setup_first")
        model = re.sub(r"[^A-Za-z0-9 ._-]", "", str(info.get("model") or ""))[:16]  # shown as Markdown; anyone on the network can send it
        self._panel = {"id": panel_id, "model": model, "host": str(discovery_info.host), "port": discovery_info.port}
        self.context["title_placeholders"] = {"name": f"{model} {panel_id}".strip()}
        return await self.async_step_panel()

    async def async_step_panel(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Agree on a key with the panel; both sides then show the same digits."""
        errors: dict[str, str] = {}
        if user_input is not None:
            if problem := panel_pairing.broker_problem(self.hass):
                errors["base"] = problem
            else:
                pairing = panel_pairing.Pairing(self.hass, self._panel["host"], self._panel["port"])
                try:
                    await pairing.start(self.hass.config.location_name or NAME)
                    if pairing.panel_id != self._panel["id"]:
                        raise panel_pairing.PairingError("panel_error")
                except panel_pairing.PairingError as err:
                    errors["base"] = err.reason
                else:
                    self._pairing = pairing
                    return await self.async_step_panel_code()
        return self.async_show_form(
            step_id="panel", data_schema=vol.Schema({}), errors=errors, description_placeholders={"id": self._panel["id"], "model": self._panel["model"]}
        )

    async def async_step_panel_code(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Send the broker's details once the person has approved on the panel."""
        errors: dict[str, str] = {}
        if user_input is not None:
            panel_id = self._panel["id"]
            if (bridge := self.hass.data.get(DOMAIN, {}).get("wall_panel")) is None:
                return self.async_abort(reason="setup_first")
            try:
                if self._login is None:
                    self._login = await panel_pairing.async_login(self.hass, panel_id, self._panel["host"])
                    self._unused = True
                async with panel_pairing.OnlineWatch(self.hass, panel_id) as watch:
                    self._unused, doubt, self._doubt = False, self._doubt, True
                    state = await self._pairing.finish_when_approved(self._login)
                    self._doubt = doubt
                    self._unused = state != "ok" and not doubt
                    if state == "ok":
                        await bridge.async_set(enabled=True)
                        return self.async_abort(reason="panel_added" if await watch.wait() else "panel_not_online")
            except panel_pairing.PairingError as err:
                errors["base"] = err.reason
            except HomeAssistantError:
                errors["base"] = "mqtt_missing"
            else:
                if state != "wait":
                    return self.async_abort(reason="panel_refused" if state == "refused" else "panel_expired")
                errors["base"] = "panel_waiting"
        return self.async_show_form(
            step_id="panel_code", data_schema=vol.Schema({}), errors=errors, description_placeholders={"code": f"\u2066{self._pairing.code}\u2069"},  # left to right: in Hebrew "349 572" would be shown as "572 349"
        )

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        errors: dict[str, str] = {}
        if user_input is not None:
            code = user_input.get(CONF_SUPER_CODE) or ""
            if code and len(code) < SUPER_MIN_LEN:
                errors[CONF_SUPER_CODE] = "super_too_short"
            elif code != (user_input.get(CONF_SUPER_CODE_REPEAT) or ""):
                errors[CONF_SUPER_CODE_REPEAT] = "super_mismatch"
            else:
                # the code is kept only as a salted hash (the entry data is written to disk by Home Assistant)
                record = await self.hass.async_add_executor_job(technician.hash_password, code) if code else {}
                return self.async_create_entry(
                    title=NAME,
                    data={"super": record} if record else {},
                    options={
                        CONF_SHOW_IN_SIDEBAR: True,
                        CONF_SIDEBAR_TITLE: DEFAULT_SIDEBAR_TITLE,
                    },
                )
        schema = vol.Schema(
            {
                vol.Optional(CONF_SUPER_CODE, default=""): str,
                vol.Optional(CONF_SUPER_CODE_REPEAT, default=""): str,
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry) -> InfinitixOptionsFlow:
        return InfinitixOptionsFlow()


class InfinitixOptionsFlow(OptionsFlow):
    """Simple options.  Rich settings live in the panel (admin only)."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if user_input is not None:
            title = (user_input.get(CONF_SIDEBAR_TITLE) or "").strip()
            return self.async_create_entry(
                data={
                    CONF_SHOW_IN_SIDEBAR: user_input[CONF_SHOW_IN_SIDEBAR],
                    CONF_SIDEBAR_TITLE: title or DEFAULT_SIDEBAR_TITLE,
                }
            )
        opts = self.config_entry.options
        schema = vol.Schema(
            {
                vol.Required(
                    CONF_SHOW_IN_SIDEBAR, default=opts.get(CONF_SHOW_IN_SIDEBAR, True)
                ): bool,
                vol.Optional(
                    CONF_SIDEBAR_TITLE,
                    default=opts.get(CONF_SIDEBAR_TITLE, DEFAULT_SIDEBAR_TITLE),
                ): str,
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)
