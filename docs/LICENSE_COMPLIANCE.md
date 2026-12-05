# Apache License 2.0 compliance

INFINITIX Pro is a modified version of the Home Assistant Companion for Android
(https://github.com/home-assistant/android), which is licensed under the Apache License 2.0.
INFINITIX's own changes are licensed under the same license. This is how each obligation of
section 4 of the license is met, and how it is enforced.

| Obligation | How it is met | Enforced by |
|---|---|---|
| 4(a) Give recipients a copy of the license | `LICENSE.md` (unchanged Apache 2.0 text) in the source; full license text shown in the app under Settings > Licenses | `check_apache_compliance.py` |
| 4(b) Modified files carry prominent change notices | First line `Modified by INFINITIX (2026): …` in every changed upstream file; list in `docs/MODIFIED_UPSTREAM_FILES.md` | `check_apache_compliance.py` (fails on a missing notice or an outdated list) |
| 4(c) Keep all copyright, patent, trademark and attribution notices | Upstream files are never deleted; no copyright/license line is removed | `check_apache_compliance.py` |
| 4(d) Pass on attribution (NOTICE) | `NOTICE` at the repository root; in the app, Settings > Licenses lists "Home Assistant Companion for Android (original work)" under Apache-2.0 | `check_apache_compliance.py` |
| 6 Trademarks | No Home Assistant / Open Home Foundation name or logo is used as branding; the names appear only to describe the origin of the work (NOTICE, licenses screen) | `validate_branding.py` (no upstream brand name in app strings) |

Third-party libraries keep their own licenses; the app lists each one with its license under
Settings > Licenses (generated at build time by the AboutLibraries Gradle plugin).

## When changing an upstream file

1. Add as its first line a comment `Modified by INFINITIX (2026): <what changed>`.
2. Run `python3 scripts/legal/check_apache_compliance.py --write` and commit the updated list.
3. Never delete an upstream file or remove a copyright/license line; override or disable instead.

## After syncing with upstream

Move the `upstream-base-*` tag to the new upstream commit (see the upstream sync guide), update
`UPSTREAM_BASE` in `.github/workflows/infinitix-build.yml` to that commit, then run the check again.

This document describes the engineering measures; it is not legal advice.
