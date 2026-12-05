# INFINITIX Pro brand folder

Everything that makes the build "INFINITIX Pro" lives here. Upstream code only sees it through the
`infinitix.android.brand` Gradle plugin (`build-logic/convention/src/main/kotlin/WhiteLabelBrandConventionPlugin.kt`).

| Path | Purpose |
|---|---|
| `branding.json` | Identity, support/legal URLs, server defaults, push relay, language, colors, feature flags |
| `res/` | Android resource overlay for the `infinitix` flavor (overrides `:app` and `:common` resources by name) |
| `logos/source/` | Original artwork as supplied by INFINITIX – never edit |
| `logos/export/` | Derived files, regenerate with `python3 scripts/branding/export_logos.py` |
| `firebase/mock-google-services.json` | Fake Firebase config with INFINITIX package names, for CI/local builds only |

Validate after every change:

```bash
python3 scripts/branding/validate_branding.py            # development
python3 scripts/branding/validate_branding.py --release  # store release: no placeholders allowed
python3 -m unittest discover -s scripts/branding -v      # validator tests
```

## Values still to supply (marked `PLACEHOLDER` or empty)

| Key | Needed for |
|---|---|
| `support.email`, `support.phone` | Support screen, Play listing |
| `support.privacyPolicyUrl`, `support.termsUrl` | Settings, Play Data Safety (required for release) |
| `push.relayUrl`, `push.rateLimitUrl` | Push notifications (INFINITIX-operated FCM relay, see `docs/IMPLEMENTATION_PLAN.md` risk R2) |
| `server.defaultServerUrl` | Optional: preconfigured customer server |

`support.website` is set to `https://infinitix.co.il` (taken from the example customer domain) – confirm.

## Supplied artwork

| Source | Contents | Notes |
|---|---|---|
| `logos/source/infinitix_pro_mark.pdf` | Vector "X PRO" mark, light and dark variants | Used for app icon, splash, onboarding, About |
| `logos/source/infinitix_wordmark.pdf` | "INFINITIX – smart spaces by touch" wordmark | Raster only (~900 px wide after trimming). A vector (SVG/PDF/AI) version is needed for crisp large use |

Logo cyan in the artwork is ≈ `#57C8EE`; the spec accent token is `#25C7F7`. Tokens follow the spec; confirm
whether the accent should match the logo.

## Asset requirements (Phase 3 output, generated from `logos/export/infinitix_x_symbol.svg`)

| Asset | Android resource | Size / format |
|---|---|---|
| Adaptive icon foreground | `mipmap-anydpi-v26/ic_launcher.xml` + foreground | 108×108 dp layer, artwork inside the 66 dp safe zone; vector drawable or PNG 432 px (xxxhdpi) |
| Adaptive icon background | color `brand_background_dark` | solid color |
| Monochrome (themed) icon | `<monochrome>` layer | same as foreground, single color, transparent background |
| Legacy launcher icon | `mipmap-{m,h,xh,xxh,xxxh}dpi/ic_launcher.png`, `ic_launcher_round.png` | 48/72/96/144/192 px PNG |
| Notification small icon | `drawable/ic_stat_*` | 24×24 dp, white on transparent, vector drawable |
| Splash (Android 12+) | `windowSplashScreenAnimatedIcon` | 288×288 dp canvas, artwork inside 192 dp circle; vector drawable |
| Onboarding / About logo | `drawable/brand_logo*` | vector drawable from `infinitix_pro_mark_on_{light,dark}.svg` |
| Play Store icon | not in APK | 512×512 px PNG, 32-bit, ≤ 1 MB |
| Play feature graphic | not in APK | 1024×500 px PNG/JPEG |

Logos must never be mirrored in RTL (`android:autoMirrored="false"`, the default).
