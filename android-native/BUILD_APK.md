# Building the Cadence Android APK

Cadence includes a complete Capacitor Android project under `android/` (`com.cadence.planner`) paired with custom Java system integrations (`MainActivity`, `MainActivityBridge`, `CadenceAlarmReceiver`, `CadenceQuickTileService`, and `CadenceWidgetProvider`), custom adaptive/legacy icons, and branded splash assets. Kotlin reference counterparts are also kept in `android-native/`.

## Prerequisites

- **JDK 17** (Temurin / OpenJDK 17)
- **Android SDK** (`compileSdkVersion 35`, `targetSdkVersion 34`, `minSdkVersion 22`, Build-Tools `35.0.0`)
- **Gradle 8.2.1** (managed by `android/gradlew` via `android/gradle/wrapper/gradle-wrapper.properties`)

## 1. Configure Release Signing (for Shareable Release APKs)

Never commit `.jks` keystores or signing passwords. Copy the template file locally:

```bash
cp android/app/keystore.properties.example android/app/keystore.properties
```

Generate a keystore if you do not have one yet, and place its filename and passwords inside `android/app/keystore.properties` (or export `CADENCE_KEYSTORE_PATH`, `CADENCE_KEYSTORE_PASSWORD`, `CADENCE_KEY_ALIAS`, `CADENCE_KEY_PASSWORD`). If no keystore is configured, release builds still compile cleanly without a release signature, and debug builds use the standard Android debug keystore.

## 2. Build the Web Bundle & Copy to Android

Set your Cloudflare AI Proxy URL in `.env.local` (omitting `VITE_GEMINI_API_KEY` so no personal API key ever ships in the binary):

```bash
npm run build
npx cap copy android
```

> **Note:** Use `npx cap copy android` rather than `npx cap sync android` unless you intentionally want Capacitor to overwrite `android/gradle/wrapper/gradle-wrapper.properties`.

## 3. Compile Debug or R8-Shrunk Release APK

```bash
export JAVA_HOME=/path/to/jdk-17
export ANDROID_HOME=/path/to/Android/Sdk
export PATH="$JAVA_HOME/bin:$PATH"

cd android
./gradlew assembleRelease   # R8 minify + resource shrinking enabled
./gradlew assembleDebug     # Quick debug APK
```

Verify the signature and confirm zero secrets leaked into the APK:

```bash
$ANDROID_HOME/build-tools/35.0.0/apksigner verify --print-certs \
  android/app/build/outputs/apk/release/app-release.apk
```
