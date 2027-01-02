"""Repository hygiene: one version everywhere, valid JSON, complete translations, no secrets in tracked files."""

from __future__ import annotations

import json
from pathlib import Path
import re
import subprocess

import pytest

ROOT = Path(__file__).resolve().parent.parent
COMPONENT = ROOT / "custom_components" / "infinitix"

# Files that intentionally contain fake credentials (unit-test inputs) or a fake demo token.
SECRET_ALLOWLIST = {
    "tests/test_camera_brands.py",
    "tests/test_repo_hygiene.py",
    "custom_components/infinitix/frontend/demo/demo.js",
}
FORBIDDEN_NAMES = re.compile(r"(^|/)(secrets\.yaml|\.env|[^/]*\.(pem|key|p12|pfx)|auth|auth_provider\.homeassistant|onboarding)$")
SECRET_PATTERNS = {
    "private key": re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    "JWT / HA access token": re.compile(r"\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\."),
    "RTSP URL with credentials": re.compile(r"rtsp://[^\s:/@\"']+:[^\s@\"']+@"),
    "hard-coded password": re.compile(r"""\b(password|passwd|pw)\s*=\s*["'][^"'\s]{6,}["']""", re.I),
    "GitHub token": re.compile(r"\bgh[pousr]_[A-Za-z0-9]{30,}"),
}


def _tracked_files() -> list[str]:
    try:
        out = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        return [line for line in out.splitlines() if line]
    except (OSError, subprocess.CalledProcessError):
        return [str(p.relative_to(ROOT)) for p in ROOT.rglob("*") if p.is_file() and ".git" not in p.parts]


def _keys(data: dict, prefix: str = "") -> set[str]:
    out: set[str] = set()
    for key, value in data.items():
        out |= _keys(value, f"{prefix}{key}.") if isinstance(value, dict) else {prefix + key}
    return out


def test_nothing_but_our_own_files_is_shipped():
    """Once packages that a tool had downloaded were committed along with the browser code, and made the release three times as large."""
    allowed = {".css", ".html", ".js", ".json", ".jpg", ".md", ".png", ".py", ".svg", ".txt", ".webp", ".woff2", ".yaml"}
    shipped = [f for f in _tracked_files() if f.startswith("custom_components/")]
    strange = [f for f in shipped if Path(f).suffix not in allowed and "LICENSE" not in f and "OFL" not in f]
    assert not strange, strange
    assert {Path(f).suffix for f in shipped if "/frontend/js/" in f} <= {".js"}


def test_one_version_everywhere():
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    assert re.fullmatch(r"\d+\.\d+\.\d+", version), f"VERSION is not MAJOR.MINOR.PATCH: {version!r}"
    manifest = json.loads((COMPONENT / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["version"] == version, "manifest.json version differs from VERSION"
    const = (COMPONENT / "const.py").read_text(encoding="utf-8")
    match = re.search(r'^FRONTEND_VERSION\s*=\s*"([^"]+)"', const, re.M)
    assert match and match.group(1) == version, "const.FRONTEND_VERSION differs from VERSION"
    # the browser code keeps a fallback copy (demo page); a stale one once showed an old version number on screen
    js = (COMPONENT / "frontend" / "js" / "settings.js").read_text(encoding="utf-8")
    js_match = re.search(r'^const FRONTEND_VERSION = "([^"]+)"', js, re.M)
    assert js_match and js_match.group(1) == version, "frontend/js/settings.js FRONTEND_VERSION differs from VERSION"


def test_manifest_fields():
    manifest = json.loads((COMPONENT / "manifest.json").read_text(encoding="utf-8"))
    for key in ("domain", "name", "version", "documentation", "codeowners", "config_flow", "iot_class", "integration_type"):
        assert key in manifest, f"manifest.json lacks {key}"
    assert manifest["domain"] == "infinitix" == COMPONENT.name


@pytest.mark.parametrize("path", [p for p in _tracked_files() if p.endswith(".json")])
def test_json_is_valid(path):
    json.loads((ROOT / path).read_text(encoding="utf-8"))


def test_translations_have_the_same_keys():
    strings = _keys(json.loads((COMPONENT / "strings.json").read_text(encoding="utf-8")))
    for lang in ("en", "he"):
        keys = _keys(json.loads((COMPONENT / "translations" / f"{lang}.json").read_text(encoding="utf-8")))
        assert keys == strings, f"{lang}.json: missing {sorted(strings - keys)}, extra {sorted(keys - strings)}"


def test_no_forbidden_files_are_tracked():
    bad = [p for p in _tracked_files() if FORBIDDEN_NAMES.search(p) or p.startswith(".storage/")]
    assert not bad, f"secret-bearing files are tracked: {bad}"


def test_no_secrets_in_tracked_files():
    findings = []
    for path in _tracked_files():
        if path in SECRET_ALLOWLIST or path.startswith("tests/legacy/"):
            continue
        try:
            text = (ROOT / path).read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue  # binary (fonts, images)
        for label, pattern in SECRET_PATTERNS.items():
            if label == "hard-coded password" and path.startswith("tests/"):
                continue  # unit tests use throw-away passwords as inputs; keys, tokens and RTSP URLs are still checked
            for match in pattern.finditer(text):
                line = text.count("\n", 0, match.start()) + 1
                findings.append(f"{path}:{line}: {label}")  # the value itself is never printed
    assert not findings, "possible secrets:\n" + "\n".join(findings)
