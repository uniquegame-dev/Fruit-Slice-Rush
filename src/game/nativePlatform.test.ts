import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  NativeLifecycleController,
  isNativeAndroid,
  resolveNativeBackAction,
  selectHapticChannel,
} from './nativePlatform.ts';
import { createInitialNavigationState, openSettings, openTutorial } from './navigation.ts';

test('NativeLifecycleController handles background/foreground without duplicate transitions', () => {
  let bgCalls = 0;
  let fgCalls = 0;
  const controller = new NativeLifecycleController({
    onBackground: () => {
      bgCalls += 1;
    },
    onForeground: () => {
      fgCalls += 1;
    },
  });

  // Duplicate active event at launch is ignored.
  assert.equal(controller.handleAppStateChange(true), 'noop');
  assert.equal(fgCalls, 0);

  // First background triggers pause callback once.
  assert.equal(controller.handleAppStateChange(false), 'background');
  assert.equal(controller.getBackgrounded(), true);
  assert.equal(bgCalls, 1);

  // Duplicate background (e.g. pause + appStateChange) does not double-pause.
  assert.equal(controller.handleAppStateChange(false), 'noop');
  assert.equal(bgCalls, 1);

  // Returning to foreground fires once.
  assert.equal(controller.handleAppStateChange(true), 'foreground');
  assert.equal(controller.getBackgrounded(), false);
  assert.equal(fgCalls, 1);

  // Duplicate foreground is ignored.
  assert.equal(controller.handleAppStateChange(true), 'noop');
  assert.equal(fgCalls, 1);
});

test('NativeLifecycleController prevents duplicate listener attachment until detached', () => {
  const controller = new NativeLifecycleController({
    onBackground: () => {},
    onForeground: () => {},
  });

  assert.equal(controller.markAttached(), true);
  assert.equal(controller.markAttached(), false);
  controller.markDetached();
  assert.equal(controller.markAttached(), true);
});

test('resolveNativeBackAction handles ConfirmDialog, active gameplay, pause, settings, and secondary screens', () => {
  // ConfirmDialog always takes precedence over underlying screen.
  const playingNav = { ...createInitialNavigationState('playing') };
  assert.deepEqual(
    resolveNativeBackAction(playingNav, { hasConfirmDialog: true }),
    { type: 'dismiss-confirm' }
  );
  const settingsNav = openSettings(createInitialNavigationState('menu'));
  assert.deepEqual(
    resolveNativeBackAction(settingsNav, { hasConfirmDialog: true }),
    { type: 'dismiss-confirm' }
  );

  // Main menu exits app cleanly; loading does nothing.
  assert.deepEqual(
    resolveNativeBackAction(createInitialNavigationState('menu'), { hasConfirmDialog: false }),
    { type: 'exit-app' }
  );
  assert.deepEqual(
    resolveNativeBackAction(createInitialNavigationState('loading'), { hasConfirmDialog: false }),
    { type: 'none' }
  );

  // Gameplay & countdown never discard runs silently.
  assert.deepEqual(
    resolveNativeBackAction(createInitialNavigationState('playing'), { hasConfirmDialog: false }),
    { type: 'pause' }
  );
  assert.deepEqual(
    resolveNativeBackAction(createInitialNavigationState('countdown'), { hasConfirmDialog: false }),
    { type: 'cancel-countdown-to-menu' }
  );
  assert.deepEqual(
    resolveNativeBackAction(createInitialNavigationState('paused'), { hasConfirmDialog: false }),
    { type: 'resume' }
  );

  // Settings opened from Pause returns to Pause; from Menu returns to Menu.
  const pausedSettings = openSettings(createInitialNavigationState('paused'));
  assert.deepEqual(
    resolveNativeBackAction(pausedSettings, { hasConfirmDialog: false }),
    { type: 'navigate', screen: 'paused' }
  );
  assert.deepEqual(
    resolveNativeBackAction(settingsNav, { hasConfirmDialog: false }),
    { type: 'navigate', screen: 'menu' }
  );

  // Tutorial completes cleanly.
  const tutorialNav = openTutorial(createInitialNavigationState('menu'), 'menu');
  assert.deepEqual(
    resolveNativeBackAction(tutorialNav, { hasConfirmDialog: false }),
    { type: 'complete-tutorial' }
  );

  // All secondary screens & results return to menu.
  for (const screen of [
    'modes',
    'statistics',
    'results',
    'shop',
    'collection',
    'missions',
    'achievements',
  ] as const) {
    assert.deepEqual(
      resolveNativeBackAction(createInitialNavigationState(screen), { hasConfirmDialog: false }),
      { type: 'navigate', screen: 'menu' }
    );
  }
});

test('selectHapticChannel enforces single-channel mutual exclusion (no double vibration)', () => {
  assert.equal(
    selectHapticChannel({ enabled: false, isNative: true, hasWebVibrate: true }),
    'none'
  );
  assert.equal(
    selectHapticChannel({ enabled: true, isNative: true, hasWebVibrate: true }),
    'native'
  );
  assert.equal(
    selectHapticChannel({ enabled: true, isNative: false, hasWebVibrate: true }),
    'web'
  );
  assert.equal(
    selectHapticChannel({ enabled: true, isNative: false, hasWebVibrate: false }),
    'none'
  );
});

test('isNativeAndroid returns false safely in non-Android Node runtime', () => {
  assert.equal(isNativeAndroid(), false);
});

test('Capacitor config, AndroidManifest, and release build hardening checks pass', () => {
  const root = process.cwd();
  const capConfig = fs.readFileSync(path.join(root, 'capacitor.config.ts'), 'utf8');
  assert.match(capConfig, /webDir:\s*'dist'/);
  assert.match(capConfig, /webContentsDebuggingEnabled:\s*false/);
  assert.match(capConfig, /allowMixedContent:\s*false/);
  assert.doesNotMatch(capConfig, /server\s*:\s*\{[^}]*url\s*:/s);

  const manifest = fs.readFileSync(
    path.join(root, 'android/app/src/main/AndroidManifest.xml'),
    'utf8'
  );
  assert.match(manifest, /android:screenOrientation="portrait"/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  // Active <uses-permission> tags must not request INTERNET, camera, location, contacts, or storage.
  assert.doesNotMatch(manifest, /<uses-permission\s+android:name="android\.permission\.INTERNET"/);
  assert.doesNotMatch(manifest, /<uses-permission\s+android:name="android\.permission\.(CAMERA|RECORD_AUDIO|ACCESS_FINE_LOCATION|ACCESS_COARSE_LOCATION|READ_CONTACTS|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|READ_MEDIA_IMAGES)"/);

  assert.equal(fs.existsSync(path.join(root, 'scripts/build-prod.mjs')), true);
  assert.equal(fs.existsSync(path.join(root, 'android/keystore.properties.example')), true);
  assert.equal(fs.existsSync(path.join(root, 'resources/android/play-store-icon-512.png')), true);
});
