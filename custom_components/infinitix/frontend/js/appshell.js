// The INFINITIX Pro shell app (Android / iOS, user agent contains "INFINITIXPro") keeps a native launch screen on top while
// Home Assistant loads, so its own loading screen is never seen. This hides that screen once, when INFINITIX shows its own dark screen.
let done = false;
export function hideAppSplash(win = globalThis) {
  if (done) return false;
  try {
    if (!/INFINITIXPro/.test(win.navigator?.userAgent || "")) return false;
    const sp = win.Capacitor?.Plugins?.SplashScreen;
    if (typeof sp?.hide !== "function") return false;
    done = true; sp.hide({ fadeOutDuration: 250 }); return true;
  } catch { return false; }
}
export const _reset = () => { done = false; };
