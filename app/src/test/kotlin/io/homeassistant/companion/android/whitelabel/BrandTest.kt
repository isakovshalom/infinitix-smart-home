package io.homeassistant.companion.android.whitelabel

import io.homeassistant.companion.android.BuildConfig
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class BrandTest {
    @Test
    fun `Given blank value when normalizing then returns null`() {
        assertNull("".toBrandValue())
        assertNull("   ".toBrandValue())
    }

    @Test
    fun `Given placeholder value when normalizing then returns null`() {
        assertNull("PLACEHOLDER_support@infinitix.co.il".toBrandValue())
        assertNull("https://PLACEHOLDER.infinitix.co.il/privacy".toBrandValue())
    }

    @Test
    fun `Given real value when normalizing then returns trimmed value`() {
        assertEquals("https://infinitix.co.il", "  https://infinitix.co.il ".toBrandValue())
    }

    @Test
    fun `Given build config when creating brand then id and identity match the build`() {
        val brand = Brand.fromBuildConfig()

        assertEquals(BuildConfig.BRAND_ID, brand.id)
        assertEquals(BuildConfig.BRAND_ID == UPSTREAM_BRAND_ID, brand.isUpstream)
        if (!brand.isUpstream) {
            assertFalse(brand.companyName.isNullOrBlank())
            assertTrue(BuildConfig.APPLICATION_IDS.all { !it.startsWith("io.homeassistant.") })
        }
    }

    @Test
    fun `Given infinitix build when creating brand then expected identity and flags are set`() {
        val brand = Brand.fromBuildConfig()
        if (brand.id != "infinitix") return

        assertEquals("INFINITIX", brand.companyName)
        assertEquals("/infinitix/home", brand.defaultDashboardPath)
        assertEquals("he", brand.defaultLanguageTag)
        assertTrue(brand.features.kioskMode)
        assertTrue(brand.features.installerMode)
        assertTrue(BuildConfig.APPLICATION_IDS.contains("com.infinitix.pro"))
        assertTrue(BuildConfig.APPLICATION_ID.startsWith("com.infinitix.pro"))
    }
}
