"""Tests for validate_branding.py. Run: python3 -m unittest discover -s scripts/branding -v"""
from __future__ import annotations

import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import validate_branding as vb  # noqa: E402

REPO = Path(__file__).resolve().parents[2]


class ValidateBrandingTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp())
        shutil.copytree(REPO / "branding", self.tmp / "branding")
        plugin = self.tmp / vb.PLUGIN_FILE
        plugin.parent.mkdir(parents=True)
        shutil.copy(REPO / vb.PLUGIN_FILE, plugin)
        for source in vb.UPSTREAM_STRINGS:
            (self.tmp / source).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(REPO / source, self.tmp / source)
        self.json_path = self.tmp / "branding" / "infinitix" / "branding.json"
        self.data = json.loads(self.json_path.read_text())

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp)

    def _validate(self, release: bool = False) -> vb.Report:
        self.json_path.write_text(json.dumps(self.data))
        return vb.validate(self.tmp, "infinitix", release)

    def _assert_error(self, report: vb.Report, fragment: str) -> None:
        self.assertTrue(any(fragment in e for e in report.errors), f"no error with '{fragment}' in {report.errors}")

    def test_committed_infinitix_brand_is_valid(self) -> None:
        report = vb.validate(REPO, "infinitix")
        self.assertEqual([], report.errors)

    def test_committed_brand_is_not_release_ready_while_placeholders_remain(self) -> None:
        report = vb.validate(REPO, "infinitix", release=True)
        self._assert_error(report, "placeholder")

    def test_feature_list_is_read_from_gradle_plugin(self) -> None:
        features = vb.known_features(REPO)
        self.assertIn("kioskMode", features)
        self.assertIn("qrProvisioning", features)
        self.assertEqual(len(features), len(set(features)))

    def test_every_committed_feature_flag_is_known_to_gradle_plugin(self) -> None:
        self.assertTrue(set(self.data["features"]) <= set(vb.known_features(REPO)))

    def test_unknown_feature_flag_is_rejected(self) -> None:
        self.data["features"]["teleport"] = True
        self._assert_error(self._validate(), "unknown feature flag 'teleport'")

    def test_non_boolean_feature_flag_is_rejected(self) -> None:
        self.data["features"]["kioskMode"] = "yes"
        self._assert_error(self._validate(), "must be true or false")

    def test_invalid_application_id_is_rejected(self) -> None:
        self.data["identity"]["applicationId"] = "infinitix"
        self._assert_error(self._validate(), "not a valid Android application id")

    def test_home_assistant_namespace_is_rejected(self) -> None:
        self.data["identity"]["applicationId"] = "io.homeassistant.companion.android"
        self._assert_error(self._validate(), "Home Assistant namespace")

    def test_home_assistant_trademark_in_app_name_is_rejected(self) -> None:
        self.data["identity"]["appName"] = "Home Assistant Pro"
        self._assert_error(self._validate(), "trademark")

    def test_brand_id_must_match_folder(self) -> None:
        self.data["brandId"] = "other"
        self._assert_error(self._validate(), "must equal folder name")

    def test_http_privacy_policy_is_rejected(self) -> None:
        self.data["support"]["privacyPolicyUrl"] = "http://infinitix.co.il/privacy"
        self._assert_error(self._validate(), "support.privacyPolicyUrl must use https://")

    def test_http_default_server_is_allowed_with_warning(self) -> None:
        self.data["server"]["defaultServerUrl"] = "http://192.168.1.50:8123"
        report = self._validate()
        self.assertEqual([], report.errors)
        self.assertTrue(any("plain http://" in w for w in report.warnings))

    def test_server_url_without_scheme_is_rejected(self) -> None:
        self.data["server"]["defaultServerUrl"] = "192.168.1.50:8123"
        self._assert_error(self._validate(), "defaultServerUrl must start with")

    def test_dashboard_path_must_be_absolute(self) -> None:
        self.data["server"]["defaultDashboardPath"] = "infinitix/home"
        self._assert_error(self._validate(), "must start with '/'")

    def test_color_out_of_sync_with_xml_is_rejected(self) -> None:
        self.data["colors"]["primary"] = "#000000"
        self._assert_error(self._validate(), "differs from @color/brand_primary")

    def test_malformed_color_is_rejected(self) -> None:
        self.data["colors"]["accent"] = "cyan"
        self._assert_error(self._validate(), "must be #RRGGBB")

    def test_app_name_must_match_string_overlay(self) -> None:
        self.data["identity"]["appName"] = "INFINITIX"
        self._assert_error(self._validate(), "app_name")

    def test_missing_asset_is_rejected(self) -> None:
        self.data["assets"]["primaryLogo"] = "logos/export/missing.svg"
        self._assert_error(self._validate(), "assets.primaryLogo file not found")

    def test_default_language_must_be_supported(self) -> None:
        self.data["localization"]["defaultLanguage"] = "fr"
        self._assert_error(self._validate(), "supportedLanguages")

    def test_firebase_mock_must_cover_new_application_id(self) -> None:
        self.data["identity"]["applicationId"] = "com.infinitix.other"
        self._assert_error(self._validate(), "no client for com.infinitix.other")

    def test_release_requires_push_relay(self) -> None:
        self.data["support"]["email"] = "support@infinitix.co.il"
        self.data["support"]["phone"] = "+972-3-000-0000"
        self.data["support"]["privacyPolicyUrl"] = "https://infinitix.co.il/privacy"
        self.data["support"]["termsUrl"] = "https://infinitix.co.il/terms"
        report = self._validate(release=True)
        self._assert_error(report, "push.relayUrl is empty")
        self.data["push"]["relayUrl"] = "https://push.infinitix.co.il/api/sendPush/android/v1"
        self.assertEqual([], self._validate(release=True).errors)

    def test_upstream_string_without_override_is_rejected(self) -> None:
        rebrand = self.tmp / "branding" / "infinitix" / "res" / "values" / "strings_rebrand.xml"
        lines = [l for l in rebrand.read_text().splitlines() if 'name="biometric_title"' not in l]
        rebrand.write_text("\n".join(lines))
        self._assert_error(self._validate(), "'biometric_title' names Home Assistant and has no brand override")

    def test_override_naming_home_assistant_is_rejected(self) -> None:
        rebrand = self.tmp / "branding" / "infinitix" / "res" / "values" / "strings_rebrand.xml"
        rebrand.write_text(rebrand.read_text().replace("INFINITIX is locked", "Home Assistant is locked"))
        self._assert_error(self._validate(), "brand string 'biometric_title' (values) names Home Assistant")

    def test_invalid_brand_folder_name_is_rejected(self) -> None:
        self._assert_error(vb.validate(self.tmp, "Bad-Brand"), "not a valid brand id")


if __name__ == "__main__":
    unittest.main()
