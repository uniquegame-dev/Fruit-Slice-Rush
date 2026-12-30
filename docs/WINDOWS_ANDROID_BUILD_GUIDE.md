# Fruit Slice Rush — Windows Android Studio Build Guide

This guide covers building, running, debugging, profiling, and signing **Fruit Slice Rush** (`com.unique.fruitslicerush`, version `1.0.0`, versionCode `1`) on a Windows machine using **Capacitor 8** and **Android Studio Otter (2025.2.1+)**.

> **Why this build must be run locally on Windows:**  
> The AI Studio cloud build environment does **not** include Java JDK, Gradle, Android SDK, or `adb`. The `android/` native project, Capacitor 8 plugins, adaptive launcher icons, splash screen assets, and production `dist/` sync are already prepared.

---

## 1. Prerequisites

| Tool | Required Version | Notes |
| --- | --- | --- |
| Windows | Windows 10 / 11 (64-bit) | PowerShell 5.1+ or PowerShell 7+ |
| Node.js | **22 LTS or newer** (Capacitor 8 requirement) | Check with `node -v` |
| npm | 10+ | Included with Node.js |
| Android Studio | **Otter (2025.2.1) or newer** | Bundles JDK 21 and SDK Manager |
| Java JDK | **JDK 21** (required for Capacitor 8 / Gradle 8.14.3) | Use Android Studio's embedded JBR 21 |
| Android SDK | **API Level 36 (Android 16)** + Build-Tools 36.x | Required by Google Play as of Aug 31, 2026 |
| Gradle / AGP | Managed automatically (`gradle-8.14.3-all.zip`, AGP `8.13.0`) | Do not install global Gradle |

---

## 2. Install & Verify Environment (PowerShell)

1. Install Node.js 22 LTS from [nodejs.org](https://nodejs.org/).
2. Install Android Studio from [developer.android.com/studio](https://developer.android.com/studio).
3. In Android Studio, open **More Actions → SDK Manager**:
   - Under **SDK Platforms**, install **Android 16.0 (API 36)** (and optionally API 35 / API 24 emulators).
   - Under **SDK Tools**, install **Android SDK Build-Tools 36**, **Android SDK Platform-Tools**, and **Android SDK Command-line Tools (latest)**.
4. Set `JAVA_HOME` and `ANDROID_HOME` for PowerShell (adjust path if installed elsewhere):

```powershell
[Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Android\Android Studio\jbr", "User")
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
```

5. Restart PowerShell and verify:

```powershell
node -v
npm -v
java -version
adb version
```

---

## 3. Extract Project & Install Dependencies

Open PowerShell inside the project root directory (containing `package.json` and `capacitor.config.ts`):

```powershell
npm install
```

Run the automated test suite to confirm everything passes before building:

```powershell
npm test
```

---

## 4. Build Production Web Assets & Sync to Android

`scripts/build-prod.mjs` forces `NODE_ENV=production` cleanly on Windows PowerShell/cmd and verifies zero dev hooks (`__FSR_DEBUG__`, `jsxDEV`, `localhost:3000`) appear in `dist/`:

```powershell
npm run cap:sync
```

This runs:
1. `node scripts/build-prod.mjs` → builds optimized production `dist/`
2. `npx cap sync android` → copies `dist/` to `android/app/src/main/assets/public/` and updates Capacitor 8 Android plugin links.

---

## 5. Open Project in Android Studio

```powershell
npm run android:open
```

Wait for **Gradle Sync** to complete (first sync downloads Gradle 8.14.3 and AndroidX libraries — requires internet on the build PC, NOT in the finished game).

If prompted about upgrading AGP beyond `8.13.0` or changing `targetSdk`, click **Remind me later** until you intentionally upgrade Capacitor.

---

## 6. Confirm App Identity Before Publishing

Current provisional configuration:
- **App Name:** `Fruit Slice Rush` (`android/app/src/main/res/values/strings.xml`, `capacitor.config.ts`)
- **Application ID / Package Name:** `com.unique.fruitslicerush` (`android/app/build.gradle`, `capacitor.config.ts`, `MainActivity.java`)
- **Version Name / Code:** `1.0.0` / `1` (`android/app/build.gradle`)

If you rename `com.unique.fruitslicerush` to your own domain before your first Google Play upload, update all three files AND move `MainActivity.java` to match the new package folder, then run `npm run cap:sync`.

---

## 7. Build a Debug APK

### Option A — Android Studio GUI
1. **Build → Build Bundle(s) / APK(s) → Build APK(s)**
2. Locate the generated file at:  
   `android\app\build\outputs\apk\debug\app-debug.apk`

### Option B — PowerShell / Gradle CLI
```powershell
cd android
.\gradlew.bat assembleDebug
cd ..
```

---

## 8. Connect a Physical Android Phone (USB Debugging)

1. On the Android phone: **Settings → About phone → tap Build number 7 times** to enable Developer Options.
2. **Settings → System → Developer options → enable USB debugging**.
3. Connect via USB cable and tap **Allow** on the device RSA prompt.
4. Verify connection:

```powershell
adb devices
```

5. Install and launch the debug APK:

```powershell
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
adb shell am start -n com.unique.fruitslicerush/.MainActivity
```

---

## 9. Monitor Logs & Profile Performance

Filter logs for app crashes, WebView console messages, and Capacitor lifecycle events:

```powershell
adb logcat -s Capacitor:* chromium:* AndroidRuntime:E
```

For GPU/FPS/memory profiling:
- Open Android Studio **Profiler** tab while playing demanding Arcade power-up waves (Frenzy + Freeze + Double Score).
- Optionally inspect the WebView via `chrome://inspect` ONLY after temporarily enabling `webContentsDebuggingEnabled: true` in `capacitor.config.ts` for a local debug session. **Always restore `webContentsDebuggingEnabled: false` before building a release!**

---

## 10. Create a Release Upload Keystore (When Authorized)

Do **not** commit any keystore or password file to Git. Both `android/.gitignore` and root `.gitignore` already ignore `*.jks`, `*.keystore`, and `keystore.properties`.

Create a secure upload keystore outside the repo (or in an ignored `android/keys/` folder):

```powershell
mkdir -Force android\keys
keytool -genkeypair -v -keystore android\keys\fruit-slice-rush-upload.jks `
  -alias fruit-slice-rush-upload -keyalg RSA -keysize 2048 -validity 10000
```

**Back up this `.jks` file and passwords in at least two secure offline locations.**

---

## 11. Configure Conditional Release Signing

Copy the placeholder template and fill in your local credentials:

```powershell
Copy-Item android\keystore.properties.example android\keystore.properties
```

Edit `android\keystore.properties`:
```properties
storeFile=keys/fruit-slice-rush-upload.jks
storePassword=YOUR_KEYSTORE_PASSWORD
keyAlias=fruit-slice-rush-upload
keyPassword=YOUR_KEY_PASSWORD
```

Alternatively, pass them via PowerShell environment variables (no file written):
- `FSR_KEYSTORE_PATH`
- `FSR_KEYSTORE_PASSWORD`
- `FSR_KEY_ALIAS`
- `FSR_KEY_PASSWORD`

---

## 12. Build Signed Release AAB (Google Play) & APK

1. Ensure `webContentsDebuggingEnabled: false` in `capacitor.config.ts`.
2. Rebuild and sync:
   ```powershell
   npm run cap:sync
   ```
3. Build signed **Android App Bundle (.aab)** for Google Play:
   ```powershell
   cd android
   .\gradlew.bat bundleRelease
   cd ..
   ```
   Output: `android\app\build\outputs\bundle\release\app-release.aab`
4. Build signed **Release APK** for sideload verification:
   ```powershell
   cd android
   .\gradlew.bat assembleRelease
   cd ..
   ```
   Output: `android\app\build\outputs\apk\release\app-release.apk`

---

## 13. Incrementing Versions for Future Updates

For every Play Store release, edit `android/app/build.gradle`:
- Increment `versionCode` by 1 (`1` → `2` → `3`...) — **must strictly increase**.
- Update `versionName` (`"1.0.0"` → `"1.0.1"` / `"1.1.0"`).

---

## 14. Common Troubleshooting

| Issue | Resolution |
| --- | --- |
| `Unsupported class file major version` or Java error | Point `JAVA_HOME` to Android Studio's JDK 21 (`jbr`). |
| `SDK location not found` | Create `android/local.properties` with `sdk.dir=C:\\Users\\YOUR_USER\\AppData\\Local\\Android\\Sdk`. |
| White flash before splash | Verify `styles.xml` uses `AppTheme.NoActionBarLaunch` and `splashBackground` `#23160D`. |
| Status bar covers HUD buttons | Verify `viewport-fit=cover` is present in `index.html` and `SystemBars.insetsHandling` is `'css'`. |
| `npm run build` fails on `__FSR_DEBUG__` check | Never bypass `scripts/build-prod.mjs`; check `NODE_ENV` isn't overridden after Vite starts. |
| Release build isn't signed | Confirm `android/keystore.properties` exists or all four `FSR_*` env vars are set. |
| Changes in `src/` not showing on phone | Always run `npm run cap:sync` before rebuilding in Android Studio. |
