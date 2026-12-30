import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSwipeHits } from './collision';
import { clampDt, computeBounds } from './geometry';
import { EffectsPool } from './particles';
import { stepFruit } from './physics';
import { PowerUpManager } from './powerups';
import { calculateCoinRewards } from './economy';
import { calculateXpRewards } from './progression';
import { computeSessionSettlement } from './rewardCalculator';
import {
  createDefaultProgression,
  importSaveBundle,
  loadProgression,
  normalizeProgression,
  serializeSaveBundle,
  settleRunAndSave,
  validateImportedSaveJson,
} from './saveManager';
import {
  createDefaultSettings,
  createDefaultStats,
  getVfxQualityProfile,
  loadSettings,
  STORAGE_KEYS,
  type StorageLike,
} from './storage';
import {
  BOMB_BASE_RADIUS,
  CRITICAL_SLICE_CONFIG,
  FRUIT_CATALOG,
  POWERUP_BASE_RADIUS,
  type FruitEntity,
} from './types';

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

function makeEntity(
  id: number,
  x: number,
  y: number,
  entityType: FruitEntity['entityType'] = 'fruit',
  overrides: Partial<FruitEntity> = {}
): FruitEntity {
  const baseRadius =
    entityType === 'bomb'
      ? BOMB_BASE_RADIUS
      : entityType === 'powerup'
        ? POWERUP_BASE_RADIUS
        : FRUIT_CATALOG.orange.baseRadius;
  return {
    id,
    entityType,
    kind: 'orange',
    powerUpKind: entityType === 'powerup' ? 'freeze' : undefined,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: baseRadius,
    rotation: 0,
    angularVelocity: 0,
    sliced: false,
    exploded: false,
    criticalAwarded: false,
    enteredPlayfield: true,
    spawnTime: 0,
    fusePhase: 0,
    ...overrides,
  };
}

test('VFX profiles enforce strict particle, splat, DPR, and trail caps including auto fallback', () => {
  const autoStorage = createMemoryStorage({
    [STORAGE_KEYS.settings]: JSON.stringify({ ...createDefaultSettings(), vfxQuality: 'auto' }),
  });
  assert.equal(loadSettings(autoStorage).vfxQuality, 'auto');

  const invalidStorage = createMemoryStorage({
    [STORAGE_KEYS.settings]: JSON.stringify({ ...createDefaultSettings(), vfxQuality: 'ultra' }),
  });
  assert.equal(loadSettings(invalidStorage).vfxQuality, 'high');

  const low = getVfxQualityProfile('low');
  const med = getVfxQualityProfile('medium');
  const high = getVfxQualityProfile('high');
  const autoMed = getVfxQualityProfile('auto', 'medium');
  const autoLow = getVfxQualityProfile('auto', 'low');

  assert.equal(autoMed.maxActiveParticles, med.maxActiveParticles);
  assert.equal(autoLow.maxActiveParticles, low.maxActiveParticles);

  assert.deepEqual(
    [low.dprCap, med.dprCap, high.dprCap],
    [1.5, 2.0, 2.5]
  );
  assert.deepEqual(
    [low.maxActiveParticles, med.maxActiveParticles, high.maxActiveParticles],
    [100, 200, 280]
  );
  assert.deepEqual(
    [low.maxActiveSplats, med.maxActiveSplats, high.maxActiveSplats],
    [8, 12, 16]
  );
  assert.deepEqual(
    [low.maxTrailPoints, med.maxTrailPoints, high.maxTrailPoints],
    [16, 24, 26]
  );
  assert.equal(low.enableBladeGlow, false);
  assert.equal(low.enableDropShadows, false);
  assert.equal(med.enableBladeGlow, true);
  assert.equal(high.enableEdgeGlow, true);

  // Mid-run downgrade immediately caps active particles & splatters.
  const pool = new EffectsPool();
  pool.applyVfxProfile(high);
  for (let i = 0; i < 20; i++) {
    pool.spawnSliceBurst(190, 320, 'watermelon', 0.2, 42, 1, true);
  }
  assert.ok(pool.getActiveCounts().particles <= high.maxActiveParticles);
  assert.ok(pool.getActiveCounts().splats <= high.maxActiveSplats);

  pool.applyVfxProfile(low);
  assert.ok(pool.getActiveCounts().particles <= low.maxActiveParticles);
  assert.ok(pool.getActiveCounts().splats <= low.maxActiveSplats);
  assert.equal(pool.getActiveCounts().shockwaves, 0);
  assert.equal(pool.getActiveCounts().slashes, 0);
});

test('physics trajectories stay consistent across 30/60/120 Hz and clamp dt spikes', () => {
  assert.equal(clampDt(5.0, 0.05), 0.05);
  assert.equal(clampDt(-1.0, 0.05), 0);
  assert.equal(clampDt(Number.NaN, 0.05), 0);

  const bounds = computeBounds(390, 844, 2);
  const runSim = (hz: number) => {
    const dt = 1 / hz;
    const fruit = makeEntity(1, 195, 760, 'fruit', { vx: 42, vy: -880 });
    const steps = hz; // exact 1.0 second
    for (let i = 0; i < steps; i++) {
      stepFruit(fruit, dt, bounds, 1);
    }
    return { x: fruit.x, y: fruit.y, vy: fruit.vy };
  };

  const sim30 = runSim(30);
  const sim60 = runSim(60);
  const sim120 = runSim(120);

  assert.ok(Math.abs(sim30.x - sim60.x) < 0.01);
  assert.ok(Math.abs(sim60.x - sim120.x) < 0.01);
  // Semi-implicit Euler differs only by ~g*dt/2 over 1s.
  assert.ok(Math.abs(sim30.y - sim60.y) < 18);
  assert.ok(Math.abs(sim60.y - sim120.y) < 10);
});

test('collision stress handles 30 entities, strict swipe ordering, critical edge, and no double-hits', () => {
  const entities: FruitEntity[] = [];
  for (let i = 0; i < 24; i++) {
    entities.push(makeEntity(i + 1, 30 + i * 14, 400, 'fruit'));
  }
  entities.push(makeEntity(100, 180, 400, 'bomb'));
  entities.push(makeEntity(101, 240, 400, 'rotten'));
  entities.push(makeEntity(102, 300, 400, 'powerup'));

  const hits = detectSwipeHits(entities, 0, 400, 390, 400, 7);
  assert.equal(hits.length, entities.length);
  for (let i = 1; i < hits.length; i++) {
    assert.ok(hits[i].t >= hits[i - 1].t, 'Hits must be sorted along swipe segment');
  }

  // Mark all hits consumed and verify zero re-triggers.
  for (const h of hits) {
    h.fruit.sliced = true;
  }
  const secondPass = detectSwipeHits(entities, 0, 400, 390, 400, 7);
  assert.equal(secondPass.length, 0);

  // Critical threshold boundary: exact center hits crit, edge hit does not.
  const critTarget = makeEntity(200, 200, 300, 'fruit');
  const centerHit = detectSwipeHits([critTarget], 100, 300, 300, 300, 7);
  assert.equal(centerHit[0].isCritical, true);
  assert.ok(centerHit[0].normalizedCenterDist <= CRITICAL_SLICE_CONFIG.centerThresholdRatio);

  const edgeTarget = makeEntity(201, 200, 300, 'fruit');
  const edgeY = 300 + edgeTarget.radius * 0.72;
  const edgeHit = detectSwipeHits([edgeTarget], 100, edgeY, 300, edgeY, 7);
  assert.equal(edgeHit[0].isCritical, false);
});

test('power-ups preserve timer fairness: Freeze slows world without pausing timers; Shield blocks once', () => {
  const pm = new PowerUpManager();
  pm.activate('freeze', 1);
  assert.ok(pm.getTimeScale() < 0.65);

  pm.activate('frenzy', 2);
  assert.equal(pm.shouldSuppressHazardSpawning(), true);
  assert.ok(pm.getExtraVolleyCount() > 0);

  pm.activate('shield', 3);
  assert.equal(pm.isShieldActive(), true);
  assert.equal(pm.consumeShield(), true);
  assert.equal(pm.isShieldActive(), false);
  assert.equal(pm.consumeShield(), false);

  // Advance past Freeze duration cleanly.
  pm.advance(7.0, true);
  assert.equal(pm.isFreezeActive(), false);
  assert.equal(pm.getTimeScale(), 1);
});

test('save manager supports auto VFX roundtrip, rejects bad IDs, clamps negatives, and blocks duplicate settlements', () => {
  const storage = createMemoryStorage();
  const settings = { ...createDefaultSettings(), vfxQuality: 'auto' as const };
  storage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  assert.equal(loadSettings(storage).vfxQuality, 'auto');

  const json = serializeSaveBundle(storage);
  const check = validateImportedSaveJson(json);
  assert.equal(check.ok, true);
  assert.equal(check.bundle?.settings.vfxQuality, 'auto');

  const imported = importSaveBundle(json, createMemoryStorage());
  assert.equal(imported.ok, true);
  assert.equal(imported.data?.settings.vfxQuality, 'auto');

  // Corrupt/tampered progression normalization.
  const sanitized = normalizeProgression({
    coins: -9999,
    level: -4,
    xp: -200,
    ownedItemIds: ['blade-classic', 'fake-hacked-item'],
    equippedBladeId: 'fake-hacked-item',
    equippedBackgroundId: 'not-real',
    settledSessionKeys: 'not-an-array',
  });
  assert.equal(sanitized.coins, 0);
  assert.equal(sanitized.level, 1);
  assert.equal(sanitized.xp, 0);
  assert.equal(sanitized.equippedBladeId, 'blade-classic');
  assert.equal(sanitized.equippedBackgroundId, 'bg-dark-walnut');
  assert.ok(!sanitized.ownedItemIds.includes('fake-hacked-item' as never));

  // Duplicate session settlement is strictly blocked.
  const s = createDefaultStats(0);
  const p = createDefaultProgression();
  const summary = {
    sessionId: 7,
    modeId: 'arcade' as const,
    score: 210,
    slicedCount: 40,
    criticalSlices: 5,
    bestCombo: 5,
    combosOf5Plus: 2,
    activeTimeSec: 60,
    powerUpsCollected: 3,
    bombPenalties: 0,
    fruitsMissed: 2,
    accuracyPercent: 95,
  };
  const first = computeSessionSettlement({
    stats: s,
    progression: p,
    summary,
    sessionKey: 'epoch:7',
    isCompletedRun: true,
    previousBestScore: 0,
  });
  assert.equal(first.settled, true);
  assert.ok(first.totalCoinsGranted > 0);

  const dup = computeSessionSettlement({
    stats: first.stats,
    progression: first.progression,
    summary,
    sessionKey: 'epoch:7',
    isCompletedRun: true,
    previousBestScore: 0,
  });
  assert.equal(dup.settled, false);
  assert.equal(dup.totalCoinsGranted, 0);
  assert.equal(dup.progression.coins, first.progression.coins);

  // Storage failure must surface ok: false instead of silently succeeding.
  const failingStorage: StorageLike = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  const failRes = settleRunAndSave({
    summary,
    sessionKey: 'epoch:8',
    isCompletedRun: true,
    previousBestScore: 0,
    storage: failingStorage,
  });
  assert.equal(failRes.ok, false);
});

test('economy pacing remains balanced with no early-restart or score-multiplier exploits', () => {
  // Early restart exploit check (3 seconds, 2 fruits sliced).
  const earlyQuit = calculateCoinRewards({
    slicedCount: 2,
    criticalSlices: 0,
    combosOf5Plus: 0,
    activeTimeSec: 3,
    score: 2,
    previousBestScore: 0,
    isCompletedRun: true,
  });
  assert.equal(earlyQuit.qualifyingRun, false);
  assert.equal(earlyQuit.fromCompletion, 0);

  // 2x score multiplier inflates score, NOT coin payouts.
  const normalScore = calculateCoinRewards({
    slicedCount: 50,
    criticalSlices: 6,
    combosOf5Plus: 3,
    activeTimeSec: 60,
    score: 120,
    previousBestScore: 200,
    isCompletedRun: true,
  });
  const doubledScore = calculateCoinRewards({
    slicedCount: 50,
    criticalSlices: 6,
    combosOf5Plus: 3,
    activeTimeSec: 60,
    score: 240,
    previousBestScore: 200,
    isCompletedRun: true,
  });
  // Only personal-best bonus may differ if established best is crossed; base gameplay coins match.
  assert.equal(normalScore.fromFruits, doubledScore.fromFruits);
  assert.equal(normalScore.fromCriticals, doubledScore.fromCriticals);
  assert.equal(normalScore.fromCombos, doubledScore.fromCombos);
  assert.equal(normalScore.fromCompletion, doubledScore.fromCompletion);

  // Realistic average run pacing (~1 minute, 45 fruits, 4 crits, 2 combos of 5+).
  const avgCoins = calculateCoinRewards({
    slicedCount: 45,
    criticalSlices: 4,
    combosOf5Plus: 2,
    activeTimeSec: 60,
    score: 95,
    previousBestScore: 120,
    isCompletedRun: true,
  });
  const avgXp = calculateXpRewards({
    slicedCount: 45,
    criticalSlices: 4,
    combosOf5Plus: 2,
    qualifyingRun: true,
  });
  assert.ok(avgCoins.total >= 20 && avgCoins.total <= 90, `Unexpected avgCoins: ${avgCoins.total}`);
  assert.ok(avgXp.total >= 30 && avgXp.total <= 180, `Unexpected avgXp: ${avgXp.total}`);

  // Confirm progression load succeeds cleanly after empty storage.
  assert.equal(loadProgression(createMemoryStorage()).coins, 0);
});
