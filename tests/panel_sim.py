"""A stand-in for a wall panel: the panel's side of the pairing conversation, written from the protocol, not from panel_pairing.py's helpers."""

import json
import secrets
from hashlib import sha256

from aiohttp import web
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class PanelSim:
    def __init__(self, panel_id="a1b2c3"):
        self.id, self.approved, self.refused, self.expired = panel_id, False, False, False
        self.code = self.login = self.name = None
        self.finishes = 0
        self.on_login = None
        self.seen = []  # everything that went over the wire, as text

    def app(self):
        app = web.Application()
        for step in ("start", "reveal", "finish"):
            app.router.add_post(f"/pair/{step}", self._logged(getattr(self, step)))
        return app

    def _logged(self, handler):
        async def run(request):
            self.seen.append(await request.text())
            return await handler(json.loads(self.seen[-1]))

        return run

    async def start(self, d):
        self.commit, self.name = d["commit"], d["name"]
        self._private, self.nonce = X25519PrivateKey.generate(), secrets.token_bytes(16)
        self.pk = self._private.public_key().public_bytes_raw()
        return web.json_response({"id": self.id, "pk": self.pk.hex(), "nonce": self.nonce.hex()})

    async def reveal(self, d):
        pk, nonce = bytes.fromhex(d["pk"]), bytes.fromhex(d["nonce"])
        if sha256(b"infinitix-commit" + pk + nonce).hexdigest() != self.commit:
            return web.json_response({}, status=400)
        shared = self._private.exchange(X25519PublicKey.from_public_bytes(pk))
        self.transcript = sha256(b"infinitix-pair-1" + pk + self.pk + nonce + self.nonce).digest()
        self.key = sha256(b"infinitix-key" + shared + self.transcript).digest()
        n = int.from_bytes(sha256(b"infinitix-code" + shared + self.transcript).digest()[:4], "big") % 1000000
        self.code = f"{n:06d}"
        return web.json_response({})

    async def finish(self, d):
        self.finishes += 1
        plain = AESGCM(self.key).decrypt(bytes.fromhex(d["iv"]), bytes.fromhex(d["data"]) + bytes.fromhex(d["tag"]), self.transcript)
        if self.refused:
            return web.json_response({"state": "refused"})
        if self.expired:
            return web.json_response({"state": "expired"})
        if not self.approved:
            return web.json_response({"state": "wait"})
        self.login = json.loads(plain)
        if self.on_login:
            await self.on_login(self.login)
        return web.json_response({"state": "ok"})
