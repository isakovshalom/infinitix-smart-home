// Design tokens + styles.  To re-brand, change only the token block (":host" and ".dark").
// Logical properties are used throughout so RTL (Hebrew) and LTR (English) both work.

export const CSS = `
:host {
  /* ---- brand: palette read from infinitix.co.il (computed styles): navy #0f172b, ink #020618, cyan #00caec / #00b6fe ---- */
  --ix-brand-name: "INFINITIX";
  --ix-accent: #00caec;
  --ix-accent-strong: #00b6fe;
  --ix-accent-contrast: #020618;
  --ix-navy: #0f172b;

  /* ---- typography: Rubik (bundled locally, SIL OFL) like the website ---- */
  --ix-font: "Rubik", system-ui, -apple-system, "Segoe UI", "Noto Sans Hebrew", "Arial Hebrew", Arial, sans-serif;
  --ix-fsx: 1; --ix-fs-xs: calc(0.75rem * var(--ix-fsx)); --ix-fs-sm: calc(0.875rem * var(--ix-fsx)); --ix-fs-md: calc(1rem * var(--ix-fsx)); --ix-fs-lg: calc(1.25rem * var(--ix-fsx)); --ix-fs-xl: calc(1.75rem * var(--ix-fsx)); --ix-fs-xxl: calc(2.75rem * var(--ix-fsx));
  --ix-fw-regular: 400; --ix-fw-medium: 600; --ix-fw-bold: 900; --ix-tracking-brand: 0.22em;

  /* ---- spacing / radius / sizing ---- */
  --ix-sp-1: 4px; --ix-sp-2: 8px; --ix-sp-3: 12px; --ix-sp-4: 16px; --ix-sp-5: 24px; --ix-sp-6: 32px;
  --ix-radius-sm: 8px; --ix-radius-md: 12px; --ix-radius-lg: 16px; --ix-radius-pill: 999px;
  --ix-touch: 48px;
  --ix-card-min: 170px;

  /* ---- light theme ---- */
  --ix-bg: #f4f7f8; --ix-surface: #ffffff; --ix-surface-2: #eef3f5; --ix-text: #020618; --ix-muted: #4b616c;
  --ix-accent-ink: #0e7c99; --ix-soft: #e9f7fa;
  --ix-border: #dce6eb; --ix-ok: #00a63e; --ix-warn: #d08700; --ix-danger: #e7000b;
  --ix-on: color-mix(in srgb, var(--ix-accent) 14%, var(--ix-surface));
  --ix-shadow: 0 1px 2px rgba(2, 6, 24, .05), 0 6px 20px rgba(2, 6, 24, .06);
  display: block; height: 100%; min-height: 100vh;
}
:host(.dark) {
  --ix-bg: #020618; --ix-surface: #0f172b; --ix-surface-2: #1d293d; --ix-text: #f4f9ff; --ix-muted: #90a1b9;
  --ix-accent-ink: #00caec; --ix-soft: #0f2a3a;
  --ix-border: #1d293d; --ix-ok: #05df72; --ix-warn: #fdc700; --ix-danger: #ff6467;
  --ix-shadow: 0 1px 2px rgba(0, 0, 0, .4), 0 8px 24px rgba(0, 0, 0, .35);
}

/* ---------- design templates (0.13.0): only surfaces, radius, density and depth; logo, cyan accent, navy and Rubik stay ---------- */
:host(.tpl-night) {
  --ix-bg: #01040f; --ix-surface: #0a1226; --ix-surface-2: #141f36; --ix-border: #16233b; --ix-soft: #0c2a3a;
  --ix-radius-md: 16px; --ix-radius-lg: 22px;
  --ix-shadow: 0 0 0 1px rgba(0, 202, 236, .06), 0 10px 30px rgba(0, 0, 0, .55);
  --ix-on: color-mix(in srgb, var(--ix-accent) 22%, var(--ix-surface));
}
:host(.tpl-hotel) {
  --ix-bg: #ffffff; --ix-surface: #ffffff; --ix-surface-2: #f5f8f9; --ix-border: #cfdbe1;
  --ix-radius-sm: 3px; --ix-radius-md: 6px; --ix-radius-lg: 8px;
  --ix-sp-4: 20px; --ix-sp-5: 32px; --ix-sp-6: 44px; --ix-card-min: 230px;
  --ix-shadow: none;
}
:host(.dark.tpl-hotel) { --ix-bg: #060b18; --ix-surface: #060b18; --ix-surface-2: #0f172b; --ix-border: #243247; }
:host(.tpl-hotel) .tab[aria-current="page"] { background: transparent; border-radius: 0; border-color: transparent; border-block-end: 2px solid var(--ix-accent); }

/* ---- INFINITIX Signature: premium look - Bento depth, rounded corners, soft gradients; brand cyan and navy unchanged ---- */
:host(.tpl-signature) {
  --ix-bg: #f4f6f8; --ix-surface: #ffffff; --ix-surface-2: #eaf1f4; --ix-soft: #d9f5f9; --ix-border: #dbe6ea; --ix-muted: #5b6b7e;
  --ix-radius-sm: 12px; --ix-radius-md: 20px; --ix-radius-lg: 28px;
  --ix-shadow: 0 1px 2px rgba(16, 28, 44, .06), 0 8px 18px rgba(16, 28, 44, .07), 0 24px 48px rgba(16, 28, 44, .05);
  --ix-card-min: 190px;
}
:host(.dark.tpl-signature) { --ix-bg: #0b111b; --ix-surface: #101c2c; --ix-surface-2: #17263a; --ix-soft: #0f2c3a; --ix-border: #1c2c42; --ix-muted: #8fa3bb;
  --ix-shadow: 0 1px 2px rgba(0, 0, 0, .5), 0 12px 28px rgba(0, 0, 0, .45), 0 28px 56px rgba(0, 0, 0, .3); }
:host(.tpl-signature) .app { background: radial-gradient(1200px 520px at 85% -10%, color-mix(in srgb, var(--ix-accent) 12%, transparent), transparent 60%), var(--ix-bg); }
:host(.tpl-signature) .ix-card, :host(.tpl-signature) .panel, :host(.tpl-signature) .room-tile, :host(.tpl-signature) .lg-card {
  background: linear-gradient(160deg, var(--ix-surface), color-mix(in srgb, var(--ix-accent) 5%, var(--ix-surface-2))); border-color: color-mix(in srgb, var(--ix-border) 80%, transparent); }
:host(.tpl-signature) .topbar { background: color-mix(in srgb, var(--ix-surface) 88%, transparent); backdrop-filter: blur(8px); border-block-end-color: transparent; box-shadow: 0 1px 0 var(--ix-border), 0 10px 24px rgba(16, 28, 44, .05); }
:host(.tpl-signature) .brand::after { content: "SIGNATURE"; font-size: .56em; font-weight: 600; letter-spacing: .32em; color: var(--ix-accent-ink); margin-inline-start: var(--ix-sp-2); opacity: .9; }
:host(.tpl-signature) .hero .greet { letter-spacing: -.02em; }
@media (prefers-reduced-motion: no-preference) {
  :host(.tpl-signature) .ix-card, :host(.tpl-signature) .room-tile, :host(.tpl-signature) .lg-card { transition: transform .35s cubic-bezier(.2, .7, .2, 1), box-shadow .35s; }
  @media (hover: hover) { :host(.tpl-signature) .ix-card:hover, :host(.tpl-signature) .room-tile:hover { transform: translateY(-3px); } }
}




/* ---------- Signature: shared components used by every other screen (shopping, notifications, scenarios, settings, ...) ---------- */
:host(.tpl-signature) h1 { font-size: var(--ix-fs-xl); font-weight: var(--ix-fw-bold); letter-spacing: -.02em; }
:host(.tpl-signature) .btn { border-radius: var(--ix-radius-pill); transition: transform .2s, box-shadow .2s, background .2s; }
:host(.tpl-signature) .btn.primary { background: linear-gradient(135deg, #00caec, #00b6fe); border-color: transparent; color: #022; box-shadow: 0 6px 18px color-mix(in srgb, #00b6fe 35%, transparent); }
:host(.tpl-signature) .iconbtn { background: color-mix(in srgb, var(--ix-surface) 85%, transparent); backdrop-filter: blur(6px); }
:host(.tpl-signature) .chip[aria-pressed="true"], :host(.tpl-signature) .chip.on { background: linear-gradient(135deg, #00caec, #00b6fe); border-color: transparent; color: #022; }
:host(.tpl-signature) .input, :host(.tpl-signature) select, :host(.tpl-signature) textarea { border-radius: var(--ix-radius-md); transition: box-shadow .2s, border-color .2s; }
:host(.tpl-signature) .input:focus, :host(.tpl-signature) select:focus, :host(.tpl-signature) textarea:focus { outline: none; border-color: var(--ix-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ix-accent) 28%, transparent); }
:host(.tpl-signature) .tpl { border-radius: var(--ix-radius-lg); background: linear-gradient(160deg, var(--ix-surface), color-mix(in srgb, var(--ix-accent) 4%, var(--ix-surface-2))); box-shadow: var(--ix-shadow); }
:host(.tpl-signature) .tpl .tpl-ic { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; font-size: 1.4em; background: color-mix(in srgb, var(--ix-accent) 14%, transparent); }
:host(.tpl-signature) .erow { border-radius: var(--ix-radius-md); background: color-mix(in srgb, var(--ix-surface) 92%, transparent); }
:host(.tpl-signature) .badge { letter-spacing: .02em; }
:host(.tpl-signature) .scn-tile { border-radius: var(--ix-radius-lg); overflow: hidden; }
:host(.tpl-signature) .scn-tile .scn-ic { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; background: color-mix(in srgb, var(--ix-accent) 14%, transparent); }
:host(.tpl-signature) .scn-tile.has-bg .scn-ic { background: rgba(255, 255, 255, .18); }
:host(.tpl-signature) .toast { border-radius: var(--ix-radius-pill); backdrop-filter: blur(8px); }
:host(.tpl-signature) .modal { border-radius: calc(var(--ix-radius-lg) + 4px); }
@media (prefers-reduced-motion: no-preference) {
  @media (hover: hover) { :host(.tpl-signature) .tpl:hover, :host(.tpl-signature) .scn-tile:hover, :host(.tpl-signature) .erow:hover { transform: translateY(-2px); }
    :host(.tpl-signature) .btn:hover { transform: translateY(-1px); } }
  :host(.tpl-signature) .tpl, :host(.tpl-signature) .scn-tile, :host(.tpl-signature) .erow { transition: transform .25s cubic-bezier(.2, .7, .2, 1), box-shadow .25s; }
}
/* ---------- Signature device cards: the card itself shows the state ---------- */
:host(.tpl-signature) .ix-card { overflow: hidden; isolation: isolate; }
:host(.tpl-signature) .ix-card > * { position: relative; z-index: 2; }
:host(.tpl-signature) .ix-card::before { content: ""; position: absolute; inset: 0; z-index: 0; pointer-events: none; transition: opacity .5s, height .6s cubic-bezier(.2, .7, .2, 1); }
:host(.tpl-signature) .ix-card .card-title { font-weight: var(--ix-fw-medium); }
:host(.tpl-signature) .ix-card .card-state { font-size: var(--ix-fs-sm); }
/* light: a warm glow whose strength follows the brightness */
:host(.tpl-signature) .ix-card[data-card="light"]::before { background: radial-gradient(130px 110px at 88% -8%, rgba(255, 205, 110, calc(var(--lvl, 0) * .0075)), transparent 70%); }
:host(.tpl-signature) .ix-card[data-card="light"].is-on .ico { color: #f5b335; filter: drop-shadow(0 0 calc(var(--lvl, 0) * .09px) rgba(255, 190, 70, .9)); }
/* shutters: slats come down over the card; 100 = open */
:host(.tpl-signature) .ix-card[data-card="cover"]::before { height: calc((100 - var(--lvl, 100)) * 1%); inset-block-end: auto; opacity: .22;
  background: repeating-linear-gradient(to bottom, var(--ix-muted) 0 5px, transparent 5px 9px); border-block-end: 3px solid var(--ix-muted); }
/* climate: tint by what it is doing */
:host(.tpl-signature) .ix-card[data-card="climate"][data-mode="heat"]::before, :host(.tpl-signature) .ix-card[data-card="climate"][data-mode="heating"]::before { background: linear-gradient(160deg, rgba(255, 140, 60, .22), transparent 65%); }
:host(.tpl-signature) .ix-card[data-card="climate"][data-mode="cool"]::before, :host(.tpl-signature) .ix-card[data-card="climate"][data-mode="cooling"]::before { background: linear-gradient(160deg, rgba(0, 182, 254, .24), transparent 65%); }
:host(.tpl-signature) .ix-card[data-card="climate"] .stepper .val { font-size: var(--ix-fs-xl); font-weight: 300; font-variant-numeric: tabular-nums; }
:host(.tpl-signature) .ix-card[data-card="climate"] .stepper .btn { border-radius: 50%; width: 44px; min-width: 44px; padding: 0; }
/* alarm: a coloured edge that says armed / disarmed / triggered */
:host(.tpl-signature) .ix-card[data-card="alarm"]::before { inset-inline-end: auto; width: 6px; background: var(--ix-ok); }
:host(.tpl-signature) .ix-card[data-card="alarm"]:not([data-mode="disarmed"])::before { background: var(--ix-warn, #f59e0b); }
:host(.tpl-signature) .ix-card[data-card="alarm"][data-mode="triggered"]::before { background: var(--ix-danger); }
/* cameras and music */
:host(.tpl-signature) .ix-card[data-card="camera"] .cam-wrap, :host(.tpl-signature) .ix-card[data-card="camera"] .cam { border-radius: var(--ix-radius-md); overflow: hidden; }
:host(.tpl-signature) .ix-card[data-card="media_player"][data-mode="playing"]::before { inset-block-start: auto; height: 46px; opacity: .5;
  background: linear-gradient(to top, color-mix(in srgb, var(--ix-accent) 40%, transparent), transparent); }
@media (prefers-reduced-motion: no-preference) {
  :host(.tpl-signature) .ix-card[data-card="alarm"][data-mode="triggered"]::before { animation: ixPulse 1s ease-in-out infinite; }
  :host(.tpl-signature) .ix-card[data-card="media_player"][data-mode="playing"]::before { animation: ixPulse 2.4s ease-in-out infinite; }
}
@keyframes ixPulse { 50% { opacity: .35; } }

.pic-row[hidden] { display: none; }
.pic-list { display: grid; gap: 8px; margin-block: var(--ix-sp-3); }
.pic-row { position: relative; display: flex; align-items: center; gap: var(--ix-sp-3); padding: 6px; border: 1px solid var(--ix-border); border-radius: var(--ix-radius-md); background: var(--ix-surface); }
.pic-th { position: relative; width: 96px; height: 54px; border-radius: 10px; overflow: hidden; flex: none; background: var(--ix-surface-2); }
.pic-nm { flex: 1; display: grid; } .pic-pen { position: static !important; flex: none; }
:host(.compact) { --ix-sp-4: 10px; --ix-sp-5: 12px; --ix-card-min: 160px; }
/* ---------- personal edit mode (prefs.js) ---------- */
:host(.no-anim) *, :host(.no-anim) *::before, :host(.no-anim) *::after { animation: none !important; transition: none !important; }
.ed-banner { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ix-sp-3); padding: var(--ix-sp-3) var(--ix-sp-4); margin-block-end: var(--ix-sp-4); border-radius: var(--ix-radius-md); background: var(--ix-soft); border: 1px dashed var(--ix-accent); }
.ed-banner span { flex: 1; min-width: 180px; }
.ed-bar { position: absolute; inset-inline: 6px; bottom: 6px; z-index: 6; display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; }
.ed-b { min-width: 36px; height: 36px; border-radius: 18px; border: 0; cursor: pointer; background: rgba(2, 6, 24, .72); color: #fff; font-size: 14px; backdrop-filter: blur(4px); }
.ed-b:hover, .ed-b:focus-visible { background: var(--ix-accent-ink, #00b6fe); }
.rt-wrap[draggable="true"] { cursor: grab; } .rt-wrap.dragging { opacity: .45; } .rt-wrap.drop-on .room-tile { outline: 3px dashed var(--ix-accent); outline-offset: 3px; }
.rt-wrap.dimmed .room-tile { opacity: .4; filter: grayscale(.7); }
.room-grid > .rt-wrap.sz-l { grid-column: span 2; } .rt-wrap.sz-s .room-tile { min-height: 84px; }
.rt-wrap.sz-l .room-tile { min-height: 190px; }
.ed-add { border: 2px dashed var(--ix-border); background: transparent; align-items: center; justify-content: center; color: var(--ix-muted); box-shadow: none; }
.ed-plus { font-size: 2rem; line-height: 1; }
.ed-list { max-height: 260px; overflow: auto; border: 1px solid var(--ix-border); border-radius: var(--ix-radius-md); padding: 4px 8px; margin-block-start: 6px; }
.ed-row { min-height: 40px; gap: 8px; justify-content: flex-start !important; margin: 0 !important; }
/* ---------- pictures of rooms and scenarios (images.js) ---------- */
.has-bg { position: relative; overflow: hidden; isolation: isolate; color: #fff; }
.has-bg > :not(.ix-bg):not(.ig-edit) { position: relative; z-index: 2; }
.has-bg .rt-meta, .has-bg .rt-name, .has-bg .scn-nm, .has-bg h1, .has-bg .muted { color: #fff; text-shadow: 0 1px 3px rgba(2, 6, 24, .6); }
.ix-bg { position: absolute; inset: 0; z-index: 0; overflow: hidden; border-radius: inherit; background: var(--ix-surface-2); }
.ix-bg > img, .ix-bg > svg { width: 100%; height: 100%; object-fit: cover; display: block; transform-origin: center;
  transform: translate(calc(var(--x, 0) * 18%), calc(var(--y, 0) * 18%)) scale(var(--z, 1)); filter: brightness(var(--b, 1)); }
.ix-bg::after { content: ""; position: absolute; inset: 0; background: linear-gradient(to top, rgba(2, 6, 24, var(--o, .35)), rgba(2, 6, 24, calc(var(--o, .35) * .25))); }
.ix-bg.broken > img { display: none; }
.rt-wrap { position: relative; display: flex; } .rt-wrap > .room-tile, .rt-wrap > .scn-tile { flex: 1; }
.ig-edit { position: absolute; top: 8px; inset-inline-end: 8px; z-index: 5; width: 44px; height: 44px; border-radius: 50%; border: 0; cursor: pointer; font-size: 17px;
  background: rgba(2, 6, 24, .55); color: #fff; backdrop-filter: blur(4px); opacity: .85; }
.ig-edit:hover, .ig-edit:focus-visible { opacity: 1; background: var(--ix-accent-ink, #00b6fe); }
.sc-wrap .ig-edit { top: 4px; inset-inline-end: 4px; width: 28px; height: 28px; font-size: 13px; }
.splash { position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center; background: #020618; color: #fff; isolation: isolate; cursor: pointer; }
.splash .ix-bg::after { background: rgba(2, 6, 24, .55); }
.splash-in { position: relative; z-index: 2; display: grid; justify-items: center; gap: 18px; padding: 24px; text-align: center; }
.splash-logo { width: min(280px, 62vw); height: auto; }
.splash-bar { width: 140px; height: 3px; border-radius: 2px; background: rgba(255, 255, 255, .15); overflow: hidden; } .splash-bar i { display: block; height: 100%; width: 100%; background: #00caec; transform-origin: left; }
.splash.boot { cursor: default; } .splash.light { background: #fff; }
/* the opening screen continues the launch screen before it: same place, same size, no entrance, and the bar goes on from where it was */
.splash.boot .splash-in { padding: 0; } .splash.boot .splash-bar { position: absolute; top: calc(100% + 16px); } .splash.light .splash-bar { background: rgba(15, 23, 43, .12); }
.splash.in-app .splash-logo { width: 184px; } .splash.boot .splash-bar i { transform: scaleX(.95); }
.splash.out { opacity: 0; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) { .splash { transition: opacity .5s; } .splash-logo { animation: spIn .9s cubic-bezier(.2, .7, .2, 1) both; } .splash-bar i { animation: spBar 1.6s ease-out both; } .splash.boot { transition-duration: .25s; } .splash.boot .splash-logo { animation: none; } .splash.boot .splash-bar i { animation: spBarOn 1.4s ease-out both; } }
@keyframes spIn { from { opacity: 0; transform: scale(.94) translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes spBarOn { from { transform: scaleX(.6); } to { transform: scaleX(.95); } }
@keyframes spBar { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.hero.hero-img { min-height: 190px; padding: var(--ix-sp-5); border-radius: var(--ix-radius-lg); align-items: flex-end; }
.hero.hero-img .date, .hero.hero-img .weather, .hero.hero-img .clock, .hero.hero-img .greet { color: #fff; text-shadow: 0 1px 4px rgba(2, 6, 24, .65); }
.rhero { position: relative; border-radius: var(--ix-radius-lg); padding: var(--ix-sp-5) var(--ix-sp-4); min-height: 120px; display: flex; align-items: flex-end; margin-block-end: var(--ix-sp-4); }
.rhero > .row { width: 100%; }
.rhero .iconbtn { background: rgba(2, 6, 24, .55); color: #fff; border-color: transparent; }
.scn-tile.has-bg { min-height: 84px; }
:host(.tpl-signature) .room-tile.has-bg { min-height: 150px; border: 0; }
:host(.tpl-signature) .room-tile.has-bg .rt-top svg, :host(.tpl-signature) .room-tile.has-bg .rt-top * { color: #fff; }
@media (prefers-reduced-motion: no-preference) { .ix-bg > img, .ix-bg > svg { transition: transform .6s cubic-bezier(.2, .7, .2, 1); } .room-tile.has-bg:hover .ix-bg > *, .scn-tile.has-bg:hover .ix-bg > * { transform: translate(calc(var(--x, 0) * 18%), calc(var(--y, 0) * 18%)) scale(calc(var(--z, 1) * 1.06)); } }
/* editor */
.modal.wide { width: min(640px, 100%); max-height: 92vh; overflow: auto; }
.modal.wide > .row:last-child { position: sticky; bottom: calc(var(--ix-sp-5) * -1); background: var(--ix-surface); padding-block: var(--ix-sp-3); margin-block-end: calc(var(--ix-sp-5) * -1); }
.ig-prev { position: relative; aspect-ratio: 16 / 9; border-radius: var(--ix-radius-md); overflow: hidden; touch-action: none; cursor: grab; color: #fff; margin-block-end: var(--ix-sp-3); isolation: isolate; }
.ig-prev-t { position: absolute; inset-inline: 12px; bottom: 10px; z-index: 2; font-size: var(--ix-fs-lg); text-shadow: 0 1px 4px rgba(2, 6, 24, .7); }
.ig-tabs, .ig-kinds { display: flex; flex-wrap: wrap; gap: 6px; margin-block-end: var(--ix-sp-3); }
.ig-ths { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
.ig-th { padding: 0; border: 2px solid var(--ix-border); border-radius: var(--ix-radius-md); overflow: hidden; background: var(--ix-surface); cursor: pointer; text-align: center; font-size: var(--ix-fs-sm); color: var(--ix-text); }
.ig-th svg { display: block; width: 100%; height: auto; aspect-ratio: 16 / 10; } .ig-th.on { border-color: var(--ix-accent); }
.ig-th .ix-bg { position: relative; display: block; aspect-ratio: 16 / 10; } .ig-th .ix-bg::after { display: none; } .ig-mine-h { margin: 8px 0 6px; font-size: var(--ix-fs-sm); }
.ig-drop { border: 2px dashed var(--ix-border); border-radius: var(--ix-radius-md); padding: var(--ix-sp-5); text-align: center; }
.ig-ranges { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 4px 16px; margin-block-start: var(--ix-sp-3); }
.ig-r { display: grid; gap: 2px; font-size: var(--ix-fs-sm); } .ig-r input { width: 100%; min-height: 32px; }
.tpl-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: var(--ix-sp-4); margin-block: var(--ix-sp-4); }
.tpl-card { text-align: start; display: flex; flex-direction: column; gap: var(--ix-sp-2); padding: var(--ix-sp-3); background: var(--ix-surface);
  border: 2px solid var(--ix-border); border-radius: var(--ix-radius-md); min-height: var(--ix-touch); }
.tpl-card.on { border-color: var(--ix-accent); }
.tpl-name { font-weight: var(--ix-fw-medium); display: flex; align-items: center; gap: var(--ix-sp-2); flex-wrap: wrap; }
.tpl-cur { font-size: var(--ix-fs-xs); color: var(--ix-accent-ink); font-weight: 400; }
.tpl-prev { display: flex; flex-direction: column; height: 112px; overflow: hidden; border-radius: 8px; }
.tpl-prev-bar { display: flex; align-items: center; gap: 8px; padding: 8px 10px; }
.tpl-prev-bar i { width: 10px; height: 10px; border-radius: 50%; display: block; }
.tpl-prev-bar b { width: 46px; height: 6px; border-radius: 3px; display: block; }
.tpl-prev-body { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px; }

* { box-sizing: border-box; }
.app { font-family: var(--ix-font); color: var(--ix-text); background: var(--ix-bg); min-height: 100vh; height: 100%;
  display: flex; flex-direction: column; font-size: var(--ix-fs-md); -webkit-tap-highlight-color: transparent; }
[hidden] { display: none !important; }
button, select, input { font: inherit; color: inherit; }
button { cursor: pointer; }
:focus-visible { outline: 2px solid var(--ix-accent); outline-offset: 2px; }

/* ---------- top bar / nav ---------- */
.topbar { display: flex; align-items: center; gap: var(--ix-sp-3); padding: var(--ix-sp-3) var(--ix-sp-4);
  background: var(--ix-surface); border-block-end: 1px solid var(--ix-border); position: sticky; top: 0; z-index: 5; }
.brand { font-weight: var(--ix-fw-bold); letter-spacing: var(--ix-tracking-brand); font-size: var(--ix-fs-md); color: var(--ix-text);
  display: inline-flex; align-items: center; gap: var(--ix-sp-2); white-space: nowrap; }
.brand .mark { color: var(--ix-accent); font-size: 1.4em; line-height: 1; letter-spacing: 0; }
.brand .word { font-weight: 300; }
.nav { display: flex; gap: var(--ix-sp-2); overflow-x: auto; flex: 1; scrollbar-width: none; padding-block: 2px; }
.nav::-webkit-scrollbar { display: none; }
.tab { min-height: var(--ix-touch); padding-inline: var(--ix-sp-4); border: 1px solid transparent; background: transparent;
  border-radius: var(--ix-radius-pill); color: var(--ix-muted); white-space: nowrap; display: inline-flex; align-items: center; gap: var(--ix-sp-2); }
.tab[aria-current="page"] { background: var(--ix-on); color: var(--ix-text); border-color: color-mix(in srgb, var(--ix-accent) 40%, transparent); font-weight: var(--ix-fw-medium); }
.iconbtn { width: var(--ix-touch); height: var(--ix-touch); border-radius: var(--ix-radius-pill); border: 1px solid var(--ix-border);
  background: var(--ix-surface); display: inline-grid; place-items: center; flex: none; }
.iconbtn[aria-pressed="true"] { background: var(--ix-accent); color: var(--ix-accent-contrast); border-color: var(--ix-accent); }
.bell { position: relative; color: var(--ix-text); margin-inline-start: auto; }
.rail-admin .bell { margin-inline-start: 0; }
/* top bar: the bell is pinned in the corner exactly where the microphone sits, with the same size and height; with the microphone present it is placed beside it */
.topbar .bell { position: fixed; z-index: 40; width: 44px; height: 44px; margin: 0; box-shadow: 0 2px 8px rgba(2, 6, 24, .12);
  inset-block-start: calc(env(safe-area-inset-top, 0px) + 3px); inset-inline-end: 8px; }
.topbar .bell.with-mic { inset-inline-end: 60px; }
@media (min-width: 701px) {
  .topbar .bell { width: 46px; height: 46px; inset-block-start: calc(env(safe-area-inset-top, 0px) + 8px); inset-inline-end: calc(12px + var(--ix-vend, 0px)); }
  .topbar .bell.with-mic { inset-inline-end: calc(70px + var(--ix-vend, 0px)); }
}
.bell-dot { display: none; position: absolute; top: 8px; inset-inline-end: 9px; width: 11px; height: 11px; border-radius: 50%; background: #ff4d5e; border: 2px solid var(--ix-surface); }
.bell.has-new .bell-dot { display: block; }
.bell-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--ix-sp-2); max-height: 55vh; overflow: auto; }
.bell-row { display: flex; align-items: center; gap: var(--ix-sp-3); padding: var(--ix-sp-3); border-radius: var(--ix-radius-md, 12px); border: 1px solid var(--ix-border); }
.bell-row.new { border-color: #ff4d5e; background: color-mix(in srgb, #ff4d5e 8%, transparent); }
.bell-txt { display: grid; gap: 2px; }
.dm-back { position: fixed; inset: 0; background: rgba(0, 0, 0, .45); z-index: 30; }
.drawer { position: fixed; inset-block: 0; inset-inline-start: 0; width: min(320px, 86vw); background: var(--ix-surface); color: var(--ix-text); z-index: 31;
  box-shadow: var(--ix-shadow); overflow-y: auto; padding: var(--ix-sp-4); display: flex; flex-direction: column; gap: var(--ix-sp-3); }
.dm-logo { height: 30px; width: auto; max-width: 70%; object-fit: contain; }
.dm-head { display: flex; align-items: center; justify-content: space-between; }
.dm-group { display: flex; flex-direction: column; gap: 2px; padding-block-start: var(--ix-sp-3); border-block-start: 1px solid var(--ix-border); }
.dm-title { color: var(--ix-muted); font-size: var(--ix-fs-sm); padding-inline: var(--ix-sp-2); margin-block-end: var(--ix-sp-1); }
.dm-item { display: flex; align-items: center; gap: var(--ix-sp-3); min-height: var(--ix-touch); padding-inline: var(--ix-sp-3); border: 0; background: transparent; border-radius: var(--ix-radius-md, 12px); text-align: start; width: 100%; }
.dm-item:hover, .dm-item[aria-current="page"], .dm-item[aria-pressed="true"] { background: var(--ix-on); font-weight: var(--ix-fw-medium); }
.dm-ic { width: 1.6em; text-align: center; flex: none; }
.floating-nav { position: fixed; inset-block-end: var(--ix-sp-4); inset-inline-end: var(--ix-sp-4); z-index: 6; box-shadow: var(--ix-shadow); }
.banner { padding: var(--ix-sp-2) var(--ix-sp-4); font-size: var(--ix-fs-sm); text-align: center; background: var(--ix-warn); color: #fff; font-weight: var(--ix-fw-medium); }

.content { flex: 1; overflow: auto; padding: var(--ix-sp-5) var(--ix-sp-4) calc(var(--ix-sp-6) + 24px); }
.page { max-width: 1280px; margin-inline: auto; }
h1, h2, h3 { margin: 0; font-weight: var(--ix-fw-medium); }
h1 { margin-block-end: var(--ix-sp-4); }
.row h1, .row.spread h1 { margin-block-end: 0; }
.field select, .field .input[type="text"], .field input.input:not([type="color"]) { max-width: 480px; }
h2 { font-size: var(--ix-fs-lg); margin-block: var(--ix-sp-5) var(--ix-sp-3); }
.muted { color: var(--ix-muted); }
.small { font-size: var(--ix-fs-sm); }

/* ---------- home header ---------- */
.hero { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: var(--ix-sp-4); margin-block-end: var(--ix-sp-4); }
.hero .greet { font-size: var(--ix-fs-xl); font-weight: var(--ix-fw-bold); letter-spacing: -0.01em; }
.hero .clock { font-size: var(--ix-fs-xxl); font-weight: 300; line-height: 1; font-variant-numeric: tabular-nums; }
.hero .date { color: var(--ix-muted); margin-block-start: var(--ix-sp-1); }
.weather { display: inline-flex; align-items: center; gap: var(--ix-sp-2); padding: var(--ix-sp-2) var(--ix-sp-4); border-radius: var(--ix-radius-pill); background: var(--ix-surface); border: 1px solid var(--ix-border); }

/* ---------- grids ---------- */
.grid { display: grid; gap: var(--ix-sp-3); grid-template-columns: repeat(auto-fill, minmax(var(--ix-card-min), 1fr)); }
.size-l { grid-column: span 2; }

/* ---- layout: Rows (one row per device, grouped by room) ---- */
.layout-rows .grid, .layout-rows .grid.room-grid { grid-template-columns: 1fr; gap: var(--ix-sp-2); }
.layout-rows .size-l { grid-column: auto; }
.layout-rows .room-tile { min-height: 64px; flex-direction: row; align-items: center; }
.layout-rows .room-tile .rt-top { order: 2; gap: var(--ix-sp-3); }
.layout-rows .ix-card { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; padding-block: var(--ix-sp-3); }
.layout-rows .ix-card > .card-head { flex: 1 1 200px; }
.layout-rows .ix-card .cam-wrap, .layout-rows .ix-card[data-card="camera"] { flex-direction: column; align-items: stretch; }

/* ---- layout: Rail (fixed side column with clock, summary and rooms) ---- */
.rail-wrap { display: flex; flex: 1; min-height: 0; }
.rail { width: 280px; flex: none; background: var(--ix-navy); color: #f4f9ff; padding: var(--ix-sp-5) var(--ix-sp-4); display: flex; flex-direction: column; gap: var(--ix-sp-3); overflow: auto; }
.dark .rail, :host(.dark) .rail { background: var(--ix-surface); }
.rail .brand { color: #f4f9ff; margin-block-end: var(--ix-sp-4); }
.rail-clock { font-size: 3.25rem; font-weight: 300; line-height: 1; font-variant-numeric: tabular-nums; }
.rail-date { color: #b6c6d7; }
.rail .weather { background: rgba(255, 255, 255, .08); border-color: rgba(255, 255, 255, .14); color: #f4f9ff; align-self: flex-start; }
.rail .weather .muted { color: #b6c6d7; }
.rail-nav { display: flex; flex-direction: column; gap: 4px; margin-block-start: var(--ix-sp-4); flex: 1; }
.rail-nav .tab { color: #b6c6d7; justify-content: flex-start; border-radius: var(--ix-radius-sm); }
.rail-nav .tab[aria-current="page"] { background: rgba(0, 202, 236, .16); color: #fff; border-color: rgba(0, 202, 236, .5); }
.rail-admin { display: flex; gap: var(--ix-sp-2); }
.rail-admin .iconbtn { background: rgba(255, 255, 255, .08); border-color: rgba(255, 255, 255, .14); color: #f4f9ff; }
.rail-admin .iconbtn[aria-pressed="true"] { background: var(--ix-accent); color: var(--ix-accent-contrast); }
.rail-wrap > .content { flex: 1; min-width: 0; }

/* ---- layout: Stage (one room per screen, big type, swipe between rooms) ---- */
.lay-stage .nav { display: none; }
.lay-stage .topbar { background: transparent; border-block-end: 0; justify-content: space-between; }
.stage-head { display: flex; align-items: center; justify-content: space-between; gap: var(--ix-sp-4); max-width: 1280px; margin-inline: auto; margin-block-end: var(--ix-sp-2); }
.stage-title { font-size: clamp(2.25rem, 7vw, 4.5rem); font-weight: var(--ix-fw-bold); letter-spacing: -0.02em; line-height: 1.05; margin: 0; text-align: center; flex: 1; }
.stage-dots { display: flex; justify-content: center; gap: 8px; margin-block-end: var(--ix-sp-5); }
.stage-dots i { width: 8px; height: 8px; border-radius: 50%; background: var(--ix-border); }
.stage-dots i.on { background: var(--ix-accent); width: 24px; border-radius: 4px; }
@media (max-width: 420px) { .size-l { grid-column: span 1; } }

.room-tile { text-align: start; border: 1px solid var(--ix-border); background: var(--ix-surface); border-radius: var(--ix-radius-lg);
  padding: var(--ix-sp-4); min-height: 112px; display: flex; flex-direction: column; justify-content: space-between; gap: var(--ix-sp-3); box-shadow: var(--ix-shadow); }
.room-tile .rt-top { display: flex; justify-content: space-between; align-items: center; }
.room-tile .rt-name { font-size: var(--ix-fs-lg); font-weight: var(--ix-fw-medium); }
.room-tile .rt-meta { color: var(--ix-muted); font-size: var(--ix-fs-sm); }

/* ---------- cards ---------- */
.ix-card { position: relative; background: var(--ix-surface); border: 1px solid var(--ix-border); border-radius: var(--ix-radius-md);
  padding: var(--ix-sp-4); display: flex; flex-direction: column; gap: var(--ix-sp-3); box-shadow: var(--ix-shadow); min-width: 0; }
.ix-card.is-on { background: var(--ix-on); border-color: color-mix(in srgb, var(--ix-accent) 45%, var(--ix-border)); }
.ix-card.unavail { opacity: .62; }
.ix-card.busy { opacity: .75; }
.ix-card.flash-ok { outline: 2px solid var(--ix-ok); }
.ix-card.flash-err { outline: 2px solid var(--ix-danger); }
.card-head { display: flex; align-items: center; gap: var(--ix-sp-3); min-width: 0; }
.ico { --mdc-icon-size: 24px; width: 24px; height: 24px; flex: none; color: var(--ix-accent); display: inline-block; text-align: center; line-height: 24px; }
.ix-card:not(.is-on) .ico { color: var(--ix-muted); }
.card-title { font-weight: var(--ix-fw-medium); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-clamp: 2; flex: 1; min-width: 0; overflow-wrap: anywhere; line-height: 1.25; }
.card-state { color: var(--ix-muted); font-size: var(--ix-fs-sm); }
.card-state.err { color: var(--ix-danger); }
.card-value { font-size: var(--ix-fs-xl); font-weight: 300; font-variant-numeric: tabular-nums; }
.card-value small { font-size: var(--ix-fs-md); color: var(--ix-muted); margin-inline-start: 4px; }
.controls { display: flex; flex-wrap: wrap; gap: var(--ix-sp-2); align-items: center; }
.btn { min-height: var(--ix-touch); min-width: var(--ix-touch); padding-inline: var(--ix-sp-4); border-radius: var(--ix-radius-sm);
  border: 1px solid var(--ix-border); background: var(--ix-surface-2); display: inline-flex; align-items: center; justify-content: center; gap: var(--ix-sp-2); }
.btn.primary { background: var(--ix-accent); color: var(--ix-accent-contrast); border-color: var(--ix-accent); font-weight: var(--ix-fw-medium); }
.btn.danger { color: var(--ix-danger); }
.btn:disabled, .ix-card.unavail .btn, .ix-card.unavail input { opacity: .5; pointer-events: none; }
.ix-card.inert { pointer-events: none; }
.switch { position: relative; width: 56px; height: 32px; border-radius: var(--ix-radius-pill); border: 1px solid var(--ix-border); background: var(--ix-surface-2); padding: 0; flex: none; }
.switch::after { content: ""; position: absolute; inset-block-start: 3px; inset-inline-start: 3px; width: 24px; height: 24px; border-radius: 50%; background: var(--ix-muted); transition: inset-inline-start .15s, background .15s; }
.switch[aria-checked="true"] { background: var(--ix-accent); border-color: var(--ix-accent); }
.switch[aria-checked="true"]::after { inset-inline-start: 27px; background: var(--ix-accent-contrast); }
.switch-hit { min-width: var(--ix-touch); min-height: var(--ix-touch); display: grid; place-items: center; background: none; border: 0; padding: 0; }
.slider-row { display: grid; grid-template-columns: auto 1fr auto; gap: var(--ix-sp-3); align-items: center; font-size: var(--ix-fs-sm); color: var(--ix-muted); }
input[type="range"] { width: 100%; min-height: var(--ix-touch); accent-color: var(--ix-accent); margin: 0; }
output { min-width: 3ch; text-align: end; font-variant-numeric: tabular-nums; color: var(--ix-text); }
.stepper { display: flex; align-items: center; gap: var(--ix-sp-3); }
.stepper .val { font-size: var(--ix-fs-xl); font-weight: 300; min-width: 4ch; text-align: center; font-variant-numeric: tabular-nums; }
select, .input { min-height: var(--ix-touch); border: 1px solid var(--ix-border); background: var(--ix-surface); border-radius: var(--ix-radius-sm); padding-inline: var(--ix-sp-3); max-width: 100%; }
.cam { width: 100%; aspect-ratio: 16 / 9; background: #000; border-radius: var(--ix-radius-sm); object-fit: cover; display: block; }
.cam-wrap { position: relative; }
.edit-row { display: flex; flex-wrap: wrap; gap: 4px; padding-block-start: var(--ix-sp-2); border-block-start: 1px dashed var(--ix-border); }
.edit-row .iconbtn { width: 40px; height: 40px; font-size: var(--ix-fs-sm); }
.badge { font-size: var(--ix-fs-xs); padding: 2px 8px; border-radius: var(--ix-radius-pill); background: var(--ix-surface-2); color: var(--ix-muted); white-space: nowrap; }
.badge.warn { background: color-mix(in srgb, var(--ix-warn) 20%, transparent); color: var(--ix-warn); }
.badge.ok { background: color-mix(in srgb, var(--ix-ok) 18%, transparent); color: var(--ix-ok); }
.empty { padding: var(--ix-sp-6); text-align: center; color: var(--ix-muted); border: 1px dashed var(--ix-border); border-radius: var(--ix-radius-md); }

/* ---------- forms / panels ---------- */
.panel { background: var(--ix-surface); border: 1px solid var(--ix-border); border-radius: var(--ix-radius-lg); padding: var(--ix-sp-5); box-shadow: var(--ix-shadow); margin-block-end: var(--ix-sp-4); }
.field { display: flex; flex-direction: column; gap: var(--ix-sp-1); margin-block-end: var(--ix-sp-4); }
.field > label, .label { font-size: var(--ix-fs-sm); color: var(--ix-muted); }
.row { display: flex; flex-wrap: wrap; gap: var(--ix-sp-3); align-items: center; }
.row.spread { justify-content: space-between; }
.choice-grid { display: grid; gap: var(--ix-sp-3); grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
.choice { text-align: start; border: 2px solid var(--ix-border); background: var(--ix-surface); border-radius: var(--ix-radius-md); padding: var(--ix-sp-4); min-height: var(--ix-touch); display: flex; flex-direction: column; gap: var(--ix-sp-1); }
.choice[aria-pressed="true"] { border-color: var(--ix-accent); background: var(--ix-on); }
.choice b { font-weight: var(--ix-fw-medium); }
.sc-modes { display: grid; gap: var(--ix-sp-2); grid-template-columns: 1fr; }
.sc-mode { padding: var(--ix-sp-3) var(--ix-sp-4); width: 100%; }
.stats { display: grid; gap: var(--ix-sp-3); grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
.stat { background: var(--ix-surface-2); border-radius: var(--ix-radius-md); padding: var(--ix-sp-3) var(--ix-sp-4); }
.stat b { display: block; font-size: var(--ix-fs-xl); font-weight: 300; }
.stat span { font-size: var(--ix-fs-sm); color: var(--ix-muted); }

/* ---------- wizard ---------- */
.wiz { max-width: 1100px; margin-inline: auto; }
.progress { display: flex; gap: 6px; margin-block: var(--ix-sp-3) var(--ix-sp-4); }
.progress i { flex: 1; height: 6px; border-radius: 3px; background: var(--ix-border); }
.progress i.done { background: var(--ix-accent); }
.progress i.now { background: color-mix(in srgb, var(--ix-accent) 55%, var(--ix-border)); }
.wiz-foot { position: sticky; inset-block-end: 0; display: flex; justify-content: space-between; gap: var(--ix-sp-3); padding: var(--ix-sp-3) 0; background: linear-gradient(transparent, var(--ix-bg) 30%); }

/* ---------- entity list ---------- */
.filters { display: flex; flex-wrap: wrap; gap: var(--ix-sp-2); margin-block-end: var(--ix-sp-3); align-items: center; }
.filters .input { flex: 1 1 200px; }
.elist { display: flex; flex-direction: column; gap: var(--ix-sp-2); }
.erow { display: grid; grid-template-columns: auto 1fr auto; gap: var(--ix-sp-3); align-items: center; padding: var(--ix-sp-3); border: 1px solid var(--ix-border); border-radius: var(--ix-radius-md); background: var(--ix-surface); }
.erow.off { opacity: .6; }
.erow .meta { min-width: 0; }
.erow .nm { font-weight: var(--ix-fw-medium); overflow: hidden; text-overflow: ellipsis; }
.erow .id { font-size: var(--ix-fs-xs); color: var(--ix-muted); text-align: start; unicode-bidi: isolate; overflow-wrap: anywhere; }
.erow .tags { display: flex; flex-wrap: wrap; gap: 6px; margin-block-start: 4px; }
.erow .acts { display: flex; flex-wrap: wrap; gap: var(--ix-sp-2); align-items: center; justify-content: flex-end; }
.chk { width: 26px; height: 26px; accent-color: var(--ix-accent); }
.note { font-size: var(--ix-fs-sm); color: var(--ix-warn); margin-block-start: 4px; }
.iconpick { display: flex; flex-wrap: wrap; gap: 6px; }
.iconpick button { width: 44px; height: 44px; border-radius: var(--ix-radius-sm); border: 1px solid var(--ix-border); background: var(--ix-surface); display: grid; place-items: center; }
.iconpick button[aria-pressed="true"] { border-color: var(--ix-accent); background: var(--ix-on); }

/* ---------- modal / toast ---------- */
.overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, .5); display: grid; place-items: center; z-index: 20; padding: var(--ix-sp-4); }
.modal { background: var(--ix-surface); color: var(--ix-text); border-radius: var(--ix-radius-lg); padding: var(--ix-sp-5); width: min(520px, 100%); max-height: 90vh; overflow: auto; box-shadow: var(--ix-shadow); }
.modal h3 { font-size: var(--ix-fs-lg); margin-block-end: var(--ix-sp-3); }
.modal .row { justify-content: flex-end; margin-block-start: var(--ix-sp-4); }
.toast { position: fixed; inset-inline: var(--ix-sp-4); inset-block-end: var(--ix-sp-4); margin-inline: auto; width: fit-content; max-width: 92vw; z-index: 30;
  padding: var(--ix-sp-3) var(--ix-sp-5); border-radius: var(--ix-radius-pill); background: var(--ix-text); color: var(--ix-bg); box-shadow: var(--ix-shadow); }
.toast.err { background: var(--ix-danger); color: #fff; }

/* ---------- device modes: phone (navigation at the bottom), tablet and desktop (navigation on top) ---------- */
.tab { display: inline-flex; align-items: center; gap: 6px; }
.tab .ti { display: none; }
.mode-mobile .topbar { justify-content: center; padding-block: 8px; }
.mode-mobile .brand .word { display: inline; }
.mode-mobile .content { padding-block-end: calc(96px + env(safe-area-inset-bottom)); }
.bottombar { position: fixed; inset-inline: 0; bottom: 0; z-index: 20; display: flex; align-items: stretch; gap: 4px; background: var(--ix-surface);
  border-block-start: 1px solid var(--ix-border); padding: 6px 8px calc(6px + env(safe-area-inset-bottom)); box-shadow: 0 -2px 12px rgba(0, 0, 0, .06); }
.bottombar .iconbtn { align-self: center; flex: none; }
.bottombar .nav { flex: 1; min-width: 0; gap: 4px; }
.bottombar .tab { flex-direction: column; justify-content: center; gap: 2px; min-width: 68px; min-height: 56px; padding-inline: 10px; font-size: var(--ix-fs-sm); border-radius: var(--ix-radius-md, 12px); white-space: nowrap; }
.bottombar .tab .ti { display: block; font-size: 1.35em; line-height: 1; }
.mode-tablet .tab { min-height: 52px; font-size: var(--ix-fs-lg, 1.1rem); padding-inline: var(--ix-sp-5); }
.mode-tablet .content { padding-inline: var(--ix-sp-6); }
.mode-tablet .iconbtn { width: 52px; height: 52px; }
.mode-desktop .content { padding-inline: max(var(--ix-sp-6), calc((100% - 1280px) / 2)); }
.home-cols { display: block; }
.home-side > *:first-child, .home-main > h2.first { margin-block-start: 0; }
@media (min-width: 900px) {
  .mode-desktop .home-cols, .mode-tablet .home-cols { display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); gap: var(--ix-sp-6); align-items: start; }
  .mode-desktop .home-side, .mode-tablet .home-side { position: sticky; inset-block-start: var(--ix-sp-4); }
  .home-main > h2.first { margin-block-start: 0; }
}
.linkbtn { background: none; border: 1px solid var(--ix-border); color: var(--ix-accent); border-radius: var(--ix-radius-pill); padding: 6px 14px; font: inherit; font-size: var(--ix-fs-sm); cursor: pointer; min-height: 36px; }
.linkbtn:hover { background: var(--ix-on); }
.sm-bar { height: 10px; border-radius: 999px; background: var(--ix-border); overflow: hidden; margin-block-start: 6px; }
.sm-bar i { display: block; height: 100%; background: var(--ix-accent); border-radius: 999px; transition: width .25s; }
.sm-bar.over i { background: repeating-linear-gradient(45deg, var(--ix-danger), var(--ix-danger) 6px, color-mix(in srgb, var(--ix-danger) 60%, #fff) 6px, color-mix(in srgb, var(--ix-danger) 60%, #fff) 12px); }
.sm-sug { padding-block: 8px; border-block-end: 1px solid var(--ix-border); }
.sm-cat { display: grid; grid-template-columns: 110px 1fr auto; gap: 10px; align-items: center; padding-block: 4px; } .sm-cat .sm-bar { margin: 0; }
.sm-w .sm-latest { margin: 8px 0 6px; padding-inline-start: 20px; } .sm-w .sm-latest li { padding-block: 2px; }
.sm-mode { position: fixed; inset: 0; z-index: 40; background: var(--ix-bg); color: var(--ix-text); overflow: auto; padding: var(--ix-sp-4); }
.sm-head { display: flex; align-items: center; gap: var(--ix-sp-3); position: sticky; inset-block-start: 0; background: var(--ix-bg); padding-block-end: var(--ix-sp-3); }
.sm-body { max-width: 720px; margin-inline: auto; }
.sm-big { display: flex; align-items: center; gap: 16px; width: 100%; min-height: 72px; margin-block-end: 8px; padding: 12px 18px; font: inherit; font-size: 1.4rem; text-align: start; color: inherit; background: var(--ix-surface); border: 2px solid var(--ix-border); border-radius: var(--ix-radius-lg); cursor: pointer; }
.sm-big:active { background: var(--ix-on); }
.sm-box { width: 36px; height: 36px; flex: none; border-radius: 10px; border: 3px solid var(--ix-accent); }
.im-file { position: absolute; opacity: 0; width: 1px; height: 1px; }
.im-menu label.btn { position: relative; cursor: pointer; }
.im-grid { display: block; } .im-grid.with-img { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--ix-sp-4); }
@media (min-width: 900px) { .im-grid.with-img { grid-template-columns: 260px minmax(0, 1fr); } }
.im-img { margin: 0; } .im-img img { width: 100%; max-height: 420px; object-fit: contain; border-radius: var(--ix-radius-md); border: 1px solid var(--ix-border); background: #000; }
.im-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px; margin-block-end: 8px; border: 1px solid var(--ix-border); border-radius: var(--ix-radius-md); border-inline-start-width: 5px; }
.im-row .im-n { flex: 1 1 160px; min-width: 120px; } .im-row .im-q-in { width: 76px; } .im-row .im-u { min-height: 44px; border-radius: var(--ix-radius-sm); border: 1px solid var(--ix-border); background: var(--ix-surface); color: inherit; padding-inline: 8px; }
.im-row.im-high { border-inline-start-color: var(--ix-accent); } .im-row.im-mid { border-inline-start-color: #f5b301; background: color-mix(in srgb, #f5b301 10%, transparent); }
.im-row.im-low { border-inline-start-color: var(--ix-danger); background: color-mix(in srgb, var(--ix-danger) 8%, transparent); }
.im-conf { font-size: var(--ix-fs-sm); white-space: nowrap; } .im-acts { display: flex; gap: 2px; margin-inline-start: auto; }
.im-q { flex: 1 1 100%; padding: 8px; border-radius: var(--ix-radius-sm); background: var(--ix-on); } .im-q p { margin: 0 0 8px; } .im-q .btn { margin-inline-end: 8px; }
.ls-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 0; border-block-end: 1px solid var(--ix-border); }
.ls-name { min-width: 0; flex: 1 1 200px; }
.wo { padding: var(--ix-sp-4); cursor: pointer; }
.wo:hover, .wo:focus-visible { border-color: var(--ix-accent); }
.wo-hint { margin: var(--ix-sp-2) 0 0; }
.lg-card { display: flex; align-items: center; gap: var(--ix-sp-3); width: 100%; text-align: start; font: inherit; color: inherit; cursor: pointer; padding: var(--ix-sp-3) var(--ix-sp-4); }
.lg-card:hover { border-color: var(--ix-accent); }
.lg-card-ic { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; background: var(--ix-on); color: var(--ix-accent); font-size: 1.3rem; flex: none; }
.lg-card-t { display: flex; flex-direction: column; min-width: 0; } .lg-card-t .muted { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sheet { position: fixed; z-index: 32; inset-block: 5vh; inset-inline: 0; margin-inline: auto; width: min(760px, 94vw); max-height: 90vh; overflow: auto; background: var(--ix-surface); color: var(--ix-text); border-radius: var(--ix-radius-lg); box-shadow: var(--ix-shadow); padding: var(--ix-sp-5); height: fit-content; }
.pm-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ix-sp-3); padding-block: var(--ix-sp-3); border-block-end: 1px solid var(--ix-border); }
.pm-checks { display: flex; flex-wrap: wrap; gap: var(--ix-sp-2) var(--ix-sp-4); align-items: center; }
.pm-chk { min-height: 40px; display: inline-flex; align-items: center; gap: 6px; }
.vc-dock { position: fixed; z-index: 30; inset-block-end: 20px; inset-inline-end: 20px; display: flex; align-items: center; gap: 10px; background: var(--ix-surface); color: var(--ix-text); border-radius: var(--ix-radius-pill); box-shadow: var(--ix-shadow); padding: 6px 14px 6px 6px; }
.vc-fab { width: 52px; height: 52px; border-radius: 50%; border: 0; font-size: 22px; background: var(--ix-accent); color: var(--ix-accent-contrast); cursor: pointer; flex: none; }
.vc-fab.on { animation: vc-pulse 1.2s ease-in-out infinite; }
.vc-fab:focus-visible { outline: 3px solid var(--ix-text); outline-offset: 3px; }
.vc-name { font-weight: var(--ix-fw-bold); }
.vc-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ix-muted); }
.vc-dot.ok { background: var(--ix-ok); }
.vc-dot.off { background: var(--ix-danger); }
/* phone: the microphone moves up beside the logo (top corner) so it never covers the bottom navigation; the name pill is dropped */
@media (max-width: 700px) {
  .vc-dock { inset-block-start: calc(env(safe-area-inset-top, 0px) + 3px); inset-block-end: auto; inset-inline-end: 8px; padding: 0; gap: 0; background: transparent; box-shadow: none; z-index: 40; }
  .vc-dock .vc-name, .vc-dock .vc-dot { display: none; }
  .vc-fab { width: 44px; height: 44px; font-size: 18px; box-shadow: 0 2px 8px rgba(2, 6, 24, .25); }
  .vc-sheet { inset-block-end: auto; inset-block-start: 52px; inset-inline-end: 8px; }
}
.vc-sheet { position: fixed; z-index: 31; inset-block-end: 90px; inset-inline-end: 20px; width: min(440px, calc(100vw - 32px)); background: linear-gradient(var(--ix-surface), var(--ix-surface)), var(--ix-bg); border: 1px solid var(--ix-border); color: var(--ix-text); border-radius: var(--ix-radius-lg); box-shadow: var(--ix-shadow); padding: var(--ix-sp-4); }
.vc-state { font-weight: var(--ix-fw-bold); margin-block: 8px; }
.vc-wave { display: flex; align-items: center; justify-content: center; gap: 5px; height: 56px; --lvl: 0.15; }
.vc-wave span { width: 6px; border-radius: 3px; background: var(--ix-accent); height: calc(8px + 44px * var(--lvl) * var(--m, 0.7)); transition: height 0.08s linear; }
.vc-think { display: flex; gap: 6px; justify-content: center; height: 28px; align-items: center; }
.vc-think span { width: 10px; height: 10px; border-radius: 50%; background: var(--ix-accent); animation: vc-dots 1s ease-in-out infinite; }
.vc-think span:nth-child(2) { animation-delay: 0.15s; } .vc-think span:nth-child(3) { animation-delay: 0.3s; }
@keyframes vc-dots { 0%, 80%, 100% { opacity: 0.25; transform: scale(0.8); } 40% { opacity: 1; transform: scale(1.1); } }
@keyframes vc-pulse { 0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--ix-accent) 50%, transparent); } 50% { box-shadow: 0 0 0 12px transparent; } }
@media (prefers-reduced-motion: reduce) { .vc-fab.on, .vc-think span { animation: none; } .vc-wave span { transition: none; } }
.vs-prov { display: flex; flex-wrap: wrap; gap: var(--ix-sp-3); }
.vs-card { flex: 1 1 170px; border: 1px solid var(--ix-border); border-radius: var(--ix-radius-md); padding: var(--ix-sp-3); display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.vs-card.sel { border-color: var(--ix-accent); }
.vs-ents { max-height: 340px; overflow: auto; border: 1px solid var(--ix-border); border-radius: var(--ix-radius-md); margin-block: 8px; }
.vs-ent { display: flex; gap: 10px; align-items: center; padding: 8px 12px; border-block-end: 1px solid var(--ix-border); min-height: 44px; }
.vs-ent.chg { background: color-mix(in srgb, var(--ix-accent) 12%, transparent); }
.vs-ent > span:nth-of-type(1) { flex: 1; }
.vs-diag th { text-align: start; padding-inline-end: 12px; font-weight: var(--ix-fw-medium); color: var(--ix-muted); }
.vs-steps li.ok, .vs-diag .ok { color: var(--ix-ok); } .vs-steps li.bad, .vs-diag .bad { color: var(--ix-danger); }
.vs-pol { display: grid; gap: 6px; }
.vc-reply { margin-block: 8px 0; }
.sheet-body { margin-block-start: var(--ix-sp-4); }
.sheet .grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr)); }
.sx-room { font-size: var(--ix-fs-md, 1rem); margin: var(--ix-sp-4) 0 var(--ix-sp-2); color: var(--ix-muted); }
.sx-room:first-child { margin-block-start: 0; }
.lg-list { list-style: none; margin: 0; padding: 0; }
.lg-day { font-size: var(--ix-fs-sm); color: var(--ix-muted); padding: var(--ix-sp-3) 0 var(--ix-sp-1); font-weight: var(--ix-fw-medium); }
.lg-row { display: grid; grid-template-columns: 52px 28px 1fr; gap: var(--ix-sp-2); align-items: baseline; padding: 9px 0; border-block-end: 1px solid var(--ix-border); }
.lg-time { font-variant-numeric: tabular-nums; color: var(--ix-muted); font-size: var(--ix-fs-sm); }
.lg-ic { text-align: center; }
@media (max-width: 640px) { .sheet { inset-block: 0; width: 100vw; max-height: 100vh; border-radius: 0; height: 100%; padding-block-start: calc(env(safe-area-inset-top, 0px) + 64px); } } /* full-screen sheet on a phone: start below the microphone row */
.wo .badge { font-size: var(--ix-fs-sm); }
.wo-list { list-style: none; margin: var(--ix-sp-3) 0 0; padding: 0; display: flex; flex-direction: column; gap: var(--ix-sp-2); }
.wo-room { width: 100%; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; text-align: start; background: var(--ix-on); border: 1px solid var(--ix-border); border-radius: var(--ix-radius-md); padding: var(--ix-sp-3); color: inherit; font: inherit; cursor: pointer; }
.wo-room:hover { border-color: var(--ix-accent); }
.wo-name { font-weight: var(--ix-fw-medium); }
.wo-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.wo-chip { display: inline-flex; align-items: center; gap: 5px; font-size: var(--ix-fs-sm); padding: 3px 10px; border-radius: var(--ix-radius-pill); background: var(--ix-surface); border: 1px solid var(--ix-border); }
.wo-chip.wo-light { border-color: #f5b301; } .wo-chip.wo-climate { border-color: var(--ix-accent); }
.wo-calm { margin: var(--ix-sp-3) 0 0; color: var(--ix-muted); }
.wo-calm span { color: var(--ix-ok, #2e9e5b); font-weight: 700; }
.wo .linkbtn { margin-block-start: var(--ix-sp-2); }
.mode-desktop .tab:hover, .mode-desktop .dm-item:hover { background: var(--ix-on); }
.mode-mobile .grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); }

/* ---------- responsive ---------- */
@media (max-width: 640px) {
  .hero .clock { font-size: 2.1rem; } .hero .greet { font-size: var(--ix-fs-lg); }
  .erow { grid-template-columns: auto 1fr; } .erow .acts { grid-column: 1 / -1; justify-content: flex-start; }
  .brand .word { display: none; }
  .rail { display: none; }
}
@media (min-width: 1024px) { :host { --ix-card-min: 200px; } }
@media (max-width: 520px) { :host { --ix-card-min: 260px; } }
.grid.room-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
@media (orientation: landscape) and (max-height: 520px) { .content { padding-block-start: var(--ix-sp-3); } .hero .clock { font-size: 2rem; } }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
.shop-sec { margin: var(--ix-sp-4) 0 var(--ix-sp-2); font-size: var(--ix-fs-sm); color: var(--ix-muted); }
.shop-item { display: flex; align-items: center; gap: var(--ix-sp-3); min-height: 56px; border-block-end: 1px solid var(--ix-border); }
.shop-item .shop-name { flex: 1; font-size: 1.1rem; overflow-wrap: anywhere; }
.shop-item.done .shop-name { text-decoration: line-through; color: var(--ix-muted); }
.shop-check { width: 44px; height: 44px; flex: none; border-radius: 12px; border: 2px solid var(--ix-border); background: var(--ix-surface); color: var(--ix-accent-contrast); font-size: 1.4rem; display: grid; place-items: center; cursor: pointer; }
.shop-item.done .shop-check { background: var(--ix-accent); border-color: var(--ix-accent); }
.erow .acts { display: flex; gap: var(--ix-sp-2); flex-wrap: wrap; }
.panel a { color: var(--ix-accent-ink); }

/* camera brand picker */
.brand-grid { display: grid; gap: var(--ix-sp-3); grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); margin-block-end: var(--ix-sp-3); }
.brand-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-height: 96px; padding: var(--ix-sp-3); border: 1px solid var(--ix-border); background: var(--ix-surface); border-radius: var(--ix-radius-md); }
.brand-tile:hover, .brand-tile:focus-visible, .brand-tile[aria-pressed="true"] { border-color: var(--ix-accent); }
.brand-tile[aria-pressed="true"] { box-shadow: inset 0 0 0 1px var(--ix-accent); }
.brand-logo { display: flex; align-items: center; justify-content: center; }
.brand-logo img { max-width: 110px; max-height: 36px; object-fit: contain; }
.brand-name { font-weight: var(--ix-fw-medium); text-align: center; }

/* scenarios: gallery, builder, home buttons */
.tpl-grid { display: grid; gap: var(--ix-sp-3); grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
.tpl { text-align: start; display: flex; flex-direction: column; gap: 4px; padding: var(--ix-sp-4); min-height: 112px; border: 1px solid var(--ix-border); background: var(--ix-surface); border-radius: var(--ix-radius-md); }
.tpl:hover, .tpl:focus-visible { border-color: var(--ix-accent); }
.tpl .tpl-ic { font-size: 1.6em; line-height: 1; }
.tpl.scratch { border-style: dashed; }
.sc-steps { list-style: none; display: flex; gap: var(--ix-sp-2); padding: 0; margin: 0 0 var(--ix-sp-4); flex-wrap: wrap; }
.sc-steps li { display: flex; align-items: center; gap: 8px; padding: 6px 14px 6px 8px; border-radius: 999px; background: var(--ix-bg-soft, transparent); border: 1px solid var(--ix-border); color: var(--ix-muted); font-size: var(--ix-fs-sm); }
.sc-steps li span { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--ix-border); color: var(--ix-text, inherit); font-weight: var(--ix-fw-medium); }
.sc-steps li[aria-current="step"] { color: var(--ix-text, inherit); border-color: var(--ix-accent); }
.sc-steps li[aria-current="step"] span, .sc-steps li.done span { background: var(--ix-accent); color: var(--ix-accent-contrast); }
.sc-room { border: 1px solid var(--ix-border); border-radius: var(--ix-radius-md); margin-block-end: var(--ix-sp-2); background: var(--ix-surface); }
.sc-room > summary { cursor: pointer; padding: var(--ix-sp-3) var(--ix-sp-4); min-height: var(--ix-touch); display: flex; align-items: center; gap: 8px; font-weight: var(--ix-fw-medium); }
.sc-dev { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ix-sp-2) var(--ix-sp-4); padding: var(--ix-sp-2) var(--ix-sp-4); border-top: 1px solid var(--ix-border); min-height: var(--ix-touch); }
.sc-dev.on { background: var(--ix-on); }
.sc-dev > .row { flex: 1 1 200px; min-width: 0; } .sc-dn { overflow-wrap: anywhere; }
.sc-ops { display: flex; flex-wrap: wrap; gap: 6px; }
.sc-val { display: flex; align-items: center; gap: 6px; } .sc-val .input { width: 84px; }
.chip { min-height: 40px; padding-inline: 14px; border-radius: 999px; border: 1px solid var(--ix-border); background: var(--ix-surface); }
.chip[aria-pressed="true"] { background: var(--ix-accent); border-color: var(--ix-accent); color: var(--ix-accent-contrast); }
.chip.ic { min-width: 44px; font-size: 1.15em; padding-inline: 8px; }
.sc-more { margin-block-start: var(--ix-sp-4); } .sc-more > summary { cursor: pointer; min-height: var(--ix-touch); display: flex; align-items: center; font-weight: var(--ix-fw-medium); }
.sc-dashrow { gap: var(--ix-sp-3); align-items: flex-start; margin-block-end: var(--ix-sp-4); }
.sc-summary { padding: var(--ix-sp-4); border-radius: var(--ix-radius-md); background: var(--ix-on); } .sc-summary p { margin: 4px 0; } .sc-summary ul { margin: 4px 0 0; padding-inline-start: 20px; }
.sc-nav { justify-content: space-between; margin-block-start: var(--ix-sp-4); }
.scn-row { display: flex; flex-wrap: wrap; gap: var(--ix-sp-3); }
.scn-tile { display: flex; align-items: center; gap: var(--ix-sp-3); min-height: 64px; padding: 0 var(--ix-sp-5); border-radius: var(--ix-radius-lg); border: 1px solid var(--ix-border); background: var(--ix-surface); box-shadow: var(--ix-shadow); position: relative; font-weight: var(--ix-fw-medium); }
.scn-tile:hover, .scn-tile:focus-visible { border-color: var(--ix-accent); }
.scn-tile:active, .scn-tile.busy { background: var(--ix-on); }
.scn-tile.add { border-style: dashed; color: var(--ix-muted); box-shadow: none; }
.scn-ic { font-size: 1.5em; line-height: 1; }
.scn-bad { position: absolute; inset-block-start: 6px; inset-inline-end: 8px; width: 18px; height: 18px; border-radius: 50%; background: var(--ix-danger); color: #fff; font-size: 12px; display: grid; place-items: center; }
.scn-empty { display: flex; align-items: center; gap: var(--ix-sp-4); text-align: start; padding: var(--ix-sp-4) var(--ix-sp-5); border: 1px dashed var(--ix-border); border-radius: var(--ix-radius-lg); background: var(--ix-surface); min-height: 72px; }
@media (prefers-reduced-motion: no-preference) { .scn-tile:active { transform: scale(.98); transition: transform .08s; } }

/* alerts raised by alert-only scenarios */
.alert-list { display: grid; gap: var(--ix-sp-2); margin-block-end: var(--ix-sp-4); }
.alert-banner { display: flex; align-items: center; gap: var(--ix-sp-3); padding: var(--ix-sp-3) var(--ix-sp-4); border-radius: var(--ix-radius-md);
  border: 1px solid var(--ix-danger); border-inline-start-width: 6px; background: color-mix(in srgb, var(--ix-danger) 10%, var(--ix-surface)); }
.alert-banner .al-txt { flex: 1; min-width: 0; overflow-wrap: anywhere; } .alert-banner .al-ic { font-size: 1.5em; }

/* shopping: last paid price + receipt review */
.shop-price { margin-inline-start: auto; min-height: 36px; padding-inline: 10px; border-radius: var(--ix-radius-sm); border: 1px solid transparent; background: transparent; font-variant-numeric: tabular-nums; white-space: nowrap; }
.shop-price:hover, .shop-price:focus-visible { border-color: var(--ix-border); background: var(--ix-surface-2); }
.shop-price.none { color: var(--ix-muted); font-size: var(--ix-fs-sm); }
.shop-pedit { margin-inline-start: auto; display: inline-flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.rc-row { gap: 8px; }
/* ---------- owner feedback (0.20.0): glass weather, thin clock, quieter cards, 3D scenario buttons, modern voice button, uniform nav icons ---------- */
.weather { background: color-mix(in srgb, var(--ix-surface) 55%, transparent); backdrop-filter: blur(14px) saturate(1.3); -webkit-backdrop-filter: blur(14px) saturate(1.3);
  border: 1px solid color-mix(in srgb, #fff 45%, transparent); box-shadow: 0 4px 18px rgba(2, 6, 24, .12); font-weight: var(--ix-fw-medium); }
.hero-img .weather, .rhero .weather { background: rgba(2, 6, 24, .38); border-color: rgba(255, 255, 255, .35); color: #fff; text-shadow: 0 1px 3px rgba(2, 6, 24, .7); }
.hero-img .weather .muted { color: rgba(255, 255, 255, .92); } .hero-img .weather .ico { color: #7fe9ff; }
.hero .clock, .rail-clock { font-family: "Assistant", var(--ix-font); font-weight: 200; letter-spacing: .03em; }
.hero.hero-img .clock { font-size: 3.4rem; }
:host(.tpl-signature) { --ix-radius-sm: 8px; --ix-radius-md: 12px; --ix-radius-lg: 16px;
  --ix-shadow: 0 1px 2px rgba(16, 28, 44, .06), 0 4px 12px rgba(16, 28, 44, .05); }
:host(.dark.tpl-signature) { --ix-shadow: 0 1px 2px rgba(0, 0, 0, .45), 0 4px 14px rgba(0, 0, 0, .3); }
.scn-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ix-sp-3); }
.scn-row > .scn-tile, .scn-row > .rt-wrap, .scn-row > .scn-empty { min-width: 0; } .scn-row > .scn-empty { grid-column: 1 / -1; }
.scn-nm { overflow-wrap: anywhere; }
:host(.tpl-signature) .scn-tile:not(.add) { border: 0; min-height: 72px; background: linear-gradient(180deg, color-mix(in srgb, #fff 70%, var(--ix-surface)), var(--ix-surface) 55%, color-mix(in srgb, var(--ix-accent) 10%, var(--ix-surface-2)));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .9), inset 0 -4px 0 color-mix(in srgb, var(--ix-accent) 22%, rgba(2, 6, 24, .1)), 0 6px 14px rgba(16, 28, 44, .12), 0 1px 2px rgba(16, 28, 44, .1); transform: translateY(0); }
:host(.dark.tpl-signature) .scn-tile:not(.add) { background: linear-gradient(180deg, #1c2d44, #14233a 60%, #0f1c30); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .08), inset 0 -4px 0 rgba(0, 202, 236, .25), 0 8px 16px rgba(0, 0, 0, .4); }
:host(.tpl-signature) .scn-tile:not(.add):active { transform: translateY(3px); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .6), inset 0 -1px 0 color-mix(in srgb, var(--ix-accent) 30%, transparent), 0 1px 3px rgba(16, 28, 44, .12); }
:host(.tpl-signature) .scn-tile.add { border: 2px dashed var(--ix-border); background: transparent; box-shadow: none; }
:host(.tpl-signature) .scn-tile.has-bg { box-shadow: 0 6px 14px rgba(16, 28, 44, .25), inset 0 -4px 0 rgba(0, 202, 236, .55); }
.vc-fab { position: relative; display: grid; place-items: center; background: linear-gradient(145deg, #0f1c30, #020618); color: #7fe9ff; border: 0; }
.vc-ring { position: absolute; inset: -3px; border-radius: 50%; background: conic-gradient(from 0deg, #00caec, #00b6fe 30%, rgba(0, 202, 236, .12) 55%, #00caec); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px)); mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px)); opacity: .75; }
.vc-fab.on .vc-ring { opacity: 1; filter: drop-shadow(0 0 6px rgba(0, 202, 236, .8)); }
.vc-fab.on { animation: none; color: #fff; }
.vc-mic { display: block; }
@media (prefers-reduced-motion: no-preference) { .vc-fab.on .vc-ring { animation: vcSpin 1.1s linear infinite; } }
@keyframes vcSpin { to { transform: rotate(360deg); } }
.tab .ti ha-icon, .iconbtn ha-icon, .ig-edit ha-icon { --mdc-icon-size: 22px; display: inline-flex; }
.bottombar .tab .ti { display: grid; place-items: center; height: 24px; }
.bottombar .tab[aria-current="page"] .ti { color: var(--ix-accent-ink, #00b6fe); }
/* 0.21.0 fixed phone navigation: five buttons that do not change with the number of rooms */
.bottombar.fixed5 { gap: 2px; }
.bottombar.fixed5 .tab { flex: 1 1 0; min-width: 0; padding-inline: 2px; font-size: .78rem; }
.bottombar.fixed5 .tab span:last-child { overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.room-tile.last { outline: 2px solid color-mix(in srgb, var(--ix-accent) 70%, transparent); outline-offset: 2px; }
.more-list .dm-group { margin-block-end: 8px; }
.more-list .dm-item { width: 100%; }
/* 0.21.1 tablet + desktop: the microphone sits in the top corner everywhere; tablets get the bottom bar, desktops get the five sections in the top bar */
@media (min-width: 701px) {
  .vc-dock { inset-block-start: calc(env(safe-area-inset-top, 0px) + 8px); inset-block-end: auto; inset-inline-end: calc(12px + var(--ix-vend, 0px)); padding: 0; gap: 0; background: transparent; box-shadow: none; z-index: 40; }
  .vc-dock .vc-name, .vc-dock .vc-dot { display: none; }
  .vc-fab { width: 46px; height: 46px; box-shadow: 0 2px 8px rgba(2, 6, 24, .25); }
  .vc-sheet { inset-block-end: auto; inset-block-start: 62px; inset-inline-end: calc(12px + var(--ix-vend, 0px)); }
}
.mode-tablet .topbar { justify-content: center; padding-block: 10px; }
.mode-tablet .content { padding-block-end: calc(104px + env(safe-area-inset-bottom)); }
.mode-tablet .bottombar.fixed5 { justify-content: center; gap: 8px; }
.mode-tablet .bottombar.fixed5 .tab { flex: 0 1 190px; min-height: 64px; font-size: 1rem; }
.mode-desktop .topbar { padding-inline-end: 72px; }
.mode-desktop .topbar .nav.sections { justify-content: center; }
.mode-desktop .topbar .nav.sections .tab .ti { display: inline-grid; place-items: center; }
/* audit log (0.22.0) */
.au-list { display: grid; gap: 6px; margin-block-start: 10px; max-height: 520px; overflow: auto; }
.au-row { display: grid; grid-template-columns: 9.5em 1fr; gap: 10px; padding: 8px 10px; border: 1px solid var(--ix-border); border-radius: var(--ix-radius-sm); background: var(--ix-surface); }
.au-row.bad { border-color: var(--ix-warn, #f5a524); }
.au-when { color: var(--ix-muted, #5b6b7f); font-size: .82rem; }
.au-detail { overflow-wrap: anywhere; direction: ltr; text-align: start; }
@media (max-width: 560px) { .au-row { grid-template-columns: 1fr; gap: 2px; } }
/* small hit areas on dense tiles: the visible size stays, the tappable area grows to 44px */
.sc-wrap .ig-edit::after { content: ""; position: absolute; inset: -8px; }
/* ======================= dashboard redesign (0.23.0) =======================
   The home is read top-down: one sentence about the house, a rail of scenes, rooms that show what is on, then quick controls.
   Only tokens are used, so all four templates and dark mode keep working. No new fonts, no new colours. */

/* greeting row: quieter, so the verdict below is the biggest thing on the screen */
.hero { align-items: center; margin-block-end: var(--ix-sp-3); }
.hero .greet { font-size: var(--ix-fs-lg); font-weight: var(--ix-fw-medium); letter-spacing: 0; }
.hero .clock { font-size: 2.2rem; }
.mode-desktop .hero .clock, .mode-tablet .hero .clock { font-size: 2.75rem; }
.hero.hero-img .greet { font-size: var(--ix-fs-xl); font-weight: var(--ix-fw-bold); }

/* the status band */
.status { --st: var(--ix-accent); display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--ix-sp-3); padding: var(--ix-sp-4) var(--ix-sp-5);
  border-radius: var(--ix-radius-lg); background: var(--ix-surface); border: 1px solid var(--ix-border); box-shadow: var(--ix-shadow); margin-block-end: var(--ix-sp-3); }
.status.st-notice { --st: var(--ix-warn); background: color-mix(in srgb, var(--ix-warn) 9%, var(--ix-surface)); border-color: color-mix(in srgb, var(--ix-warn) 45%, var(--ix-border)); }
.status.st-alert { --st: var(--ix-danger); background: color-mix(in srgb, var(--ix-danger) 10%, var(--ix-surface)); border-color: var(--ix-danger); }
.st-main { display: flex; align-items: center; gap: var(--ix-sp-4); text-align: start; background: none; border: 0; padding: 0; min-height: 56px; color: inherit; font: inherit; cursor: pointer; min-width: 0; }
.st-ring { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 3px solid var(--st); display: grid; place-items: center; }
.st-ring::after { content: ""; width: 14px; height: 14px; border-radius: 50%; background: var(--st); }
.st-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.st-verdict { font-size: clamp(1.5rem, 1.05rem + 2.2vw, 2.4rem); font-weight: var(--ix-fw-bold); letter-spacing: -.02em; line-height: 1.1; }
.st-sub { color: var(--ix-muted); font-size: var(--ix-fs-md); overflow-wrap: anywhere; }
.st-chips { display: flex; flex-wrap: wrap; gap: var(--ix-sp-2); }
.st-chip { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding-inline: 14px; border-radius: var(--ix-radius-pill); border: 1px solid var(--ix-border);
  background: var(--ix-surface-2); color: var(--ix-text); font: inherit; font-size: var(--ix-fs-sm); font-weight: var(--ix-fw-medium); }
button.st-chip { cursor: pointer; }
button.st-chip:hover, button.st-chip:focus-visible { border-color: var(--ix-accent); }
.st-chip .ico { --mdc-icon-size: 20px; width: auto; height: auto; font-size: 1.1em; color: var(--ix-muted); }
.st-chip.on { background: var(--ix-on); border-color: color-mix(in srgb, var(--ix-accent) 45%, var(--ix-border)); }
.st-chip.on .ico { color: var(--ix-accent-ink); }
.st-chip.warn { border-color: var(--ix-warn); background: color-mix(in srgb, var(--ix-warn) 14%, var(--ix-surface)); }
.st-chip.warn .ico { color: var(--ix-warn); }
.st-chip.bad { border-color: var(--ix-danger); background: color-mix(in srgb, var(--ix-danger) 14%, var(--ix-surface)); font-weight: var(--ix-fw-bold); }
.st-chip.bad .ico { color: var(--ix-danger); }
@media (min-width: 900px) {
  .status { grid-template-columns: minmax(0, 1fr) auto; align-items: center; padding: var(--ix-sp-5) var(--ix-sp-6); }
  .st-chips { justify-content: flex-end; max-width: 620px; }
}
@media (prefers-reduced-motion: no-preference) {
  .status.st-alert .st-ring { animation: st-pulse 1.6s ease-out infinite; }
  @keyframes st-pulse { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--ix-danger) 55%, transparent); } 100% { box-shadow: 0 0 0 16px transparent; } }
}

/* scenes: a rail of pills (a different shape from rooms, so they read as actions, not places) */
.home-scenes h2 { margin-block: var(--ix-sp-4) var(--ix-sp-2); font-size: var(--ix-fs-md); color: var(--ix-muted); font-weight: var(--ix-fw-medium); }
.scn-row, .grid.scene-rail { display: flex; flex-wrap: nowrap; gap: var(--ix-sp-2); overflow-x: auto; scroll-snap-type: x proximity; padding: 2px var(--ix-sp-4) var(--ix-sp-2);
  margin-inline: calc(var(--ix-sp-4) * -1); scrollbar-width: none; }
.scn-row::-webkit-scrollbar, .grid.scene-rail::-webkit-scrollbar { display: none; }
.scn-row > *, .grid.scene-rail > * { flex: 0 0 auto; scroll-snap-align: start; }
.scn-row > .scn-empty { flex: 1 0 280px; }
.scn-tile { min-height: 56px; border-radius: var(--ix-radius-pill); padding-inline: var(--ix-sp-5); box-shadow: none; }
.scn-tile .scn-ic { font-size: 1.35em; }
.scn-tile:active { transform: scale(.98); }
.grid.scene-rail > .ix-card[data-card="scene"], .grid.scene-rail > .ix-card[data-card="script"] { display: grid; grid-template-columns: auto auto; align-items: center; gap: var(--ix-sp-3);
  min-height: 56px; padding: 6px 8px 6px var(--ix-sp-4); padding-inline: var(--ix-sp-4) 8px; border-radius: var(--ix-radius-pill); box-shadow: none; }
.grid.scene-rail .card-head .ico { background: none; width: auto; height: auto; }
.grid.scene-rail .card-state { display: none; }
.grid.scene-rail .controls .btn { min-height: 40px; border-radius: var(--ix-radius-pill); }
@media (min-width: 900px) {
  .scn-row, .grid.scene-rail { flex-wrap: wrap; overflow: visible; margin-inline: 0; padding-inline: 0; }
}

/* rooms: big temperature, a soft icon, and what is on right now */
.grid.room-grid { grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: var(--ix-sp-3); }
.room-tile { min-height: 132px; padding: var(--ix-sp-4); gap: var(--ix-sp-3); overflow: hidden; box-shadow: none; transition: background .2s, border-color .2s; }
.room-tile .rt-ic { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: var(--ix-surface-2); color: var(--ix-muted); }
.room-tile .rt-ic .ico { --mdc-icon-size: 22px; }
.room-tile .rt-temp { font-size: 1.5rem; font-weight: 300; font-variant-numeric: tabular-nums; color: var(--ix-text); }
.room-tile .rt-name { font-size: var(--ix-fs-lg); font-weight: var(--ix-fw-medium); line-height: 1.2; overflow-wrap: anywhere; }
.room-tile .rt-state { display: flex; align-items: center; gap: 6px; margin-block-start: 2px; }
.room-tile .rt-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ix-accent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--ix-accent) 22%, transparent); flex: none; }
.room-tile.on { background: var(--ix-on); border-color: color-mix(in srgb, var(--ix-accent) 45%, var(--ix-border)); }
.room-tile.on .rt-ic { background: color-mix(in srgb, var(--ix-accent) 24%, var(--ix-surface)); color: var(--ix-accent-ink); }
.room-tile.on .rt-state { color: var(--ix-accent-ink); font-weight: var(--ix-fw-medium); }
.room-tile.has-bg .rt-ic, .room-tile.has-bg.on .rt-ic { background: rgba(2, 6, 24, .42); color: #fff; backdrop-filter: blur(6px); }
.room-tile.has-bg .rt-temp, .room-tile.has-bg .rt-name, .room-tile.has-bg .rt-state { color: #fff; text-shadow: 0 1px 4px rgba(2, 6, 24, .7); }
.rt-wrap > .ig-edit { inset-block-start: auto; inset-block-end: 8px; }   /* the picture button no longer covers the temperature */
@media (min-width: 900px) { .grid.room-grid { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); } .room-tile { min-height: 148px; } }

/* control cards: icon tile, name with its state under it, one clear control */
.ix-card { gap: var(--ix-sp-3); padding: var(--ix-sp-4); border-radius: var(--ix-radius-lg); box-shadow: none; }
.ix-card .card-head { align-items: center; gap: var(--ix-sp-3); }
.ix-card .card-head > .ico { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: var(--ix-surface-2); --mdc-icon-size: 22px; font-size: 20px; }
.ix-card.is-on .card-head > .ico { background: color-mix(in srgb, var(--ix-accent) 24%, var(--ix-surface)); color: var(--ix-accent-ink); }
.ix-card .card-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.ix-card .card-text .card-title { flex: none; }
.ix-card .card-text .card-state { font-size: var(--ix-fs-sm); }
.ix-card .controls .btn { min-height: 44px; border-radius: var(--ix-radius-pill); padding-inline: var(--ix-sp-4); }
.ix-card .stepper { justify-content: space-between; background: var(--ix-surface-2); border-radius: var(--ix-radius-pill); padding: 4px; }
.ix-card .stepper .btn { width: 44px; height: 44px; min-height: 44px; border-radius: 50%; padding: 0; font-size: 1.3rem; }
.ix-card .stepper .val { font-size: 1.75rem; }
.seg-row { display: flex; gap: 2px; padding: 3px; border-radius: var(--ix-radius-pill); background: var(--ix-surface-2); }
.seg { flex: 1 1 0; min-width: 0; min-height: 44px; padding-inline: 8px; border: 0; border-radius: var(--ix-radius-pill); background: transparent; color: var(--ix-muted); font: inherit; font-size: var(--ix-fs-sm); cursor: pointer; overflow-wrap: anywhere; }
.seg[aria-pressed="true"] { background: var(--ix-surface); color: var(--ix-accent-ink); font-weight: var(--ix-fw-bold); box-shadow: 0 1px 3px rgba(2, 6, 24, .18); }
.seg:focus-visible { outline: 2px solid var(--ix-accent); outline-offset: 1px; }
/* sliders: a thick filled track */
.slider-row { grid-template-columns: auto 1fr auto; gap: var(--ix-sp-3); }
.slider-row input[type="range"] { -webkit-appearance: none; appearance: none; width: 100%; height: 36px; background: transparent; margin: 0; cursor: pointer; }
.slider-row input[type="range"]::-webkit-slider-runnable-track { height: 10px; border-radius: 6px; background: linear-gradient(to right, var(--ix-accent) var(--pct, 50%), var(--ix-surface-2) var(--pct, 50%)); }
.slider-row input[type="range"]:dir(rtl)::-webkit-slider-runnable-track { background: linear-gradient(to left, var(--ix-accent) var(--pct, 50%), var(--ix-surface-2) var(--pct, 50%)); }
.slider-row input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; width: 26px; height: 26px; margin-top: -8px; border-radius: 50%; background: #fff; border: 3px solid var(--ix-accent); box-shadow: 0 1px 4px rgba(2, 6, 24, .3); }
.slider-row input[type="range"]::-moz-range-track { height: 10px; border-radius: 6px; background: var(--ix-surface-2); }
.slider-row input[type="range"]::-moz-range-progress { height: 10px; border-radius: 6px; background: var(--ix-accent); }
.slider-row input[type="range"]::-moz-range-thumb { width: 22px; height: 22px; border-radius: 50%; background: #fff; border: 3px solid var(--ix-accent); }
.slider-row input[type="range"]:focus-visible { outline: 2px solid var(--ix-accent); outline-offset: 4px; border-radius: 6px; }
.slider-row output { min-width: 3.6ch; text-align: end; font-variant-numeric: tabular-nums; color: var(--ix-text); font-weight: var(--ix-fw-medium); }

/* phone: rooms and quick controls first, side widgets after; the band already says what is on, so the long "what is on" card waits for tablets and desktops */
.mode-mobile .home-cols { display: flex; flex-direction: column; }
.mode-mobile .home-main { order: 1; } .mode-mobile .home-side { order: 2; margin-block-start: var(--ix-sp-4); }
.mode-mobile .home-side .wo { display: none; }
.mode-mobile .home-main > h2, .mode-tablet .home-main > h2, .mode-desktop .home-main > h2 { font-size: var(--ix-fs-md); color: var(--ix-muted); font-weight: var(--ix-fw-medium); margin-block: var(--ix-sp-5) var(--ix-sp-2); }
.mode-mobile .home-main > h2.first { margin-block-start: var(--ix-sp-2); }

/* phone: every chip is visible at once, in a grid of equal tiles (no sideways swiping) */
@media (max-width: 899px) {
  .st-chips { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ix-sp-2); }
  .st-chip { min-width: 0; justify-content: flex-start; padding-block: 8px; line-height: 1.25; }
  .st-chip:only-child { grid-column: 1 / -1; }
  .st-chip:nth-child(odd):last-child { grid-column: 1 / -1; }
  .st-verdict { font-size: 1.6rem; }
}
@media (min-width: 900px) { .st-chips { max-width: 760px; } }

/* ======================= INFINITIX Edge (0.23.1) =======================
   Dark teal glass: frosted surfaces, glowing outlines, a status band that glows with its verdict. Always dark. Brand cyan, Rubik and the logo are unchanged. */
:host(.tpl-edge) {
  --ix-bg: #04121c; --ix-surface: rgba(14, 52, 66, .62); --ix-surface-2: rgba(22, 78, 96, .5); --ix-soft: rgba(0, 202, 236, .14);
  --ix-border: rgba(0, 202, 236, .28); --ix-muted: #8fb6c2; --ix-text: #e6faff;
  --ix-radius-sm: 12px; --ix-radius-md: 18px; --ix-radius-lg: 24px;
  --ix-shadow: 0 0 0 1px rgba(0, 202, 236, .1), 0 10px 32px rgba(0, 0, 0, .5), inset 0 1px 0 rgba(255, 255, 255, .08);
  --ix-on: linear-gradient(160deg, rgba(0, 202, 236, .3), rgba(0, 120, 150, .22));
  --ix-card-min: 190px;
}
:host(.tpl-edge) .app { background: radial-gradient(900px 520px at 85% -8%, rgba(0, 202, 236, .2), transparent 62%), radial-gradient(700px 480px at 0% 100%, rgba(0, 110, 140, .22), transparent 60%), var(--ix-bg); }
:host(.tpl-edge) .ix-card, :host(.tpl-edge) .panel, :host(.tpl-edge) .room-tile, :host(.tpl-edge) .tpl, :host(.tpl-edge) .status, :host(.tpl-edge) .wo, :host(.tpl-edge) .modal, :host(.tpl-edge) .erow {
  backdrop-filter: blur(14px) saturate(1.2); -webkit-backdrop-filter: blur(14px) saturate(1.2); border-color: var(--ix-border); }
:host(.tpl-edge) .topbar, :host(.tpl-edge) .bottombar { background: rgba(4, 22, 32, .78); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border-color: var(--ix-border); }
:host(.tpl-edge) .brand::after { content: "EDGE"; font-size: .56em; font-weight: 600; letter-spacing: .32em; margin-inline-start: .7em; color: var(--ix-accent); }
:host(.tpl-edge) .tab[aria-current="page"], :host(.tpl-edge) .chip[aria-pressed="true"], :host(.tpl-edge) .chip.on { background: rgba(0, 202, 236, .2); border-color: var(--ix-accent); color: #fff; box-shadow: 0 0 14px rgba(0, 202, 236, .35); }
:host(.tpl-edge) .btn { border-radius: var(--ix-radius-pill); }
:host(.tpl-edge) .btn.primary { background: linear-gradient(135deg, #00caec, #00b6fe); border-color: transparent; color: #021824; box-shadow: 0 0 18px rgba(0, 202, 236, .4); }
:host(.tpl-edge) .input, :host(.tpl-edge) select, :host(.tpl-edge) textarea { background: rgba(2, 18, 28, .6); border-color: var(--ix-border); border-radius: var(--ix-radius-sm); color: var(--ix-text); }
:host(.tpl-edge) .input:focus, :host(.tpl-edge) select:focus, :host(.tpl-edge) textarea:focus { outline: 2px solid var(--ix-accent); outline-offset: 1px; box-shadow: 0 0 14px rgba(0, 202, 236, .35); }
:host(.tpl-edge) .ix-card.is-on, :host(.tpl-edge) .room-tile.on { border-color: var(--ix-accent); box-shadow: 0 0 20px rgba(0, 202, 236, .25), inset 0 1px 0 rgba(255, 255, 255, .1); }
:host(.tpl-edge) .ix-card.is-on .card-head > .ico, :host(.tpl-edge) .room-tile.on .rt-ic { background: rgba(0, 202, 236, .28); color: #fff; box-shadow: 0 0 12px rgba(0, 202, 236, .5); }
:host(.tpl-edge) .room-tile .rt-temp { color: #fff; text-shadow: 0 0 14px rgba(0, 202, 236, .45); }
:host(.tpl-edge) .status { border-color: rgba(0, 202, 236, .5); box-shadow: 0 0 28px rgba(0, 202, 236, .18), var(--ix-shadow); }
:host(.tpl-edge) .status.st-notice { border-color: var(--ix-warn); box-shadow: 0 0 28px color-mix(in srgb, var(--ix-warn) 25%, transparent), var(--ix-shadow); }
:host(.tpl-edge) .status.st-alert { border-color: var(--ix-danger); box-shadow: 0 0 32px color-mix(in srgb, var(--ix-danger) 35%, transparent), var(--ix-shadow); }
:host(.tpl-edge) .st-ring { box-shadow: 0 0 16px var(--st); }
:host(.tpl-edge) .st-verdict { text-shadow: 0 0 22px color-mix(in srgb, var(--st) 55%, transparent); }
:host(.tpl-edge) .st-chip { background: rgba(2, 18, 28, .45); border-color: var(--ix-border); }
:host(.tpl-edge) .st-chip.on { background: rgba(0, 202, 236, .2); }
:host(.tpl-edge) .seg-row { background: rgba(2, 18, 28, .55); }
:host(.tpl-edge) .seg[aria-pressed="true"] { background: rgba(0, 202, 236, .25); color: #fff; box-shadow: 0 0 12px rgba(0, 202, 236, .35); }
:host(.tpl-edge) .slider-row input[type="range"]::-webkit-slider-thumb { box-shadow: 0 0 10px rgba(0, 202, 236, .8); }
:host(.tpl-edge) .scn-tile { border-radius: var(--ix-radius-pill); }
:host(.tpl-edge) .toast { border-radius: var(--ix-radius-pill); backdrop-filter: blur(8px); }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  :host(.tpl-edge) .ix-card, :host(.tpl-edge) .room-tile { transition: border-color .2s, box-shadow .25s; }
  :host(.tpl-edge) .ix-card:hover, :host(.tpl-edge) .room-tile:hover { border-color: var(--ix-accent); box-shadow: 0 0 22px rgba(0, 202, 236, .3), inset 0 1px 0 rgba(255, 255, 255, .1); }
}

/* ======================= smart secretary, smart search, floors (0.24.0) ======================= */
.floor-bar, .sec-tabs, .sec-filter { flex-wrap: nowrap; overflow-x: auto; gap: var(--ix-sp-2); scrollbar-width: none; padding-block: 2px; margin-block-end: var(--ix-sp-3); justify-content: flex-start; }
.floor-bar::-webkit-scrollbar, .sec-tabs::-webkit-scrollbar, .sec-filter::-webkit-scrollbar { display: none; }
.floor-bar .chip, .sec-tabs .chip, .sec-filter .chip { flex: none; min-height: 44px; }
.sec-sec { margin-block: var(--ix-sp-4); }
.sec-sec > h2 { font-size: var(--ix-fs-md); color: var(--ix-muted); font-weight: var(--ix-fw-medium); margin-block: 0 var(--ix-sp-2); }
.sec-sec.sec-late > h2 { color: var(--ix-danger); }
.sec-sec.sec-due { padding: var(--ix-sp-3); border-radius: var(--ix-radius-md); background: color-mix(in srgb, var(--ix-warn) 12%, var(--ix-surface)); border: 1px solid var(--ix-warn); }
.sec-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--ix-sp-2); }
.sec-row { display: flex; align-items: center; gap: var(--ix-sp-3); padding: var(--ix-sp-3); min-height: 56px; border-radius: var(--ix-radius-md); background: var(--ix-surface); border: 1px solid var(--ix-border); }
.sec-row.hit { border-color: var(--ix-warn); }
.sec-row.done .sec-t { text-decoration: line-through; color: var(--ix-muted); }
.sec-main { flex: 1; min-width: 0; }
.sec-t { font-weight: var(--ix-fw-medium); overflow-wrap: anywhere; }
.sec-m, .sec-n { color: var(--ix-muted); font-size: var(--ix-fs-sm); overflow-wrap: anywhere; }
.sec-ic { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; background: var(--ix-surface-2); color: var(--ix-muted); }
.sec-chk { flex: none; width: 44px; height: 44px; border-radius: 12px; border: 2px solid var(--ix-border); background: transparent; color: #fff; cursor: pointer; display: grid; place-items: center; font-size: 1.2rem; }
.sec-chk[aria-checked="true"] { background: var(--ix-accent); border-color: var(--ix-accent); color: #021824; }
.sec-chk:focus-visible, .cal-c:focus-visible, .ss-row:focus-visible { outline: 2px solid var(--ix-accent); outline-offset: 2px; }
.sec-empty { padding-block: var(--ix-sp-5); }
.sec-card .sec-card-h { margin: 0; font-size: var(--ix-fs-lg); }
.cal-head { display: flex; align-items: center; gap: var(--ix-sp-2); margin-block-end: var(--ix-sp-2); }
.cal-title { flex: 1; text-align: center; font-weight: var(--ix-fw-bold); font-size: var(--ix-fs-lg); }
.cal-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.cal-h { text-align: center; color: var(--ix-muted); font-size: var(--ix-fs-sm); padding-block: 4px; }
.cal-c { min-height: 52px; border-radius: var(--ix-radius-sm); border: 1px solid transparent; background: var(--ix-surface); color: var(--ix-text); font: inherit; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 4px 0; }
.cal-c.empty { background: transparent; cursor: default; }
.cal-c.today b { color: var(--ix-accent-ink); text-decoration: underline; text-underline-offset: 3px; }
.cal-c.sel { background: var(--ix-on); border-color: var(--ix-accent); }
.cal-dot { color: var(--ix-accent); font-style: normal; line-height: 1; font-size: .8rem; letter-spacing: -1px; }
.ss-input { font-size: 1.1rem; min-height: 52px; }
.ss-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--ix-sp-2); }
.ss-sec > h2 { font-size: var(--ix-fs-md); color: var(--ix-muted); font-weight: var(--ix-fw-medium); margin-block: var(--ix-sp-4) var(--ix-sp-2); }
.ss-row { width: 100%; min-height: 56px; display: flex; align-items: center; gap: var(--ix-sp-3); text-align: start; padding: var(--ix-sp-3); border-radius: var(--ix-radius-md); background: var(--ix-surface); border: 1px solid var(--ix-border); color: inherit; font: inherit; cursor: pointer; }
.ss-row:hover { border-color: var(--ix-accent); }
.ss-ic { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: var(--ix-surface-2); color: var(--ix-muted); }
.ss-t { flex: 1; min-width: 0; font-weight: var(--ix-fw-medium); overflow-wrap: anywhere; }
.ss-s { font-size: var(--ix-fs-sm); text-align: end; }
:host(.tpl-edge) .sec-row, :host(.tpl-edge) .ss-row, :host(.tpl-edge) .cal-c { backdrop-filter: blur(10px); border-color: var(--ix-border); }
:host(.tpl-edge) .cal-c.sel, :host(.tpl-edge) .sec-chk[aria-checked="true"] { box-shadow: 0 0 14px rgba(0, 202, 236, .4); }

/* secretary: chat, holidays, hand-over (0.25.0) */
.chat-posts { max-height: 46vh; overflow-y: auto; padding-inline-end: 4px; }
.chat-post { padding: var(--ix-sp-3); border-radius: var(--ix-radius-md); background: var(--ix-surface); border: 1px solid var(--ix-border); max-width: 86%; }
.chat-post.mine { margin-inline-start: auto; background: var(--ix-on); border-color: color-mix(in srgb, var(--ix-accent) 40%, var(--ix-border)); }
.chat-post p { margin: 4px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.chat-meta { display: flex; align-items: center; gap: var(--ix-sp-2); color: var(--ix-muted); font-size: var(--ix-fs-sm); }
.chat-meta .chat-del { margin-inline-start: auto; width: 44px; height: 44px; }
.chat-compose { display: grid; grid-template-columns: 1fr auto; gap: var(--ix-sp-2); align-items: end; margin-block: var(--ix-sp-3); }
.sec-hol .sec-ic { background: color-mix(in srgb, var(--ix-accent) 18%, var(--ix-surface)); color: var(--ix-accent-ink); }
.sec-io { gap: var(--ix-sp-2); margin-block: var(--ix-sp-4); justify-content: flex-start; }
.sec-hand { min-height: 44px; flex: none; }

/* camera center and energy center (0.26.0) */
.grid.cam-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); }
.cc-room { font-size: var(--ix-fs-md); color: var(--ix-muted); font-weight: var(--ix-fw-medium); margin-block: var(--ix-sp-4) var(--ix-sp-2); }
.en-sec { margin-block: var(--ix-sp-4); }
.en-sec > h2 { font-size: var(--ix-fs-md); color: var(--ix-muted); font-weight: var(--ix-fw-medium); margin-block: 0 var(--ix-sp-2); }
.en-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--ix-sp-2); }
.en-row { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 6rem; align-items: center; gap: var(--ix-sp-3); padding: var(--ix-sp-3) var(--ix-sp-4); min-height: 56px; border-radius: var(--ix-radius-md); background: var(--ix-surface); border: 1px solid var(--ix-border); }
.en-row:not(:has(.en-bar)) { grid-template-columns: minmax(0, 1fr) auto; }
.en-name { display: flex; flex-direction: column; min-width: 0; }
.en-t { font-weight: var(--ix-fw-medium); overflow-wrap: anywhere; }
.en-v { font-variant-numeric: tabular-nums; font-size: var(--ix-fs-lg); text-align: end; white-space: nowrap; }
.en-bar { display: block; block-size: 10px; border-radius: 6px; background: var(--ix-surface-2); overflow: hidden; }
.en-bar > i { display: block; block-size: 100%; background: var(--ix-accent); border-radius: 6px; }
.en-row.low { border-color: var(--ix-warn); }
.en-row.low .en-bar > i { background: var(--ix-warn); }
.en-row.low .en-v { color: var(--ix-warn); }
:host(.tpl-edge) .en-row { backdrop-filter: blur(10px); }

/* systems, space drop-down, 6-button bar (0.27.0) */
.space-pick { margin-block: var(--ix-sp-3); }
.space-select { inline-size: 100%; min-block-size: 56px; padding-inline: var(--ix-sp-4) 44px; border-radius: var(--ix-radius-lg); border: 1px solid var(--ix-border); background-color: var(--ix-surface); color: var(--ix-text); font: inherit; font-size: var(--ix-fs-lg); font-weight: var(--ix-fw-medium); appearance: none; -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='%2300caec' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: left 16px center; }
:host([dir="ltr"]) .space-select, .app[dir="ltr"] .space-select { background-position: right 16px center; padding-inline: 44px var(--ix-sp-4); }
.sys-sub { margin-block: 0 var(--ix-sp-2); }
.sys-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr)); gap: var(--ix-sp-3); margin-block-start: var(--ix-sp-3); }
.sys-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--ix-sp-2); min-block-size: 168px; padding: var(--ix-sp-4); border-radius: var(--ix-radius-lg); border: 1px solid var(--ix-border); background: var(--ix-surface); color: var(--ix-text); font: inherit; cursor: pointer; text-align: center; }
.sys-tile b { font-size: var(--ix-fs-lg); }
.sys-tile:hover, .sys-tile:focus-visible { border-color: var(--ix-accent); }
.sys-ic { display: grid; place-items: center; inline-size: 64px; block-size: 64px; border-radius: var(--ix-radius-md); background: var(--ix-surface-2); color: var(--ix-accent); font-size: 28px; }
.sys-ic .ico { --mdc-icon-size: 30px; }
.sys-emoji { font-size: 26px; line-height: 1; }
.bottombar.fixed5 .tab { min-inline-size: 0; padding-inline: 2px; }
.bottombar.fixed5 .tab > span:last-child { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-inline-size: 100%; }
:host(.tpl-edge) .sys-tile, :host(.tpl-edge) .space-select { backdrop-filter: blur(10px); }

.pm-user { border-block-end: 1px solid var(--ix-border); }
.pm-user .pm-row { border-block-end: 0; }
.pm-name { min-width: 0; display: grid; gap: 4px; }
.pm-badges { display: flex; flex-wrap: wrap; gap: 4px; }
.pm-legend { margin: 0 0 var(--ix-sp-3); padding-inline-start: 18px; display: grid; gap: 2px; color: var(--ix-text); }
.pm-more { padding-block: var(--ix-sp-2) var(--ix-sp-3); }
.pm-more > summary { cursor: pointer; min-height: 40px; display: flex; align-items: center; color: var(--ix-text); font-weight: 600; }

.st-cards { display: grid; gap: var(--ix-sp-3); }
.st-card { display: flex; align-items: center; gap: var(--ix-sp-4); text-align: start; width: 100%; min-height: 88px; cursor: pointer; color: var(--ix-text); font: inherit; }
.st-card:disabled { opacity: .55; cursor: default; }
.st-ic { font-size: 30px; line-height: 1; }
.st-tx { display: grid; gap: 4px; min-width: 0; }
.st-tx b { font-size: 1.1rem; }

.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.sec-hero, .sec-sum, .sec-smart, .sec-agenda, .sec-open, .sec-recs, .sec-assign, .sec-due { display: grid; gap: var(--ix-sp-3); margin-block: var(--ix-sp-3); }
.sec-hero-ic { width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; background: color-mix(in srgb, var(--ix-accent, #00caec) 18%, transparent); color: var(--ix-text); }
.sec-hero select.input, .sec-hero input.input { min-height: 48px; }
.sec-qa { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ix-sp-3); margin-block: var(--ix-sp-3); }
.sec-qa .btn { min-height: 60px; justify-content: flex-start; gap: var(--ix-sp-3); font-size: 1.05rem; }
.sec-smart > summary, .sec-assign > summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; gap: var(--ix-sp-2); font-weight: 600; color: var(--ix-text); }
.sec-smart textarea { min-height: 84px; }
.sec-draft { display: grid; gap: var(--ix-sp-2); border-top: 1px solid var(--ix-border); padding-top: var(--ix-sp-3); }
.sec-sum h2, .sec-agenda h2, .sec-open h2, .sec-recs h2, .sec-due h2 { margin: 0; font-size: 1.1rem; }

.ic-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(48px, 1fr)); gap: var(--ix-sp-2); max-height: 220px; overflow-y: auto; padding: var(--ix-sp-1); }
.ic-b { min-height: 48px; border-radius: var(--ix-radius-md); border: 1px solid var(--ix-border); background: transparent; color: var(--ix-text); display: grid; place-items: center; cursor: pointer; font-size: 22px; }
.ic-b[aria-pressed="true"] { border-color: var(--ix-accent, #00caec); background: color-mix(in srgb, var(--ix-accent, #00caec) 22%, transparent); outline: 2px solid var(--ix-accent, #00caec); }

.pw-wrap{position:relative;display:flex;align-items:center}.pw-wrap .input{flex:1;padding-inline-end:44px}
.pw-eye{position:absolute;inset-inline-end:6px;border:0;background:transparent;font-size:18px;min-width:36px;min-height:36px;cursor:pointer;opacity:.7;color:inherit}
.pw-eye[aria-pressed="true"]{opacity:1}.pw-eye:focus-visible{outline:2px solid var(--ix-accent);border-radius:8px}

.td-grid{display:grid;grid-template-columns:220px 1fr;gap:16px;align-items:start}
.td-side{display:flex;flex-direction:column;gap:6px;position:sticky;top:8px;background:var(--ix-surface,#0f172b);border:1px solid var(--ix-border);border-radius:16px;padding:10px}
.td-nav{border:0;background:transparent;color:inherit;text-align:start;padding:10px 12px;border-radius:10px;font:inherit;cursor:pointer;min-height:44px}
.td-nav.on{background:var(--ix-accent);color:#020618;font-weight:600}.td-nav:focus-visible{outline:2px solid var(--ix-accent)}
.td-hero{background:linear-gradient(120deg,#0f172b,#12365f);color:#fff;border-radius:16px;padding:20px;margin-block-end:12px}.td-hero h1{margin:0 0 4px}.td-hero p{margin:0;opacity:.8}
.td-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-block-end:12px}
.td-kpi{border:1px solid var(--ix-border);border-radius:14px;padding:12px}.td-kpi b{font-size:26px;display:block}.td-kpi span{opacity:.75;font-size:14px}
.td-bar{height:10px;border-radius:6px;background:var(--ix-border);overflow:hidden;margin:10px 0}.td-bar i{display:block;height:100%;background:var(--ix-accent)}
.td-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
.td-tile{border:1px solid var(--ix-border);border-radius:12px;padding:12px;background:transparent;color:inherit;text-align:start;font:inherit;cursor:pointer;display:flex;flex-direction:column;gap:2px;min-height:44px}
.td-tile small{opacity:.7}.td-tile:focus-visible{outline:2px solid var(--ix-accent)}
@media(max-width:760px){.td-grid{grid-template-columns:1fr}.td-side{position:static;flex-direction:row;flex-wrap:wrap}.td-kpis{grid-template-columns:repeat(2,1fr)}}
.wst-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-block:10px}
.wst{display:flex;gap:8px;align-items:flex-start;border:1px solid var(--ix-border);border-radius:12px;padding:8px;background:transparent;color:inherit;font:inherit;text-align:start;cursor:pointer;min-height:44px}
.wst:disabled{cursor:default;opacity:.55}.wst.now{border-color:var(--ix-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--ix-accent) 25%,transparent)}
.wst-n{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:var(--ix-border);font-weight:600}
.wst.done .wst-n{background:#19b37a;color:#fff}.wst.now .wst-n{background:var(--ix-accent);color:#020618}
.wst-t b{display:block;font-size:14px}.wst-t small{opacity:.7;font-size:12px}
@media(max-width:560px){.wst-t small{display:none}.wst-list{grid-template-columns:repeat(2,1fr)}}
.pr-floor{border:1px solid var(--ix-border);border-radius:12px;padding:12px;margin-block:10px}
.pr-space{border-inline-start:3px solid var(--ix-accent);padding:6px 10px;margin-block:8px}.pr-zone{margin-inline-start:14px;margin-block:4px}
.ic-det{display:inline-block}.ic-sum{list-style:none;cursor:pointer;width:44px;height:44px;border:1px solid var(--ix-border);border-radius:12px;display:grid;place-items:center;font-size:22px}
.ic-sum::-webkit-details-marker{display:none}.ic-sum:focus-visible{outline:2px solid var(--ix-accent)}.ic-det[open]{display:block}.ic-det[open] .ic-grid{margin-block-start:8px}
.ic-none{width:auto!important;padding-inline:12px;font-size:14px}
.acts{flex-wrap:wrap}.acts .ic-det[open]{flex:1 1 100%;order:-1}.ic-det[open] .ic-grid{grid-template-columns:repeat(auto-fill,minmax(48px,1fr))}

/* ======================= 0.30.0: personal look, wide action buttons, Soft / Glass / Obsidian ======================= */
.ix-card .pwr { display: none; }
.ix-card .card-state .st-dot, .ix-card .card-state .st-pend { display: none; }
.ix-card.pending .card-state .st-txt { display: none; }
.ix-card.pending .card-state .st-pend { display: inline; }
:host(.roomy) { --ix-sp-4: 22px; --ix-sp-5: 32px; }
:host(.hc) { --ix-border: #5f7380; --ix-muted: #2c3a44; }
:host(.hc.dark) { --ix-border: #8fa9bd; --ix-muted: #cbd8e4; }
:host(.hc) .ix-card, :host(.hc) .panel, :host(.hc) .btn { border-width: 2px; }
:host(.reduce-anim) *, :host(.reduce-anim) *::before, :host(.reduce-anim) *::after { animation: none !important; transition-duration: .01s !important; }
.lk-sample { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); margin-block: var(--ix-sp-3); }
.lk-range { width: 100%; min-height: var(--ix-touch); accent-color: var(--ix-accent); }
.lk-sw small { font-size: var(--ix-fs-sm); }

:host(.tpl-soft), :host(.tpl-glass), :host(.tpl-obsidian) { --ix-card-min: 220px; }
:host(.tpl-soft) .ix-card .switch-hit, :host(.tpl-glass) .ix-card .switch-hit, :host(.tpl-obsidian) .ix-card .switch-hit { display: none; }
:host(.tpl-soft) .ix-card .pwr, :host(.tpl-glass) .ix-card .pwr, :host(.tpl-obsidian) .ix-card .pwr {
  display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: calc(var(--ix-touch) + 4px); border-radius: var(--ix-radius-pill);
  background: var(--nx-act-bg); border: 1px solid var(--nx-act-bd); box-shadow: var(--nx-act-sh); color: var(--nx-act-tx); font: inherit; font-weight: var(--ix-fw-medium); cursor: pointer; }
:host(.tpl-soft) .ix-card .pwr:active, :host(.tpl-glass) .ix-card .pwr:active, :host(.tpl-obsidian) .ix-card .pwr:active { transform: scale(.97); }
:host(.tpl-soft) .ix-card .pwr:focus-visible, :host(.tpl-glass) .ix-card .pwr:focus-visible, :host(.tpl-obsidian) .ix-card .pwr:focus-visible { outline: 3px solid var(--ix-accent-strong); outline-offset: 2px; }
:host(.tpl-soft) .ix-card, :host(.tpl-glass) .ix-card, :host(.tpl-obsidian) .ix-card { gap: var(--ix-sp-3); padding: var(--ix-sp-4); border-radius: var(--ix-radius-lg); transition: box-shadow .25s, border-color .25s; }
:host(.tpl-soft) .ix-card .card-head > .ico, :host(.tpl-glass) .ix-card .card-head > .ico, :host(.tpl-obsidian) .ix-card .card-head > .ico {
  width: 58px; height: 58px; border-radius: var(--nx-tile-r); background: var(--nx-tile-bg); box-shadow: var(--nx-tile-sh); color: var(--nx-ic); --mdc-icon-size: 32px; font-size: 28px; transition: box-shadow .25s, color .25s; }
:host(.tpl-soft) .ix-card.is-on .card-head > .ico, :host(.tpl-glass) .ix-card.is-on .card-head > .ico, :host(.tpl-obsidian) .ix-card.is-on .card-head > .ico {
  background: var(--nx-tile-bg); color: var(--nx-on-ic); box-shadow: var(--nx-tile-sh), 0 0 26px -2px var(--nx-glow); }
:host(.tpl-soft) .ix-card .card-title, :host(.tpl-glass) .ix-card .card-title, :host(.tpl-obsidian) .ix-card .card-title { font-size: var(--ix-fs-lg); font-weight: var(--ix-fw-medium); }
:host(.tpl-soft) .ix-card .card-state, :host(.tpl-glass) .ix-card .card-state, :host(.tpl-obsidian) .ix-card .card-state {
  display: inline-flex; align-items: center; gap: 7px; width: fit-content; margin-block-start: 6px; padding: 3px 12px; border-radius: var(--ix-radius-pill); background: var(--nx-pill-bg); color: var(--nx-pill-tx); font-weight: 500; }
:host(.tpl-soft) .ix-card .card-state .st-dot, :host(.tpl-glass) .ix-card .card-state .st-dot, :host(.tpl-obsidian) .ix-card .card-state .st-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: currentColor; flex: none; }
:host(.tpl-soft) .ix-card.is-on .card-state, :host(.tpl-glass) .ix-card.is-on .card-state, :host(.tpl-obsidian) .ix-card.is-on .card-state { background: var(--nx-pill-on-bg); color: var(--nx-pill-on-tx); }
:host(.tpl-soft) .ix-card.pending .st-dot, :host(.tpl-glass) .ix-card.pending .st-dot, :host(.tpl-obsidian) .ix-card.pending .st-dot { animation: nx-blink .9s infinite; }
@keyframes nx-blink { 50% { opacity: .25; } }
:host(.tpl-soft) .ix-card.unavail, :host(.tpl-glass) .ix-card.unavail, :host(.tpl-obsidian) .ix-card.unavail { opacity: .55; }
:host(.tpl-soft) .controls .btn, :host(.tpl-glass) .controls .btn, :host(.tpl-obsidian) .controls .btn {
  flex: 1; border-radius: var(--ix-radius-pill); min-height: calc(var(--ix-touch) + 4px); background: var(--nx-act-bg); border: 1px solid var(--nx-act-bd); box-shadow: var(--nx-act-sh); color: var(--nx-act-tx); font-weight: 500; }
:host(.tpl-soft) .stepper .btn, :host(.tpl-glass) .stepper .btn, :host(.tpl-obsidian) .stepper .btn { border-radius: 50%; background: var(--nx-act-bg); border: 1px solid var(--nx-act-bd); color: var(--nx-act-tx); }
:host(.tpl-soft) .ix-card[data-card="climate"] .stepper .val, :host(.tpl-glass) .ix-card[data-card="climate"] .stepper .val, :host(.tpl-obsidian) .ix-card[data-card="climate"] .stepper .val { font-size: 2.2rem; font-weight: 300; }

/* Soft: warm sand, brown action buttons, green status */
:host(.tpl-soft) {
  --ix-bg: #ece6e3; --ix-surface: #f4f0ed; --ix-surface-2: #e9e3df; --ix-text: #3a3532; --ix-muted: #6f665f; --ix-border: #d9d1cc;
  --ix-radius-sm: 12px; --ix-radius-md: 18px; --ix-radius-lg: 24px; --ix-ok: #3d8a25;
  --ix-shadow: 0 10px 24px rgba(90, 70, 60, .14), inset 0 1px 0 #fff; --ix-on: linear-gradient(#fbf6ee, #f3ead9);
  --nx-tile-r: 20px; --nx-tile-bg: linear-gradient(#f6f2ef, #e9e3df); --nx-tile-sh: 0 4px 10px rgba(90, 70, 60, .12), inset 0 1px 0 #fff; --nx-ic: #8a7b70; --nx-on-ic: #a8814f; --nx-glow: rgba(255, 190, 100, .6);
  --nx-pill-bg: #e6dfda; --nx-pill-tx: #6f665f; --nx-pill-on-bg: #dcebd2; --nx-pill-on-tx: #2f6a1c;
  --nx-act-bg: linear-gradient(#6f665f, #554d47); --nx-act-bd: #4a433e; --nx-act-sh: 0 6px 14px rgba(60, 45, 35, .3); --nx-act-tx: #f4efea; }
:host(.tpl-soft) .ix-card.is-on { border-color: #d4b98e; }
/* Glass: bright translucent layers, warm glow when something runs */
:host(.tpl-glass) {
  --ix-bg: #d6d2de; --ix-surface: rgba(255, 255, 255, .72); --ix-surface-2: rgba(255, 255, 255, .5); --ix-text: #26232e; --ix-muted: #5f5b6d; --ix-border: rgba(255, 255, 255, .95);
  --ix-radius-sm: 14px; --ix-radius-md: 20px; --ix-radius-lg: 28px;
  --ix-shadow: 0 18px 38px rgba(80, 70, 110, .22), 0 0 0 5px rgba(255, 255, 255, .2); --ix-on: rgba(255, 246, 228, .85);
  --nx-tile-r: 22px; --nx-tile-bg: linear-gradient(145deg, rgba(255, 255, 255, .9), rgba(235, 230, 242, .6)); --nx-tile-sh: 0 6px 14px rgba(90, 80, 120, .18); --nx-ic: #8d8798; --nx-on-ic: #d8921f; --nx-glow: rgba(255, 176, 70, .8);
  --nx-pill-bg: rgba(255, 255, 255, .65); --nx-pill-tx: #5f5b6d; --nx-pill-on-bg: rgba(255, 236, 196, .9); --nx-pill-on-tx: #8a5c08;
  --nx-act-bg: linear-gradient(rgba(150, 140, 152, .8), rgba(118, 110, 122, .85)); --nx-act-bd: rgba(255, 255, 255, .5); --nx-act-sh: 0 0 22px rgba(255, 180, 90, .35), inset 0 1px 0 rgba(255, 255, 255, .4); --nx-act-tx: #fff; }
:host(.tpl-glass) .app { background: radial-gradient(120% 90% at 30% 0%, #f4f1f7, #cfcbd8 70%, #c3bfce); }
:host(.tpl-glass) .ix-card { backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
:host(.tpl-glass) .ix-card.is-on { box-shadow: 0 18px 38px rgba(80, 70, 110, .22), 0 0 0 5px rgba(255, 255, 255, .2), 0 0 44px -6px rgba(255, 170, 70, .55); }
/* Obsidian: black glass, amber outline glow */
:host(.tpl-obsidian) {
  --ix-bg: #1a1819; --ix-surface: #211f20; --ix-surface-2: #2c2929; --ix-text: #f5efe6; --ix-muted: #a79f95; --ix-border: rgba(255, 200, 130, .18);
  --ix-radius-sm: 16px; --ix-radius-md: 22px; --ix-radius-lg: 30px; --ix-warn: #ffc680;
  --ix-shadow: 0 18px 40px rgba(0, 0, 0, .6); --ix-on: radial-gradient(130% 90% at 0% 0%, #3a3433, #141213 60%);
  --nx-tile-r: 50%; --nx-tile-bg: transparent; --nx-tile-sh: none; --nx-ic: #6e675f; --nx-on-ic: #ffc680; --nx-glow: rgba(255, 170, 70, .55);
  --nx-pill-bg: rgba(255, 255, 255, .06); --nx-pill-tx: #a79f95; --nx-pill-on-bg: rgba(255, 255, 255, .07); --nx-pill-on-tx: #ffd9a0;
  --nx-act-bg: linear-gradient(rgba(255, 255, 255, .07), rgba(255, 255, 255, .02)); --nx-act-bd: rgba(255, 190, 110, .55); --nx-act-sh: 0 0 20px -2px rgba(255, 170, 70, .5), inset 0 0 14px rgba(255, 170, 70, .12); --nx-act-tx: #f7efe3; }
:host(.tpl-obsidian) .app { background: radial-gradient(120% 80% at 50% 0%, #3a3436, #1a1819 70%); }
:host(.tpl-obsidian) .ix-card { background: radial-gradient(130% 90% at 0% 0%, #34302f, #121112 60%); }
:host(.tpl-obsidian) .ix-card.is-on { border-color: rgba(255, 190, 110, .45); box-shadow: 0 18px 40px rgba(0, 0, 0, .6), 0 10px 30px -10px rgba(255, 170, 70, .7); }
:host(.tpl-obsidian) .ix-card.is-on .card-head > .ico { filter: drop-shadow(0 0 6px var(--nx-glow)); }

/* ---- LANBON pairing panel (0.31.0) ---- */
.lb-list { list-style: none; margin: 0 0 var(--ix-sp-2); padding: 0; display: grid; gap: var(--ix-sp-2); }
.lb-list li { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: var(--ix-sp-2); padding: var(--ix-sp-2) var(--ix-sp-3); border-radius: var(--ix-radius-md); background: var(--ix-surface-2); }
.lb-list li.lb-bad { border: 1px solid var(--ix-warn); }

/* property map (0.31.0) */
.pm{display:flex;flex-direction:column;gap:12px}
.pm-top{display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding:10px 14px;border-radius:var(--ix-radius-lg,16px);background:#0f172b;color:#e8f6fb;border:1px solid rgba(0,202,236,.25)}
.pm-hi{display:flex;flex-direction:column;margin-inline-end:auto}.pm-hi b{font-size:1.1em}.pm-top small,.pm-top .ok{color:#7fe3f5}
.pm-clock{font-size:1.9em;font-weight:600;letter-spacing:.02em;font-variant-numeric:tabular-nums}.pm-date{display:flex;flex-direction:column;font-size:.9em}
.pm-grid{display:grid;grid-template-columns:minmax(220px,300px) 1fr;gap:12px;align-items:start}
.pm-side{display:flex;flex-direction:column;gap:12px}.pm-tiles{display:grid;grid-template-columns:1fr;gap:8px}
.pm-tile{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:18px;border:1px solid rgba(56,140,255,.32);background:rgba(7,24,39,.82);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 4px 18px rgba(0,202,236,.10);color:#e8f6fb;font:inherit;cursor:pointer;text-align:start;min-height:var(--ix-touch,44px)}
.pm-tile:hover{border-color:#00caec}.pm-ti{width:84px;height:84px;display:grid;place-items:center;flex:none;color:#00caec;position:relative}
.pm-ti img{width:100%;height:100%;object-fit:contain;filter:saturate(.55) brightness(.78);transition:filter .2s}
.pm-ti .pm-fb{display:none;font-size:42px}.pm-ti.nofile img{display:none}.pm-ti.nofile .pm-fb{display:block}
.pm-tile.on{border-color:rgba(0,225,255,.75);box-shadow:0 0 0 1px rgba(0,225,255,.35),0 0 22px rgba(0,202,236,.38)}
.pm-tile.na{opacity:.6}.pm-tile.na .pm-ti img{filter:grayscale(1) brightness(.6)}
.pm-tile.on .pm-ti img{filter:drop-shadow(0 0 10px rgba(0,225,255,.7))}
@media (max-width:1100px){.pm-ti{width:64px;height:64px}}@media (max-width:560px){.pm-ti{width:52px;height:52px}}
.pm-tt{display:flex;flex-direction:column;flex:1;min-width:0}.pm-tt small{color:#9fb4c4}.pm-tt small.ok{color:#5be3a1}.pm-chev{opacity:.5}
.pm-log{border-radius:14px;border:1px solid rgba(0,202,236,.25);background:#0f172b;color:#e8f6fb;padding:10px 12px}.pm-log h2{margin:0 0 6px;font-size:1em}
.pm-log ol{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}.pm-log li{display:flex;gap:8px;align-items:center;font-size:.85em}
.pm-log time{font-variant-numeric:tabular-nums;color:#9fb4c4;min-width:2.6em}.pm-log li>i{width:8px;height:8px;border-radius:50%;background:#5be3a1;flex:none}.pm-log li>i.w{background:#f5a524}
.pm-log li>div{flex:1;min-width:0;display:flex;flex-direction:column}.pm-log small{color:#9fb4c4}
.pm-center{display:flex;flex-direction:column;gap:10px;min-width:0}
.pm-seg{display:inline-flex;align-self:center;border-radius:999px;background:#0f172b;padding:3px;border:1px solid rgba(0,202,236,.25)}
.pm-seg button{border:0;background:transparent;color:#b6c8d4;padding:8px 18px;border-radius:999px;font:inherit;cursor:pointer;min-height:var(--ix-touch,40px)}.pm-seg button[aria-pressed=true]{background:#00caec;color:#04202a;font-weight:600}
.pm-wrap{position:relative;border-radius:18px;overflow:hidden;background:radial-gradient(120% 90% at 50% 20%,#123a3a,#07161a);border:1px solid rgba(0,202,236,.25);aspect-ratio:1000/640;min-height:300px}
.pm-stage{position:absolute;inset:0;touch-action:none}.pm-svg,.pm-img{width:100%;height:100%;display:block;object-fit:contain}
.pm-room{cursor:pointer}.pm-room:focus-visible{outline:none}.pm-room:hover polygon:last-child{filter:brightness(1.06)}
.pm-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#b6c8d4;padding:24px;text-align:center}
.pm-zf{position:absolute;inset-inline-start:8px;top:8px;z-index:3;display:flex;flex-direction:column;gap:4px;max-height:70%;overflow:auto;padding:6px;border-radius:12px;background:rgba(15,23,43,.82)}
.pm-zf button{border:0;background:transparent;color:#cfe3ee;text-align:start;padding:5px 9px;border-radius:8px;font:inherit;font-size:.82em;cursor:pointer}.pm-zf button[aria-pressed=true]{background:rgba(0,202,236,.22);color:#fff}
.pm-ctl{position:absolute;inset-inline-end:8px;bottom:8px;z-index:3;display:flex;flex-direction:column;gap:4px}.pm-ctl button{width:36px;height:36px;border-radius:10px;border:1px solid rgba(0,202,236,.3);background:rgba(15,23,43,.85);color:#e8f6fb;font-size:1.2em;cursor:pointer}
.pm-chip{position:absolute;transform:translate(-50%,-50%);z-index:2;border:0;border-radius:999px;padding:3px 10px;background:rgba(15,23,43,.82);color:#fff;font:inherit;font-size:.74em;white-space:nowrap;cursor:pointer;pointer-events:auto}.pm-chip.sel{background:#00caec;color:#04202a}
.pm-pin{position:absolute;transform:translate(-50%,-50%);z-index:4;width:34px;height:34px;border-radius:50%;border:2px solid rgba(255,255,255,.55);background:rgba(15,23,43,.88);color:#cfe3ee;display:grid;place-items:center;cursor:pointer;padding:0;touch-action:none}
.pm-pin.on{background:#ffb938;color:#2a1a00;border-color:#fff;box-shadow:0 0 14px rgba(255,185,56,.7)}.pm-pin.cover.on{background:#00caec;color:#04202a;box-shadow:0 0 14px rgba(0,202,236,.6)}.pm-pin.camera.on,.pm-pin.lock.on{background:#35d49a;color:#032;box-shadow:none}
.pm-pin.na{opacity:.45}.pm-pin.edit{cursor:grab;outline:2px dashed rgba(0,202,236,.9);outline-offset:3px}.pm-pin:focus-visible{outline:3px solid #fff;outline-offset:2px}
.pm-tag{position:absolute;top:100%;margin-top:3px;font-size:.68em;white-space:nowrap;background:rgba(15,23,43,.85);color:#fff;border-radius:6px;padding:1px 6px;display:none}.pm-pin:hover .pm-tag,.pm-pin:focus-visible .pm-tag{display:block}
.pm-cone{position:absolute;z-index:3;width:0;height:0;pointer-events:none}.pm-cone i{position:absolute;left:-34px;top:-78px;width:68px;height:78px;background:linear-gradient(to top,rgba(0,202,236,.5),rgba(0,202,236,0));clip-path:polygon(50% 100%,0 0,100% 0);transform-origin:50% 100%}
.pm-rot{position:absolute;transform:translate(-50%,-50%);z-index:5;width:26px;height:26px;border-radius:50%;border:0;background:#00caec;color:#04202a;cursor:grab;touch-action:none}
.pm-pop{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);z-index:6;min-width:200px;max-width:90%;padding:10px 12px;border-radius:14px;background:#0f172b;color:#e8f6fb;border:1px solid #00caec;display:flex;flex-direction:column;gap:6px}
.pm-pop small{color:#9fb4c4}.pm-pr{display:flex;gap:6px;flex-wrap:wrap}.pm-pr button,.pm-pop .rm{border:1px solid rgba(0,202,236,.4);background:transparent;color:#e8f6fb;border-radius:10px;padding:7px 12px;font:inherit;cursor:pointer;min-height:var(--ix-touch,40px)}.pm-pr .pri{background:#00caec;color:#04202a;border-color:#00caec}.pm-pop .rm{color:#ff9a9a;border-color:rgba(255,154,154,.5)}
.pm-bottom{display:flex;gap:10px;flex-wrap:wrap;align-items:stretch}.pm-room-panel{flex:1;min-width:220px;padding:10px 12px;border-radius:14px;background:#0f172b;color:#e8f6fb;border:1px solid rgba(0,202,236,.25)}
.pm-rp-h{display:flex;gap:10px;align-items:baseline}.pm-rp-h small.ok{color:#5be3a1}.pm-rp-s{display:flex;gap:14px;flex-wrap:wrap;margin-top:6px;font-size:.88em;color:#b6c8d4}.pm-rp-s em{color:#fff;font-style:normal}
.pm-floors{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.pm-floors button{border:1px solid rgba(0,202,236,.35);background:transparent;color:inherit;border-radius:999px;padding:6px 14px;font:inherit;cursor:pointer;min-height:var(--ix-touch,40px)}.pm-floors button[aria-pressed=true]{background:#00caec;color:#04202a}
.pm-actions{gap:8px;align-items:center;flex-wrap:wrap}
.pm-tray{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;border-radius:14px;border:1px dashed #00caec;background:rgba(0,202,236,.06)}.pm-tray p{margin:0;flex-basis:100%}
.pm-dev{display:inline-flex;gap:6px;align-items:center;padding:6px 10px;border-radius:999px;background:#0f172b;color:#e8f6fb;cursor:grab;touch-action:none;user-select:none;min-height:36px}
.pm-ghost{position:fixed;z-index:9999;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:#00caec;color:#04202a;display:grid;place-items:center;pointer-events:none}
@media (max-width:820px){.pm-grid{grid-template-columns:1fr}.pm-tiles{grid-template-columns:repeat(2,1fr)}.pm-zf{max-height:40%}.pm-wrap{aspect-ratio:4/3}}
@media (prefers-reduced-motion:reduce){.pm *{transition:none!important;animation:none!important}}

/* INFINITIX PRO template: obsidian structure, navy and cyan colours */
:host(.tpl-pro) { --ix-bg: #04101c; --ix-surface: #071827; --ix-surface-2: #0d2436; --ix-text: #e6faff; --ix-muted: #8fb0c4; --ix-border: rgba(56, 140, 255, .32); --ix-warn: #7fe3f5;
  --ix-on: linear-gradient(160deg, rgba(0, 202, 236, .18), rgba(7, 24, 39, .85)); --nx-ic: #5f87a0; --nx-on-ic: #00e1ff; --nx-glow: rgba(0, 225, 255, .6); --nx-pill-tx: #8fb0c4; --nx-pill-on-tx: #bff4ff;
  --nx-act-bd: rgba(0, 202, 236, .6); --nx-act-sh: 0 0 20px -2px rgba(0, 202, 236, .5), inset 0 0 14px rgba(0, 202, 236, .12); }
:host(.tpl-pro) .app { background: radial-gradient(120% 90% at 50% 0%, #0b2a3c, #020a14 75%); }
:host(.tpl-pro) .ix-card { background: rgba(7, 24, 39, .82); backdrop-filter: blur(10px); }
:host(.tpl-pro) .ix-card.is-on { border-color: rgba(0, 225, 255, .6); box-shadow: 0 0 0 1px rgba(0, 225, 255, .3), 0 0 24px rgba(0, 202, 236, .35); }

/* energy guard pop-up (0.33.0) */
.eg-pop{position:fixed;inset:0;z-index:9500;display:grid;place-items:center;background:rgba(2,6,24,.55);padding:16px}
.eg-box{width:min(440px,100%);background:var(--ix-surface,#fff);color:var(--ix-text,#020618);border:2px solid #00caec;border-radius:20px;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,.45);display:flex;flex-direction:column;gap:10px}
.eg-box ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}.eg-t{display:flex;flex-direction:column;gap:2px}.eg-t small{color:var(--ix-muted,#667)}
.eg-b{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}.eg-b .btn{min-height:var(--ix-touch,44px);flex:1}
.eg-ex{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:2px 12px}

/* energy management (0.35.0) */
.em-tabs{margin-block:8px}.em-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.em-card{display:flex;flex-direction:column;gap:2px;padding:12px;border-radius:14px;border:1px solid var(--ix-border,#dde);background:var(--ix-surface,#fff)}.em-card b{font-size:1.4em}.em-card small,.em-card span{color:var(--ix-muted,#667)}
.em-tbl{overflow:auto}.em-tbl table{border-collapse:collapse;width:100%;font-size:.9em}.em-tbl th,.em-tbl td{padding:8px 10px;text-align:start;border-block-end:1px solid var(--ix-border,#dde)}
.em-w{display:flex;flex-direction:column}

/* manage entities: sticky bar with the autosave state (0.36.0) */
.am-bar{position:sticky;top:0;z-index:20;background:var(--ix-bg);padding-block:8px;margin-block-end:4px}
.am-status[data-state=saving]{opacity:.7}.am-status[data-state=error]{color:#d33}

.am-seg{margin-block:8px;flex-wrap:wrap}.am-seg small{opacity:.7;margin-inline-start:4px}

/* manage entities redesign (0.37.0) */
.pk-top{display:flex;gap:8px;align-items:center;margin-block-end:6px}.pk-top .input{flex:1}
.pk-chips{display:flex;flex-wrap:wrap;gap:6px;margin-block-end:6px}.pk-chips:empty{display:none}
.chip{border:1px solid var(--ix-border,#ccd);background:var(--ix-surface,#fff);color:inherit;border-radius:999px;padding:4px 12px;font:inherit;font-size:.85em;cursor:pointer;min-height:32px}
.pk-detail{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-block-start:10px;padding-block-start:10px;border-block-start:1px dashed var(--ix-border,#ccd)}
.erow.open{outline:2px solid #00caec;outline-offset:-2px}
.pk-bulkbar:empty{display:none}.pk-bulkbar{position:sticky;bottom:0;z-index:15;background:var(--ix-surface,#fff);border:1px solid var(--ix-border,#ccd);border-radius:14px;padding:8px 10px;margin-block-start:10px;box-shadow:0 -6px 20px rgba(0,0,0,.12)}
.pk-bulkbar .row{flex-wrap:wrap;gap:6px;margin:0!important}
@media (max-width:700px){.pk-bulkbar{position:fixed;inset-inline:8px;bottom:8px;max-height:45vh;overflow:auto}}

/* energy overview (0.38.0) */
.em-ranges{margin-block:8px;flex-wrap:wrap}
.em-card.good b{color:#2ecc71}.em-card.bad b{color:#ff6b6b}.em-card.est b{color:#f5c542}
.em-skel .em-card{animation:emsk 1.2s ease-in-out infinite;min-height:72px}@keyframes emsk{50%{opacity:.45}}
@media (prefers-reduced-motion:reduce){.em-skel .em-card{animation:none}}
.em-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-block:12px}
.em-chart{padding:12px;border-radius:14px;border:1px solid var(--ix-border,#dde);background:var(--ix-surface,#fff)}.em-chart h3{margin:0 0 8px;font-size:1rem}
.ch{inline-size:100%;block-size:140px}.ch-bar{fill:#00caec}.ch-lab{fill:currentColor;font-size:9px;opacity:.7}
.ch-line{stroke-width:2;vector-effect:non-scaling-stroke}.ch-line.cur{stroke:#00caec}.ch-line.prev{stroke:#8892a6;stroke-dasharray:4 3}
.em-legend{display:flex;gap:14px;margin:4px 0 0;font-size:.85rem}.em-legend i{display:inline-block;inline-size:14px;block-size:3px;margin-inline-end:4px;vertical-align:middle;background:#00caec}.em-legend i.prev{background:#8892a6}
.em-top{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}.em-top li{display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center}.em-top li i{grid-column:1/-1;block-size:6px;border-radius:3px;background:#00caec}
.em-empty{padding:18px;border-radius:16px;border:1px dashed var(--ix-border,#99a);background:var(--ix-surface,#fff)}

.em-health{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.em-health.good{border-color:#2ecc71}.em-health.bad{border-color:#ff6b6b}.em-health.warn{border-color:#f5c542}
.eh-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}.eh-date{font-size:1rem}

/* groups (0.42.0) */
.grp-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;margin:8px 0 18px}
.grp-tile{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--ix-border,#dde);border-radius:16px;background:var(--ix-surface,transparent)}
.grp-tile.on{border-color:rgba(0,202,236,.6);background:rgba(0,202,236,.08)}.grp-tile.busy{opacity:.6}
.grp-main{display:flex;flex-direction:column;gap:3px;align-items:flex-start;background:none;border:0;color:inherit;font:inherit;text-align:start;cursor:pointer;padding:2px;min-block-size:64px}
.grp-ic{font-size:1.6em}.grp-nm{font-weight:700}.grp-btns{display:flex;gap:6px;flex-wrap:wrap}.grp-btns .btn{flex:1 1 70px;padding:6px 8px;font-size:.85em}
.grp-picklist{max-block-size:260px;overflow:auto;border:1px solid var(--ix-border,#dde);border-radius:12px;padding:6px}
.grp-pick{display:flex;gap:8px;align-items:center;padding:6px 4px;flex-wrap:wrap}.grp-pick small{margin-inline-start:auto}
.sc-grp{display:flex;flex-direction:column;gap:6px;padding:8px 0;border-block-end:1px solid var(--ix-border,#dde)}
/* shared list/badge styles (used by the groups page; the kiosk button and preview banner were removed in 0.44.0) */
.dmg-tabs{margin:10px 0 14px}
.dmg-row.off{opacity:.62}
.dmg-rt{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:10px 0}
.banner.dmg-preview{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;background:rgba(240,170,20,.22);border-bottom:1px solid rgba(240,170,20,.6)}
.kx-btn{position:fixed;inset-block-end:10px;inset-inline-start:10px;z-index:60;inline-size:40px;block-size:40px;border-radius:50%;border:1px solid var(--ix-border,#dde);background:var(--ix-surface,rgba(255,255,255,.85));opacity:.45;font-size:16px;cursor:pointer}
.kx-btn:hover,.kx-btn:focus-visible{opacity:1}
@media (prefers-reduced-motion:no-preference){.kx-btn{transition:opacity .2s}}
/* dashboard management (0.40.0) */
.dmg-list,.dmg-views{list-style:none;margin:12px 0;padding:0;display:flex;flex-direction:column;gap:10px}
.dmg-row{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:14px;border:1px solid var(--ix-border,#dde);border-radius:14px;background:var(--ix-surface,transparent)}
.dmg-main{display:flex;flex-direction:column;gap:4px;min-inline-size:0;flex:1 1 220px}.dmg-btns{display:flex;gap:8px;flex-wrap:wrap}
.dmg-badge{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.78em;font-weight:600;border:1px solid var(--ix-border,#dde);vertical-align:middle}
.dmg-published{background:rgba(34,160,90,.14);border-color:rgba(34,160,90,.45)}.dmg-pending{background:rgba(240,170,20,.16);border-color:rgba(240,170,20,.55)}.dmg-never{background:rgba(120,130,150,.16)}
.dmg-def{background:rgba(0,202,236,.14);border-color:rgba(0,202,236,.5)}
.dmg-view{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:10px 12px;border:1px solid var(--ix-border,#dde);border-radius:12px}
.dmg-view.off{opacity:.62}.dmg-ic{display:inline-flex;inline-size:34px;block-size:34px;flex:none;align-items:center;justify-content:center;border-radius:10px;background:rgba(0,202,236,.1)}
.dmg-name{flex:1 1 180px;min-inline-size:0}.dmg-chk{display:inline-flex;gap:6px;align-items:center;white-space:nowrap}.dmg-mv{display:inline-flex;gap:6px}
.dmg-icon{flex:1 1 100%}.dmg-icon summary{display:inline-block;cursor:pointer;list-style:none;min-block-size:0;padding:4px 14px}.dmg-icon summary::-webkit-details-marker{display:none}
.dmg-tl{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.dmg-status{min-block-size:1.4em}.dmg-save-failed{color:#d33;font-weight:600}.dmg-save-saved{color:#1a9a58}
@media (max-width:640px){.dmg-btns .btn{flex:1 1 40%}}

button.weather { font: inherit; color: inherit; cursor: pointer; text-align: start; }
button.weather:focus-visible { outline: 3px solid var(--ix-accent); outline-offset: 2px; }
.wx-now { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 14px 16px; border-radius: var(--ix-radius-md); background: linear-gradient(135deg, color-mix(in srgb, var(--ix-accent) 22%, var(--ix-surface)), var(--ix-surface-2)); margin-block-end: 12px; }
.wx-big-ic .ico, .wx-big-ic ha-icon { --mdc-icon-size: 56px; color: var(--ix-accent-ink, #00b6fe); }
.wx-temp { display: flex; flex-direction: column; flex: 1 1 120px; } .wx-temp b { font-size: 2.4rem; line-height: 1.05; font-weight: 700; }
.wx-stats { display: flex; gap: 16px; flex-wrap: wrap; } .wx-stat { display: flex; flex-direction: column; }
.wx-days { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.wx-day { display: grid; grid-template-columns: minmax(84px, 1.3fr) 34px 58px 34px minmax(60px, 2fr) 34px; align-items: center; gap: 8px; padding: 8px 12px; border-radius: var(--ix-radius-md); background: var(--ix-surface-2); }
.wx-day.today { background: color-mix(in srgb, var(--ix-accent) 16%, var(--ix-surface)); box-shadow: inset 0 0 0 1.5px var(--ix-accent); }
.wx-d { display: flex; flex-direction: column; } .wx-d b { white-space: nowrap; } .wx-big-ic { flex: none; line-height: 1; } .wx-temp .muted { margin-block-start: 2px; } .wx-ic .ico, .wx-ic ha-icon { --mdc-icon-size: 26px; color: var(--ix-accent-ink, #00b6fe); }
.wx-rain { white-space: nowrap; } .wx-rain.none { visibility: hidden; } .wx-ic .ico, .wx-big-ic .ico { font-size: 24px; line-height: 1; } .wx-big-ic .ico { font-size: 52px; } .wx-lo { text-align: end; color: var(--ix-muted); } .wx-hi { text-align: start; font-weight: 700; }
.wx-bar { position: relative; block-size: 6px; border-radius: 3px; background: color-mix(in srgb, var(--ix-muted) 25%, transparent); }
.wx-bar i { position: absolute; inset-block: 0; border-radius: 3px; background: linear-gradient(90deg, #00caec, #ffb020); }
@media (max-width: 420px) { .wx-day { grid-template-columns: minmax(78px, 1.3fr) 28px 54px 26px minmax(36px, 1.4fr) 26px; gap: 6px; padding: 8px; } }
@media (prefers-reduced-motion: no-preference) { button.weather { transition: transform .15s ease; } button.weather:active { transform: scale(.97); } }

.ua-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; max-block-size: 55vh; overflow-y: auto; }
.ua-row { display: flex; flex-direction: column; gap: 2px; padding: 8px 12px; border-radius: var(--ix-radius-md); background: var(--ix-surface-2); border-inline-start: 4px solid #d98f00; }
.ua-row code { color: var(--ix-muted); word-break: break-all; }

/* logo and the two round buttons (microphone, bell): same size and the same colours, taken from the active template */
.brand-img { display: block; height: 22px; width: auto; max-width: 52vw; }
.topbar .bell, .vc-fab { background: var(--ix-surface); color: var(--ix-accent); border: 1.5px solid var(--ix-accent); box-shadow: 0 2px 8px rgba(2, 6, 24, .14); }
.topbar .bell .ico, .vc-fab .vc-mic { color: inherit; }
.vc-fab:not(.on) .vc-ring { opacity: 0; }
:host(.tpl-signature) .topbar .bell, :host(.tpl-signature) .vc-fab { background: linear-gradient(135deg, #00caec, #00b6fe); color: #022; border-color: transparent; }
:host(.tpl-signature) .vc-fab.on { color: #022; }
.sheet-x { position: absolute; inset-block-start: 10px; right: 12px; } /* top right corner (physical right, in every language) */
@media (min-width: 641px) { .sheet-x + div { padding-right: 56px; } }
@media (max-width: 640px) { .sheet-x { inset-block-start: calc(env(safe-area-inset-top, 0px) + 8px); } }

/* ---- A/C card (climatecard.js).  Colours: light = INFINITIX Light, dark = INFINITIX Signature Dark; the same markup for both. ---- */
.ac { --ac-pr: #08C6D8; --ac-ps: #DDF8FA; --ac-tx: #080A1A; --ac-t2: #647477; --ac-bd: #DDE7E9; --ac-el: #F8FCFD; --ac-heat: #F28C28; --ac-dry: #18AFC4; --ac-fan: #6E7FD8; --ac-err: #D9363E; --c: var(--ac-pr); color: var(--ac-tx); position: relative; isolation: isolate; width: 100%; }
:host(.dark) .ac { --ac-pr: #00CAEC; --ac-ps: rgba(0, 202, 236, .16); --ac-tx: #F8FAFC; --ac-t2: #94A3B8; --ac-bd: rgba(103, 232, 249, .22); --ac-el: #14243A; --ac-heat: #FF9F43; --ac-dry: #38BDF8; --ac-fan: #A78BFA; --ac-err: #EF4444; }
.ac[data-fam="heat"] { --c: var(--ac-heat); } .ac[data-fam="dry"] { --c: var(--ac-dry); } .ac[data-fam="fan"] { --c: var(--ac-fan); } .ac[data-on="0"] { --c: var(--ac-t2); }
.ac button { font-family: inherit; color: inherit; cursor: pointer; }
.acic { display: inline-block; vertical-align: middle; flex: none; }
.ac .ac-dk, .ac .ac-dk-only { display: none; }
:host(.dark) .ac .ac-lt { display: none; }
:host(.dark) .ac .ac-dial.ac-dk { display: block; } :host(.dark) .ac svg.ac-dk { display: inline-block; }
:host(.dark) .ac-pw.ac-dk-only { display: grid; }
.ix-card.size-s .ac-full { display: none; } .ix-card:not(.size-s) .ac-compact { display: none; }
.ix-card.size-s .ac-pw { display: grid !important; }
.ix-card[data-card="climate"] .card-head .ac-pw, .ix-card[data-card="climate"] .card-head .pwb { margin-inline-start: auto; }
.ac-pw { width: 44px; height: 44px; border-radius: 14px; border: 1px solid var(--ac-bd); background: var(--ac-el); place-items: center; font-size: 22px; color: var(--c); transition: transform .12s, border-color .3s, box-shadow .3s, color .3s; flex: none; }
.ac-pw[aria-pressed="true"] { border-color: var(--c); box-shadow: 0 0 12px color-mix(in srgb, var(--c) 35%, transparent); }
.ac-pw:active, .ac-pwr:active, .ac-rb:active, .ac-side:active, .ac-sm:active, .ac-opt:active { transform: scale(.94); }
/* scene: the unit picture with the air */
.ac-scene { position: relative; z-index: 1; margin: 2px 0 0; padding-bottom: 70px; }
:host(:not(.dark)) .ac-scene { margin-top: -44px; }
.ac-u { width: 100%; display: none; transition: filter .6s; }
.ac-u.lt { display: block; mix-blend-mode: multiply; width: 46%; -webkit-mask-image: radial-gradient(ellipse 80% 85% at 50% 45%, #000 62%, transparent 100%); mask-image: radial-gradient(ellipse 80% 85% at 50% 45%, #000 62%, transparent 100%); width: 52%; margin-inline-start: auto; }
:host(.dark) .ac-u.lt { display: none; } :host(.dark) .ac-u.dk { display: block; -webkit-mask-image: radial-gradient(ellipse 78% 90% at 50% 42%, #000 68%, transparent 100%); mask-image: radial-gradient(ellipse 78% 90% at 50% 42%, #000 68%, transparent 100%); }
.ac[data-anim="heat"] .ac-u { filter: hue-rotate(188deg) saturate(1.15); } .ac[data-anim="dry"] .ac-u { filter: hue-rotate(-14deg); } .ac[data-anim="fan"] .ac-u { filter: hue-rotate(72deg); }
.ac[data-on="0"] .ac-u { filter: grayscale(1); } :host(.dark) .ac[data-on="0"] .ac-u { filter: grayscale(1) brightness(.85); }
.ac-air { position: absolute; inset-inline: 0; bottom: 0; height: 70px; pointer-events: none; }
.ac-air svg { display: block; width: 100%; height: 100%; overflow: visible; }
.ac-air path { fill: none; stroke: var(--c); stroke-width: 2.2; stroke-linecap: round; stroke-dasharray: 14 16; opacity: 0; transition: opacity .5s; }
.ac[data-on="1"] .ac-air path { opacity: .7; animation: acDrift 2.6s linear infinite; }
.ac[data-anim="heat"][data-on="1"] .ac-air path { animation-direction: reverse; }
.ac-pt { position: absolute; inset-inline: 0; bottom: 0; height: 70px; pointer-events: none; }
.acp { position: absolute; top: 0; opacity: 0; color: var(--c); font-size: 15px; will-change: transform, opacity; }
.ac[data-on="1"] .acp { animation: var(--an, acCool) var(--d, 3.2s) var(--dl, 0s) infinite ease-out; }
.ac[data-anim="cool"] .acp, .ac[data-anim="auto"] .acp { --an: acCool; } .ac[data-anim="heat"] .acp { --an: acHeat; } .ac[data-anim="dry"] .acp { --an: acDrop; } .ac[data-anim="fan"] .acp { --an: acFlow; }
.ac-halo { position: absolute; inset-inline: 8%; top: 20%; height: 55%; border-radius: 50%; background: var(--c); opacity: 0; filter: blur(34px); pointer-events: none; z-index: -1; transition: opacity .6s; }
.ac[data-on="1"][data-anim="auto"] .ac-halo { opacity: .16; animation: acBreathe 6s ease-in-out infinite; }
@keyframes acCool { 0% { transform: translate(0, 0) rotate(0); opacity: 0; } 15% { opacity: .95; } 100% { transform: translate(var(--x, 0), 70px) rotate(140deg); opacity: 0; } }
@keyframes acHeat { 0% { transform: translate(0, 70px) scaleX(1); opacity: 0; } 20% { opacity: .85; } 100% { transform: translate(var(--x, 0), 0) scaleX(1.3); opacity: 0; } }
@keyframes acDrop { 0% { transform: translateY(0) scale(.7); opacity: 0; } 15% { opacity: .95; } 100% { transform: translateY(70px) scale(1); opacity: 0; } }
@keyframes acFlow { 0% { transform: translateX(0) scaleX(.6); opacity: 0; } 25% { opacity: .85; } 100% { transform: translateX(var(--x, 40px)) scaleX(1.3); opacity: 0; } }
@keyframes acDrift { to { stroke-dashoffset: -60; } }
@keyframes acBreathe { 50% { opacity: .3; } }
@keyframes acSheen { 0% { transform: translateX(-130%); } 100% { transform: translateX(130%); } }
:host(.reduce-anim) .acp:nth-child(n+4) { display: none; } :host(.reduce-anim) .ac-air path { animation-duration: 4.5s !important; } :host(.reduce-anim) .ac-halo { filter: none; animation: none !important; }
:host(.no-anim) .acp, :host(.no-anim) .ac-air path, :host(.no-anim) .ac-halo, :host(.no-anim) .ac-ban::after { animation: none !important; }
:host(.no-anim) .ac[data-on="1"] .ac-air path { opacity: .5; }
.ac.ac-paused .acp, .ac.ac-paused .ac-air path, .ac.ac-paused .ac-halo, .ac.ac-paused .ac-ban::after { animation-play-state: paused !important; }
@media (prefers-reduced-motion: reduce) { .acp, .ac-air path, .ac-halo, .ac-ban::after { animation: none !important; } .ac[data-on="1"] .ac-air path { opacity: .5; } .ac-pw, .ac-opt, .ac-u { transition: none; } }
/* dial */
.ac-dial { position: relative; width: 100%; max-width: 306px; margin: 4px auto 0; container-type: inline-size; z-index: 2; }
.ac-dial.ac-dk { aspect-ratio: 306 / 250; } .ac-dial.ac-lt { aspect-ratio: 306 / 190; margin-top: 12px; }
.ac-svg { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: grab; overflow: visible; }
.ac-svg:focus-visible { outline: 2px solid var(--c); outline-offset: 4px; border-radius: 12px; }
.ac .tk { stroke: var(--ac-t2); stroke-opacity: .5; stroke-width: 1.5; stroke-linecap: round; } .ac .tk.big { stroke-width: 2.4; }
:host(.dark) .ac .tk { stroke: #67e8f9; stroke-opacity: .5; }
.ac .trk { fill: none; stroke: #e3eaec; stroke-width: 13; stroke-linecap: round; } :host(.dark) .ac .trk { stroke: rgba(148, 163, 184, .28); stroke-width: 6; }
.ac .prg { fill: none; stroke: var(--c); stroke-width: 13; stroke-linecap: round; transition: stroke .4s; } :host(.dark) .ac .prg { stroke-width: 6; filter: drop-shadow(0 0 6px color-mix(in srgb, var(--c) 70%, transparent)); }
.ac .knob { fill: #fff; stroke: var(--c); stroke-width: 4; filter: drop-shadow(0 2px 5px color-mix(in srgb, var(--c) 45%, transparent)); } :host(.dark) .ac .knob { fill: #eafcff; stroke-width: 2; filter: drop-shadow(0 0 9px color-mix(in srgb, var(--c) 80%, transparent)); }
.ac-ctr { position: absolute; inset-inline: 0; display: grid; justify-items: center; text-align: center; pointer-events: none; }
.ac-dk .ac-ctr { top: 19.5%; height: 64%; align-content: center; gap: 1px; } .ac-lt .ac-ctr { top: 28%; gap: 2px; }
.ac-ctr small { font-size: 3.9cqw; color: var(--ac-tx); opacity: .9; } .ac-ctr hr { width: 36cqw; border: 0; height: 1px; background: rgba(148, 163, 184, .35); margin: 2px 0; }
.ac .big { font-size: 19.6cqw; font-weight: 500; line-height: 1; transition: opacity .4s; } :host(.dark) .ac .big { color: #d9fbff; text-shadow: 0 0 22px color-mix(in srgb, var(--c) 55%, transparent); } .ac[data-on="0"] .big { opacity: .42; }
.ac-ctr .ic { font-size: 8cqw; color: var(--c); } .ac-cur { font-size: 8.2cqw; font-weight: 500; color: var(--c); } .ac-room { font-size: 4.9cqw; color: var(--ac-t2); margin-top: 6cqw; }
.ac-lim { position: absolute; font-size: 5.2cqw; color: var(--ac-t2); } :host(.dark) .ac-lim { color: var(--ac-tx); opacity: .9; }
.ac-dk .ac-lim { bottom: 1.6%; } .ac-dk .ac-lim.l { left: 20%; } .ac-dk .ac-lim.r { right: 20%; } .ac-lt .ac-lim { bottom: 0; } .ac-lt .ac-lim.l { left: 13%; } .ac-lt .ac-lim.r { right: 13%; }
.ac-side { position: absolute; top: 38.4%; width: 17.6cqw; height: 17.6cqw; border-radius: 28%; border: 1px solid var(--ac-bd); background: var(--ac-el); font-size: 9.8cqw; display: grid; place-items: center; z-index: 3; transition: transform .12s; padding: 0; }
.ac-side.minus { left: -1%; } .ac-side.plus { right: -1%; }
.ac button:disabled { opacity: .4; cursor: default; }
.ac-ctrls { display: flex; align-items: center; justify-content: center; gap: 34px; margin: 4px 0 8px; position: relative; z-index: 2; }
:host(.dark) .ac-ctrls { display: none; }
.ac-rb { width: 60px; height: 60px; border-radius: 50%; border: 1px solid var(--ac-bd); background: #fff; font-size: 30px; color: var(--c); display: grid; place-items: center; box-shadow: 0 4px 12px rgba(20, 55, 65, .08); transition: transform .12s; padding: 0; }
.ac-pwr { width: 84px; height: 84px; border-radius: 50%; border: 0; background: var(--c); color: #fff; font-size: 38px; display: grid; place-items: center; padding: 0; box-shadow: 0 0 0 6px color-mix(in srgb, var(--c) 16%, transparent), 0 10px 22px color-mix(in srgb, var(--c) 45%, transparent); transition: transform .12s, background .3s, box-shadow .3s; }
.ac-pwr[aria-pressed="false"] { background: #dfe8ea; color: var(--ac-t2); box-shadow: none; }
.ac-notgt { display: grid; justify-items: center; gap: 4px; padding: 12px 0; } .ac-cur-big { font-size: 48px; font-weight: 500; color: var(--c); }
/* modes and fan speeds */
.ac-sec { margin-top: 10px; border-top: 1px solid var(--ac-bd); padding-top: 10px; }
:host(.dark) .ac-sec { border: 1px solid var(--ac-bd); border-radius: 18px; padding: 10px; background: color-mix(in srgb, var(--ac-el) 40%, transparent); }
.ac-h { margin: 0 2px 8px; font-size: 1.05em; font-weight: 500; display: flex; align-items: center; gap: 8px; } .ac-h .h-ic { margin-inline-start: auto; color: var(--ac-t2); font-size: 1.2em; }
.ac-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(54px, 1fr)); gap: 8px; }
.ac-opt { display: grid; justify-items: center; gap: 4px; border-radius: 14px; padding: 10px 2px 8px; border: 1px solid var(--ac-bd); background: var(--ac-el); font-size: .9em; text-align: center; transition: background .25s, border-color .25s, box-shadow .25s; min-height: 64px; }
.ac-opt .acic { font-size: 28px; color: var(--ac-pr); } :host(.dark) .ac-opt .acic { color: var(--ac-t2); }
.ac-opt[data-fam="heat"] { --cc: var(--ac-heat); } .ac-opt[data-fam="dry"] { --cc: var(--ac-dry); } .ac-opt[data-fam="fan"] { --cc: var(--ac-fan); } .ac-opt { --cc: var(--ac-pr); }
.ac-opt[aria-pressed="true"] { border-color: var(--cc); background: color-mix(in srgb, var(--cc) 13%, var(--ac-el)); } .ac-opt[aria-pressed="true"] .acic { color: var(--cc); }
:host(.dark) .ac-opt[aria-pressed="true"] { box-shadow: 0 0 14px color-mix(in srgb, var(--cc) 40%, transparent); }
.ac-advb { display: flex; align-items: center; gap: 6px; width: 100%; background: none; border: 0; padding: 4px 2px; font-size: .95em; color: var(--ac-t2); } .ac-advb .chev { margin-inline-start: auto; transition: transform .2s; } .ac-advb[aria-expanded="true"] .chev { transform: rotate(180deg); }
.ac-adv { display: grid; gap: 8px; margin-top: 6px; } .ac-sel { display: grid; gap: 4px; font-size: .9em; color: var(--ac-t2); }
.ac-ban { display: flex; align-items: center; gap: 10px; margin-top: 12px; border: 1px solid color-mix(in srgb, var(--c) 30%, #fff); background: linear-gradient(90deg, color-mix(in srgb, var(--c) 14%, #fff), #fff); border-radius: 16px; padding: 12px 14px; font-weight: 500; position: relative; overflow: hidden; }
.ac-ban .acic { margin-inline-start: auto; color: var(--c); font-size: 26px; }
.ac-ban::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255, 255, 255, .7) 50%, transparent 70%); transform: translateX(-130%); pointer-events: none; }
.ac[data-on="1"] .ac-ban::after { animation: acSheen 4.5s ease-in-out infinite; } .ac[data-on="0"] .ac-ban { filter: grayscale(1); opacity: .7; }
.ac-un { display: grid; justify-items: center; gap: 8px; padding: 14px 0; color: var(--ac-err); }
/* compact tile (size S) */
.ac-cmp { display: flex; align-items: center; justify-content: center; gap: 14px; padding: 6px 0 2px; } .ac-cmp .ac-tgt { font-size: 1.7em; font-weight: 500; min-width: 3.4em; text-align: center; }
.ac-sm { width: 44px; height: 44px; border-radius: 14px; border: 1px solid var(--ac-bd); background: var(--ac-el); font-size: 22px; display: grid; place-items: center; padding: 0; }

/* ---- Light and shutter cards: picture-led design (cards.js lampScene / blindScene) ---- */
.lt-scene, .cv-scene { position: relative; border-radius: 16px; overflow: hidden; margin: 2px 0 8px; }
.size-s .lt-scene, .size-s .cv-scene, .size-xs .lt-scene { display: none; }
.size-s .lt-scene.lt-custom, .size-xs .lt-scene.lt-custom { display: block; height: 84px; }   /* a picture the owner chose is shown even in the compact card */
.size-s .lt-custom[data-preset], .size-xs .lt-custom[data-preset] { height: 84px; }
.lt-scene { height: 112px; display: grid; place-items: center; }
.lt-img { height: 112px; width: auto; max-width: 100%; object-fit: contain; display: none; transition: filter .5s, opacity .5s; -webkit-mask-image: radial-gradient(ellipse 62% 72% at 50% 50%, #000 40%, transparent 100%); mask-image: radial-gradient(ellipse 62% 72% at 50% 50%, #000 40%, transparent 100%); }
.lt-img.lt-l { display: block; mix-blend-mode: multiply; } :host(.dark) .lt-img.lt-l { display: none; } :host(.dark) .lt-img.lt-d { display: block; }
.ix-card:is([data-card="light"], [data-card="switch"], [data-card="outlet"]):not(.is-on) .lt-img { filter: grayscale(.85) brightness(.9); opacity: .55; } :host(.dark) .ix-card:is([data-card="light"], [data-card="switch"], [data-card="outlet"]):not(.is-on) .lt-img { filter: grayscale(.8) brightness(.45); opacity: .7; }
.lt-glow { position: absolute; inset: 10% 15%; border-radius: 50%; background: radial-gradient(closest-side, rgba(255, 190, 90, .55), transparent); opacity: 0; transform: scale(.7); transition: opacity .45s cubic-bezier(.23, 1, .32, 1), transform .45s cubic-bezier(.23, 1, .32, 1); filter: blur(8px); }
.ix-card:is([data-card="light"], [data-card="switch"], [data-card="outlet"]).is-on .lt-glow { opacity: calc(.3 + var(--lvl, 100) * .005); transform: scale(1); animation: ltBloom 1.4s ease-out 1; }
@keyframes ltBloom { 0% { transform: scale(.7); } 45% { transform: scale(1.12); } 100% { transform: scale(1); } }
.ix-card[data-card="light"].is-on { border-color: var(--ix-accent, #08C6D8); }
.cv-scene { height: 150px; background: var(--ix-surface-2, #eef4f5); }
.cv-view { position: absolute; inset: 0; background-size: cover; background-position: center bottom; transition: filter .8s; filter: brightness(calc(.55 + var(--lvl, 100) * .0045)); }
:host(.dark) .cv-view { filter: brightness(calc(.3 + var(--lvl, 100) * .0035)) saturate(.8); }
.cv-blind { position: absolute; inset: 0 0 auto 0; height: calc((100 - var(--lvl, 100)) * 1%); transition: height .9s cubic-bezier(.32, .72, 0, 1); background: repeating-linear-gradient(to bottom, #c9d1d4 0 6px, #aeb8bc 6px 8px); border-block-end: 4px solid #8a969b; box-shadow: 0 6px 14px rgba(0, 0, 0, .25); }
:host(.dark) .cv-blind { background: repeating-linear-gradient(to bottom, #3b4757 0 6px, #2a3442 6px 8px); border-block-end-color: #1c2532; }
.cv-scene[data-move="up"] .cv-blind, .cv-scene[data-move="down"] .cv-blind { animation: cvSheen 1.2s linear infinite; background-size: 100% 8px; }
@keyframes cvSheen { 50% { filter: brightness(1.12); } }
.cv-pct { position: absolute; inset-inline-end: 12px; inset-block-end: 8px; font-size: 30px; font-weight: 600; color: #fff; text-shadow: 0 1px 8px rgba(0, 0, 0, .55); font-variant-numeric: tabular-nums; } .cv-pct small { font-size: 15px; }
.ix-card[data-card="cover"] .controls .btn { min-height: 44px; }
:host(.no-anim) .lt-glow, :host(.no-anim) .cv-blind, :host(.no-anim) .lt-img, :host(.no-anim) .cv-view { animation: none !important; transition: none !important; }
:host(.reduce-anim) .cv-blind { transition-duration: .3s; animation: none !important; } :host(.reduce-anim) .lt-glow { animation: none !important; }
@media (prefers-reduced-motion: reduce) { .lt-glow, .cv-blind { animation: none !important; transition-duration: .01s !important; } }

/* ---- New home design (host class .home2, switch in the design page): large hero picture, room tiles with pictures, glowing active tab ---- */
:host(.home2) .hero.hero-img { min-height: 250px; border-radius: 26px; align-items: flex-end; padding: 22px; overflow: hidden; position: relative; isolation: isolate; border: 1px solid var(--ix-border, rgba(103, 232, 249, .18)); }
:host(.home2) .hero.hero-img::after { content: ""; position: absolute; inset: 0; z-index: 0; pointer-events: none; background: linear-gradient(to top, rgba(7, 17, 31, .82) 0%, rgba(7, 17, 31, .25) 55%, rgba(7, 17, 31, .5) 100%); }
:host(.home2) .hero.hero-img > * { position: relative; z-index: 1; }
:host(.home2) .hero.hero-img > .ix-bg { position: absolute; z-index: 0; }
:host(.home2) .hero .greet { font-size: clamp(26px, 6.5vw, 38px); letter-spacing: -.01em; }
:host(.home2) .hero.hero-img .clock { font-weight: 300; }
:host(.home2) .ix-photo::after { background: none; }
:host(.home2) .room-tile.has-bg { min-height: 150px; border-radius: 22px; border: 1px solid var(--ix-border, rgba(103, 232, 249, .18)); overflow: hidden; isolation: isolate; box-shadow: 0 10px 26px rgba(2, 6, 24, .18); }
:host(.home2) .room-tile.has-bg::after { content: ""; position: absolute; inset: 0; z-index: 0; pointer-events: none; background: linear-gradient(to top, rgba(7, 17, 31, .78), transparent 60%); }
:host(.home2) .room-tile.has-bg > :not(.ix-bg) { position: relative; z-index: 1; }
:host(.home2) .room-tile.has-bg .rt-top svg, :host(.home2) .room-tile.has-bg .rt-ic, :host(.home2) .room-tile.has-bg .rt-ic * { color: var(--ix-accent, #00caec); }
:host(.home2) .room-tile.has-bg .rt-name { font-size: 1.15em; font-weight: 600; }
:host(.home2) .room-tile.has-bg.on { border-color: var(--ix-accent, #00caec); box-shadow: 0 0 0 1px color-mix(in srgb, var(--ix-accent, #00caec) 55%, transparent), 0 10px 26px rgba(2, 6, 24, .25); }
:host(.home2) .tab[aria-current="page"] { border-radius: 16px; border-color: var(--ix-accent, #00caec); box-shadow: 0 0 14px color-mix(in srgb, var(--ix-accent, #00caec) 30%, transparent); }
:host(.home2) .ix-photo > img { transition: transform .6s cubic-bezier(.23, 1, .32, 1); }
:host(.no-anim.home2) .ix-photo > img { transition: none; }

/* ---- New home design, part 2: glass bottom bar, glowing active tab, glass status chips ---- */
:host(.home2) .bottombar { background: color-mix(in srgb, var(--ix-surface) 82%, transparent); backdrop-filter: blur(18px) saturate(1.3); -webkit-backdrop-filter: blur(18px) saturate(1.3); border-block-start: 1px solid var(--ix-border, rgba(103, 232, 249, .18)); box-shadow: 0 -6px 24px rgba(2, 6, 24, .12); }
:host(.home2) .bottombar .tab { border-radius: 16px; transition: background .25s, border-color .25s, box-shadow .25s, color .25s; }
:host(.home2) .bottombar .tab[aria-current="page"] { background: color-mix(in srgb, var(--ix-accent, #00caec) 14%, transparent); color: var(--ix-accent, #00caec); border: 1px solid var(--ix-accent, #00caec); box-shadow: 0 0 16px color-mix(in srgb, var(--ix-accent, #00caec) 35%, transparent); }
:host(.home2) .bottombar .tab:active { transform: scale(.96); }
:host(.home2) .weather { background: color-mix(in srgb, var(--ix-surface) 62%, transparent); border: 1px solid var(--ix-border, rgba(103, 232, 249, .18)); backdrop-filter: blur(16px) saturate(1.3); -webkit-backdrop-filter: blur(16px) saturate(1.3); }
:host(.home2) .hero-img .weather { background: rgba(7, 17, 31, .42); border-color: rgba(255, 255, 255, .28); }
:host(.no-anim.home2) .bottombar .tab { transition: none; }
@media (prefers-reduced-motion: reduce) { :host(.home2) .bottombar .tab { transition: none; } :host(.home2) .bottombar .tab:active { transform: none; } }

.lt-custom { height: 112px; } .lt-custom .ix-bg { border-radius: inherit; transition: filter .5s, opacity .5s; } .lt-custom .ix-bg::after { background: linear-gradient(to top, rgba(2, 6, 24, calc(var(--o, .35) * .6)), transparent); }
.ix-card:is([data-card="light"], [data-card="switch"], [data-card="outlet"]):not(.is-on) .lt-custom .ix-bg { filter: grayscale(.8) brightness(.6); opacity: .75; }
.lt-custom .lt-glow { mix-blend-mode: screen; z-index: 1; }

/* INFINITIX catalog photos (off/on pairs) */
.ig-pre { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; margin-block: 10px; }
.ig-pr { display: grid; gap: 6px; padding: 6px; border-radius: 14px; border: 1px solid var(--ix-border); background: var(--ix-surface); cursor: pointer; text-align: center; min-height: 44px; }
.ig-pr.on { border-color: var(--ix-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--ix-accent) 35%, transparent); }
.ig-pr-i { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; } .ig-pr-i img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 8px; display: block; }
.scene-photo { width: 100%; height: 100%; object-fit: cover; display: block; }
.lt-custom[data-preset] .ix-bg::after { background: none; }
.ix-card:is([data-card="light"], [data-card="switch"], [data-card="outlet"]):not(.is-on) .lt-custom[data-preset] .ix-bg { filter: none; opacity: 1; }
.lt-custom[data-preset] { height: 150px; }
.layout-rows .lt-scene.lt-custom { flex: 0 0 auto; width: 168px; height: 112px; margin: 0; order: 1; }   /* Rows layout: the card is a flex row, so the picture needs its own width (its content is absolutely positioned) */
.layout-rows .size-s .lt-scene.lt-custom, .layout-rows .size-xs .lt-scene.lt-custom { width: 120px; height: 84px; }

/* Phone / tablet bar: the logo and the microphone + bell share one row that starts below the system status bar, so the two round buttons never float over the page content */
.mode-mobile .topbar, .mode-tablet .topbar { padding-block-start: calc(env(safe-area-inset-top, 0px) + 6px); min-height: calc(env(safe-area-inset-top, 0px) + 56px); box-sizing: border-box; }
.mode-mobile .topbar .bell, .mode-tablet .topbar .bell, .mode-mobile .vc-dock, .mode-tablet .vc-dock { inset-block-start: calc(env(safe-area-inset-top, 0px) + 6px); }
`;
