# INFINITIX Smart Home – architecture

## Decision: Custom Panel (not a Lovelace dashboard)

Checked against HA 2026.2.3 (`panel_custom`, `websocket_api`, `Store`, config/options flow):

| Requirement | Custom Panel (`panel_custom`) | Lovelace dashboard |
|---|---|---|
| Rich first-run wizard, drag/reorder, entity picker | full control | not possible (cards only) |
| Server-side admin protection | own WS commands with `require_admin` | none for custom logic |
| Per-home mapping + export/import | own versioned `Store` | not designed for it |
| Auto-build from areas/entities | computed at runtime | needs generated YAML/JSON |
| Packaged, no Node/CLI for the user | static files served by the integration | needs resources + cards |

Lovelace custom cards are therefore **not used** (the `home-assistant-card` skill is not applicable).
HA's own `hass` object is used by the panel: the logged-in session authorizes every service call
(`hass.callService`), so no Long-Lived Access Token is ever requested.

## Layout
- `custom_components/infinitix/` – config flow (single entry) + options flow, panel registration,
  versioned storage (`.storage/infinitix.config`, schema v1, pre-migration backup, refuses downgrade),
  `discovery.py`/`classify.py` (areas, devices, entities → card types, capabilities, confidence),
  `portability.py` (export without secrets, import with room/entity re-mapping), `validation.py`,
  `websocket_api.py` (admin-only: scan, save, wizard progress, import/export, registry subscription).
- `frontend/` – plain ES modules (no build step, no Node), served from `/infinitix_static/`, no external requests.
  Design tokens live in `js/styles.js` (`:host` / `:host(.dark)`), strings in `js/i18n.js` (he default, en).
- `frontend/demo/` – clearly marked DEMO page with a fixture (not connected to HA).

## Security model
- Read commands return only entities the user may read; admin commands use `require_admin`.
- Control uses normal HA services → authorized by HA per user/entity.
- Scan and preview never call services (card `inert` in preview).

## INFINITIX PRO deployment layers (decided 2026-12-11)

| Layer | What | Where |
|---|---|---|
| A | Official Home Assistant OS, Generic x86-64, UEFI, unmodified. Secure Boot off unless officially supported. | Downloaded from Home Assistant at install time; never repackaged. |
| B | This integration, domain `infinitix` (kept; not renamed to `infinitix_pro`, because renaming would orphan existing installs and `.storage/infinitix.config`). PRO features are added to it. | `custom_components/infinitix/` |
| C | Provisioning: technician USB workflow, provisioning package, secrets scan, validation, release tooling. | `provisioning/`, `installer-usb/`, `docs/` (Phase 3–4) |
| D | Custom HAOS build | **Deferred.** No requirement needs OS-level changes; a custom build loses official OTA updates and needs RAUC key management. |

Decisions:
- **Dashboard:** the existing Custom Panel stays (see the decision above); the "INFINITIX PRO" Lovelace dashboard
  created from the technician settings wraps it. No Lovelace view set is generated.
- **Golden Template = provisioning package, not a full Home Assistant backup.** A full backup contains
  `.storage/auth*` (users, refresh tokens) and must never be copied between customers. The package is built from
  the existing secret-free export (`portability.py`) plus reusable Home Assistant packages, and is scanned for
  secrets before release.
- **Public repository.** This repository is public (required for Marketplace/HACS). Customer-specific files,
  backups and keys never enter it; `.gitignore` blocks the common names and `tests/test_repo_hygiene.py` scans for
  secret patterns.
- **Version:** the single source of truth is `VERSION`; `manifest.json`, `const.FRONTEND_VERSION` and the fallback in `frontend/js/settings.js` must match.
