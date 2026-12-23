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
* only GET /auth/authorize and the start-up markup of the main page are touched; every other request is untouched.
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

from . import login_design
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
DEFAULTS: dict[str, Any] = {"enabled": True, "support_url": SUPPORT_URL, "launch_screen": True}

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
    # The look itself (light/dark, card, fields, button, picture, animations) lives in login_design.py.
    css = (
        f":root{{--primary-color:{BRAND} !important;--mdc-theme-primary:{BRAND} !important;--light-primary-color:{BRAND_LIGHT} !important;"
        f"--dark-primary-color:{BRAND} !important;--mdc-theme-on-primary:{NAVY} !important;"
        # newer Home Assistant versions colour their buttons from this scale of tokens
        f"--ha-color-primary-30:#0092cc !important;--ha-color-primary-40:{BRAND} !important;--ha-color-primary-50:{BRAND_LIGHT} !important;"
        f"--ha-color-primary-60:#33d6f2 !important;--ha-color-on-primary-loud:{NAVY} !important}}"
    ) + login_design.CSS
    out = out.replace("</head>", f"<style id=\"ix-brand\">{css}</style></head>", 1)
    script = (
        "<script>(function(){var S=" + _js_string(support_url) + ";var P=" + _js_string(PRODUCT) + ";var n=0;var APP=/INFINITIXPro/.test(navigator.userAgent);"
        "function walk(r,f){var all=r.querySelectorAll('*');for(var i=0;i<all.length;i++){f(all[i]);if(all[i].shadowRoot)walk(all[i].shadowRoot,f);}}"
        "function fix(){walk(document,function(e){if(e.tagName==='A'&&/home-assistant\\.io\\/docs\\/authentication/i.test(e.getAttribute('href')||'')){"
        "if(S){e.setAttribute('href',S);if(APP)e.removeAttribute('target');}else{e.style.display='none';}}"
        "if(e.tagName==='H1'){var w1=document.createTreeWalker(e,NodeFilter.SHOW_TEXT),m1;while((m1=w1.nextNode())){if(/^\\s*\\u05d1\\u05e8\\u05d5\\u05da \\u05d1\\u05d5\\u05d0\\u05da \\u05d4\\u05d1\\u05d9\\u05ea\\u05d4!?\\s*$/.test(m1.nodeValue)){m1.nodeValue='\\u05d1\\u05e8\\u05d5\\u05db\\u05d9\\u05dd \\u05d4\\u05d1\\u05d0\\u05d9\\u05dd';}}}if(e.tagName==='HA-ALERT'){var w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT),m;while((m=w.nextNode())){var v=m.nodeValue;"
        "if(/Home\\sAssistant/.test(v)){m.nodeValue=v.replace(/Home\\sAssistant(?:\\s+Companion\\s+app)?(?:\\s+(?:for|\\u05e2\\u05d1\\u05d5\\u05e8))?(?:[\\s\\u200e\\u200f\\u2066-\\u2069]+(?:Android|iOS))?/g,function(x){return /Companion|Android|iOS/.test(x)?(/Companion/.test(x)?P+' app':P):'INFINITIX';});}}}});}"
        "var t=setInterval(function(){n++;if(n<=40||n%4===0){try{fix();}catch(x){}}if(n>1200)clearInterval(t);},250);"
        "var he=/^he/i.test(navigator.language||'');var d=document.createElement('div');d.className='ix-foot';"
        f"d.innerHTML='<a href=\"{LICENSES_URL}\">'+(he?'רישיונות קוד פתוח':'Open-source licenses')+'</a>';"
        "var c=document.querySelector('.content');if(c)c.appendChild(d);})();</script>"
    )
    return out.replace("</body>", login_design.HOUSE_SVG + script + "</body>", 1)


_LOCKUP = re.compile(r'<div class="ha-lockup">.*?</div>|(?<=<div class="ha-launch-screen-spacer-top"></div>)<svg\b.*?</svg>', re.I | re.S)  # second form: versions before the lock-up
_ITUNES = re.compile(r'<meta name="apple-itunes-app"[^>]*>', re.I)


def transform_index(html: str) -> str | None:
    """Brand the loading screen and the page title/icons of Home Assistant's main page, or None when the page does not look as expected.
    Only the static start-up markup changes; the application itself (the <home-assistant> element and its scripts) is untouched."""
    if not (_TITLE.search(html) and _LOCKUP.search(html) and "</head>" in html):
        return None
    out = _TITLE.sub(f"<title>{PRODUCT}</title>", html, count=1)
    picture = (
        f'<div class="ha-lockup"><span class="ix-launch"><img class="ix-launch-logo" src="{LOGO}" alt="{PRODUCT}"><span class="ix-launch-bar"><i></i></span></span></div>'
    )
    out = _LOCKUP.sub(lambda _m: picture, out, count=1)
    out = _ICON.sub(f'<link rel="icon" type="image/png" href="{ICON.format(32)}">', out, count=1)
    out = re.sub(r'<link rel="apple-touch-icon"[^>]*>', f'<link rel="apple-touch-icon" href="{ICON.format(192)}">', out, count=1)
    out = re.sub(r'<link rel="mask-icon"[^>]*>', "", out, count=1)
    out = _ITUNES.sub("", out, count=1)  # the store banner that points to the other product's app
    out = re.sub(r'(<meta name="(?:apple-mobile-web-app-title|application-name)" content=")[^"]*(")', lambda m: m.group(1) + PRODUCT + m.group(2), out)
    for text in ("Could not load Home Assistant.", "This browser is too old to run Home Assistant."):
        out = out.replace(text, text.replace("Home Assistant", PRODUCT))
    css = (
        # white, with one logo in the exact middle: the panel's own opening screen (frontend/js/splash.js) continues it without a jump
        "#ha-launch-screen{background-color:#fff !important;color:#212121}"
        # it stays solid until it is taken away: fading would show the page underneath before the panel's opening screen is up
        "#ha-launch-screen.removing{opacity:1 !important}"
        "#ha-launch-screen .ha-lockup{position:absolute;inset:0;justify-content:center;animation:none !important}"
        ".ix-launch{position:relative;display:grid;justify-items:center}.ix-launch-logo{display:block;width:min(280px,62vw);height:auto}"
        ".ix-launch-bar{position:absolute;top:calc(100% + 16px);width:140px;height:3px;border-radius:2px;overflow:hidden;background:rgba(15,23,43,.12)}"
        ".ix-launch-bar i{display:block;height:100%;background:#00caec;transform:scaleX(.6);transform-origin:left}"
        "@media (prefers-reduced-motion:no-preference){.ix-launch-bar i{animation:ix-launch-bar 1.6s ease-out both}}"
        "@keyframes ix-launch-bar{from{transform:scaleX(0)}}"
        # "Loading data" is not needed for a second or two; the same box also reports real problems, so it only comes late
        "#ha-launch-screen-info-box{animation:ix-launch-late .3s 4s both !important}@keyframes ix-launch-late{from{visibility:hidden}to{visibility:visible}}"
        "#ha-launch-screen .ohf-logo{display:none !important}"  # hidden, not removed: the start-up script still looks for its parts
    )
    out = out.replace("</head>", f'<style id="ix-brand">{css}</style></head>', 1)
    return out.replace("</body>", _INIT_FIX + "</body>", 1) if "</body>" in out else out + _INIT_FIX


# The "cannot connect" screen is drawn by the application itself, in English, with the other product's name, because its translations cannot load when the
# connection is down. Only the visible words are replaced (Hebrew on a Hebrew phone); the retry button and the countdown keep working.
_INIT_FIX = (
    "<script>(function(){var he=/^he/i.test(navigator.language||'');"
    "function fixText(v){v=v.replace(/Unable to connect to Home\\sAssistant\\./,he?'\u05d0\u05d9\u05df \u05d0\u05e4\u05e9\u05e8\u05d5\u05ea \u05dc\u05d4\u05ea\u05d7\u05d1\u05e8 \u05dc-INFINITIX.':'Unable to connect to INFINITIX.');"
    "v=v.replace(/Retrying in (\\d+) seconds\\.\\.\\./,function(m,n){return he?'\u05de\u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05d1\u05e2\u05d5\u05d3 '+n+' \u05e9\u05e0\u05d9\u05d5\u05ea...':m;});"
    "if(he)v=v.replace(/^(\\s*)Retry now(\\s*)$/,'$1\u05e0\u05e1\u05d4 \u05e9\u05d5\u05d1 \u05e2\u05db\u05e9\u05d9\u05d5$2');"
    "return v.replace(/Home\\sAssistant/g,'INFINITIX');}"
    "function walk(r){var w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT),m,c=0;while((m=w.nextNode())){var v=m.nodeValue,n=fixText(v);if(n!==v)m.nodeValue=n;}"
    "var all=r.querySelectorAll?r.querySelectorAll('*'):[];for(var i=0;i<all.length;i++){if(all[i].shadowRoot)walk(all[i].shadowRoot);}}"
    "setInterval(function(){try{var e=document.querySelector('ha-init-page');if(e){if(he)e.setAttribute('dir','rtl');walk(e.shadowRoot||e);}}catch(x){}},400);})();</script>"
)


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
        self.launch_hook_installed = False
        self.index_layout_ok: bool | None = None
        self.layout_ok: bool | None = None  # None until the page was read once

    async def async_load(self) -> None:
        stored = await self._store.async_load() or {}
        self.data = {"enabled": bool(stored.get("enabled", True)), "support_url": SUPPORT_URL, "launch_screen": bool(stored.get("launch_screen", True))}
        try:
            self.data["support_url"] = clean_support_url(stored.get("support_url", SUPPORT_URL))
        except ValueError:
            pass

    async def async_update(self, enabled: bool | None = None, support_url: str | None = None, launch_screen: bool | None = None) -> None:
        if launch_screen is not None:
            self.data["launch_screen"] = bool(launch_screen)
        if enabled is not None:
            self.data["enabled"] = bool(enabled)
        if support_url is not None:
            self.data["support_url"] = clean_support_url(support_url)
        self._cache = None
        await self._store.async_save(self.data)
        self.apply_manifest()

    def status(self) -> dict[str, Any]:
        return {**self.data, "hook": self.hook_installed, "launch_hook": self.launch_hook_installed, "layout_ok": self.layout_ok, "index_layout_ok": self.index_layout_ok}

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

    def _wrap(self, route, make):
        """Replace the handler of an already registered route by make(original); the only way to wrap a route once the server runs."""
        if getattr(route.handler, "_ix_wrapped", False):
            return True
        wrapped = make(route.handler)
        wrapped._ix_wrapped = True  # type: ignore[attr-defined]
        route._handler = wrapped  # noqa: SLF001
        return True

    def install_hook(self) -> None:
        """Wraps the handlers of Home Assistant's own /auth/authorize route and of its main page. (A middleware cannot be added any more:
        the web server already runs when integrations load, and its router, unlike its middleware list, accepts changes after the start.)
        If a route cannot be found or changed, nothing happens there and Home Assistant's page is served as before."""
        brand = self

        def make_login(original):
            async def _branded(request: web.Request):
                try:
                    resp = await brand.async_page(request)
                except Exception:  # noqa: BLE001
                    resp = None
                return resp if resp is not None else await original(request)

            return _branded

        def make_index(original):
            async def _index(request: web.Request):
                resp = await original(request)
                try:
                    await brand.async_brand_index(request, resp)
                except Exception:  # noqa: BLE001 - the original page is already in resp; never fail because of branding
                    _LOGGER.debug("INFINITIX launch-screen branding skipped", exc_info=True)
                return resp

            return _index

        try:
            for resource in self.hass.http.app.router.resources():
                if getattr(resource, "canonical", None) == "/auth/authorize":
                    for route in resource:
                        if route.method == "GET":
                            self.hook_installed = self._wrap(route, make_login) or self.hook_installed
                elif getattr(resource, "name", None) == "frontend:index":
                    for route in resource:
                        if route.method == "GET":
                            self.launch_hook_installed = self._wrap(route, make_index) or self.launch_hook_installed
            if not self.hook_installed:
                _LOGGER.warning("INFINITIX login branding is off: Home Assistant's sign-in route was not found")
            if not self.launch_hook_installed:
                _LOGGER.warning("INFINITIX launch-screen branding is off: Home Assistant's main page route was not found")
        except Exception:  # noqa: BLE001
            _LOGGER.warning("INFINITIX page branding is off: Home Assistant's router changed. The original pages are shown.", exc_info=True)

    async def async_brand_index(self, request: web.Request, resp: web.StreamResponse) -> None:
        """Brands the start-up screen of the main page in place; leaves anything unexpected as it is."""
        if not (self.data["enabled"] and self.data["launch_screen"]) or request.query.get("infinitix_original"):
            return
        if not isinstance(resp, web.Response) or resp.status != 200 or resp.content_type != "text/html" or not isinstance(resp.text, str):
            return
        if await self.hass.async_add_executor_job(self._off_file):
            return
        html = transform_index(resp.text)
        if html is None:
            self.index_layout_ok = False
            _LOGGER.warning("INFINITIX launch-screen branding is off: the layout of Home Assistant's main page changed. The original page is shown.")
            return
        self.index_layout_ok = True
        resp.text = html


def escape_text(value: str) -> str:  # kept for callers that show the support address
    return escape(value)
