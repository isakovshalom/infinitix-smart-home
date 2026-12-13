// Ask the person holding the phone to prove it is them before something sensitive (disarming the alarm).
// Uses the device's own fingerprint / face / screen lock through WebAuthn (user verification REQUIRED).
// This is a gate in the INFINITIX app: it keeps a guest, a child or a stranger with an unlocked screen from disarming.  It is not a
// server-side lock: anyone who can already call Home Assistant directly is not stopped by it, and nothing secret is stored here.
// Needs a secure page (https or localhost) and a device with a screen lock; otherwise it reports "unsupported".

const KEY = "ix_verify_cred";
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));

export const verifySupported = () => !!(window.isSecureContext && navigator.credentials && window.PublicKeyCredential);

/** Resolves {ok:true} when the person passed the device check; {ok:false, reason} otherwise.  reason: unsupported | cancelled | failed. */
export async function verifyOwner(userName = "infinitix") {
  if (!verifySupported()) return { ok: false, reason: "unsupported" };
  try {
    if (!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) return { ok: false, reason: "unsupported" };
    let id = null;
    try { id = localStorage.getItem(KEY); } catch { /* private mode */ }
    if (id) {
      try {
        await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: "public-key", id: unb64(id), transports: ["internal"] }], userVerification: "required", timeout: 60000 } });
        return { ok: true };
      } catch (e) {
        if (e?.name === "NotAllowedError") return { ok: false, reason: "cancelled" };
        // the saved credential is gone from this device: fall through and create a new one (also needs the fingerprint / screen lock)
      }
    }
    const cred = await navigator.credentials.create({ publicKey: {
      rp: { name: "INFINITIX" }, user: { id: rnd(16), name: userName, displayName: userName }, challenge: rnd(32),
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" }, attestation: "none", timeout: 60000 } });
    try { localStorage.setItem(KEY, b64(cred.rawId)); } catch { /* private mode: it will ask to create again next time */ }
    return { ok: true };
  } catch (e) { return { ok: false, reason: e?.name === "NotAllowedError" ? "cancelled" : e?.name === "NotSupportedError" ? "unsupported" : "failed" }; }
}
