# Fruit Slice Rush — Google Play Release Checklist (Draft)

> **Status: DRAFT — Not ready for submission.**  
> Complete physical device QA, confirm final `applicationId`, configure release signing, and upload store graphics/policy URLs before submitting to Google Play Console.

---

## 1. Technical & Policy Compliance (Verified Dec 2026)

- [x] **Target API Level 36 (Android 16):** Meets Google Play's August 31, 2026 requirement for new apps and updates (`compileSdkVersion = 36`, `targetSdkVersion = 36`).
- [x] **Minimum SDK 24 (Android 7.0):** Broad Android device compatibility (`minSdkVersion = 24`).
- [x] **Edge-to-Edge API 36:** No deprecated opt-out used; handled via Capacitor 8 `SystemBars` (`insetsHandling: 'css'`, `initialViewportFitValueHint: 'cover'`) + `viewport-fit=cover` + CSS safe-area insets.
- [x] **Strictly Offline Manifest:** `android.permission.INTERNET` intentionally omitted; `usesCleartextTraffic="false"`; only `VIBRATE` merged by `@capacitor/haptics`.
- [x] **Production Web Bundle Hardened:** `scripts/build-prod.mjs` forces `NODE_ENV=production` and rejects `__FSR_DEBUG__`, `jsxDEV`, or dev-server URLs.
- [x] **WebView Debugging Disabled:** `webContentsDebuggingEnabled: false` in `capacitor.config.ts`.
- [ ] **Final Unique `applicationId`:** Currently provisional `com.unique.fruitslicerush` — replace with your permanent Play Store package ID before first upload.
- [ ] **Play App Signing & Upload Key:** Create upload keystore locally (never committed to Git) and enroll in Google Play App Signing.
- [ ] **Signed Release AAB Tested:** Build and test `app-release.aab` via Google Play Internal Testing track before promoting.

---

## 2. Store Listing Draft Copy

### App Title (max 30 chars)
`Fruit Slice Rush` *(16 chars)*

### Short Description (max 80 chars)
`Slice juicy flying fruit, chain combos, dodge bombs, and chase high scores!` *(75 chars)*

### Full Description (Draft)
Slice fast, score big, and master the dark walnut board in **Fruit Slice Rush** — a crisp, offline 2D fruit-slicing arcade game built for smooth touch play.

**Three Game Modes**
- **Classic:** Three lives, relentless waves, bombs, and rotten fruit hazards.
- **Arcade:** Power-up frenzy with Freeze, Frenzy, Double Score, Shield, and Extra Time.
- **Time Attack:** Beat the clock in a high-speed score sprint.

**Unlock & Customize Offline**
- Earn coins every run to unlock cosmetic blade trails and board themes.
- Complete daily missions and achievements purely offline — no pay-to-win mechanics.
- Track mode-specific best scores, accuracy, critical slices, and combo records.

**Designed for Mobile**
- Smooth portrait touch slicing with accurate continuous line-segment detection.
- Adjustable graphics quality presets (Auto, Low, Medium, High) plus Reduced Motion.
- Optional procedural sound effects and tactile haptic feedback.
- 100% offline: no account, no ads, no internet connection required.

### Suggested Category & Tags
- **Category:** Games → Arcade
- **Tags:** Arcade, Casual, Offline, Single player

---

## 3. Store Graphic Assets Checklist

- [x] **App Icon (512 × 512 opaque PNG):** Generated at `resources/android/play-store-icon-512.png` (260 KB, under 1024 KB limit).
- [ ] **Feature Graphic (1024 × 500 PNG/JPG):** Required before Play Store launch.
- [ ] **Phone Screenshots (minimum 2, recommended 4–8 portrait screenshots):** Capture directly from a real device/release build (Main Menu, Classic Gameplay, Arcade Power-Ups, Shop/Collection, Results).
- [ ] **7-inch & 10-inch Tablet Screenshots (optional):** Recommended if supporting tablets.

---

## 4. Data Safety Form (Grounded in Verified Offline Audit)

| Question | Answer | Evidence |
| --- | --- | --- |
| Does the app collect or share any user data? | **No** | Zero network code, zero analytics, zero ads, zero SDKs; `INTERNET` permission omitted. |
| Is data stored locally on the device? | **Yes (local only)** | Scores, settings, coins, cosmetics, achievements, and daily missions stored in WebView `localStorage`. |
| Can users export/delete their data? | **Yes** | Settings provides JSON backup Export/Import and Reset Statistics / Reset All Progression. |
| Requires login / account? | **No** | Fully playable offline immediately. |
| Third-party ads or in-app purchases? | **No** | No ad SDKs, no Play Billing, no real-money transactions. |

---

## 5. Privacy Policy & Content Rating

- [ ] **Host a Public Privacy Policy URL:** Even offline apps typically link a simple hosted page stating no personal data is collected or transmitted (local save stays on device; Android cloud backup obeys OS settings).
- [ ] **Complete IARC Content Rating Questionnaire:** Mild cartoon fruit slicing and arcade bomb explosions — expected **Everyone / PEGI 3** rating (verify questionnaire honestly).
- [ ] **Target Audience Declaration:** Select appropriate age groups in Play Console.

---

## 6. Testing Prerequisites Before Production

- [ ] Physical device test matrix (`docs/PHYSICAL_DEVICE_TEST_MATRIX.md`) completed across low/mid/high-end devices.
- [ ] Verify new Google Play personal developer account requirements (e.g., closed testing participant/duration policy if applicable to your account type).
- [ ] Roll out via **Internal Testing → Closed Testing → Production**.
