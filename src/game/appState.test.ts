import test from 'node:test';
import assert from 'node:assert/strict';
import { CountdownController } from './countdown';
import {
  canLaunchMode,
  closeSettings,
  completeTutorial,
  createInitialNavigationState,
  GAME_MODES,
  openSettings,
  openTutorial,
  resolveBackAction,
} from './navigation';
import { EffectsPool } from './particles';
import {
  createDefaultSettings,
  formatPlayDuration,
  getVfxQualityProfile,
  loadSettings,
  loadStats,
  loadTutorialCompleted,
  resetAllStats,
  RunStatsGuard,
  saveSettings,
  saveTutorialCompleted,
  STORAGE_KEYS,
  type StorageLike,
} from './storage';

function createMemoryStorage(seed: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('navigation opens Settings from Pause and returns strictly to Pause', () => {
  const paused = { ...createInitialNavigationState('paused'), selectedMode: 'classic' as const };
  const inSettings = openSettings(paused);
  assert.equal(inSettings.screen, 'settings');
  assert.equal(inSettings.settingsReturnTo, 'paused');

  const back = closeSettings(inSettings);
  assert.equal(back.screen, 'paused');

  const menuState = createInitialNavigationState('menu');
  const menuSettings = openSettings(menuState);
  assert.equal(menuSettings.settingsReturnTo, 'menu');
  assert.equal(closeSettings(menuSettings).screen, 'menu');
});

test('all three Phase 05 modes are launchable', () => {
  assert.equal(GAME_MODES.length, 3);
  assert.equal(canLaunchMode('classic'), true);
  assert.equal(canLaunchMode('arcade'), true);
  assert.equal(canLaunchMode('time-attack'), true);
});

test('tutorial completion launches target mode only when entered from first-time mode flow', () => {
  const menuTut = openTutorial(createInitialNavigationState('menu'), 'menu');
  const resMenu = completeTutorial(menuTut);
  assert.equal(resMenu.startMode, null);
  assert.equal(resMenu.next.screen, 'menu');

  const firstRunTut = openTutorial(createInitialNavigationState('modes'), 'arcade');
  const resStart = completeTutorial(firstRunTut);
  assert.equal(resStart.startMode, 'arcade');
  assert.equal(resStart.next.screen, 'countdown');
  assert.equal(resStart.next.selectedMode, 'arcade');
});

test('resolveBackAction protects active play and routes Escape sensibly', () => {
  assert.deepEqual(resolveBackAction(createInitialNavigationState('playing')), { type: 'pause' });
  assert.deepEqual(resolveBackAction(createInitialNavigationState('paused')), { type: 'resume' });
  assert.deepEqual(resolveBackAction(createInitialNavigationState('countdown')), {
    type: 'cancel-countdown-to-menu',
  });
  assert.deepEqual(resolveBackAction(createInitialNavigationState('modes')), {
    type: 'navigate',
    screen: 'menu',
  });
  const settingsFromPause = openSettings(createInitialNavigationState('paused'));
  assert.deepEqual(resolveBackAction(settingsFromPause), {
    type: 'navigate',
    screen: 'paused',
  });
});

test('CountdownController steps cleanly through 3 -> 2 -> 1 -> SLICE! and cancels safely', () => {
  const cd = new CountdownController({
    steps: ['3', '2', '1', 'SLICE!'],
    stepDurationSec: 0.5,
    finalDurationSec: 0.3,
  });

  cd.start();
  assert.equal(cd.isActive(), true);
  assert.equal(cd.getLabel(), '3');

  assert.deepEqual(cd.advance(0.25), { changed: false, completed: false });
  assert.equal(cd.getLabel(), '3');

  assert.deepEqual(cd.advance(0.25), { changed: true, completed: false });
  assert.equal(cd.getLabel(), '2');

  cd.advance(0.5);
  assert.equal(cd.getLabel(), '1');

  cd.advance(0.5);
  assert.equal(cd.getLabel(), 'SLICE!');
  assert.equal(cd.isFinalStep(), true);

  assert.deepEqual(cd.advance(0.31), { changed: true, completed: true });
  assert.equal(cd.isActive(), false);
  assert.equal(cd.getLabel(), null);

  cd.start();
  cd.cancel();
  assert.equal(cd.isActive(), false);
  assert.equal(cd.getLabel(), null);
});

test('settings persistence syncs legacy fruit-slice-rush:muted key in both directions', () => {
  const storageMuted = createMemoryStorage({ [STORAGE_KEYS.muted]: '1' });
  const loadedFromLegacy = loadSettings(storageMuted);
  assert.equal(loadedFromLegacy.soundEnabled, false);

  saveSettings(
    {
      ...createDefaultSettings(),
      soundEnabled: true,
      vibrationEnabled: false,
      reducedMotion: true,
      vfxQuality: 'low',
    },
    storageMuted
  );

  assert.equal(storageMuted.getItem(STORAGE_KEYS.muted), '0');
  const reloaded = loadSettings(storageMuted);
  assert.equal(reloaded.soundEnabled, true);
  assert.equal(reloaded.vibrationEnabled, false);
  assert.equal(reloaded.reducedMotion, true);
  assert.equal(reloaded.vfxQuality, 'low');
});

test('tutorial completion persists safely across reloads', () => {
  const storage = createMemoryStorage();
  assert.equal(loadTutorialCompleted(storage), false);
  saveTutorialCompleted(true, storage);
  assert.equal(loadTutorialCompleted(storage), true);
});

test('storage recovers safely from corrupted JSON and preserves legacy best score', () => {
  const corrupt = createMemoryStorage({
    [STORAGE_KEYS.bestScore]: '142',
    [STORAGE_KEYS.settings]: '{not-json',
    [STORAGE_KEYS.stats]: '{"totalRuns": -5, "bestScore": "bad", "totalPlayTimeSec": null}',
    [STORAGE_KEYS.tutorial]: 'oops',
  });

  const s = loadSettings(corrupt);
  assert.equal(s.vfxQuality, 'high');
  assert.equal(s.soundEnabled, true);

  const st = loadStats(corrupt);
  assert.equal(st.totalRuns, 0);
  assert.equal(st.bestScore, 142);
  assert.equal(st.totalPlayTimeSec, 0);

  assert.equal(loadTutorialCompleted(corrupt), false);
});

test('RunStatsGuard commits each completed session exactly once and reset clears everything', () => {
  const storage = createMemoryStorage({ [STORAGE_KEYS.bestScore]: '50' });
  const guard = new RunStatsGuard();

  const run1 = {
    sessionId: 1,
    modeId: 'classic' as const,
    score: 88,
    slicedCount: 15,
    criticalSlices: 2,
    bestCombo: 4,
    activeTimeSec: 27.4,
  };

  const first = guard.commit(run1, storage);
  assert.equal(first.committed, true);
  assert.equal(first.stats.totalRuns, 1);
  assert.equal(first.stats.totalFruitsSliced, 15);
  assert.equal(first.stats.totalCriticalSlices, 2);
  assert.equal(first.stats.highestCombo, 4);
  assert.equal(first.stats.bestScore, 88);
  assert.equal(storage.getItem(STORAGE_KEYS.bestScore), '88');

  // Re-committing same session ID (e.g., Results re-render) must NOT double-count.
  const duplicate = guard.commit(run1, storage);
  assert.equal(duplicate.committed, false);
  assert.equal(duplicate.stats.totalRuns, 1);
  assert.equal(duplicate.stats.totalFruitsSliced, 15);

  const reset = resetAllStats(storage);
  assert.equal(reset.totalRuns, 0);
  assert.equal(reset.bestScore, 0);
  assert.equal(storage.getItem(STORAGE_KEYS.bestScore), '0');
});

test('VFX quality profiles scale particle counts, splatters, and optional effects accurately', () => {
  const low = getVfxQualityProfile('low');
  const med = getVfxQualityProfile('medium');
  const high = getVfxQualityProfile('high');

  assert.ok(low.particleMultiplier < med.particleMultiplier);
  assert.ok(med.particleMultiplier < high.particleMultiplier);
  assert.ok(low.maxActiveSplats < med.maxActiveSplats);
  assert.ok(med.maxActiveSplats < high.maxActiveSplats);
  assert.equal(low.enableShockwaves, false);
  assert.equal(high.enableEdgeGlow, true);

  const pool = new EffectsPool();
  pool.applyVfxProfile(low);
  for (let i = 0; i < 12; i++) {
    pool.spawnSliceBurst(200, 300, 'watermelon', 0, 40, 1, true);
  }
  const activeSplats = pool.splats.filter((s) => s.active).length;
  assert.ok(activeSplats <= low.maxActiveSplats);
  assert.equal(pool.shockwaves.length, 0);
  assert.equal(pool.slashes.length, 0);
});

test('formatPlayDuration renders clean compact time strings', () => {
  assert.equal(formatPlayDuration(0), '0s');
  assert.equal(formatPlayDuration(42.9), '42s');
  assert.equal(formatPlayDuration(65), '1m 05s');
  assert.equal(formatPlayDuration(3720), '1h 2m');
});
