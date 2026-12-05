# INFINITIX Pro – Implementation Plan

Fork strategy: **thin, isolated overlay on top of upstream.** The Kotlin namespace stays
`io.homeassistant.companion.android`; INFINITIX identity is applied at build time through a
`brand` flavor dimension, a resource overlay and generated `BuildConfig` fields. New INFINITIX
code goes into new files/packages; edits to upstream files are kept small and listed in
`docs/UPSTREAM_SYNC.md` (Phase 8).

## Branding architecture

```
branding/
  infinitix/
    branding.json            # single source of truth (identity, URLs, colors, flags)
    res/                     # Android resource overlay, added to the `infinitix` flavor
      values/strings.xml     #   overrides app_name and HA-branded strings from :common
      values/colors.xml      #   INFINITIX design tokens
      values-iw/strings.xml  #   Hebrew (Phase 4)
      mipmap-*/              #   launcher icons (Phase 3)
    logos/
      source/                # original artwork as supplied (PDF)
      export/                # derived SVG/PNG
    firebase/
      mock-google-services.json   # fake keys, INFINITIX package names, for CI/local builds
build-logic/convention/src/main/kotlin/WhiteLabelBrandConventionPlugin.kt
scripts/branding/validate_branding.py (+ tests)
```

`WhiteLabelBrandConventionPlugin` (plugin id `infinitix.android.brand`):

1. Reads the Gradle property `whiteLabelBrand` (default `infinitix`; `none` = pure upstream).
2. Loads and validates `branding/<brand>/branding.json`.
3. Adds a `brand` flavor dimension in front of `version` → variants `infinitixFullDebug`,
   `infinitixFullRelease`, `infinitixMinimalDebug`, `infinitixMinimalRelease`.
4. Sets `applicationId` (`com.infinitix.pro`; debug → `com.infinitix.pro.debug`), corrects
   `APPLICATION_IDS`, and exposes branding values as `BuildConfig.BRAND_*` / `FEATURE_*`
   (defaults are always declared so code compiles with `whiteLabelBrand=none`).
5. Adds `branding/<brand>/res` as the flavor's resource directory (overrides `:common` strings).
6. Registers the convenience tasks `infinitixDebug` (APK) and `infinitixRelease` (AAB).

Kotlin access: `io.homeassistant.companion.android.whitelabel.BrandConfig` (read-only facade
over `BuildConfig`), so UI code never reads raw `BuildConfig` brand fields.

## Phases

| Phase | Scope | Main files | Verification |
|---|---|---|---|
| 1 | Audit + plan, upstream remote, base tag | `docs/REPOSITORY_AUDIT.md`, this file | Review |
| 2 | Brand flavor, branding layer, validator, mock Firebase config, source logos | plugin, `branding/infinitix/**`, `scripts/branding/**`, `app/build.gradle.kts` | Python validator + tests; `./gradlew :app:tasks`, `:app:infinitixDebug` (CI) |
| 3 | Identity: launcher/adaptive/monochrome/notification icons, splash, colors, Compose theme tokens, string overrides for "Home Assistant" | `branding/infinitix/res/**`, small theme hook in `:common` | Screenshot tests, manual |
| 4 | Hebrew + English, RTL audit, `locales_config`, default-language rule, theme selection | `values-iw`, `LanguagesManager` hook | RTL screenshot tests, unit tests |
| 5 | Branded onboarding wizard, QR provisioning (validated, non-secret), preconfigured URL, OAuth client id decision | new `whitelabel/onboarding`, `whitelabel/provisioning` | Unit tests (URL + QR validation, OAuth callback) |
| 6 | Customer vs installer mode (PIN-gated, not a substitute for HA auth), kiosk mode | new `whitelabel/mode`, `whitelabel/kiosk` | Unit + Robolectric tests |
| 7 | Notification channels, push relay URL, deep-link rebrand, backup exclusion / token encryption, release logging | manifest overlay, `:common` touch-points | Unit tests, manifest lint |
| 8 | Tests, docs set (`README`, `docs/*`, `SECURITY.md`, `NOTICE`, templates), INFINITIX CI workflow | `.github/workflows/infinitix-ci.yml` | CI run |
| 9 | Debug APK build and on-device smoke test | – | CI artifact + device test |
| 10 | Release AAB config, version strategy, signing docs, Play + Data Safety checklists | docs, plugin | `bundleInfinitixFullRelease` dry run |

Each phase ends with: modified-file list, what was implemented, tests run (with real
results), and one git commit on `infinitix/main`.

## Decisions taken without blocking

- Variant names are `infinitix{Full,Minimal}{Debug,Release}`; the requested `infinitixDebug` /
  `infinitixRelease` exist as Gradle tasks that build the `full` APK and AAB respectively.
  `full` is the shipping flavor (FCM); `minimal` is kept for FOSS/no-Google devices.
- Wear OS and Automotive stay upstream-branded and are not shipped in the first release.
- Supplied logos are used (not placeholders): `infinitix_logo.pdf` (wordmark, raster from Canva)
  and `Infinitix-PRO_Logo_090325_SELECTED_copy.pdf` (vector "X PRO" mark).
