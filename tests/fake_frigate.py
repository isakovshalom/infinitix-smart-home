"""A stand-in for a Frigate 0.18 server: the same addresses and answers as its source code gives, with made-up content.

Used by tests/test_camera_nvr.py, and by hand for a look at the screens:  python tests/fake_frigate.py 8971 [folder with live.mp4, clip.mp4, 1.jpg …]
It proves that INFINITIX speaks this protocol; it says nothing about a real server or a real camera.
"""

from __future__ import annotations

import asyncio
import copy
import datetime
import json
from pathlib import Path
import ssl
import struct
import sys
import tempfile
import time
from zoneinfo import ZoneInfo

from aiohttp import WSMsgType, web

CONFIG = {
    "go2rtc": {"streams": {"gate": ["rtsp://x"], "gate_sub": ["rtsp://x"], "yard": ["rtsp://x"]}},
    "face_recognition": {"enabled": True, "recognition_threshold": 0.9, "unknown_score": 0.8, "min_faces": 1, "min_area": 750, "model_size": "small"},
    "objects": {"track": ["person", "car"], "filters": {"person": {"min_score": 0.5, "threshold": 0.7}, "car": {"min_score": 0.5, "threshold": 0.7}}},
    "cameras": {
        "gate": {"enabled": True, "friendly_name": "שער", "live": {"streams": {"Main": "gate", "Sub": "gate_sub"}}, "objects": {"track": ["person", "car"], "filters": {"person": {"min_score": 0.5, "threshold": 0.7}}}, "zones": {"drive_way": {}}, "record": {"enabled": True, "continuous": {"days": 3}, "motion": {"days": 0}, "alerts": {"pre_capture": 5, "post_capture": 5, "retain": {"days": 10, "mode": "motion"}}, "detections": {"pre_capture": 5, "post_capture": 5, "retain": {"days": 10, "mode": "motion"}}}},
        "yard": {"enabled": True, "live": {"streams": {"yard": "yard"}}, "objects": {"track": ["person"], "filters": {}}, "zones": {}, "record": {"enabled": True}},
        "old": {"enabled": False},
    },
}
RAW = "mqtt:\n  enabled: false\ncameras:\n  gate:\n    ffmpeg:\n      inputs:\n        - path: rtsp://10.0.0.9/1\n    onvif:\n      password: SECRET-CAMERA-PASSWORD\n"


def certificate() -> ssl.SSLContext:
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec

    key, name = ec.generate_private_key(ec.SECP256R1()), x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "fake")])
    now = datetime.datetime.now(datetime.UTC)
    cert = x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(1).not_valid_before(now - datetime.timedelta(days=1)).not_valid_after(now + datetime.timedelta(days=9)).sign(key, hashes.SHA256())
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    with tempfile.NamedTemporaryFile(suffix=".pem") as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM) + key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
        f.flush()
        ctx.load_cert_chain(f.name)
    return ctx


class FakeFrigate:
    def __init__(self, media: Path | None = None) -> None:
        self.config, self.raw, self.media = copy.deepcopy(CONFIG), RAW, media
        self.version, self.role, self.password = "0.18.4-abc", "admin", "pw"
        self.tokens: set[str] = set()
        self.feeds: set[web.WebSocketResponse] = set()
        self.seen: list[tuple[str, str, dict]] = []
        self.sets: list[dict] = []
        self.refuse = ""
        self.bare = ""  # a camera without previews
        self.disk = {"total": 200000.0, "free": 90000.0}
        self.mount = "ext4"
        self.usage: dict[str, dict] = {}
        self.other = None  # when set: the disk fills with the recordings below, and this much is free without them
        self.past: dict[str, list[list[float]]] = {}  # recordings of earlier days: [start, end, megabytes]
        self.measured = 0
        self.exports: dict[str, dict] = {}
        self.slow = 0  # how many questions an export stays unfinished
        self.holes: list[tuple[float, float]] = []  # when nothing was recorded
        now = time.time()
        self.events = [
            self.make("3.1-gate", "gate", "person", now - 60, sub="Shalom", score=0.94),
            self.make("2.1-yard", "yard", "person", now - 400),
            self.make("1.1-gate", "gate", "car", now - 900),
        ]
        self.faces: dict[str, list[str]] = {"train": [], "Shalom": [f"Shalom-{now - 9000 + i}.webp" for i in range(3)]}
        self.nobody = False  # no face on the next picture
        self.uploads: list[bytes] = []
        app = web.Application(middlewares=[self.guard], client_max_size=8 * 1024**2)
        app.router.add_post("/api/login", self.login)
        for path, func in (
            ("/api/version", lambda _r: web.Response(text=self.version)), ("/api/profile", lambda _r: web.json_response({"username": "u", "role": self.role})),
            ("/api/config", lambda _r: web.json_response(self.config)), ("/api/config/raw", lambda _r: web.json_response(self.raw)),
            ("/api/events", self.list), ("/api/events/{id}", self.one), ("/api/events/{id}/{file}", self.picture), ("/api/{cam}/latest.jpg", self.picture),
            ("/api/recordings/summary", self.summary), ("/api/recordings/storage", lambda _r: web.json_response(self.usage)), ("/api/recordings/unavailable", self.unavailable), ("/api/review/activity/motion", self.motion), ("/api/{cam}/recordings", self.recordings),
            ("/api/{cam}/start/{s}/end/{e}/clip.mp4", self.clip), ("/vod/{cam}/start/{s}/end/{e}/{file}", self.vod), ("/ws", self.feed), ("/api/stats", self.stats), ("/api/exports", self.export_list), ("/api/jobs/export/{id}", self.job), ("/exports/{file}", self.exported), ("/clips/export/{file}", self.exported), ("/api/preview/{cam}/start/{s}/end/{e}", self.previews), ("/api/preview/{cam}/start/{s}/end/{e}/frames", self.frames), ("/api/preview/{file}/thumbnail.webp", self.frame), ("/clips/previews/{cam}/{file}", self.preview), ("/api/{cam}/recordings/summary", self.hours), ("/live/mse/api/ws", self.mse),
        ):
            app.router.add_get(path, self.wrap(func))
        app.router.add_delete("/api/recordings/start/{s}/end/{e}", self.delete)
        app.router.add_post("/api/export/{cam}/start/{s}/end/{e}", self.export)
        app.router.add_post("/api/exports/delete", self.export_delete)
        app.router.add_post("/api/events/{id}/retain", self.retain)
        app.router.add_delete("/api/events/{id}/retain", self.retain)
        app.router.add_get("/api/faces", lambda _r: web.json_response(self.faces))
        app.router.add_get("/api/event_ids", lambda r: web.json_response([e for e in self.events if e["id"] in r.query["ids"].split(",")]))
        app.router.add_get("/clips/faces/{name}/{file}", self.face)
        app.router.add_post("/api/faces/recognize", self.recognize)
        app.router.add_post("/api/faces/train/{name}/classify", self.classify)
        app.router.add_post("/api/faces/{name}/register", self.register)
        app.router.add_post("/api/faces/{name}/reclassify", self.reclassify)
        app.router.add_post("/api/faces/{name}/delete", self.face_delete)
        app.router.add_put("/api/faces/{name}/rename", self.face_rename)
        app.router.add_post("/api/events/{id}/sub_label", self.sub_label)
        app.router.add_put("/api/config/set", self.set)
        app.router.add_post("/api/config/save", self.save)
        app.router.add_post("/api/restart", self.restart)
        self.app = app

    @staticmethod
    def wrap(func):
        async def call(r):
            out = func(r)
            return await out if asyncio.iscoroutine(out) else out

        return call

    @staticmethod
    def make(eid, cam, label, start, sub=None, score=None):
        return {"id": eid, "camera": cam, "label": label, "sub_label": sub, "start_time": start, "end_time": start + 12, "zones": [], "has_clip": True, "has_snapshot": True, "retain_indefinitely": False, "data": {"top_score": 0.83, "sub_label_score": score}}

    @web.middleware
    async def guard(self, r, handler):
        self.seen.append((r.method, r.path, dict(r.query)))
        if r.path != "/api/login":
            if r.headers.get("Authorization", "")[7:] not in self.tokens:
                return web.Response(status=401)
            if self.role != "admin" and r.path in ("/api/config/raw", "/api/config/set", "/api/restart"):
                return web.json_response({"message": "no"}, status=403)
        return await handler(r)

    async def login(self, r):
        body = await r.json()
        if (body.get("user"), body.get("password")) != ("infinitix", self.password):
            return web.json_response({"message": "Login failed"}, status=401)
        token = f"t{len(self.seen)}"
        self.tokens.add(token)
        out = web.Response()
        out.set_cookie("frigate_token", token, httponly=True, secure=True)
        return out

    def list(self, r):
        q = r.query
        if q.get("favorites") == "1":
            return web.json_response([e for e in self.events if e["retain_indefinitely"]])
        rows = [e for e in self.events if e["camera"] in q["cameras"].split(",") and ("labels" not in q or e["label"] in q["labels"].split(",")) and ("sub_labels" not in q or e["sub_label"] in q["sub_labels"].split(",")) and ("after" not in q or e["start_time"] > float(q["after"])) and ("before" not in q or e["start_time"] < float(q["before"]))]
        return web.json_response(rows[: int(q["limit"])])

    def one(self, r):
        e = next((e for e in self.events if e["id"] == r.match_info["id"]), None)
        return web.json_response(e) if e else web.json_response({"message": "Event not found"}, status=404)

    def _file(self, name, kind, fallback):
        f = self.media and self.media / name
        return web.FileResponse(f, headers={"Content-Type": kind}) if f and f.is_file() else web.Response(body=fallback, content_type=kind)

    def picture(self, r):
        cams = list(self.config["cameras"])
        cam = r.match_info.get("cam") or next((e["camera"] for e in self.events if e["id"] == r.match_info["id"]), "")
        return self._file(f"{cams.index(cam) + 1 if cam in cams else 0}.jpg", "image/jpeg", b"\xff\xd8picture")

    def summary(self, r):
        tz = ZoneInfo(r.query["timezone"])
        return web.json_response({(datetime.datetime.now(tz) - datetime.timedelta(days=i)).date().isoformat(): True for i in (4, 1, 0)})

    def segments(self, a, b):
        """Ten seconds each, like Frigate writes them; the last twenty seconds are not there yet."""
        t, b = a // 10 * 10, min(b, time.time() - 20)
        while t < b:
            if not any(x < t + 10 and y > t for x, y in self.holes):
                yield t, t + 10
            t += 10

    def stats(self, _r):
        self.measured += 1
        if self.other is not None:
            self.disk["free"] = self.other - sum(mb for rows in self.past.values() for _a, _b, mb in rows)
        return web.json_response({"service": {"last_updated": self.measured, "storage": {"/media/frigate/recordings": {**self.disk, "used": 1, "mount_type": self.mount}, "/dev/shm": {"total": 64, "free": 60}}}})

    def hours(self, r):
        days: dict[str, set[int]] = {}
        for a, _b, _mb in self.past.get(r.match_info["cam"], []):
            d = datetime.datetime.fromtimestamp(a, datetime.UTC)
            days.setdefault(d.date().isoformat(), set()).add(d.hour)
        return web.json_response([{"day": d, "events": 0, "hours": [{"hour": f"{h:02}", "events": 0} for h in sorted(hs, reverse=True)]} for d, hs in sorted(days.items(), reverse=True)])

    def delete(self, r):
        """Like Frigate: everything that the range touches, whether an event is kept or not."""
        s, e = float(r.match_info["s"]), float(r.match_info["e"])
        if s >= e:
            return web.json_response({"success": False, "message": "Start time must be less than end time."}, status=400)
        for cam in r.query["cameras"].split(","):
            self.past[cam] = [x for x in self.past.get(cam, []) if x[0] > e or x[1] < s]
        return web.json_response({"success": True, "message": "ok"})

    def recordings(self, r):
        if self.past:
            a, b = float(r.query["after"]), float(r.query["before"])
            return web.json_response([{"id": str(x), "start_time": x, "end_time": y, "duration": y - x, "segment_size": mb} for x, y, mb in self.past.get(r.match_info["cam"], []) if y >= a and x <= b])
        return web.json_response([{"id": str(a), "start_time": a, "end_time": b, "duration": b - a, "motion": 9 if a % 100 < 30 else 0, "objects": 1 if a % 100 < 10 else 0, "segment_size": 12.0} for a, b in self.segments(float(r.query["after"]), float(r.query["before"]))])

    def unavailable(self, r):
        a, b = float(r.query["after"]), float(r.query["before"])
        return web.json_response([{"start_time": int(max(x, a)), "end_time": int(min(y, b))} for x, y in self.holes if x < b and y > a])

    async def export(self, r):
        cam, body = r.match_info["cam"], await r.json()
        key = f"{cam}_x{len(self.exports) + 1}"
        self.exports[key] = {"id": key, "camera": cam, "name": body.get("name") or cam, "date": float(r.match_info["s"]), "video_path": f"/media/frigate/exports/{key}.mp4", "thumb_path": f"/media/frigate/clips/export/{key}.webp", "in_progress": bool(self.slow), "export_case_id": None}
        return web.json_response({"success": True, "message": "Export queued.", "export_id": key, "status": "queued"}, status=202)

    def export_list(self, _r):
        self.slow = max(0, self.slow - 1)
        for x in self.exports.values():
            x["in_progress"] = bool(self.slow)
        return web.json_response(sorted(self.exports.values(), key=lambda x: -x["date"]))

    def job(self, _r):
        return web.json_response({"success": False, "message": "Job not found"}, status=404)

    def exported(self, r):
        return self._file("clip.mp4", "video/mp4", b"export-bytes") if r.path.endswith("mp4") else self._file("1.jpg", "image/webp", b"export-thumb")

    async def export_delete(self, r):
        for key in (await r.json())["ids"]:
            self.exports.pop(key)
        return web.json_response({"success": True, "message": "ok"})

    async def retain(self, r):
        next(e for e in self.events if e["id"] == r.match_info["id"])["retain_indefinitely"] = r.method == "POST"
        return web.json_response({"success": True, "message": "ok"})

    # -- faces: folders of pictures, like in frigate/api/classification.py
    def face(self, r):
        name, file = r.match_info["name"], r.match_info["file"]
        if file not in self.faces.get(name, []):
            return web.Response(status=404)
        return self._file(f"faces/t{file.split('.')[0]}.webp", "image/webp", b"face:" + file.encode()) if name == "train" else self._file(f"faces/{name}.webp", "image/webp", b"face:" + file.encode())

    async def _upload(self, r):
        part = await (await r.multipart()).next()
        assert part.name == "file"
        self.uploads.append(bytes(await part.read()))
        return None if self.nobody else True

    async def recognize(self, r):
        if not await self._upload(r):
            return web.json_response({"message": "No face was detected.", "success": False}, status=400)
        return web.json_response({"success": True, "score": 0.934, "face_name": "Shalom"})

    async def register(self, r):
        if not await self._upload(r):
            return web.json_response({"message": "No face was detected.", "success": False}, status=400)
        name = r.match_info["name"]
        self.faces.setdefault(name, []).append(f"{name}_{time.time()}.webp")
        return web.json_response({"message": "Successfully registered face.", "success": True})

    async def classify(self, r):
        name, f = r.match_info["name"], (await r.json())["training_file"]
        if f not in self.faces["train"]:
            return web.json_response({"success": False, "message": f"Invalid filename or no file exists: {f}"}, status=404)
        self.faces["train"].remove(f)
        self.faces.setdefault(name, []).append(f"{name}-{time.time()}.webp")
        return web.json_response({"success": True, "message": "ok"})

    async def reclassify(self, r):
        name, body = r.match_info["name"], await r.json()
        self.faces[name].remove(body["id"])
        self.faces.setdefault(body["new_name"], []).append(f"{body['new_name']}-{time.time()}.webp")
        if not self.faces[name]:
            self.faces.pop(name)
        return web.json_response({"success": True, "message": "ok"})

    async def face_delete(self, r):
        name = r.match_info["name"]
        ids = (await r.json())["ids"]
        self.faces[name] = [f for f in self.faces[name] if f not in ids]
        if not self.faces[name] and name != "train":
            self.faces.pop(name)
        return web.json_response({"success": True, "message": "ok"})

    async def face_rename(self, r):
        self.faces[(await r.json())["new_name"]] = self.faces.pop(r.match_info["name"])
        return web.json_response({"success": True, "message": "ok"})

    async def sub_label(self, r):
        e, body = next(e for e in self.events if e["id"] == r.match_info["id"]), await r.json()
        e["sub_label"] = body["subLabel"] or None
        if not e["sub_label"]:
            e["data"]["sub_label_score"] = None
        return web.json_response({"success": True, "message": "ok"})

    def previews(self, r):
        """A small video for every full hour that is over, like Frigate; none for the camera `self.bare`."""
        s, e, cam = float(r.match_info["s"]), float(r.match_info["e"]), r.match_info["cam"]
        hour = time.time() // 3600 * 3600
        rows = [] if cam == self.bare else [{"camera": cam, "src": f"/clips/previews/{cam}/{a + 0.5}-{a + 3600.5}.mp4", "type": "video/mp4", "start": a + 0.5, "end": a + 3600.5} for a in (hour - 3600 * i for i in range(48, 0, -1)) if a + 3600.5 >= s and a + 0.5 <= e]
        return web.json_response(rows) if rows else web.json_response({"success": False, "message": "No previews found."}, status=404)

    def frames(self, r):
        cam, hour = r.match_info["cam"], time.time() // 3600 * 3600
        return web.json_response([] if cam == self.bare else [f"preview_{cam}-{hour + 1 + i * 5}.webp" for i in range(int((time.time() - hour) // 5))])

    def frame(self, r):
        return self._file(f"{int(float(r.match_info['file'].rsplit('-', 1)[1][:-5])) // 5 % 8 + 1}.jpg", "image/webp", b"small:" + r.match_info["file"].encode())

    def preview(self, _r):
        return self._file("preview.mp4", "video/mp4", b"preview-bytes")

    def motion(self, r):
        a, b, step = float(r.query["after"]), float(r.query["before"]), int(r.query["scale"])
        return web.json_response([{"start_time": a + i * step, "motion": (i * 37) % 101 if i % 9 < 3 else 0, "camera": r.query["cameras"]} for i in range(int((b - a) // step))])

    def clip(self, _r):
        return self._file("clip.mp4", "video/mp4", b"mp4-bytes")

    def vod(self, r):
        f = self.media and self.media / "hls" / r.match_info["file"]
        if f and f.is_file():
            return web.FileResponse(f, headers={"Content-Type": "application/vnd.apple.mpegurl" if f.suffix == ".m3u8" else "video/mp4"})
        return web.Response(text="#EXTM3U8\nindex-v1.m3u8\n", content_type="application/vnd.apple.mpegurl") if r.match_info["file"].endswith("m3u8") else web.Response(body=b"segment", content_type="video/mp4")

    async def feed(self, r):
        ws = web.WebSocketResponse()
        await ws.prepare(r)
        self.feeds.add(ws)
        async for _ in ws:
            pass
        self.feeds.discard(ws)
        return ws

    async def say(self, topic, payload):
        for ws in list(self.feeds):
            await ws.send_str(json.dumps({"topic": topic, "payload": payload if isinstance(payload, str) else json.dumps(payload)}))

    async def mse(self, r):
        """Like go2rtc: waits for the codecs, names the one it sends, then fragments."""
        ws = web.WebSocketResponse()
        await ws.prepare(r)
        ask = await ws.receive()
        if ask.type is not WSMsgType.TEXT:
            return ws
        await ws.send_str(json.dumps({"type": "mse", "value": 'video/mp4; codecs="avc1.42c01f"'}))
        f = self.media and self.media / "live.mp4"
        parts = boxes(f.read_bytes()) if f and f.is_file() else [b"init", b"frag"]
        try:
            await ws.send_bytes(parts[0])
            for part in parts[1:]:
                await ws.send_bytes(part)
                if f:
                    await asyncio.sleep(0.5)
            await ws.receive()
        except ConnectionError:
            pass
        return ws

    async def set(self, r):
        body = await r.json()
        self.sets.append(body)
        if self.refuse:
            return web.json_response({"success": False, "message": self.refuse}, status=400)

        def merge(a, b):
            for k, v in b.items():
                if isinstance(v, dict):
                    merge(a.setdefault(k, {}), v)
                elif v is None:
                    a.pop(k, None)
                else:
                    a[k] = v

        merge(self.config, body["config_data"])
        return web.json_response({"success": True, "message": "ok"})

    async def save(self, r):
        self.raw = await r.text()
        return web.json_response({"success": True, "message": "ok"})

    async def restart(self, _r):
        return web.json_response({"success": True, "message": "Restarting"})

    async def start(self, port=0, tls=True):
        self.runner = web.AppRunner(self.app)
        await self.runner.setup()
        site = web.TCPSite(self.runner, "127.0.0.1", port, ssl_context=await asyncio.to_thread(certificate) if tls else None)
        await site.start()
        self.port = site._server.sockets[0].getsockname()[1]  # noqa: SLF001
        self.url = f"{'https' if tls else 'http'}://127.0.0.1:{self.port}"
        return self

    async def stop(self):
        for ws in list(self.feeds):
            await ws.close()
        await self.runner.cleanup()


def boxes(blob: bytes) -> list[bytes]:
    """A fragmented mp4 cut the way go2rtc sends it: the head, then moof+mdat pairs."""
    out, pos, cur = [], 0, b""
    while pos + 8 <= len(blob):
        size, kind = struct.unpack(">I4s", blob[pos : pos + 8])
        if kind == b"moof":
            out.append(cur)
            cur = b""
        if kind != b"mfra":
            cur += blob[pos : pos + size]
        pos += size
    return [*out, cur]


async def _demo(port: int, media: Path) -> None:
    f = FakeFrigate(media)
    names = ["שער וכניסה", "חצר קדמית", "חניה", "חצר אחורית", "דלת כניסה", "גינה", "מחסן", "גג"]
    f.config["cameras"] = {f"cam{i + 1}": {"enabled": True, "friendly_name": n, "live": {"streams": {"Main": "gate"}}, "objects": {"track": ["person", "car", "dog"], "filters": {}}, "zones": {}, "record": {"enabled": True}} for i, n in enumerate(names)}
    now = time.time()
    f.events = [f.make(f"{i}.1-x", f"cam{i % 8 + 1}", ("person", "car", "dog")[i % 3], now - 300 * i - 60, *(("Shalom", 0.94) if i % 6 == 0 else ())) for i in range(120)]
    f.bare, f.slow = "cam7", 0
    f.faces = {"train": [f"{i}.1-x-{now - 300 * i - 50}-{n}-{s}.webp" for i, (n, s) in enumerate((("Shalom", 0.95), ("unknown", 0.61), ("unknown", 0.0), ("Noa", 0.84), ("unknown", 0.42), ("Shalom", 0.81), ("unknown", 0.58)))], "Shalom": [f"Shalom-{now - 9000 - i}.webp" for i in range(22)], "Noa": [f"Noa-{now - 9000 - i}.webp" for i in range(9)]}
    f.disk, f.usage = {"total": 953000.0, "free": 412000.0}, {n: {"usage": 38000.0 + 2500 * i, "bandwidth": 1500.0 + 90 * i, "usage_percent": 4} for i, n in enumerate(names)}
    f.holes = [(now - 9 * 3600, now - 8.4 * 3600), (now - 3000, now - 2400)]
    await f.start(port)
    while True:
        await f.say("cam2/motion", "ON")
        await f.say("events", {"type": "update", "after": {"id": "a", "camera": "cam1", "label": "person", "sub_label": ["Shalom", 0.94]}})
        now = time.time()
        minute = now // 60 * 60  # a new car every minute, there for half of it
        await f.say("events", {"type": "update" if now - minute < 30 else "end", "after": {"id": f"{minute}-car", "camera": "cam3", "label": "car", "start_time": minute, "frame_time": now, "position_changes": 2, "end_time": None if now - minute < 30 else now}})
        await asyncio.sleep(3)


if __name__ == "__main__":
    asyncio.run(_demo(int(sys.argv[1]), Path(sys.argv[2])))
