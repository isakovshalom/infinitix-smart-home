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

/** True inside the INFINITIX Pro shell app. */
export const isProApp = (win = globalThis) => /INFINITIXPro/.test(win.navigator?.userAgent || "");
/** The app's own address screen (it lives inside the app, not on the home server). */
export function changeAddressUrl(win = globalThis) {
  const p = win.Capacitor?.getPlatform?.();
  return p === "ios" ? "capacitor://localhost/index.html?change=1" : "http://localhost/index.html?change=1";
}
