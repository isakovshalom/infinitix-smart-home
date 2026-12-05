#!/usr/bin/env python3
"""Generate INFINITIX overrides for every upstream string that names Home Assistant.

INFINITIX fork addition. Reads the English string files of :common and writes
branding/infinitix/res/values/strings_rebrand.xml, which the `infinitix` variants use instead of
the upstream text. Re-run after every upstream sync; validate_branding.py fails while any upstream
string naming Home Assistant has no override.

Usage: python3 scripts/branding/rebrand_strings.py [repo_root]
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

SOURCES = ("common/src/main/res/values/strings.xml", "common/src/main/res/values/strings_changelog.xml")
OUTPUT = "branding/infinitix/res/values/strings_rebrand.xml"
# "Home Assistant" with a normal or a no-break space (written as   in the resource files)
HA = r"Home(?: |\\u00A0)Assistant"
HA_PATTERN = re.compile(HA)
STRING_RE = re.compile(r'<string name="(?P<name>[^"]+)"(?P<attrs>[^>]*)>(?P<text>.*?)</string>', re.S)

# Hand-written text where a mechanical replacement would read badly or say something untrue.
OVERRIDES = {
    "app_name": None,  # set in strings.xml from branding.json
    "welcome_home_assistant_title": "INFINITIX\\u00A0Pro",
    "welcome_hass": "Welcome to INFINITIX Pro!",
    "welcome_details": "Control your INFINITIX smart home from anywhere.\\n\\nLights, climate, shutters, "
                       "security and more, with local control and privacy first.",
    "welcome_connect_to_ha": "Connect to my smart-home server",
    "home_assistant_branding_icon_content_description": "INFINITIX logo",
    "sensor_privacy": "You have full control over your data. When enabled, sensor data is only sent to your "
                      "own smart-home server. It is never shared with third parties.",
    "location_secure_connection_hint": "This data will never be shared with third parties.",
    "show_share_logs_summary": "Sharing logs with INFINITIX support helps solve issues. Please share the logs "
                               "only if INFINITIX support asked you to do so",
    "input_cloud": "Use cloud link",
    "no_assist_support": "Your server must run version %1$s or newer and have the %2$s integration enabled",
    "connection_check_home_assistant": "Smart-home server verification",
    "connection_check_home_assistant_success": "Verified as a compatible smart-home server",
    "connection_check_error_not_home_assistant": "Server is not a compatible smart-home server",
    "connection_error_discord_content_description": "Community chat",
    "connection_error_documentation_content_description": "Documentation",
    "connection_error_forum_content_description": "Community forum",
    "connection_error_github_content_description": "Source code",
    "local_first_content": "Your smart home is only accessible on your home network. To control it from "
                           "anywhere, you can set up remote access later in your settings.\\n\\nFor now, "
                           "you\\'re securely connected to your local network.",
    "security_vulnerably_message": None,  # generic rule below
}

# Applied in order to every other string. The server is called "smart-home server", the app "INFINITIX".
RULES = [
    (HA + r"\\nCompanion app", "INFINITIX Pro"),
    (HA + r" Companion", "INFINITIX Pro"),
    (r"(?:the )?" + HA + r" app\b", "the INFINITIX app"),
    (r"(?:your )?" + HA + r" (?:server|instance|system)", "your smart-home server"),
    (r"(?:the )?" + HA + r" (?:server)", "the smart-home server"),
    (HA + r" (?:address|URL)", "server address"),
    (r"(?:the )?" + HA + r" team", "INFINITIX support"),
    (r"(?:a )?" + HA + r" developer", "INFINITIX support"),
    (r"(?:the )?" + HA + r" project", "INFINITIX"),
    (r"(?:the )?" + HA + r" (?:certificate|Hostname certificate)", "the server certificate"),
    (r"Your version of " + HA, "Your smart-home server version"),
    (r"(?:to|with|from|on|reach|loading|of) " + HA, None),  # handled by the generic rule, kept for clarity
    (HA, "INFINITIX"),
]


def rebrand(text: str) -> str:
    for pattern, replacement in RULES:
        if replacement is not None:
            text = re.sub(pattern, replacement, text)
    text = re.sub(r"\b([Tt])he the\b", r"\1he", text)
    text = re.sub(r"\b([Yy])our your\b", r"\1our", text)
    text = re.sub(r"\bThe your\b", "Your", text)
    text = re.sub(r"\bthe your\b", "your", text)
    return text[:1].upper() + text[1:]


def branded_strings(root: Path) -> dict[str, tuple[str, str]]:
    """Upstream strings naming Home Assistant: name -> (attributes, text)."""
    found: dict[str, tuple[str, str]] = {}
    for source in SOURCES:
        for m in STRING_RE.finditer((root / source).read_text(encoding="utf-8")):
            if HA_PATTERN.search(m["text"]):
                found[m["name"]] = (m["attrs"], m["text"])
    return found


def main() -> int:
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2]
    lines = [
        '<?xml version="1.0" encoding="utf-8"?>',
        "<!-- Generated by scripts/branding/rebrand_strings.py from the upstream :common strings. Do not edit:",
        "     change OVERRIDES / RULES in the script and re-run it. -->",
        '<resources xmlns:tools="http://schemas.android.com/tools" tools:ignore="UnusedResources,MissingTranslation">',
    ]
    count = 0
    for name, (attrs, text) in sorted(branded_strings(root).items()):
        if name in OVERRIDES and OVERRIDES[name] is None and name == "app_name":
            continue
        new_text = OVERRIDES.get(name) or rebrand(text)
        if HA_PATTERN.search(new_text):
            raise SystemExit(f"{name}: still names Home Assistant after rebranding")
        lines.append(f'    <string name="{name}"{attrs}>{new_text}</string>')
        count += 1
    lines.append("</resources>")
    out = root / OUTPUT
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{out.relative_to(root)}: {count} strings")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
