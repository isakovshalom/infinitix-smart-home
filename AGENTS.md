# Working on this repository (people and AI agents)

- Communicate with the owner in Hebrew. Code, file names, commits and technical comments in English.
- Domain stays `infinitix`. Do not rename it.
- `VERSION` is the single source of truth; keep `manifest.json`, `const.FRONTEND_VERSION` and the fallback `FRONTEND_VERSION` in `frontend/js/settings.js` equal to it.
  Add a `CHANGELOG.md` entry and a `docs/TEST_REPORT.md` section for every released version.
- Run `make test` before every commit. Report results as passed / failed / not run / blocked; never claim a test ran when it did not.
- This repository is public: never commit customer data, backups, `.storage/` files, keys, tokens or real passwords.
- Never push, publish a release, write to a physical disk or run destructive Git commands without the owner's approval.
- Do not patch Home Assistant's compiled frontend; do not use the Home Assistant logo.
- Upload whole files only on top of the latest `main`: an upload made from an older copy silently removed the 0.4
  scenario recovery work (see `tests/legacy/README.md`).
