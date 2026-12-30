# Fruit Slice Rush — Physical Android Device Test Matrix

> **Status: PENDING — No physical Android device or emulator is connected in the build container.**  
> Record real observations (`Pass`, `Fail`, `Notes`, measured FPS/heap/battery) on physical devices before publishing to Google Play.

---

## 1. Device Tier Coverage

| Tier | Example Device Profile | Android / API | Nav Mode | Cutout Type | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Low-End | 3–4 GB RAM, older Snapdragon/Helio | Android 10–12 (API 29–31) | 3-button nav | Waterdrop notch | **Pending** | Focus on Arcade Frenzy + Low/Auto quality |
| Mid-Range | 6–8 GB RAM, Snapdragon 7xx / Tensor G2 | Android 13–14 (API 33–34) | Gesture nav | Center punch-hole | **Pending** | Target steady 60 fps in Medium/High |
| High-End | 8–12 GB RAM, 90/120 Hz OLED | Android 15–16 (API 35–36) | Gesture nav | Punch-hole / edge-to-edge | **Pending** | Verify API 36 insets & smooth pacing |

---

## 2. Core Verification Checklist (All Marked Pending)

| # | Area | Test Procedure | Expected Result | Status |
| --- | --- | --- | --- | --- |
| 1 | Cold Launch & Splash | Force-stop app, launch from home icon | Espresso splash transitions cleanly to Main Menu with no white flash or prolonged double-loading | **Pending** |
| 2 | Adaptive Icon & Name | Check home screen, app drawer, Settings → Apps | Name reads `Fruit Slice Rush`; glossy fruit icon centered cleanly in circle/squircle/rounded-square | **Pending** |
| 3 | Offline / Airplane Mode | Enable Airplane Mode, cold-launch, play all 3 modes | Full gameplay, audio, cosmetics, shop, missions, and save/load work identically offline | **Pending** |
| 4 | Display Cutouts & Edge-to-Edge | Inspect HUD, Pause, Shop, Settings, Results | No button or score obscured by status bar, punch-hole, gesture pill, or 3-button bar; no double padding | **Pending** |
| 5 | Portrait Orientation Lock | Rotate device 90° left/right/180° during menu & play | Remains locked in portrait without broken layout or lost run state | **Pending** |
| 6 | Touch Slicing & Multi-Touch | Fast diagonal swipes & 2-finger simultaneous swipes | Responsive blade trail, accurate line-segment hit detection, no stuck pointers or unintended scroll | **Pending** |
| 7 | Haptics & Audio Exclusivity | Slice fruit, hit bomb, toggle Vibration/Sound OFF | Crisp single haptic pulse (no double-vibration); OFF completely silences haptics/audio | **Pending** |
| 8 | Pause / Background / Resume | Home button, app switcher, lock screen, incoming call | Audio & haptics suspend immediately, spawning stops, returns **paused** with zero dt jump | **Pending** |
| 9 | Hardware & Gesture Back | Back on ConfirmDialog, Play, Pause, Settings-from-Pause, Shop, Results, Menu | Dismisses dialog → pauses active run → returns to Pause from in-game Settings → returns to Menu → exits from Menu | **Pending** |
| 10 | Process Termination & Save Persistence | Earn coins/best score, swipe app out of Recents, relaunch | `localStorage` data intact; interrupted active run grants zero partial/duplicate rewards | **Pending** |
| 11 | JSON Save Export / Import | Export backup in Settings, reset, re-import | Clean validation, full restoration of stats, coins, cosmetics, and settings | **Pending** |
| 12 | Update Persistence | Install `versionCode 1`, play, install `versionCode 2` signed with same key | All coins, stats, achievements, and cosmetics survive update untouched | **Pending** |
| 13 | 15-Minute Sustained Gameplay | Play Classic + Arcade (Frenzy/Freeze/Double Score) + Time Attack continuously | No progressive slowdown, thermal throttling crash, audio crackle, or unbounded heap growth | **Pending** |
| 14 | Low / Medium / High / Auto Quality | Switch graphics presets in Settings on low-end device | Auto/Low reduces particle load cleanly; all modes remain crisp and readable | **Pending** |
| 15 | Accessibility & Reduced Motion | Enable Reduced Motion + OS Remove Animations | Animations calm down cleanly; touch targets ≥ 44dp remain easy to tap | **Pending** |
| 16 | Audio Interruption | Play with Bluetooth earbuds; disconnect mid-run; switch music app | Graceful audio recovery without crashing or unmuting when Sound is OFF | **Pending** |
| 17 | Release APK Verification | Install signed release APK with `webContentsDebuggingEnabled: false` | Identical behavior to debug APK; zero debug overlays or network traffic | **Pending** |

---

## 3. Recording Notes Template (Fill During Device QA)

- **Device / Model:** ______________________
- **Android Version / API:** ______________________
- **WebView Version (`com.google.android.webview`):** ______________________
- **Build Tested (`versionCode` / APK or AAB):** ______________________
- **Avg FPS (Arcade Frenzy + Freeze):** ______ fps
- **Peak JS Heap / Native PSS (15 min):** ______ MB
- **Defects / Regressions Found:** ______________________
