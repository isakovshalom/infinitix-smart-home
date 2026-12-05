import com.android.build.api.dsl.ApplicationExtension
import com.android.build.api.dsl.VariantDimension
import groovy.json.JsonSlurper
import java.io.File
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.kotlin.dsl.configure

/*
 * INFINITIX fork addition (not part of upstream Home Assistant Companion for Android).
 */

private const val BRAND_PROPERTY = "whiteLabelBrand"
private const val DEFAULT_BRAND = "infinitix"
private const val NO_BRAND = "none"
private const val BRANDING_DIR = "branding"
private const val BRANDING_FILE = "branding.json"
private const val BRAND_DIMENSION = "brand"
private const val VERSION_DIMENSION = "version"
private const val SHIPPING_FLAVOR = "Full"
private const val TASK_GROUP = "white-label"

private val BRAND_ID_PATTERN = Regex("^[a-z][a-z0-9]*$")

/**
 * Feature flags a brand may set, with the value used when a brand does not set them or when
 * the build is not white-labelled. Exposed as `BuildConfig.FEATURE_<UPPER_SNAKE_NAME>`.
 * Keep in sync with `scripts/branding/validate_branding.py` (checked by its tests).
 */
internal val FEATURE_DEFAULTS: Map<String, Boolean> = linkedMapOf(
    "kioskMode" to false,
    "installerMode" to false,
    "qrProvisioning" to false,
    "appLock" to true,
    "serverDiscovery" to true,
    "manualServerEntry" to true,
    "nfc" to true,
    "widgets" to true,
    "assist" to true,
)

/**
 * Values read from `branding/<brand>/branding.json`.
 */
internal data class WhiteLabelBrand(
    val id: String,
    val applicationId: String,
    val strings: Map<String, String>,
    val features: Map<String, Boolean>,
    val resDir: File,
)

/**
 * A convention plugin that turns the application module into a white-label build.
 *
 * The brand is chosen with the Gradle property `whiteLabelBrand` (default `infinitix`).
 * `-PwhiteLabelBrand=none` keeps the upstream variants and identity untouched, which is used to
 * check that upstream code still builds after a merge.
 *
 * For a brand, the plugin:
 * - adds a `brand` flavor dimension in front of the upstream `version` dimension, so variants
 *   become `<brand>FullDebug`, `<brand>MinimalRelease`, ...;
 * - sets the brand's `applicationId` and recomputes `BuildConfig.APPLICATION_IDS`;
 * - adds `branding/<brand>/res` as resource directory of the brand flavor, overriding strings,
 *   colors and icons of `:app` and `:common` without editing upstream resources;
 * - exposes branding values as `BuildConfig.BRAND_*` and `BuildConfig.FEATURE_*`. Defaults are
 *   always declared so the code compiles for every brand, including `none`;
 * - registers `<brand>Debug` (debug APK) and `<brand>Release` (release AAB) shortcut tasks.
 *
 * Apply it after `homeassistant.android.flavor`.
 */
class WhiteLabelBrandConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        val brandName = target.providers.gradleProperty(BRAND_PROPERTY).getOrElse(DEFAULT_BRAND).trim()
        val brand = if (brandName == NO_BRAND) null else target.loadBrand(brandName)

        target.extensions.configure<ApplicationExtension> {
            defaultConfig.declareBrandFields(defaultBrandStrings(), FEATURE_DEFAULTS)
            if (brand != null) applyBrand(brand)
        }
        if (brand != null) target.registerShortcutTasks(brand)
    }
}

private fun ApplicationExtension.applyBrand(brand: WhiteLabelBrand) {
    val versionFlavors = productFlavors.toList()
    versionFlavors.forEach { flavor ->
        if (flavor.dimension == null) flavor.dimension = VERSION_DIMENSION
    }
    flavorDimensions.add(0, BRAND_DIMENSION)

    val applicationIds = versionFlavors.joinToString {
        "\"${brand.applicationId}${it.applicationIdSuffix.orEmpty()}\""
    }
    productFlavors.create(brand.id) {
        dimension = BRAND_DIMENSION
        applicationId = brand.applicationId
        buildConfigField("String[]", "APPLICATION_IDS", "{$applicationIds}")
        declareBrandFields(brand.strings, brand.features)
    }
    // Added to every variant source set (e.g. infinitixFullDebug), the highest-priority level, so the brand
    // overlay also wins over upstream build-type resources such as the red debug launcher icons.
    val buildTypeNames = buildTypes.map { it.name }
    versionFlavors.forEach { flavor ->
        buildTypeNames.forEach { buildType ->
            val variant = brand.id + flavor.name.capitalized() + buildType.capitalized()
            sourceSets.maybeCreate(variant).res.srcDir(brand.resDir)
        }
    }
}

private fun VariantDimension.declareBrandFields(strings: Map<String, String>, features: Map<String, Boolean>) {
    strings.forEach { (name, value) -> buildConfigField("String", name, value.asJavaStringLiteral()) }
    features.forEach { (name, enabled) -> buildConfigField("boolean", name.toFeatureFieldName(), enabled.toString()) }
}

private fun Project.registerShortcutTasks(brand: WhiteLabelBrand) {
    val variantPrefix = brand.id.capitalized() + SHIPPING_FLAVOR
    tasks.register("${brand.id}Debug") {
        group = TASK_GROUP
        description = "Builds the ${brand.id} debug APK (${brand.id}${SHIPPING_FLAVOR}Debug)."
        dependsOn("assemble${variantPrefix}Debug")
    }
    tasks.register("${brand.id}Release") {
        group = TASK_GROUP
        description = "Builds the ${brand.id} release App Bundle (${brand.id}${SHIPPING_FLAVOR}Release)."
        dependsOn("bundle${variantPrefix}Release")
    }
}

/** BuildConfig string fields with the values used when the build is not white-labelled. */
private fun defaultBrandStrings(): Map<String, String> = linkedMapOf(
    "BRAND_ID" to NO_BRAND,
    "BRAND_COMPANY_NAME" to "",
    "BRAND_ATTRIBUTION" to "",
    "BRAND_SUPPORT_EMAIL" to "",
    "BRAND_SUPPORT_PHONE" to "",
    "BRAND_WEBSITE_URL" to "",
    "BRAND_PRIVACY_POLICY_URL" to "",
    "BRAND_TERMS_URL" to "",
    "BRAND_DEFAULT_SERVER_URL" to "",
    "BRAND_DEFAULT_DASHBOARD_PATH" to "",
    "BRAND_DEFAULT_LANGUAGE" to "",
    "BRAND_PUSH_RELAY_URL" to "",
    "BRAND_PUSH_RATE_LIMIT_URL" to "",
)

private fun Project.loadBrand(name: String): WhiteLabelBrand {
    if (!BRAND_ID_PATTERN.matches(name)) fail("'$name' is not a valid brand id (expected ${BRAND_ID_PATTERN.pattern})")
    val brandDir = rootProject.layout.projectDirectory.dir("$BRANDING_DIR/$name")
    val jsonFile = brandDir.file(BRANDING_FILE)
    if (!jsonFile.asFile.isFile) fail("missing ${jsonFile.asFile}")
    val root = JsonSlurper().parseText(providers.fileContents(jsonFile).asText.get()) as? Map<*, *>
        ?: fail("$BRANDING_FILE must contain a JSON object")
    return parseBrand(name, root, brandDir.dir("res").asFile)
}

private fun String.capitalized(): String = replaceFirstChar { it.uppercase() }

private fun String.asJavaStringLiteral(): String =
    "\"" + replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\""

private fun String.toFeatureFieldName(): String =
    "FEATURE_" + replace(Regex("([a-z0-9])([A-Z])"), "$1_$2").uppercase()
