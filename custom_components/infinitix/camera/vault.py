"""Keeps the camera secrets encrypted on the disk (AES-256-GCM).

The key is made on this server and lies in `.cache/`, a folder that Home Assistant leaves out of its backups.  So a backup, or a copy of
`.storage`, holds no readable password.  It does not protect against somebody who controls the running server: that server has to be able
to sign in to the cameras by itself, so it has the key too.  When the key is gone (a restore on another machine), the password is typed again.
"""

from __future__ import annotations

import base64
import os
from pathlib import Path
import secrets
from typing import Any

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from homeassistant.core import HomeAssistant

KEY_FILE = (".cache", "infinitix_camera.key")


class VaultLocked(Exception):
    """What was stored was encrypted with a key that is not here."""


def _load(path: Path, make: bool) -> bytes | None:
    """The key; made only when something is about to be encrypted.  A file that cannot be read raises OSError and is never replaced."""
    try:
        if len(key := path.read_bytes()) == 32:
            return key
        if make:
            path.unlink()  # cut short: nothing can be opened with it any more
    except FileNotFoundError:
        pass
    if not make:
        return None
    path.parent.mkdir(parents=True, exist_ok=True)
    key = secrets.token_bytes(32)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(key)
        f.flush()
        os.fsync(f.fileno())
    return key


class Vault:
    def __init__(self, hass: HomeAssistant) -> None:
        self._hass, self._path = hass, Path(hass.config.path(*KEY_FILE))
        self._aes: AESGCM | None = None

    async def async_open(self, make: bool = False) -> None:
        if self._aes is None and (key := await self._hass.async_add_executor_job(_load, self._path, make)):
            self._aes = AESGCM(key)

    async def async_remove(self) -> None:
        self._aes = None
        await self._hass.async_add_executor_job(lambda: self._path.unlink(missing_ok=True))

    def seal(self, text: str, what: str) -> dict[str, str]:
        """`what` is bound to the result: one secret cannot be passed off as another."""
        nonce = secrets.token_bytes(12)
        return {"sealed": base64.b64encode(nonce + self._aes.encrypt(nonce, text.encode(), what.encode())).decode()}

    def unseal(self, raw: Any, what: str) -> str:
        """Text from before the encryption (0.68.0) comes back as it is."""
        if isinstance(raw, str):
            return raw
        if self._aes is None:
            raise VaultLocked
        try:
            blob = base64.b64decode(raw["sealed"], validate=True)
            return self._aes.decrypt(blob[:12], blob[12:], what.encode()).decode()
        except (InvalidTag, KeyError, TypeError, ValueError) as err:
            raise VaultLocked from err
