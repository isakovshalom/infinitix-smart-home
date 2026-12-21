// Opening screen: shown once per browser session, after the configuration is loaded.  The INFINITIX logo is the real brand file laid
// over the (optional) picture, never part of the picture.  With prefers-reduced-motion there is no animation and it is brief.

import { esc } from "./util.js";
import { entryOf, bgHTML, hydrate } from "./images.js";

const LOGO = new URL("../brand/infinitix-logo-dark.png", import.meta.url).href;

export function showSplash(app) {
  try { if (sessionStorage.getItem("ix_splash") || app._hass.__demo_nosplash) return; sessionStorage.setItem("ix_splash", "1"); } catch { /* storage blocked: show it, it fades by itself */ }
  if (app._wiz) return;
  const bg = bgHTML(app, "home:splash", { kind: "facade", thumb: false, plain: true });
  const el = document.createElement("div");
  el.className = "splash";
  el.setAttribute("role", "presentation");
  el.innerHTML = `${bg}<div class="splash-in"><img class="splash-logo" src="${esc(LOGO)}" alt="INFINITIX"><div class="splash-t">${esc(app.t("sp_tag"))}</div><div class="splash-bar"><i></i></div></div>`;
  app.shadowRoot.append(el);
  hydrate(app, el);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const done = () => { el.classList.add("out"); setTimeout(() => el.remove(), reduce ? 0 : 500); };
  el.addEventListener("click", done);
  setTimeout(done, reduce ? 700 : entryOf(app, "home:splash") ? 2200 : 1800);
}
