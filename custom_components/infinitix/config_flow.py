"""Config flow and options flow for INFINITIX Smart Home."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback

from . import technician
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
