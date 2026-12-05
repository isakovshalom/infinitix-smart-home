import java.io.File
import org.gradle.api.GradleException

/*
 * INFINITIX fork addition (not part of upstream Home Assistant Companion for Android).
 * Parsing and validation of branding/<brand>/branding.json for WhiteLabelBrandConventionPlugin.
 */

private const val SUPPORTED_SCHEMA_VERSION = 1
private val APPLICATION_ID_PATTERN = Regex("^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z][a-zA-Z0-9_]*)+$")
private val LANGUAGE_TAG_PATTERN = Regex("^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$")

/**
 * Converts the parsed `branding.json` object of brand [name] into a [WhiteLabelBrand],
 * failing the build with a readable message on invalid content.
 */
internal fun parseBrand(name: String, root: Map<*, *>, resDir: File): WhiteLabelBrand {
    val schema = root["schemaVersion"]
    if (schema != SUPPORTED_SCHEMA_VERSION) {
        fail("unsupported schemaVersion '$schema' (expected $SUPPORTED_SCHEMA_VERSION)")
    }
    if (root["brandId"] != name) fail("brandId '${root["brandId"]}' must match the directory name '$name'")
    if (!resDir.isDirectory) fail("missing resource overlay directory $resDir")

    val identity = root.section("identity")
    val support = root.section("support")
    val server = root.section("server")
    val push = root.section("push")
    val localization = root.section("localization")

    val applicationId = identity.text("applicationId")
    if (!APPLICATION_ID_PATTERN.matches(applicationId)) fail("invalid applicationId '$applicationId'")
    val language = localization.text("defaultLanguage", required = false)
    if (language.isNotEmpty() && !LANGUAGE_TAG_PATTERN.matches(language)) fail("invalid defaultLanguage '$language'")
    val dashboardPath = server.text("defaultDashboardPath", required = false)
    if (dashboardPath.isNotEmpty() && !dashboardPath.startsWith("/")) fail("defaultDashboardPath must start with '/'")

    val strings = linkedMapOf(
        "BRAND_ID" to name,
        "BRAND_COMPANY_NAME" to identity.text("companyName"),
        "BRAND_ATTRIBUTION" to identity.text("attribution"),
        "BRAND_SUPPORT_EMAIL" to support.text("email", required = false),
        "BRAND_SUPPORT_PHONE" to support.text("phone", required = false),
        "BRAND_WEBSITE_URL" to support.httpsUrl("website"),
        "BRAND_PRIVACY_POLICY_URL" to support.httpsUrl("privacyPolicyUrl"),
        "BRAND_TERMS_URL" to support.httpsUrl("termsUrl"),
        "BRAND_DEFAULT_SERVER_URL" to server.serverUrl("defaultServerUrl"),
        "BRAND_DEFAULT_DASHBOARD_PATH" to dashboardPath,
        "BRAND_DEFAULT_LANGUAGE" to language,
        "BRAND_PUSH_RELAY_URL" to push.httpsUrl("relayUrl"),
        "BRAND_PUSH_RATE_LIMIT_URL" to push.httpsUrl("rateLimitUrl"),
    )
    return WhiteLabelBrand(name, applicationId, strings, parseFeatures(root.section("features")), resDir)
}

private fun parseFeatures(section: Map<*, *>): Map<String, Boolean> {
    val unknown = section.keys.map { it.toString() } - FEATURE_DEFAULTS.keys
    if (unknown.isNotEmpty()) fail("unknown feature flags $unknown (known: ${FEATURE_DEFAULTS.keys})")
    return FEATURE_DEFAULTS.mapValues { (key, default) ->
        when (val value = section[key]) {
            null -> default
            is Boolean -> value
            else -> fail("feature '$key' must be true or false")
        }
    }
}

private fun Map<*, *>.section(name: String): Map<*, *> = this[name] as? Map<*, *> ?: emptyMap<String, Any>()

private fun Map<*, *>.text(name: String, required: Boolean = true): String {
    val value = this[name]
    if (value != null && value !is String) fail("'$name' must be a string")
    val text = (value as String?).orEmpty().trim()
    if (required && text.isEmpty()) fail("'$name' is required")
    return text
}

private fun Map<*, *>.httpsUrl(name: String): String = text(name, required = false).also {
    if (it.isNotEmpty() && !it.startsWith("https://")) fail("'$name' must use https://")
}

private fun Map<*, *>.serverUrl(name: String): String = text(name, required = false).also {
    if (it.isNotEmpty() && !it.startsWith("https://") && !it.startsWith("http://")) {
        fail("'$name' must start with http:// or https://")
    }
}

/** Fails the build with a branding error. */
internal fun fail(message: String): Nothing = throw GradleException("White-label branding: $message")
