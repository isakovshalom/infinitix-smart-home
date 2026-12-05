package io.homeassistant.companion.android.whitelabel

import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

/*
 * INFINITIX fork addition (not part of upstream Home Assistant Companion for Android).
 */

/** Provides the [Brand] the app was built for. */
@Module
@InstallIn(SingletonComponent::class)
object WhiteLabelModule {
    @Provides
    @Singleton
    fun provideBrand(): Brand = Brand.fromBuildConfig()
}
