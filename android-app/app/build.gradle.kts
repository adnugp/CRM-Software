import java.util.Properties

plugins { id("com.android.application") }

// The live site this app opens. Change here and in res/values/strings.xml together.
val siteHost = "crm-gpt-2026.web.app"

// Signing passwords live in signing.local.properties, which is never committed.
val signing = Properties().apply {
    val f = rootProject.file("signing.local.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "app.projectdesk.crm"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.projectdesk.crm"
        minSdk = 23
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        manifestPlaceholders["siteHost"] = siteHost
    }

    signingConfigs {
        create("release") {
            if (signing.isNotEmpty()) {
                storeFile = rootProject.file(signing.getProperty("storeFile"))
                storePassword = signing.getProperty("storePassword")
                keyAlias = signing.getProperty("keyAlias")
                keyPassword = signing.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.6.2")
}
