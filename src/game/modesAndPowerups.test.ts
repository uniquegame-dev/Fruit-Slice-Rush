import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAccuracyPercent, GAME_MODE_CONFIGS, GameModeManager } from './modes';
import { DEFAULT_POWERUP_SPAWN_CONFIG, PowerUpManager } from './powerups';
import {
  applyArcadeBombPenalty,
  applyFruitSliceScore,
  applyRottenFruitPenalty,
  createInitialScoreState,
  finalizeCombo,
  tickComboTimer,
} from './scoring';
import { spawnVolley } from './spawner';
import { DifficultyManager } from './difficulty';
import {
  formatCountdownClock,
  getModeBestScore,
  loadStats,
  readBestScore,
  resetAllStats,
  RunStatsGuard,
  STORAGE_KEYS,
  writeBestScore,
  type StorageLike,
} from './storage';
import { computeBounds } from './geometry';
import { detectSwipeHits } from './collision';
import type { FruitEntity } from './types';

function createMemoryStorage(seed: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

test('GameModeManager preserves Classic rules and defines Arcade & Time Attack cleanly', () => {
  const mgr = new GameModeManager('classic');
  const classic = mgr.getConfig();
  assert.equal(classic.durationSeconds, null);
  assert.equal(classic.startingLives, 3);
  assert.equal(classic.missCostsLife, true);
  assert.equal(classic.bombBehavior, 'gameover');
  assert.equal(classic.rottenEnabled, true);
  assert.equal(classic.powerUpsEnabled, false);
  assert.equal(classic.scoring.criticalBonusPoints, 25);

  const arcade = mgr.setMode('arcade');
  assert.equal(mgr.isTimed(), true);
  assert.equal(arcade.durationSeconds, 60);
  assert.equal(arcade.maxDurationSeconds, 80);
  assert.equal(arcade.startingLives, null);
  assert.equal(arcade.missCostsLife, false);
  assert.equal(arcade.bombBehavior, 'penalty');
  assert.equal(arcade.scoring.bombPenaltyPoints, 50);
  assert.equal(arcade.powerUpsEnabled, true);

  const ta = mgr.setMode('time-attack');
  assert.equal(ta.durationSeconds, 90);
  assert.equal(ta.startingLives, null);
  assert.equal(ta.bombBehavior, 'disabled');
  assert.equal(ta.rottenEnabled, false);
  assert.equal(ta.powerUpsEnabled, false);
});

test('Time Attack spawner excludes bombs and rotten fruits across high-difficulty runs', () => {
  const cfg = GAME_MODE_CONFIGS['time-attack'];
  const diff = new DifficultyManager(cfg.difficulty);
  diff.advance(90, true);
  const params = diff.getParams();
  assert.equal(params.bombProbability, 0);
  assert.equal(params.rottenProbability, 0);

  const bounds = computeBounds(390, 844, 1);
  const rng = makeSeededRng(42);
  let nextId = 1;
  for (let i = 0; i < 40; i++) {
    const volley = spawnVolley(
      diff.pickPattern(params, rng),
      diff.pickVolleyCount(params, rng),
      params,
      bounds,
      [],
      () => nextId++,
      rng
    );
    for (const e of volley) {
      assert.equal(e.entityType, 'fruit');
    }
  }
});

test('computeAccuracyPercent uses resolved fruits only and handles zero safely', () => {
  assert.equal(computeAccuracyPercent(0, 0), 0);
  assert.equal(computeAccuracyPercent(10, 0), 100);
  assert.equal(computeAccuracyPercent(0, 5), 0);
  assert.equal(computeAccuracyPercent(8, 2), 80);
  assert.equal(computeAccuracyPercent(2, 1), 66.7);
});

test('Arcade bomb penalty deducts 50 clamped >= 0, cancels combo, and Shield blocks deduction', () => {
  let s = createInitialScoreState(100, 0);
  s = applyFruitSliceScore(s, 1, true, 100, 100).next; // 26
  s = applyFruitSliceScore(s, 1, false, 120, 100).next; // 27, comboCount=2
  assert.equal(s.comboCount, 2);

  // Shielded bomb hit: 0 pts deducted, bombPenalties unchanged, combo cancelled.
  const shielded = applyArcadeBombPenalty(s, 50, true);
  assert.equal(shielded.shieldBlocked, true);
  assert.equal(shielded.pointsDeducted, 0);
  assert.equal(shielded.next.score, 27);
  assert.equal(shielded.next.comboCount, 0);
  assert.equal(shielded.next.bombPenalties, 0);

  // Unshielded bomb hit at 27 pts: clamped to 0, bombPenalties=1.
  const unshielded = applyArcadeBombPenalty(shielded.next, 50, false);
  assert.equal(unshielded.shieldBlocked, false);
  assert.equal(unshielded.pointsDeducted, 27);
  assert.equal(unshielded.next.score, 0);
  assert.equal(unshielded.next.bombPenalties, 1);

  // High score hit: exact -50 deduction.
  let rich = { ...createInitialScoreState(0, 0), score: 120 };
  const richHit = applyArcadeBombPenalty(rich, 50, false);
  assert.equal(richHit.pointsDeducted, 50);
  assert.equal(richHit.next.score, 70);
});

test('Double Score multiplies positive rewards only and checks multiplier at combo finalization', () => {
  let s = createInitialScoreState(0, 0);
  // Base 1 * 2 = 2, Critical 25 * 2 = 50 -> +52
  const r1 = applyFruitSliceScore(s, 1, true, 100, 100, 2);
  assert.equal(r1.baseAwarded, 2);
  assert.equal(r1.criticalBonus, 50);
  assert.equal(r1.pointsAwarded, 52);

  // Second slice keeps combo alive (2x combo bonus normally = +10)
  const r2 = applyFruitSliceScore(r1.next, 1, false, 120, 100, 2);
  assert.equal(r2.pointsAwarded, 2);
  assert.equal(r2.next.score, 54);

  // Finalize WITH Double Score active -> +20 combo bonus
  const finActive = finalizeCombo(r2.next, 2);
  assert.equal(finActive.bonusAwarded, 20);
  assert.equal(finActive.next.score, 74);

  // Build another 2x combo, simulate Double Score expiring before finalization -> +10 (NOT +20)
  let e = applyFruitSliceScore(finActive.next, 1, false, 100, 100, 2).next;
  e = applyFruitSliceScore(e, 1, false, 120, 100, 2).next;
  const finExpired = tickComboTimer(e, 1.0, 1);
  assert.equal(finExpired.bonusAwarded, 10);

  // Penalties are NEVER multiplied even if Double Score is active.
  const rotten = applyRottenFruitPenalty(finExpired.next, 20);
  assert.equal(rotten.pointsDeducted, 20);
  const bomb = applyArcadeBombPenalty(rotten.next, 50, false);
  assert.equal(bomb.pointsDeducted, 50);
});

test('PowerUpManager handles Freeze/Frenzy mutual exclusion, pause safety, and stacking', () => {
  const pm = new PowerUpManager(DEFAULT_POWERUP_SPAWN_CONFIG);
  pm.reset(makeSeededRng(1));

  // Activate Freeze + Double Score + Shield together (compatible).
  assert.equal(pm.activate('freeze', 101).activated, true);
  assert.equal(pm.activate('double-score', 102).activated, true);
  assert.equal(pm.activate('shield', 103).activated, true);

  assert.equal(pm.getTimeScale(), 0.4);
  assert.equal(pm.getScoreMultiplier(), 2);
  assert.equal(pm.isShieldActive(), true);
  assert.equal(pm.getActiveSnapshots().length, 3);

  // Duplicate entity ID must be rejected.
  assert.equal(pm.activate('freeze', 101).activated, false);
  assert.equal(pm.getCollectedCount(), 3);

  // While paused (isActivePlaying=false), timers must NOT tick.
  pm.advance(3.0, false);
  assert.equal(pm.getRemainingDurations().freeze, 5);
  assert.equal(pm.getRemainingDurations().doubleScore, 8);

  // Activating Frenzy replaces Freeze cleanly while keeping Double Score & Shield.
  const frenzyRes = pm.activate('frenzy', 104);
  assert.equal(frenzyRes.replacedOpposite, 'freeze');
  assert.equal(pm.isFreezeActive(), false);
  assert.equal(pm.isFrenzyActive(), true);
  assert.equal(pm.getTimeScale(), 1);
  assert.equal(pm.shouldSuppressHazardSpawning(), true);
  assert.equal(pm.getExtraVolleyCount(), 2);
  assert.equal(pm.getScoreMultiplier(), 2);
  assert.equal(pm.isShieldActive(), true);

  // Refreshing Double Score resets duration rather than stacking to 4x.
  pm.advance(4.0, true);
  const refresh = pm.activate('double-score', 105);
  assert.equal(refresh.refreshed, true);
  assert.equal(pm.getScoreMultiplier(), 2);
  assert.equal(pm.getRemainingDurations().doubleScore, 8);

  // Shield holds single charge (recollecting does not allow two bomb blocks).
  pm.activate('shield', 106);
  assert.equal(pm.consumeShield(), true);
  assert.equal(pm.consumeShield(), false);

  // Reset wipes all active power-up state cleanly.
  pm.reset(makeSeededRng(2));
  assert.equal(pm.isFrenzyActive(), false);
  assert.equal(pm.isDoubleScoreActive(), false);
  assert.equal(pm.isShieldActive(), false);
  assert.equal(pm.getCollectedCount(), 0);
});

test('Extra Time grants +10s max 2 activations capped at 80s and leaves spawn pool afterward', () => {
  const pm = new PowerUpManager(DEFAULT_POWERUP_SPAWN_CONFIG);
  pm.reset(makeSeededRng(7));

  const first = pm.activate('extra-time', 1, 50, 80);
  assert.equal(first.activated, true);
  assert.equal(first.extraTimeGranted, 10);

  const second = pm.activate('extra-time', 2, 74, 80);
  assert.equal(second.activated, true);
  assert.equal(second.extraTimeGranted, 6); // Clamped cleanly to 80s max ceiling.

  const third = pm.activate('extra-time', 3, 20, 80);
  assert.equal(third.activated, false);
  assert.equal(third.extraTimeGranted, 0);

  // After 2 activations, Extra Time must never be picked again.
  const rng = makeSeededRng(99);
  for (let i = 0; i < 60; i++) {
    assert.notEqual(pm.pickKind(rng), 'extra-time');
  }
});

test('PowerUpManager enforces spawn delay window, single active power-up, and end-of-run cutoff', () => {
  const pm = new PowerUpManager(DEFAULT_POWERUP_SPAWN_CONFIG);
  pm.reset(makeSeededRng(3));

  assert.equal(pm.tickSpawnOpportunity(4.0, true, 40, [], 12, makeSeededRng(3)), false);
  assert.equal(pm.tickSpawnOpportunity(5.0, true, 40, [], 12, makeSeededRng(3)), true);

  // Blocking when one uncollected power-up is already active.
  const existingPowerUp: FruitEntity = {
    id: 99,
    entityType: 'powerup',
    kind: 'orange',
    powerUpKind: 'freeze',
    x: 150,
    y: 300,
    vx: 0,
    vy: 0,
    radius: 30,
    rotation: 0,
    angularVelocity: 0,
    sliced: false,
    exploded: false,
    criticalAwarded: false,
    enteredPlayfield: true,
    spawnTime: 0,
    fusePhase: 0,
  };
  assert.equal(
    pm.tickSpawnOpportunity(15.0, true, 40, [existingPowerUp], 12, makeSeededRng(4)),
    false
  );

  // Blocking when remaining time is too short to collect.
  assert.equal(pm.tickSpawnOpportunity(15.0, true, 2.0, [], 12, makeSeededRng(5)), false);
});

test('power-ups never trigger critical slice flags in collision detection', () => {
  const powerEntity: FruitEntity = {
    id: 50,
    entityType: 'powerup',
    kind: 'orange',
    powerUpKind: 'double-score',
    x: 200,
    y: 200,
    vx: 0,
    vy: 0,
    radius: 32,
    rotation: 0,
    angularVelocity: 0,
    sliced: false,
    exploded: false,
    criticalAwarded: false,
    enteredPlayfield: true,
    spawnTime: 0,
    fusePhase: 0,
  };
  const hits = detectSwipeHits([powerEntity], 120, 200, 280, 200);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].isCritical, false);
});

test('storage migrates v1 stats cleanly into Classic and persists separate per-mode scores', () => {
  const v1Seed = {
    [STORAGE_KEYS.bestScore]: '145',
    [STORAGE_KEYS.stats]: JSON.stringify({
      version: 1,
      totalRuns: 4,
      totalFruitsSliced: 62,
      totalCriticalSlices: 5,
      highestCombo: 4,
      bestScore: 145,
      totalPlayTimeSec: 120.5,
    }),
  };
  const storage = createMemoryStorage(v1Seed);

  const migrated = loadStats(storage);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.modes.classic.bestScore, 145);
  assert.equal(migrated.modes.classic.totalRuns, 4);
  assert.equal(migrated.modes.classic.totalFruitsSliced, 62);
  assert.equal(migrated.modes.arcade.bestScore, 0);
  assert.equal(migrated.modes['time-attack'].bestScore, 0);

  // Separate mode high scores stay completely independent.
  writeBestScore(280, storage, 'arcade');
  writeBestScore(190, storage, 'time-attack');
  assert.equal(readBestScore(storage, 'classic'), 145);
  assert.equal(readBestScore(storage, 'arcade'), 280);
  assert.equal(readBestScore(storage, 'time-attack'), 190);
  assert.equal(storage.getItem(STORAGE_KEYS.bestScore), '145');

  const guard = new RunStatsGuard();
  const arcadeRun = guard.commit(
    {
      sessionId: 10,
      modeId: 'arcade',
      score: 310,
      slicedCount: 44,
      criticalSlices: 6,
      bestCombo: 5,
      activeTimeSec: 70,
      powerUpsCollected: 5,
      bombPenalties: 1,
    },
    storage
  );
  assert.equal(arcadeRun.committed, true);
  assert.equal(getModeBestScore(arcadeRun.stats, 'arcade'), 310);
  assert.equal(arcadeRun.stats.modes.arcade.totalPowerUpsCollected, 5);
  assert.equal(arcadeRun.stats.modes.arcade.totalBombPenalties, 1);
  assert.equal(arcadeRun.stats.modes.classic.bestScore, 145);

  const taRun = guard.commit(
    {
      sessionId: 11,
      modeId: 'time-attack',
      score: 215,
      slicedCount: 45,
      criticalSlices: 4,
      bestCombo: 5,
      activeTimeSec: 90,
      fruitsMissed: 5,
      accuracyPercent: 90,
    },
    storage
  );
  assert.equal(taRun.stats.modes['time-attack'].bestAccuracyPercent, 90);
  assert.equal(taRun.stats.modes['time-attack'].totalFruitsMissed, 5);

  const cleared = resetAllStats(storage);
  assert.equal(cleared.modes.classic.bestScore, 0);
  assert.equal(cleared.modes.arcade.bestScore, 0);
  assert.equal(cleared.modes['time-attack'].bestScore, 0);
  assert.equal(storage.getItem(STORAGE_KEYS.bestScore), '0');
});

test('formatCountdownClock formats mm:ss cleanly without negatives', () => {
  assert.equal(formatCountdownClock(90), '1:30');
  assert.equal(formatCountdownClock(60), '1:00');
  assert.equal(formatCountdownClock(9.2), '0:10');
  assert.equal(formatCountdownClock(0), '0:00');
  assert.equal(formatCountdownClock(-2), '0:00');
});
