"""INFINITIX branding for Home Assistant's sign-in page and its home-screen manifest.

Why this exists: the sign-in page (/auth/authorize) is a plain static file that Home Assistant serves before
any dashboard code runs, so a theme or an extra module cannot change it. This module answers that one request
itself: it reads Home Assistant's own page at the moment it is asked for and swaps the title, icon and logo,
adds the brand colours, and hides or re-points the "Help" link. Nothing of Home Assistant is edited on disk
(an update cannot overwrite it) and nothing about signing in is touched: the page's own scripts still do the login.

Safety rules:
* any problem (the page layout changed, a read error, the switch is off) serves Home Assistant's original page;
* ``/auth/authorize?infinitix_original=1`` always shows the original page;
* a file named ``infinitix_login_off`` in the configuration folder switches the branding off, no login needed;
* only GET /auth/authorize is answered here; every other request is untouched.
"""

from __future__ import annotations

import logging
import os
import re
from html import escape
from pathlib import Path
from typing import Any

from aiohttp import web
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import STATIC_URL

_LOGGER = logging.getLogger(__name__)

STORE_KEY = "infinitix.login_brand"
OFF_FILE = "infinitix_login_off"
PRODUCT = "INFINITIX PRO"
BRAND = "#00b6fe"
BRAND_LIGHT = "#00caec"
NAVY = "#0f172b"
LOGO = f"{STATIC_URL}/brand/infinitix-logo.png"
LOGO_DARK = f"{STATIC_URL}/brand/infinitix-logo-dark.png"
ICON = f"{STATIC_URL}/brand/login/icon-{{}}.png"
LICENSES_URL = "/static/third-party-licenses.txt"  # Home Assistant's own list of open-source licenses, kept reachable on purpose

SUPPORT_URL = "https://www.infinitix.co.il"  # the owner's support site; an empty address in the settings hides the Help link instead
DEFAULTS: dict[str, Any] = {"enabled": True, "support_url": SUPPORT_URL}

_TITLE = re.compile(r"<title>[^<]*</title>", re.I)
_ICON = re.compile(r'<link rel="icon"[^>]*>', re.I)
_HEADER_IMG = re.compile(r'(<div class="header">\s*)<img[^>]*>(\s*</div>)', re.I)


def clean_support_url(value: Any) -> str:
    """A web address for the Help link, or "" (hide the link). Only http(s) is accepted."""
    s = str(value or "").strip()
    if not s:
        return ""
    if not re.match(r"^[a-z][a-z0-9+.-]*://", s, re.I) and re.match(r"^[\w-]+(\.[\w-]+)+(/\S*)?$", s):
        s = "https://" + s  # "www.example.com" typed without the prefix
    if len(s) > 300 or re.search(r"\s", s) or not re.match(r"^https?://[^/\s]+", s, re.I):
        raise ValueError("support_url must be an http(s) address")
    return s


def transform_authorize(html: str, support_url: str = "") -> str | None:
    """Brand Home Assistant's sign-in page, or None when the page does not look as expected (then the original is served)."""
    if not (_TITLE.search(html) and _ICON.search(html) and _HEADER_IMG.search(html) and "</head>" in html and "</body>" in html):
        return None
    out = _TITLE.sub(f"<title>{PRODUCT}</title>", html, count=1)
    out = _ICON.sub(f'<link rel="icon" type="image/png" href="{ICON.format(32)}"><link rel="apple-touch-icon" href="{ICON.format(192)}">', out, count=1)
    picture = (
        f'<picture><source srcset="{LOGO_DARK}" media="(prefers-color-scheme: dark)">'
        f'<img src="{LOGO}" alt="{PRODUCT}"></picture>'
    )
    out = _HEADER_IMG.sub(lambda m: m.group(1) + picture + m.group(2), out, count=1)
    # !important: Home Assistant's own scripts set theme variables as inline styles on the page, which would otherwise win.
    css = (
        f":root{{--primary-color:{BRAND} !important;--mdc-theme-primary:{BRAND} !important;--light-primary-color:{BRAND_LIGHT} !important;"
        f"--dark-primary-color:{BRAND} !important;--text-primary-color:{NAVY} !important;--mdc-theme-on-primary:{NAVY} !important;"
        # newer Home Assistant versions colour their buttons from this scale of tokens
        f"--ha-color-primary-30:#0092cc !important;--ha-color-primary-40:{BRAND} !important;--ha-color-primary-50:{BRAND_LIGHT} !important;"
        f"--ha-color-primary-60:#33d6f2 !important;--ha-color-on-primary-loud:{NAVY} !important}}"
        f"@media (prefers-color-scheme:dark){{:root{{--primary-background-color:{NAVY} !important;--card-background-color:#162036 !important}}}}"
        ".header img{height:44px;width:auto;max-width:100%}"
        ".ix-foot{width:100%;text-align:center;margin-top:24px;font-size:12px;opacity:.7}"
        ".ix-foot a{color:inherit}"
    )
    out = out.replace("</head>", f"<style id=\"ix-brand\">{css}</style></head>", 1)
    script = (
        "<script>(function(){var S=" + _js_string(support_url) + ";var n=0;"
        "function walk(r,f){var all=r.querySelectorAll('*');for(var i=0;i<all.length;i++){f(all[i]);if(all[i].shadowRoot)walk(all[i].shadowRoot,f);}}"
        "function fix(){walk(document,function(e){if(e.tagName==='A'&&/home-assistant\\.io\\/docs\\/authentication/i.test(e.getAttribute('href')||'')){"
        "if(S){e.setAttribute('href',S);}else{e.style.display='none';}}});}"
        "var t=setInterval(function(){try{fix();}catch(x){}if(++n>40)clearInterval(t);},250);"
        "var he=/^he/i.test(navigator.language||'');var d=document.createElement('div');d.className='ix-foot';"
        f"d.innerHTML='<a href=\"{LICENSES_URL}\" target=\"_blank\" rel=\"noopener\">'+(he?'רישיונות קוד פתוח':'Open-source licenses')+'</a>';"
        "var c=document.querySelector('.content');if(c)c.appendChild(d);})();</script>"
    )
    return out.replace("</body>", script + "</body>", 1)


def _js_string(value: str) -> str:
    """A JavaScript string literal that cannot break out of the script tag."""
    return '"' + (value or "").replace("\\", "\\\\").replace('"', '\\"').replace("<", "\\u003c").replace(">", "\\u003e").replace("\n", " ") + '"'


_ORIGINALS: dict[str, Any] | None = None  # Home Assistant's own manifest values, kept once per run so switching off restores them
MANIFEST_KEYS = ("name", "short_name", "description", "icons", "theme_color", "background_color")


def brand_manifest() -> dict[str, Any]:
    return {
        "name": PRODUCT,
        "short_name": "INFINITIX",
        "description": "INFINITIX PRO smart home",
        "theme_color": NAVY,
        "background_color": NAVY,
        "icons": [{"src": ICON.format(s), "sizes": f"{s}x{s}", "type": "image/png", "purpose": "any"} for s in (192, 384, 512)],
    }


class LoginBrand:
    """Holds the on/off switch and the Help address; serves the branded page; applies the manifest."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, 1, STORE_KEY)
        self.data: dict[str, Any] = dict(DEFAULTS)
        self._cache: tuple[tuple, str] | None = None
        self.hook_installed = False
        self.layout_ok: bool | None = None  # None until the page was read once

    async def async_load(self) -> None:
        stored = await self._store.async_load() or {}
        self.data = {"enabled": bool(stored.get("enabled", True)), "support_url": SUPPORT_URL}
        try:
            self.data["support_url"] = clean_support_url(stored.get("support_url", SUPPORT_URL))
        except ValueError:
            pass

    async def async_update(self, enabled: bool | None = None, support_url: str | None = None) -> None:
        if enabled is not None:
            self.data["enabled"] = bool(enabled)
        if support_url is not None:
            self.data["support_url"] = clean_support_url(support_url)
        self._cache = None
        await self._store.async_save(self.data)
        self.apply_manifest()

    def status(self) -> dict[str, Any]:
        return {**self.data, "hook": self.hook_installed, "layout_ok": self.layout_ok}

    # ---- manifest (official helper of Home Assistant's frontend) ----
    def apply_manifest(self) -> None:
        try:
            from homeassistant.components import frontend  # noqa: PLC0415

            global _ORIGINALS  # noqa: PLW0603
            man = frontend.MANIFEST_JSON
            if _ORIGINALS is None and man.manifest.get("name") != PRODUCT:
                _ORIGINALS = {k: man.manifest[k] for k in MANIFEST_KEYS if k in man.manifest}
            values = brand_manifest() if self.data["enabled"] else (_ORIGINALS or {})
            for key in MANIFEST_KEYS:
                if key in values:
                    frontend.add_manifest_json_key(key, values[key])
        except Exception:  # noqa: BLE001 - branding must never stop Home Assistant from starting
            _LOGGER.warning("INFINITIX could not change the home-screen manifest; the original is kept", exc_info=True)

    # ---- the sign-in page ----
    def _page_path(self) -> Path:
        import hass_frontend  # noqa: PLC0415

        return Path(hass_frontend.where()) / "authorize.html"

    def _build(self) -> str | None:
        path = self._page_path()
        st = path.stat()
        key = (st.st_mtime_ns, st.st_size, self.data["support_url"])
        if self._cache and self._cache[0] == key:
            return self._cache[1]
        html = transform_authorize(path.read_text(encoding="utf-8"), self.data["support_url"])
        self.layout_ok = html is not None
        if html is None:
            _LOGGER.warning("INFINITIX login branding is off: the layout of Home Assistant's sign-in page changed. The original page is shown.")
            return None
        self._cache = (key, html)
        return html

    def _off_file(self) -> bool:
        return os.path.exists(self.hass.config.path(OFF_FILE))

    async def async_page(self, request: web.Request) -> web.Response | None:
        """The branded page, or None to let Home Assistant answer as usual."""
        if not self.data["enabled"] or request.query.get("infinitix_original"):
            return None
        try:
            if await self.hass.async_add_executor_job(self._off_file):
                return None
            html = await self.hass.async_add_executor_job(self._build)
        except Exception:  # noqa: BLE001 - fall back to the original page, never lock anyone out
            _LOGGER.warning("INFINITIX login branding failed; the original page is shown", exc_info=True)
            return None
        if html is None:
            return None
        return web.Response(text=html, content_type="text/html", headers={"Cache-Control": "no-store"})

    def install_hook(self) -> None:
        """Wraps the handler of Home Assistant's own /auth/authorize route. (A middleware cannot be added any more: Home Assistant's web
        server already runs when integrations load, and its router, unlike its middleware list, accepts changes after the start.)
        If the route cannot be found or changed, nothing happens and Home Assistant's page is served as before."""
        brand = self
        try:
            router = self.hass.http.app.router
            for resource in router.resources():
                if getattr(resource, "canonical", None) != "/auth/authorize":
                    continue
                for route in resource:
                    if route.method != "GET" or getattr(route.handler, "_ix_wrapped", False):
                        continue
                    original = route.handler

                    async def _branded(request: web.Request, _orig=original):
                        try:
                            resp = await brand.async_page(request)
                        except Exception:  # noqa: BLE001
                            resp = None
                        return resp if resp is not None else await _orig(request)

                    _branded._ix_wrapped = True  # type: ignore[attr-defined]
                    route._handler = _branded  # noqa: SLF001 - the only way to wrap a route that is already registered
                    self.hook_installed = True
            if not self.hook_installed:
                _LOGGER.warning("INFINITIX login branding is off: Home Assistant's sign-in route was not found")
        except Exception:  # noqa: BLE001
            _LOGGER.warning("INFINITIX login branding is off: Home Assistant's router changed. The original page is shown.", exc_info=True)


def escape_text(value: str) -> str:  # kept for callers that show the support address
    return escape(value)
