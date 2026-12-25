plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Robolectric's Android images: 14 for the tests, 15 because it reads the app's resources as the target version.
// One configuration each, or Gradle would keep only the newer.
val robolectricImage: Configuration by configurations.creating { isTransitive = false }
val robolectricImage15: Configuration by configurations.creating { isTransitive = false }
val robolectricImagesDir = layout.buildDirectory.dir("robolectric-images")
val robolectricImages by tasks.registering(Sync::class) { from(robolectricImage, robolectricImage15); into(robolectricImagesDir) }

android {
    namespace = "app.housemove3"
    compileSdk = 37
    defaultConfig {
        applicationId = "app.housemove3" // its own app: it installs beside HouseMove 2 and never touches its data
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "3.2"
        // Where the family's service is (family/README.md); empty hides sharing. Only links to it are followed.
        buildConfigField("String", "FAMILY_HOST", "\"${providers.gradleProperty("familyHost").getOrElse("")}\"")
        manifestPlaceholders["familyHost"] = providers.gradleProperty("familyHost").getOrElse("").ifEmpty { "not.set.invalid" }
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }
    signingConfigs {
        create("sideload") {
            storeFile = rootProject.file("keystore/sideload.jks")
            storePassword = "housemove"; keyAlias = "housemove"; keyPassword = "housemove"
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("sideload")
            ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") } // phones; the emulator's build below keeps the rest
        }
        debug { signingConfig = signingConfigs.getByName("sideload") }
    }
    packaging { jniLibs { useLegacyPackaging = true } } // packed native code: half the download
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    buildFeatures { compose = true; buildConfig = true }
    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all {
                it.dependsOn(robolectricImages)
                it.systemProperty("robolectric.graphicsMode", "NATIVE")
                it.systemProperty("robolectric.offline", "true")
                it.systemProperty("robolectric.dependency.dir", robolectricImagesDir.get().asFile.absolutePath)
                it.maxHeapSize = "2g"
                it.maxParallelForks = 3
                // FamilyTest runs against a real service when FAMILY_URL says where one is (npm run dev in family/).
                it.environment("FAMILY_URL", System.getenv("FAMILY_URL") ?: "")
                it.testLogging {
                    events(org.gradle.api.tasks.testing.logging.TestLogEvent.FAILED)
                    exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
                }
            }
        }
    }
}

kotlin {
    compilerOptions { optIn.addAll("androidx.compose.foundation.layout.ExperimentalLayoutApi", "androidx.compose.foundation.ExperimentalFoundationApi") }
}

dependencies {
    val bom = platform("androidx.compose:compose-bom:2026.09.00")
    implementation(bom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.exifinterface:exifinterface:1.4.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.8.1")
    // The family's service (family/), and sending what waits once there is signal again.
    implementation("com.squareup.okhttp3:okhttp:5.1.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("com.google.zxing:core:3.5.3")
    val camerax = "1.4.2"
    implementation("androidx.camera:camera-core:$camerax")
    implementation("androidx.camera:camera-camera2:$camerax")
    implementation("androidx.camera:camera-lifecycle:$camerax")
    implementation("androidx.camera:camera-view:$camerax")
    // What is in the photo and the words on it, read on the phone with models inside the app (Eyes.kt).
    implementation("com.google.mlkit:image-labeling:17.0.9")
    implementation("com.google.mlkit:text-recognition:16.0.1")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
    robolectricImage("org.robolectric:android-all-instrumented:14-robolectric-10818077-i7")
    robolectricImage15("org.robolectric:android-all-instrumented:15-robolectric-12650502-i7")
    testImplementation("androidx.test:core:1.6.1")
    testImplementation(bom)
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    androidTestImplementation(bom)
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test:core:1.6.1")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test:rules:1.6.1")
}
