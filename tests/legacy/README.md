# Legacy tests (kept, not run)

These files test code that is no longer in `custom_components/infinitix/`. They are excluded from the
test run by `tests/conftest.py` (`collect_ignore_glob`) and are kept as a record and as a specification
in case the features are restored. They are reported as **Not run**, never as passed.

## test_brands_alarms.py — obsolete, superseded

- Added in `9c90f50` (2026-11-20).
- Its camera tests target `camera_brands.build_stream_url`, which was replaced in `59443ea` (2026-12-04)
  by `rtsp_urls()`. The new API is covered by `tests/test_camera_brands.py`.
- Its three alarm tests are identical copies of the tests in `tests/test_alarms.py`.

Nothing is lost by not running it.

## test_v4.py — features lost in a later upload (decision required)

- Added with the 0.4 work in `de01fea` (2026-11-19): schema v4, scenario scheduling robustness, Free/Pro.
- `6b76e57` (2026-11-22, "Add files via upload") replaced `scenarios.py`, `validation.py`,
  `websocket_api.py` and `storage.py` with versions that did not contain that work.
- Run against the current code (imports stubbed), 4 of its 22 tests pass and 18 fail.

Features present in `de01fea` and absent now:

| Feature | Old symbols | Effect today |
|---|---|---|
| Restart recovery / catch-up | `ScenarioRunner.async_recover`, `previous_occurrence`, `plan_restore` | A scenario whose time passes while Home Assistant is restarting is missed, and the device state is not restored. |
| Double-run protection | `occurrence_key`, `last_fire` | No explicit guard against the same occurrence running twice. |
| Scenario preview / log / status / sources | `infinitix/scenarios/preview`, `/log`, `/status`, `/sources` | Not available (the current frontend does not call them). |
| Free/Pro switch | `infinitix/license/set` | Not available; `features.py` still exists. |
| Display and page validation | `validate_display`, `validate_pages`, `validate_sources` | Not available. |
| Brightness dropped for non-dimmable lights | runner `_execute` | Not verified in the current runner. |

Some of these may have been dropped on purpose; the commit message does not say. Restoring them means porting
them into the current `scenarios.py` (schema version 11), not reverting files.

**Restored (Unreleased):** restart catch-up, rewritten on the current code with a fixed 15-minute window for every
scheduled scenario (`ScenarioRunner.async_recover`, `plan_catchup`; tests in `tests/test_scenario_catchup.py`).
The 0.4 per-scenario `catchup_min` / `restore` options and the long-window state restore were not brought back.
