# INFINITIX Smart Home for Home Assistant

A custom integration that builds a modern dashboard (Hebrew RTL default, English, Russian) from your areas and
entities, with an in-UI setup wizard. No YAML, no Node.js, runs locally.

- Install: Marketplace "Add from link" (HA 2026.11+), HACS custom repository (older HA), or ZIP → `config/custom_components/infinitix/`, restart HA.
- Add: Settings → Devices & services → Add integration → INFINITIX Smart Home; open **INFINITIX** in the sidebar.
- Hebrew guide: [docs/GUIDE_HE.md](docs/GUIDE_HE.md) · Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) ·
  Tests and limitations: [docs/TEST_REPORT.md](docs/TEST_REPORT.md)
- Tested with Home Assistant 2026.2.3 and 2026.11.1 (see docs/TEST_REPORT.md).
- 0.2.0: language choice, ONVIF camera adding (via HA's own ONVIF flow), 4 layouts, scenarios (Shabbat timer, sunrise/sunset,
  Jewish calendar) and a shopping-list card. Real vs. unverified: see docs/TEST_REPORT.md.
- Tests: `pip install -r requirements_test.txt && pytest`.
- Tests: `make install-test && make test` (Python + frontend). Release checklist: [docs/RELEASE_CHECKLIST_HE.md](docs/RELEASE_CHECKLIST_HE.md).
- Version: `VERSION` is the single source of truth. Changes: [CHANGELOG.md](CHANGELOG.md). Security reports: [SECURITY.md](SECURITY.md).

## License

INFINITIX code: [Apache License 2.0](LICENSE). The INFINITIX name and logos are trademarks of INFINITIX and are not
licensed (see [NOTICE](NOTICE)). Third-party components: [LICENSES.md](LICENSES.md).

INFINITIX PRO is an independent smart-home solution built using open-source components. Home Assistant is a project
of the Open Home Foundation. INFINITIX is not affiliated with or endorsed by the Open Home Foundation.
