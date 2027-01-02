// Live video of one camera: fragments of MP4 over a WebSocket (MSE), as Frigate's go2rtc sends them.  Our own server stands in between.
// Without MSE, or while nothing arrives, the tile keeps showing pictures; `state` is called with "live" or "still".
const CODECS = ["avc1.640029", "avc1.64002A", "avc1.640033", "hvc1.1.6.L153.B0"];
const SOUND = ["mp4a.40.2", "mp4a.40.5", "flac", "opus"];
const MS = () => globalThis.ManagedMediaSource || globalThis.MediaSource;
const KEEP = 20, WAIT = 12000;

export class LivePlayer {
  constructor(video, address, state, { sound = false } = {}) {
    Object.assign(this, { video, address, state, sound, on: false, fails: 0 });
  }
  start() { if (!this.on) { this.on = true; this._open(); } }
  /** Holds the picture that is shown, or goes on with now. */
  hold(on) { this.held = on; if (on) this.video.pause(); else this._next(); }
  stop() {
    this.on = false; clearTimeout(this._again); this._close();
    try { this.video.pause(); this.video.removeAttribute("src"); this.video.load(); } catch { /* ignore */ }
  }
  _close() {
    clearTimeout(this._watch);
    const ws = this._ws; this._ws = this._sb = this._ms = null; this._queue = [];
    if (ws) { ws.onmessage = ws.onclose = ws.onopen = null; try { ws.close(); } catch { /* ignore */ } }
    if (this._src) { URL.revokeObjectURL(this._src); this._src = ""; }
  }
  _fail() {
    this._close(); this.state("still");
    if (this.on) { clearTimeout(this._again); this._again = setTimeout(() => this._open(), Math.min(60000, 3000 * 2 ** this.fails++)); }
  }
  _alive() { clearTimeout(this._watch); this._watch = setTimeout(() => this._fail(), WAIT); }
  async _open() {
    const Source = MS();
    if (!Source) return this.state("still");
    let url;
    try { url = await this.address(); } catch { url = undefined; }
    if (!this.on) return undefined;
    if (url === null) return this.state("still");   // this camera has no live stream at all
    if (!url) return this._fail();
    const ws = this._ws = new WebSocket(url), ms = this._ms = new Source();
    ws.binaryType = "arraybuffer"; this._queue = []; this._alive();
    ws.onclose = () => this._fail();
    ws.onmessage = (ev) => (typeof ev.data === "string" ? this._word(ev.data) : this._piece(ev.data));
    const ask = () => ws.send(JSON.stringify({ type: "mse", value: [...CODECS, ...(this.sound ? SOUND : [])].filter((c) => Source.isTypeSupported(`video/mp4; codecs="${c}"`)).join() }));
    ms.addEventListener("sourceopen", () => { if (this._ms === ms) ws.readyState === 1 ? ask() : (ws.onopen = ask); }, { once: true });
    this.video.disableRemotePlayback = true;   // Safari on iPhone opens its media source only then
    this._src = URL.createObjectURL(ms); this.video.src = this._src;
    return undefined;
  }
  _word(text) {
    let m; try { m = JSON.parse(text); } catch { return; }
    if (m.type === "error") return void this._fail();
    if (m.type !== "mse" || this._sb) return;
    try {
      this._sb = this._ms.addSourceBuffer(m.value); this._sb.mode = "segments";
      this._sb.addEventListener("updateend", () => this._next());
      this._next();
    } catch { this._fail(); }
  }
  _piece(data) { this._alive(); this._queue.push(data); this._next(); }
  _next() {
    const sb = this._sb, v = this.video;
    if (!sb || sb.updating) return;
    try {
      const b = sb.buffered;
      if (b.length) {
        const end = b.end(b.length - 1), start = b.start(0);
        if (end - start > KEEP * 2) return void sb.remove(start, end - KEEP);
        if (!this.held && (v.currentTime < b.start(b.length - 1) || end - v.currentTime > 4)) v.currentTime = Math.max(b.start(b.length - 1), end - 0.6);   // a tab that slept comes back to now
        if (v.paused && !this.held) v.play().catch(() => {});
        if (v.readyState >= 2 && !this._shown) { this._shown = true; this.fails = 0; this.state("live"); }
      }
      if (this._queue.length) sb.appendBuffer(this._queue.shift());
      if (v.readyState < 2) this._shown = false;
    } catch { this._fail(); }
  }
}
