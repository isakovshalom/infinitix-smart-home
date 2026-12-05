#!/usr/bin/env python3
"""Validate a white-label brand folder (branding/<brand>/).

INFINITIX fork addition. Mirrors the checks of WhiteLabelBrandConventionPlugin and adds checks
the Gradle plugin does not do (colour token sync, assets, Firebase mock, placeholders).

Usage:
  python3 scripts/branding/validate_branding.py [--brand infinitix] [--release] [--root REPO]

--release additionally fails on placeholder values and on settings a store release needs
(push relay URL). Exit code 0 = valid, 1 = errors found.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path

PLACEHOLDER = "PLACEHOLDER"
SCHEMA_VERSION = 1
BRAND_ID_RE = re.compile(r"^[a-z][a-z0-9]*$")
APP_ID_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$")
LANG_RE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$")
COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PLUGIN_FILE = "build-logic/convention/src/main/kotlin/WhiteLabelBrandConventionPlugin.kt"
VARIANT_SUFFIXES = ("", ".debug", ".minimal", ".minimal.debug")

# branding.json "colors" key -> Android colour resource name in res/values/brand_colors.xml
COLOR_TOKENS = {
    "primary": "brand_primary",
    "accent": "brand_accent",
    "backgroundDark": "brand_background_dark",
    "surfaceDark": "brand_surface_dark",
    "backgroundLight": "brand_background_light",
    "textOnDark": "brand_text_on_dark",
    "textSecondary": "brand_text_secondary",
}
HTTPS_FIELDS = (("support", "website"), ("support", "privacyPolicyUrl"), ("support", "termsUrl"),
                ("push", "relayUrl"), ("push", "rateLimitUrl"))
RELEASE_REQUIRED = (("support", "email"), ("support", "privacyPolicyUrl"), ("push", "relayUrl"))


@dataclass
class Report:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def error(self, msg: str) -> None:
        self.errors.append(msg)

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)


def known_features(root: Path) -> list[str]:
    """Feature flag names declared in FEATURE_DEFAULTS of the Gradle plugin."""
    source = (root / PLUGIN_FILE).read_text()
    block = re.search(r"FEATURE_DEFAULTS[^=]*=\s*linkedMapOf\((.*?)\n\)", source, re.S)
    if not block:
        raise ValueError(f"FEATURE_DEFAULTS not found in {PLUGIN_FILE}")
    return re.findall(r'"(\w+)" to (?:true|false)', block.group(1))


def _section(data: dict, name: str) -> dict:
    value = data.get(name, {})
    return value if isinstance(value, dict) else {}


def _check_identity(data: dict, brand: str, report: Report) -> None:
    if data.get("schemaVersion") != SCHEMA_VERSION:
        report.error(f"schemaVersion must be {SCHEMA_VERSION}")
    if data.get("brandId") != brand:
        report.error(f"brandId '{data.get('brandId')}' must equal folder name '{brand}'")
    identity = _section(data, "identity")
    for key in ("appName", "companyName", "applicationId", "attribution"):
        if not str(identity.get(key, "")).strip():
            report.error(f"identity.{key} is required")
    app_id = identity.get("applicationId", "")
    if app_id and not APP_ID_RE.match(app_id):
        report.error(f"identity.applicationId '{app_id}' is not a valid Android application id")
    if app_id.startswith("io.homeassistant"):
        report.error("identity.applicationId must not use the Home Assistant namespace")
    if "home assistant" in str(identity.get("appName", "")).lower():
        report.error("identity.appName must not contain the Home Assistant trademark")


def _check_urls_and_values(data: dict, report: Report) -> None:
    for section, key in HTTPS_FIELDS:
        value = str(_section(data, section).get(key, ""))
        if value and not value.startswith("https://"):
            report.error(f"{section}.{key} must use https://")
    server = _section(data, "server")
    url = str(server.get("defaultServerUrl", ""))
    if url and not url.startswith(("https://", "http://")):
        report.error("server.defaultServerUrl must start with http:// or https://")
    if url.startswith("http://"):
        report.warn("server.defaultServerUrl uses plain http://; only acceptable for a LAN-only installation")
    path = str(server.get("defaultDashboardPath", ""))
    if path and not path.startswith("/"):
        report.error("server.defaultDashboardPath must start with '/'")
    email = str(_section(data, "support").get("email", ""))
    if email and PLACEHOLDER not in email and not EMAIL_RE.match(email):
        report.error(f"support.email '{email}' is not a valid address")
    localization = _section(data, "localization")
    lang = str(localization.get("defaultLanguage", ""))
    if lang and not LANG_RE.match(lang):
        report.error(f"localization.defaultLanguage '{lang}' is not a language tag")
    supported = localization.get("supportedLanguages", [])
    if lang and supported and lang not in supported:
        report.error("localization.defaultLanguage must be listed in supportedLanguages")


def _check_features(data: dict, features: list[str], report: Report) -> None:
    flags = _section(data, "features")
    for name, value in flags.items():
        if name not in features:
            report.error(f"unknown feature flag '{name}' (known: {', '.join(features)})")
        elif not isinstance(value, bool):
            report.error(f"feature flag '{name}' must be true or false")


def _check_colors(data: dict, brand_dir: Path, report: Report) -> None:
    colors = _section(data, "colors")
    xml_file = brand_dir / "res" / "values" / "brand_colors.xml"
    if not xml_file.is_file():
        report.error(f"missing {xml_file}")
        return
    xml_colors = {e.get("name"): (e.text or "").strip() for e in ET.parse(xml_file).getroot().iter("color")}
    for key, resource in COLOR_TOKENS.items():
        value = str(colors.get(key, ""))
        if not COLOR_RE.match(value):
            report.error(f"colors.{key} '{value}' must be #RRGGBB or #RRGGBBAA")
        elif xml_colors.get(resource, "").upper() != value.upper():
            report.error(f"colors.{key} {value} differs from @color/{resource} {xml_colors.get(resource)} in brand_colors.xml")


def _check_resources(data: dict, brand_dir: Path, report: Report) -> None:
    strings_file = brand_dir / "res" / "values" / "strings.xml"
    if not strings_file.is_file():
        report.error(f"missing {strings_file}")
        return
    strings = {e.get("name"): (e.text or "") for e in ET.parse(strings_file).getroot().iter("string")}
    app_name = _section(data, "identity").get("appName")
    if strings.get("app_name") != app_name:
        report.error(f"res/values/strings.xml app_name '{strings.get('app_name')}' must equal identity.appName '{app_name}'")
    for name, path in _section(data, "assets").items():
        if not (brand_dir / path).is_file():
            report.error(f"assets.{name} file not found: {path}")


def _check_firebase_mock(data: dict, brand_dir: Path, report: Report) -> None:
    mock = brand_dir / "firebase" / "mock-google-services.json"
    if not mock.is_file():
        report.warn(f"no {mock.relative_to(brand_dir)}; CI builds of the full flavor need a google-services.json")
        return
    packages = {c["client_info"]["android_client_info"]["package_name"] for c in json.loads(mock.read_text())["client"]}
    app_id = _section(data, "identity").get("applicationId", "")
    for suffix in VARIANT_SUFFIXES:
        if f"{app_id}{suffix}" not in packages:
            report.error(f"mock-google-services.json has no client for {app_id}{suffix}")


UPSTREAM_STRINGS = ("common/src/main/res/values/strings.xml", "common/src/main/res/values/strings_changelog.xml")
UPSTREAM_BRAND_RE = re.compile(r"Home(?: |\\u00A0)Assistant|Open Home Foundation")
STRING_TAG_RE = re.compile(r'<string name="([^"]+)"[^>]*>(.*?)</string>', re.S)


def _check_no_upstream_branding(root: Path, brand_dir: Path, report: Report) -> None:
    """Every upstream string naming Home Assistant must be overridden, and no override may name it."""
    overlay: dict[str, str] = {}
    for xml_file in sorted((brand_dir / "res").glob("values*/*.xml")):
        strings = dict(STRING_TAG_RE.findall(xml_file.read_text(encoding="utf-8")))
        for name, text in strings.items():
            if UPSTREAM_BRAND_RE.search(text):
                report.error(f"brand string '{name}' ({xml_file.parent.name}) names Home Assistant / Open Home Foundation")
        if xml_file.parent.name == "values":
            overlay.update(strings)
    for source in UPSTREAM_STRINGS:
        path = root / source
        if not path.is_file():
            continue
        for name, text in STRING_TAG_RE.findall(path.read_text(encoding="utf-8")):
            if UPSTREAM_BRAND_RE.search(text) and name not in overlay:
                report.error(f"upstream string '{name}' names Home Assistant and has no brand override "
                             "(run scripts/branding/rebrand_strings.py)")


def _placeholders(data: object, prefix: str = "") -> list[str]:
    if isinstance(data, dict):
        return [p for k, v in data.items() for p in _placeholders(v, f"{prefix}{k}.")]
    if isinstance(data, str) and PLACEHOLDER in data:
        return [prefix.rstrip(".")]
    return []


def _check_release(data: dict, report: Report, release: bool) -> None:
    placeholders = _placeholders(data)
    missing = [f"{s}.{k}" for s, k in RELEASE_REQUIRED if not str(_section(data, s).get(k, "")).strip()]
    for item in placeholders:
        (report.error if release else report.warn)(f"{item} is still a placeholder")
    for item in missing:
        (report.error if release else report.warn)(f"{item} is empty (required for a store release)")


def validate(root: Path, brand: str, release: bool = False) -> Report:
    report = Report()
    brand_dir = root / "branding" / brand
    if not BRAND_ID_RE.match(brand):
        report.error(f"'{brand}' is not a valid brand id")
        return report
    try:
        data = json.loads((brand_dir / "branding.json").read_text())
    except (OSError, json.JSONDecodeError) as exc:
        report.error(f"cannot read branding.json: {exc}")
        return report
    _check_identity(data, brand, report)
    _check_urls_and_values(data, report)
    _check_features(data, known_features(root), report)
    _check_colors(data, brand_dir, report)
    _check_resources(data, brand_dir, report)
    _check_firebase_mock(data, brand_dir, report)
    _check_no_upstream_branding(root, brand_dir, report)
    _check_release(data, report, release)
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--brand", default="infinitix")
    parser.add_argument("--release", action="store_true")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    args = parser.parse_args(argv)
    report = validate(args.root, args.brand, args.release)
    for w in report.warnings:
        print(f"WARNING: {w}")
    for e in report.errors:
        print(f"ERROR: {e}")
    status = "FAILED" if report.errors else "OK"
    print(f"branding/{args.brand}: {status} ({len(report.errors)} errors, {len(report.warnings)} warnings)")
    return 1 if report.errors else 0


if __name__ == "__main__":
    sys.exit(main())
