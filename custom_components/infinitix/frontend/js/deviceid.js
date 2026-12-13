// A random id for this browser (kept in localStorage) and a few coarse screen traits for the profile SUGGESTION.
// No fingerprinting: no user agent, IP, MAC address or hardware mix is read.  Clearing the site data gives a new id, and the
// device then shows up as a new, unassigned device for the technician.

const KEY = "ix_browser_id";

export function browserId() {
  try {
    let id = localStorage.getItem(KEY);
    if (!id || !/^[A-Za-z0-9_\-]{16,64}$/.test(id)) {
      const a = new Uint8Array(18);
      (globalThis.crypto || {}).getRandomValues?.(a);
      id = Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("") || (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 24).padEnd(16, "0");
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch { return null; }  // storage blocked: no device id, the person just gets the default dashboard
}

export function screenTraits() {
  const mm = (q) => { try { return !!matchMedia(q).matches; } catch { return false; } };
  return {
    width: Math.round(window.innerWidth || 0),
    pointer: mm("(pointer: coarse)") ? "coarse" : mm("(pointer: fine)") ? "fine" : "none",
    hover: mm("(hover: hover)"),
    touch: navigator.maxTouchPoints || 0,
    orientation: mm("(orientation: portrait)") ? "portrait" : "landscape",
    display_mode: mm("(display-mode: fullscreen)") ? "fullscreen" : mm("(display-mode: standalone)") ? "standalone" : "browser",
  };
}
