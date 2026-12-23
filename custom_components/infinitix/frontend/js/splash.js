// Opening screen (0.61.0): one logo on one background from the first moment until the home is drawn.  White in a browser, dark in the
// app (the app's own launch screen is dark).  There is no fixed delay: it goes as soon as the home is ready.
// Only a home that chose its own opening picture still gets the picture for a moment.

import { esc } from "./util.js";
import { entryOf, bgHTML, hydrate } from "./images.js";
import { isProApp } from "./appshell.js";

const logo = (dark) => new URL(`../brand/infinitix-logo${dark ? "-dark" : ""}.png`, import.meta.url).href;
const FADE_MS = 250;
const PICTURE_MS = 2200, PICTURE_REDUCED_MS = 700;

/** True inside a companion app: Home Assistant then has a message channel to the app. */
export const inApp = (app, win = globalThis) => !!app._hass?.auth?.external || isProApp(win);

/** The screen shown while the configuration loads. */
export function bootHTML(dark) {
  return `<div class="splash boot${dark ? " in-app" : " light"}" role="presentation"><div class="splash-in"><img class="splash-logo" src="${esc(logo(dark))}" alt="INFINITIX"><div class="splash-bar"><i></i></div></div></div>`;
}

/** The home has just been drawn under `boot`: fade it out and tell the app that its launch screen may go. */
export function leaveBoot(app, boot) {
  app.shadowRoot.append(boot);
  void boot.offsetWidth; // start the fade from the visible state
  boot.classList.add("out");
  setTimeout(() => boot.remove(), FADE_MS);
  requestAnimationFrame(() => setTimeout(() => {
    try { app._hass?.auth?.external?.fireMessage({ type: "infinitix/ready" }); } catch { /* an app without this message simply ignores it */ }
  }, 0));
}

/** The picture chosen for the opening screen in Settings, once per browser session.  Without a chosen picture there is nothing to show. */
export function showSplash(app) {
  if (app._wiz || !entryOf(app, "home:splash")) return;
  try { if (sessionStorage.getItem("ix_splash") || app._hass.__demo_nosplash) return; sessionStorage.setItem("ix_splash", "1"); } catch { /* storage blocked: show it, it fades by itself */ }
  const bg = bgHTML(app, "home:splash", { kind: "facade", thumb: false, plain: true });
  const el = document.createElement("div");
  el.className = "splash";
  el.setAttribute("role", "presentation");
  el.innerHTML = `${bg}<div class="splash-in"><img class="splash-logo" src="${esc(logo(true))}" alt="INFINITIX"><div class="splash-bar"><i></i></div></div>`;
  app.shadowRoot.append(el);
  hydrate(app, el);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const done = () => { el.classList.add("out"); setTimeout(() => el.remove(), reduce ? 0 : 500); };
  el.addEventListener("click", done);
  setTimeout(done, reduce ? PICTURE_REDUCED_MS : PICTURE_MS);
}
