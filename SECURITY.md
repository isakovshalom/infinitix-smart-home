# Security policy

## Reporting a vulnerability

Please do **not** open a public GitHub issue for a security problem.

Report it privately through GitHub: **Security → Report a vulnerability** on this repository
(GitHub private vulnerability reporting). Include the INFINITIX version, the Home Assistant version,
steps to reproduce and the impact you expect. Do not include real passwords, tokens or customer data.

You should receive an acknowledgement within 7 days. Fixes are released as a new patch version and
listed in `CHANGELOG.md`.

## Supported versions

Only the latest released version receives security fixes.

## Security model (summary)

- Runs inside Home Assistant; uses the signed-in Home Assistant session. No Long-Lived Access Token is requested.
- Administrative WebSocket commands use `require_admin`; device control goes through normal Home Assistant services,
  so Home Assistant's own per-user authorization applies.
- The technician password is stored only as a salted PBKDF2-SHA256 hash.
- Configuration export (`portability.py`) leaves out secrets.
- No cloud dependency for local operation.

## Installer rules

- Never expose port 8123 directly to the internet. Use a VPN for remote technician access.
- Every installation gets its own users and passwords; never reuse a technician password between customers.
- Enable two-factor authentication for administrator users.
- Never copy Home Assistant's `.storage/auth*` files between installations.
