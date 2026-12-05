# INFINITIX Pro – Repository Audit (Phase 1)

Audit of the upstream Home Assistant Companion for Android, done before any INFINITIX change.

| Item | Value |
|---|---|
| Upstream repository | https://github.com/home-assistant/android |
| Audited commit | `f0e71ae4e8d6` (2026-12-04, "Retrieval of a new refresh token is now serialized (#8031)") |
| Nearest upstream tag | `2026.12.1` |
| Local base tag | `upstream-base-f0e71ae` |
| License | Apache License 2.0 (`LICENSE.md`) |
| Contribution policy | `CLA.md`, `AI_POLICY.md` (applies to upstream PRs only; INFINITIX changes are not sent upstream) |

## 1. Build system

- Gradle wrapper **9.9.3**, Kotlin **2.4.21**, compileSdk **37.2**, targetSdk **37**, minSdk **24** (automotive 29, wear 26) – see `gradle/libs.versions.toml`.
- Convention plugins live in `build-logic/convention` (included build). The relevant ones:
  - `AndroidApplicationConventionPlugin` – sets `namespace` **and** `applicationId` to `io.homeassistant.companion.android`, `.debug` suffix for debug, release signing from `KEYSTORE_PATH`, `KEYSTORE_PASSWORD`, `KEYSTORE_ALIAS`, `KEYSTORE_ALIAS_PASSWORD`, `versionCode` from `VERSION_CODE` (default 1).
  - `AndroidFullMinimalFlavorConventionPlugin` – dimension `version` with flavors `full` (Google Play Services, FCM) and `minimal` (FOSS, `.minimal` suffix). Writes `BuildConfig.APPLICATION_IDS` (used for NFC Android Application Records).
- Version name comes from the **reckon** plugin (git tags), see `settings.gradle.kts`.
- `gradle.properties` disables `resValues` by default (`android.defaults.buildfeatures.resvalues=false`) – branding must use resource overlays, not `resValue`.
- Upstream variants of `:app`: `fullDebug`, `fullRelease`, `minimalDebug`, `minimalRelease`.
- Upstream documented commands (from `AGENTS.md`): `./gradlew assembleDebug`, `./gradlew test`, `./gradlew ktlintCheck`, `./gradlew detektMain`, `./gradlew lint`, screenshot test suites.

## 2. Modules

| Module | Role | INFINITIX relevance |
|---|---|---|
| `:app` | Phone/tablet app (WebView frontend + native features) | **Primary target** |
| `:common` | Data layer, REST/WebSocket, sensors, **all user-visible strings**, Compose theme `HATheme` | Strings/colors overridden by overlay |
| `:automotive` | Android Automotive build reusing `:app` sources | Out of scope for first release |
| `:wear` | Wear OS app | Out of scope for first release (pairing relies on matching package ids) |
| `:testing-unit`, `:lint`, `:microwakeword`, `:provides-sensor-processor`, `:webrtc` | Support modules | Unchanged |

Source packaging: `app/src/main/kotlin/io/homeassistant/companion/android/<feature>/` (`onboarding/`, `frontend/`, `settings/`, `notifications/`, `widgets/`, `applock/`, `themes/`, `nfc/`, ...).

## 3. Branding touch-points found

| Area | Location | Notes |
|---|---|---|
| App name | `common/src/main/res/values/strings.xml` → `app_name` = "Home Assistant" | 94 English strings mention "Home Assistant" |
| Application ID | `build-logic/.../AndroidApplicationConventionPlugin.kt` | `namespace` must stay (Kotlin packages, R, BuildConfig); only `applicationId` changes |
| Launcher icons | `app/src/main/res/mipmap-*`, `app/src/debug/res/mipmap-*` (`ic_launcher`, `ic_launcher_round`, `ic_assist_launcher`) | |
| Splash | `Theme.LaunchScreen` in `app/src/main/res/values/styles.xml` | |
| Colors | `common/src/main/res/values/colors.xml` (`colorPrimary #03A9F4` ...), Compose `common/.../compose/theme/HAColors.kt` | |
| Themes | `Theme.HomeAssistant*` styles; `NightModeManager`, `NightModeTheme` | Style *names* are internal and stay |
| Onboarding | `app/.../onboarding/` (`welcome`, `serverdiscovery`, `manualserver`, `connection`, `nameyourdevice`, `sethomenetwork`, `localfirst`, `locationforsecureconnection`, ...) | Compose; good base for INFINITIX wizard |
| OAuth | `ConnectionViewModel` builds `/auth/authorize` with `client_id=https://home-assistant.io/android`, `redirect_uri=homeassistant://auth-callback`, intercepted inside the WebView | See risk R1 |
| Token storage | `ServerSessionInfo` (Room DB) | See risk R6 |
| Push | FCM in `full` flavor; server registration sends `push_url` = `homeAssistantAndroidPushUrl` (`mobile-apps.home-assistant.io`) from `gradle.properties` → `common/build.gradle.kts` `BuildConfig.PUSH_URL` | See risk R2 |
| Firebase | `google-services.json` git-ignored; CI uses `.github/mock-google-services.json` (fake keys, HA package names) | |
| Deep links | `my.home-assistant.io/redirect/`, `/invite/`, `www.home-assistant.io/get-mobile-app` (all `autoVerify`), `homeassistant://invite`, `homeassistant://navigate`, `homeassistant://wear-phone-signin` | Must be rebranded/removed (R4) |
| Notification channels | ~45 `NotificationChannel(` call sites in `:app`/`:common` | Phase 7 |
| Network security | `app/src/main/res/xml/network_security_config.xml`: cleartext allowed globally, user CAs trusted | Needed for `http://192.168.x.x:8123`; see R5 |
| Translations | Only English in git; other languages pulled from **Lokalise** in CI (`.github/actions/download-translations`) | No Hebrew in repo – INFINITIX must own `values-iw` |
| Licenses screen | AboutLibraries plugin (`aboutLibraries {}` in `app/build.gradle.kts`) | Keep; add INFINITIX notice |
| Crash reporting | Sentry, DSN from `SENTRY_DSN` env (empty by default) | Keep disabled unless INFINITIX gets its own DSN |
| App lock | `app/.../applock/` (biometric/device credential) | Reuse for biometric lock |
| Screenshot protection | `ActivityExtensions.kt` `FLAG_SECURE` helper | Reuse |
| CI | `.github/workflows/*` (pr, onPush, release, e2e …) need HA secrets (Lokalise, Play, Firebase) | Disable in GitHub settings for the fork; INFINITIX gets its own workflow |

## 4. Licensing and trademark considerations

- Code is Apache-2.0: redistribution and modification are allowed if the license text is kept, modified files carry a change notice, and existing copyright/NOTICE attributions are retained.
- "Home Assistant", its logo and icon are trademarks of the Open Home Foundation. Apache-2.0 §6 grants **no** trademark rights. All launcher icons, store listings, app name and onboarding art must be INFINITIX's own. Upstream logo drawables are replaced, not reused, in the INFINITIX flavor.
- Neutral factual statements are fine ("Works with Home Assistant", "Powered by open-source Home Assistant technology").
- The fork must not imply endorsement by Home Assistant / Nabu Casa / Open Home Foundation, and must not use HA's push relay or Firebase project in a way that presents INFINITIX traffic as HA's (see R2).
- Third-party dependency licenses are already collected by AboutLibraries and stay visible in the app.

## 5. Risks and dependencies

| ID | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | OAuth `client_id`. HA core accepts `homeassistant://auth-callback` only for `client_id=https://home-assistant.io/android`. A custom client id (`https://infinitix.co.il/android`) needs a page at that URL with `<link rel="redirect_uri" href="infinitix://auth-callback">` (IndieAuth). | Login screen and server's "Refresh tokens" list show the HA client id unless changed | Make client id brand-configurable; INFINITIX hosts the IndieAuth page. Decision needed (Q3). |
| R2 | Push relay. HA's relay sends via **HA's** Firebase project; FCM tokens of `com.infinitix.pro` are not deliverable through it. | No push notifications | INFINITIX deploys its own relay (open-source `home-assistant/mobile-apps-fcm-push` Cloud Functions) in its own Firebase project; relay URL in `branding.json`. |
| R3 | Translations come from Lokalise at CI time; INFINITIX has no access to HA's Lokalise token. | Only English + INFINITIX Hebrew ship | INFINITIX owns `branding/infinitix/res/values-iw`; optionally use public HA translations as a starting point with license attribution. |
| R4 | `autoVerify` App Links for `my.home-assistant.io` will fail verification for a non-HA package and conflict with the official app; `homeassistant://` scheme collides with the official app. | Chooser dialogs, misrouted links | Remove HA domains from INFINITIX manifest, use `infinitix://` and an INFINITIX domain. |
| R5 | Cleartext + user CAs are allowed globally. | Weaker transport security | Required for local `http://` servers; keep the upstream "secure connection on home network only" logic and document; consider dropping user CAs in release (breaks self-signed installs – decision). |
| R6 | OAuth tokens live in the Room DB (not field-encrypted) and the DB is in cloud backup / device transfer. | Spec asks for encrypted credential storage | Phase 7: exclude session data from backup and/or encrypt token fields with Android Keystore; must be done in `:common` with a migration – a larger upstream divergence. |
| R7 | Changing the dimension layout renames variants (`fullDebug` → `infinitixFullDebug`). Upstream CI/test tasks named after `fullDebug` stop matching. | Merge friction | Brand switch `whiteLabelBrand=none` restores upstream variants; INFINITIX CI uses its own task names. |
| R8 | Wear OS / Automotive rely on shared package ids and HA services. | Broken pairing if shipped half-branded | Not shipped in first release. |
| R9 | No Android SDK / Maven access in the environment that produced Phases 1–2. | Gradle builds and unit tests not executed there | Run `./gradlew` tasks locally/CI; Python branding validator was run. |
