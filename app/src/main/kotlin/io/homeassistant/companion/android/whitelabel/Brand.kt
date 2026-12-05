package io.homeassistant.companion.android.whitelabel

import io.homeassistant.companion.android.BuildConfig

/*
 * INFINITIX fork addition (not part of upstream Home Assistant Companion for Android).
 */

/** Marker used in `branding.json` for values that have not been supplied yet. */
internal const val BRAND_PLACEHOLDER_MARKER = "PLACEHOLDER"

/** Brand id of a build that is not white-labelled (`-PwhiteLabelBrand=none`). */
const val UPSTREAM_BRAND_ID = "none"

/** `true` when this build carries a white-label brand, which replaces all upstream project branding. */
val isWhiteLabelBuild: Boolean = BuildConfig.BRAND_ID != UPSTREAM_BRAND_ID

/**
 * Read-only description of the white-label brand this app was built for.
 *
 * Values come from `branding/<brand>/branding.json` through the `infinitix.android.brand` Gradle
 * plugin. UI code reads branding through this class (injected with Hilt), never from `BuildConfig`
 * directly. Unset values and values still marked as placeholders are `null`, so the UI can hide them.
 */
data class Brand(
    val id: String,
    val companyName: String?,
    val attribution: String?,
    val support: BrandSupport,
    val defaultServerUrl: String?,
    val defaultDashboardPath: String?,
    val defaultLanguageTag: String?,
    val pushRelayUrl: String?,
    val pushRateLimitUrl: String?,
    val features: BrandFeatures,
) {
    /** `true` when the app is built without a white-label brand and behaves like upstream. */
    val isUpstream: Boolean get() = id == UPSTREAM_BRAND_ID

    companion object {
        /** Builds the brand from the generated `BuildConfig` fields. */
        fun fromBuildConfig(): Brand = Brand(
            id = BuildConfig.BRAND_ID,
            companyName = BuildConfig.BRAND_COMPANY_NAME.toBrandValue(),
            attribution = BuildConfig.BRAND_ATTRIBUTION.toBrandValue(),
            support = BrandSupport(
                email = BuildConfig.BRAND_SUPPORT_EMAIL.toBrandValue(),
                phone = BuildConfig.BRAND_SUPPORT_PHONE.toBrandValue(),
                websiteUrl = BuildConfig.BRAND_WEBSITE_URL.toBrandValue(),
                privacyPolicyUrl = BuildConfig.BRAND_PRIVACY_POLICY_URL.toBrandValue(),
                termsUrl = BuildConfig.BRAND_TERMS_URL.toBrandValue(),
            ),
            defaultServerUrl = BuildConfig.BRAND_DEFAULT_SERVER_URL.toBrandValue(),
            defaultDashboardPath = BuildConfig.BRAND_DEFAULT_DASHBOARD_PATH.toBrandValue(),
            defaultLanguageTag = BuildConfig.BRAND_DEFAULT_LANGUAGE.toBrandValue(),
            pushRelayUrl = BuildConfig.BRAND_PUSH_RELAY_URL.toBrandValue(),
            pushRateLimitUrl = BuildConfig.BRAND_PUSH_RATE_LIMIT_URL.toBrandValue(),
            features = BrandFeatures(
                kioskMode = BuildConfig.FEATURE_KIOSK_MODE,
                installerMode = BuildConfig.FEATURE_INSTALLER_MODE,
                qrProvisioning = BuildConfig.FEATURE_QR_PROVISIONING,
                appLock = BuildConfig.FEATURE_APP_LOCK,
                serverDiscovery = BuildConfig.FEATURE_SERVER_DISCOVERY,
                manualServerEntry = BuildConfig.FEATURE_MANUAL_SERVER_ENTRY,
                nfc = BuildConfig.FEATURE_NFC,
                widgets = BuildConfig.FEATURE_WIDGETS,
                assist = BuildConfig.FEATURE_ASSIST,
            ),
        )
    }
}

/** Customer-facing support and legal links of the brand. */
data class BrandSupport(
    val email: String?,
    val phone: String?,
    val websiteUrl: String?,
    val privacyPolicyUrl: String?,
    val termsUrl: String?,
)

/** Feature flags of the brand. See `FEATURE_DEFAULTS` in the Gradle plugin for the defaults. */
data class BrandFeatures(
    val kioskMode: Boolean,
    val installerMode: Boolean,
    val qrProvisioning: Boolean,
    val appLock: Boolean,
    val serverDiscovery: Boolean,
    val manualServerEntry: Boolean,
    val nfc: Boolean,
    val widgets: Boolean,
    val assist: Boolean,
)

/**
 * Normalizes a raw branding value: blank values and values containing the placeholder marker
 * become `null`; other values are trimmed.
 */
internal fun String.toBrandValue(): String? =
    trim().takeIf { it.isNotEmpty() && !it.contains(BRAND_PLACEHOLDER_MARKER) }
