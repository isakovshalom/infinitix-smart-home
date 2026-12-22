"""Look of the sign-in page (0.56.4): the CSS and the smart-home picture that login_brand.py puts into the page.

Only colours, radius, shadow, spacing, background and a few small animations. The form, the sign-in code and the page layout come from the server's
own page and are not replaced.  Light by day, dark by night (follows the phone).  The picture is drawn here (no outside image, no licence issue).
"""

from __future__ import annotations

# Design tokens (CSS variables). The "-dark" block below overrides them when the phone is in dark mode.
_TOKENS = """
:root{--infinitix-navy:#0F172B;--infinitix-cyan:#00CAEC;--infinitix-cyan-dark:#00B5D8;--infinitix-bg:#F7FBFE;--infinitix-surface:#FFFFFF;
--infinitix-text-secondary:#52657A;--infinitix-border:#BCECF4;--infinitix-error:#DC3545;--infinitix-radius-card:28px;--infinitix-radius-input:16px;--infinitix-radius-button:999px;
--infinitix-shadow-card:0 18px 48px rgba(0,182,254,.14),0 2px 6px rgba(15,23,43,.04);--infinitix-shadow-button:0 10px 24px rgba(0,202,236,.35);
--infinitix-field-bg:#FFFFFF;--infinitix-text:#0F172B;--infinitix-alert-bg:rgba(236,250,254,.75);
--ix-wall:#F4F7FA;--ix-wall-2:#DDE5EC;--ix-roof:#8C99A8;--ix-glass-a:#EAF7FC;--ix-glass-b:#BFE4F2;--ix-ground:#E4EEF0;--ix-tree:#CFE2DD;--ix-tile:#FFFFFF;
--primary-color:#00B5D8 !important;--mdc-theme-primary:#00B5D8 !important;--text-primary-color:#0F172B !important;
--primary-text-color:#0F172B !important;--secondary-text-color:#52657A !important;
--ha-card-background:#FFFFFF !important;--ha-card-border-color:#BCECF4 !important;--ha-card-border-radius:28px !important;--ha-card-box-shadow:var(--infinitix-shadow-card) !important;
--ha-color-form-background:#FFFFFF !important;--primary-background-color:#F7FBFE !important;--card-background-color:#FFFFFF !important}
"""

_TOKENS_DARK = """
@media (prefers-color-scheme:dark){:root{--infinitix-bg:#07111F;--infinitix-surface:#101D33;--infinitix-text:#FFFFFF;--infinitix-text-secondary:#A8B3C5;--infinitix-border:rgba(0,202,236,.38);
--infinitix-shadow-card:0 18px 50px rgba(0,182,254,.12),inset 0 1px 0 rgba(255,255,255,.04);--infinitix-field-bg:rgba(255,255,255,.05);--infinitix-alert-bg:rgba(0,202,236,.08);
--ix-wall:#17253C;--ix-wall-2:#0F1B30;--ix-roof:#2B3B55;--ix-glass-a:#F3C985;--ix-glass-b:#B8844A;--ix-ground:#0B1626;--ix-tree:#0E1D31;--ix-tile:#0F1D33;
--primary-text-color:#FFFFFF !important;--secondary-text-color:#A8B3C5 !important;--text-primary-color:#0F172B !important;
--ha-card-background:rgba(16,29,51,.82) !important;--ha-card-border-color:rgba(0,202,236,.38) !important;--ha-color-form-background:rgba(255,255,255,.05) !important;
--primary-background-color:#07111F !important;--card-background-color:#101D33 !important}}
"""

_LAYOUT = """
html{background:var(--infinitix-bg) !important}
body{background:radial-gradient(70% 38% at 100% 0%,rgba(0,202,236,.07) 0%,transparent 70%),radial-gradient(60% 34% at 0% 18%,rgba(0,182,254,.06) 0%,transparent 72%),
linear-gradient(180deg,#EEF8FD 0%,var(--infinitix-bg) 38%,#FFFFFF 100%) fixed !important;min-height:100vh;min-height:100dvh;display:flex !important;flex-direction:column;flex-wrap:nowrap !important;align-items:stretch !important;box-sizing:border-box;
padding-top:env(safe-area-inset-top);padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right);margin:0 !important;padding-bottom:0 !important}
.content{flex:0 0 auto;width:100%;max-width:520px;margin:0 auto !important;padding-left:16px !important;padding-right:16px !important;box-sizing:border-box}
.header{padding-top:20px !important;margin-bottom:20px !important}
.header img{height:52px;width:auto;max-width:86%;animation:ix-fade .7s ease both}
ha-authorize{display:block}
ha-authorize ha-alert{background:var(--infinitix-alert-bg) !important;border:1px solid var(--infinitix-border);border-radius:18px;overflow:hidden;font-size:14px;color:var(--infinitix-text)}
ha-authorize .card-content{border-radius:var(--infinitix-radius-card) !important;border:1px solid var(--infinitix-border) !important;box-shadow:var(--infinitix-shadow-card) !important;
padding:28px 22px 24px !important;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);animation:ix-rise .55s cubic-bezier(.23,1,.32,1) both}
ha-authorize h1{text-align:center;font-weight:800;color:var(--infinitix-text);font-size:clamp(28px,8vw,34px);line-height:1.15;margin:4px 0 20px}
ha-auth-textfield .base{min-height:56px;height:auto !important;border:1.5px solid var(--infinitix-border) !important;border-radius:var(--infinitix-radius-input) !important;
background:var(--infinitix-field-bg) !important;transition:border-color .18s ease,box-shadow .18s ease}
ha-auth-textfield .base::before,ha-auth-textfield .base::after{display:none !important}
ha-auth-textfield .base:focus-within{border-color:var(--infinitix-cyan) !important;box-shadow:0 0 0 4px rgba(0,202,236,.16)}
ha-auth-textfield input{color:var(--infinitix-text) !important;background:transparent !important}
ha-auth-textfield label{color:var(--infinitix-cyan-dark) !important}
ha-auth-textfield input:focus-visible{outline:none}
ha-auth-flow a.forgot-password{color:var(--infinitix-cyan-dark) !important;font-weight:600;display:inline-block;padding:8px 2px}
ha-auth-flow ha-button::part(base){min-height:60px;border-radius:var(--infinitix-radius-button) !important;border:0 !important;font-weight:800;font-size:18px;color:#0F172B !important;
background:linear-gradient(135deg,#36E0EF 0%,#00BFE8 100%) !important;box-shadow:var(--infinitix-shadow-button);transition:transform .16s cubic-bezier(.23,1,.32,1),box-shadow .16s ease,opacity .16s ease}
ha-auth-flow ha-button::part(base):focus-visible{outline:3px solid var(--infinitix-navy);outline-offset:3px}
ha-auth-flow ha-button[disabled]::part(base),ha-auth-flow ha-button[loading]::part(base){opacity:.6;box-shadow:none}
ha-authorize .footer,ha-authorize .footer *{color:var(--infinitix-text)}
.ix-foot{width:100%;text-align:center;margin-top:20px;margin-bottom:8px;font-size:13px;opacity:.85}
.ix-foot a{color:var(--infinitix-text)}
.ix-house{flex:0 0 auto;margin-top:auto;width:100%;max-width:680px;align-self:center;pointer-events:none;padding-bottom:env(safe-area-inset-bottom)}
.ix-house svg{display:block;width:100%;height:auto}
@media (hover:hover) and (pointer:fine){ha-auth-flow ha-button:hover::part(base){transform:translateY(-1px);box-shadow:0 14px 30px rgba(0,202,236,.42)}}
ha-auth-flow ha-button:active::part(base){transform:scale(.985)}
@media (max-height:780px){.ix-house{display:none}}
.ix-house{max-width:min(680px,max(0px,calc((100dvh - 690px) * 1.78)))}
@media (min-width:700px){.content{max-width:560px}.header{padding-top:48px !important}.ix-house{max-width:min(820px,max(0px,calc((100dvh - 690px) * 1.78)))}}
@keyframes ix-fade{from{opacity:0}to{opacity:1}}
@keyframes ix-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes ix-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
.ix-ico{animation:ix-float 7s ease-in-out infinite}g:nth-of-type(2)>.ix-ico{animation-delay:-2s}g:nth-of-type(3)>.ix-ico{animation-delay:-4s}g:nth-of-type(4)>.ix-ico{animation-delay:-5.5s}
@media (prefers-reduced-motion:reduce){.header img,ha-authorize .card-content,.ix-ico{animation:none !important}ha-auth-flow ha-button::part(base){transition:none}}
"""

_SVG_CLASSES = """
.ix-house .wall{fill:var(--ix-wall)}.ix-house .wall2{fill:var(--ix-wall-2)}.ix-house .roof{fill:var(--ix-roof)}.ix-house .ground{fill:var(--ix-ground)}.ix-house .tree{fill:var(--ix-tree)}
.ix-house .tile{fill:var(--ix-tile);stroke:var(--infinitix-cyan);stroke-width:1.2}.ix-house .ico{fill:none;stroke:var(--infinitix-cyan);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ix-house .link{fill:none;stroke:var(--infinitix-cyan);stroke-width:1;opacity:.55}.ix-house .led{stroke:var(--infinitix-cyan);stroke-width:3;stroke-linecap:round;filter:drop-shadow(0 0 4px rgba(0,202,236,.8))}
.ix-house .mull{stroke:var(--ix-roof);stroke-width:2}
"""

_DARK_LATE = """
@media (prefers-color-scheme:dark){body{background:radial-gradient(90% 40% at 50% 0%,#10284A 0%,#07111F 72%) fixed !important}
ha-authorize ha-alert{color:#E6EDF6}ha-authorize .footer,ha-authorize .footer *{color:#D5DEEA}}
"""

CSS = _TOKENS + _TOKENS_DARK + _LAYOUT + _SVG_CLASSES + _DARK_LATE


def _tile(x: int, y: int, body: str) -> str:
    # the outer group positions the tile, the inner one floats (a CSS animation would replace a transform set on the same element)
    return (
        f'<g transform="translate({x} {y})"><g class="ix-ico"><rect class="tile" width="46" height="46" rx="13"/>'
        f'<g class="ico" transform="translate(11 11)">{body}</g></g></g>'
    )


_BULB = '<path d="M9 21h6M10 18h4M12 2.5a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 2.5z"/>'
_WIFI = '<path d="M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0"/><circle cx="12" cy="19.5" r="1" class="ico"/>'
_CAM = '<rect x="2" y="7.5" width="13" height="9" rx="2"/><path d="M15 11l6-3.5v9L15 13z"/>'
_LOCK = '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'

HOUSE_SVG = (
    '<div class="ix-house" aria-hidden="true"><svg viewBox="0 0 420 236" xmlns="http://www.w3.org/2000/svg" focusable="false">'
    '<defs><linearGradient id="ixg" x1="0" x2="1"><stop offset="0" style="stop-color:var(--ix-ground);stop-opacity:0"/><stop offset=".18" style="stop-color:var(--ix-ground);stop-opacity:1"/>'
    '<stop offset=".82" style="stop-color:var(--ix-ground);stop-opacity:1"/><stop offset="1" style="stop-color:var(--ix-ground);stop-opacity:0"/></linearGradient></defs>'
    '<rect x="0" y="206" width="420" height="30" fill="url(#ixg)"/>'
    '<circle class="tree" cx="30" cy="190" r="24"/><circle class="tree" cx="54" cy="200" r="18"/><circle class="tree" cx="386" cy="188" r="24"/><circle class="tree" cx="364" cy="200" r="16"/>'
    '<rect class="wall2" x="84" y="158" width="86" height="48"/><rect class="roof" x="78" y="154" width="98" height="6" rx="2"/>'
    '<rect class="wall" x="150" y="128" width="204" height="78"/>'
    '<polygon class="roof" points="132,130 260,106 376,128 374,136 134,138"/>'
    '<line class="led" x1="142" y1="134" x2="368" y2="131"/>'
    '<rect x="222" y="146" width="126" height="60" fill="var(--ix-glass-a)"/><rect x="222" y="146" width="126" height="60" fill="var(--ix-glass-b)" opacity=".45"/>'
    '<line class="mull" x1="253" y1="146" x2="253" y2="206"/><line class="mull" x1="285" y1="146" x2="285" y2="206"/><line class="mull" x1="317" y1="146" x2="317" y2="206"/>'
    '<rect x="162" y="156" width="46" height="50" fill="var(--ix-glass-a)"/><rect x="162" y="156" width="46" height="50" fill="var(--ix-glass-b)" opacity=".45"/>'
    '<rect class="wall2" x="96" y="170" width="62" height="36" rx="2"/><line class="mull" x1="96" y1="182" x2="158" y2="182"/><line class="mull" x1="96" y1="194" x2="158" y2="194"/>'
    '<path class="link" d="M52 122 Q96 150 150 144"/><path class="link" d="M115 78 Q160 100 190 120"/><path class="link" d="M300 72 Q290 100 270 112"/><path class="link" d="M368 120 Q330 130 322 138"/>'
    + _tile(30, 96, _BULB)
    + _tile(94, 38, _WIFI)
    + _tile(286, 22, _CAM)
    + _tile(352, 98, _LOCK)
    + "</svg></div>"
)
