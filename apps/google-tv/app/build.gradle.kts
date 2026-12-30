plugins {
    id("com.android.application")
}

android {
    namespace = "com.mpctrades.tadaboard"
    compileSdk = 36
    defaultConfig {
        // Can change until the first upload to Google Play, never after.
        applicationId = "com.mpctrades.tadaboard"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1"
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        debug {
            // The player on the Mac, reached with "adb reverse". See README.md.
            buildConfigField("String", "PLAYER_URL", "\"http://localhost:5174/\"")
        }
    }
}

// No release build until the player has a public https address (A0-5).
androidComponents {
    beforeVariants(selector().withBuildType("release")) { it.enable = false }
}
