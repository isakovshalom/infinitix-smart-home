"""A knob in Python: the other side of docs/KNOB_PROTOCOL.md, written from the document."""

import hashlib
import hmac
import json
import os

from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

mac = lambda key, *p: hmac.new(key, b"".join(p), hashlib.sha256).digest()  # noqa: E731


class Knob:
    def __init__(self, client, knob_id="a0b1c2d3e4f5"):
        self.client, self.id, self.key = client, knob_id, None

    async def _open(self, **kw):
        self.ws = await self.client.ws_connect("/api/infinitix/knob", **kw)

    def _keys(self, theirs):
        self.up = AESGCM(mac(self.key, b"infinitix-knob up", self.nonce, theirs))
        self.down = AESGCM(mac(self.key, b"infinitix-knob down", self.nonce, theirs))
        self.sent = self.got = 0

    async def send(self, **data):
        await self.ws.send_bytes(self.up.encrypt(self.sent.to_bytes(12, "big"), json.dumps(data).encode(), None))
        self.sent += 1

    async def recv(self, timeout=5):
        msg = await self.ws.receive(timeout=timeout)
        if not isinstance(msg.data, bytes):
            return None
        data = json.loads(self.down.decrypt(self.got.to_bytes(12, "big"), msg.data, None))
        self.got += 1
        return data

    async def pair(self, commit=None, name="סלון"):
        await self._open()
        private = X25519PrivateKey.generate()
        pk, self.nonce = private.public_key().public_bytes_raw(), os.urandom(16)
        commit = commit or hashlib.sha256(b"infinitix-knob commit" + pk + self.nonce).hexdigest()
        await self.ws.send_json({"v": 1, "op": "pair", "id": self.id, "name": name, "model": "JC3636K518C", "commit": commit})
        first = await self.ws.receive_json(timeout=5)
        if "error" in first:
            return first
        theirs, their_nonce = bytes.fromhex(first["pk"]), bytes.fromhex(first["nonce"])
        shared = private.exchange(X25519PublicKey.from_public_bytes(theirs))
        await self.ws.send_json({"pk": pk.hex(), "nonce": self.nonce.hex()})
        transcript = hashlib.sha256(b"infinitix-knob pair 1" + self.id.encode() + pk + theirs + self.nonce + their_nonce).digest()
        self.key = mac(transcript, b"key", shared)
        self.code = f"{int.from_bytes(mac(transcript, b'code', shared)[:4], 'big') % 1_000_000:06d}"
        self._keys(their_nonce)
        return await self.recv()

    async def link(self, **hello):
        await self._open()
        self.nonce = os.urandom(16)
        await self.ws.send_json({"v": 1, "op": "link", "id": self.id, "sw": "0.3.0", "nonce": self.nonce.hex()})
        first = await self.ws.receive_json(timeout=5)
        if "error" in first:
            return first
        self._keys(bytes.fromhex(first["nonce"]))
        await self.send(t="hello", **hello)
        return await self.recv()
