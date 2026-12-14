plugins {
    id("com.android.application")
    id("com.chaquo.python")
}

android {
    namespace = "com.bangbang.offline"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.bangbang.offline"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"

        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

chaquopy {
    defaultConfig {
        version = "3.11"
    }
}
