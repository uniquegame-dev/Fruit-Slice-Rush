import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampDt,
  computeBounds,
  computeCutAngle,
  segmentCircleIntersects,
} from './geometry';
import { detectSwipeHits } from './collision';
import { DifficultyManager } from './difficulty';
import { isEntityOffscreen, stepFruit, stepFruitHalf } from './physics';
import {
  COMBO_WINDOW_SEC,
  ROTTEN_PENALTY_POINTS,
  applyBombGameOver,
  applyFruitMiss,
  applyFruitSliceScore,
  applyRottenFruitPenalty,
  cancelCombo,
  createInitialScoreState,
  finalizeCombo,
  getComboBonus,
  tickComboTimer,
} from './scoring';
import { splitFruitIntoHalves } from './slicing';
import { createSpawnedFruit, spawnVolley } from './spawner';
import {
  CRITICAL_SLICE_CONFIG,
  type FruitEntity,
  type SpawnPattern,
} from './types';

function makeEntity(overrides: Partial<FruitEntity> = {}): FruitEntity {
  return {
    id: 1,
    entityType: 'fruit',
    kind: 'watermelon',
    x: 200,
    y: 400,
    vx: 0,
    vy: -400,
    radius: 40,
    rotation: 0,
    angularVelocity: 1.5,
    sliced: false,
    exploded: false,
    criticalAwarded: false,
    enteredPlayfield: true,
    spawnTime: 0,
    fusePhase: 0,
    ...overrides,
  };
}

test('clampDt guards against invalid, negative, and huge frame deltas', () => {
  assert.equal(clampDt(-0.2), 0);
  assert.equal(clampDt(Number.NaN), 0);
  assert.equal(clampDt(0.016), 0.016);
  assert.equal(clampDt(0.5), 0.05);
});

test('segmentCircleIntersects detects fast swipes crossing through a fruit', () => {
  assert.equal(segmentCircleIntersects(10, 400, 390, 400, 200, 400, 30), true);
  assert.equal(segmentCircleIntersects(170, 350, 170, 450, 200, 400, 30), true);
  assert.equal(segmentCircleIntersects(10, 320, 390, 320, 200, 400, 30), false);
  assert.equal(segmentCircleIntersects(10, 400, 120, 400, 200, 400, 30), false);
});

test('computeCutAngle reflects swipe direction', () => {
  assert.equal(computeCutAngle(0, 0, 100, 0), 0);
  assert.ok(Math.abs(computeCutAngle(0, 0, 0, 100) - Math.PI / 2) < 1e-6);
});

test('detectSwipeHits orders hits along swipe, prevents double slicing, and ignores jitter', () => {
  const fRight = makeEntity({ id: 2, x: 300, y: 400, sliced: false });
  const fLeft = makeEntity({ id: 1, x: 140, y: 400, sliced: false });
  const fDone = makeEntity({ id: 3, x: 220, y: 400, sliced: true });

  assert.equal(detectSwipeHits([fLeft, fRight], 140, 400, 141, 401).length, 0);

  const hits = detectSwipeHits([fRight, fLeft, fDone], 60, 400, 360, 400);
  assert.equal(hits.length, 2);
  assert.equal(hits[0].fruit.id, 1);
  assert.equal(hits[1].fruit.id, 2);

  fLeft.sliced = true;
  const after = detectSwipeHits([fRight, fLeft, fDone], 60, 400, 360, 400);
  assert.equal(after.length, 1);
  assert.equal(after[0].fruit.id, 2);
});

test('critical slice triggers strictly on close-to-center fresh fruit cuts with no duplicates', () => {
  const fruit = makeEntity({ id: 1, x: 200, y: 400, radius: 40, entityType: 'fruit' });
  const centerHits = detectSwipeHits([fruit], 100, 404, 300, 404);
  assert.equal(centerHits.length, 1);
  assert.equal(centerHits[0].isCritical, true);

  // Marking awarded prevents duplicate critical reward.
  fruit.criticalAwarded = true;
  const repeatHits = detectSwipeHits([fruit], 100, 404, 300, 404);
  assert.equal(repeatHits[0].isCritical, false);

  // Grazing the edge outside threshold is NOT a critical slice.
  const edgeFruit = makeEntity({ id: 2, x: 200, y: 400, radius: 40, entityType: 'fruit' });
  const edgeHits = detectSwipeHits([edgeFruit], 100, 428, 300, 428);
  assert.equal(edgeHits.length, 1);
  assert.equal(edgeHits[0].isCritical, false);

  // Bombs and rotten fruits never grant critical slice.
  const bomb = makeEntity({ id: 3, x: 200, y: 400, radius: 33, entityType: 'bomb' });
  assert.equal(detectSwipeHits([bomb], 100, 400, 300, 400)[0].isCritical, false);

  const rotten = makeEntity({ id: 4, x: 200, y: 400, radius: 35, entityType: 'rotten' });
  assert.equal(detectSwipeHits([rotten], 100, 400, 300, 400)[0].isCritical, false);

  // Score calculation adds exact configured critical bonus (+25).
  const state = createInitialScoreState(0);
  const res = applyFruitSliceScore(state, 1, true, 200, 400);
  assert.equal(res.criticalBonus, CRITICAL_SLICE_CONFIG.bonusPoints);
  assert.equal(res.pointsAwarded, 1 + 25);
  assert.equal(res.next.criticalSlices, 1);
});

test('splitFruitIntoHalves preserves rotten flag and separates halves oppositely', () => {
  const fresh = makeEntity({ id: 7, x: 200, y: 350, vx: 20, vy: -120, rotation: 0.4 });
  let nextId = 100;
  const [left, right] = splitFruitIntoHalves(fresh, 0, () => nextId++, 1);

  assert.equal(left.side, 'left');
  assert.equal(right.side, 'right');
  assert.equal(left.rotten, false);
  assert.notEqual(left.id, right.id);
  assert.ok(left.y < right.y);
  assert.ok(left.angularVelocity < 0);
  assert.ok(right.angularVelocity > 0);
  assert.ok(Math.abs(left.cutAngle - -0.4) < 1e-6);

  const rotten = makeEntity({ id: 8, entityType: 'rotten' });
  const [rl, rr] = splitFruitIntoHalves(rotten, 0, () => nextId++, 1);
  assert.equal(rl.rotten, true);
  assert.equal(rr.rotten, true);
});

test('missing bombs or rotten fruits never removes a life; missing fresh fruits does', () => {
  const bounds = computeBounds(390, 844, 2);

  const bomb = makeEntity({
    entityType: 'bomb',
    y: bounds.height + 90,
    vy: 500,
    enteredPlayfield: true,
  });
  assert.equal(stepFruit(bomb, 0.016, bounds).missed, false);
  assert.equal(isEntityOffscreen(bomb, bounds), true);

  const rotten = makeEntity({
    entityType: 'rotten',
    y: bounds.height + 90,
    vy: 500,
    enteredPlayfield: true,
  });
  assert.equal(stepFruit(rotten, 0.016, bounds).missed, false);
  assert.equal(isEntityOffscreen(rotten, bounds), true);

  const freshFalling = makeEntity({
    entityType: 'fruit',
    y: bounds.height + 80,
    vy: 500,
    enteredPlayfield: true,
  });
  assert.equal(stepFruit(freshFalling, 0.016, bounds).missed, true);
});

test('bomb explosion flag prevents duplicate explosion detection', () => {
  const bomb = makeEntity({ id: 9, entityType: 'bomb', x: 200, y: 400, radius: 33 });
  assert.equal(detectSwipeHits([bomb], 100, 400, 300, 400).length, 1);

  bomb.exploded = true;
  assert.equal(detectSwipeHits([bomb], 100, 400, 300, 400).length, 0);

  // Bomb game over clears active combo state.
  let state = createInitialScoreState(10);
  state = applyFruitSliceScore(state, 1).next;
  state = applyFruitSliceScore(state, 1).next;
  const ended = applyBombGameOver(state);
  assert.equal(ended.comboCount, 0);
  assert.equal(ended.comboFinalized, true);
  assert.equal(ended.score, 2);
});

test('rotten fruit deducts 20 points, clamps at zero, and cancels active combo', () => {
  let state = createInitialScoreState(0);
  state = applyFruitSliceScore(state, 1).next;
  state = applyFruitSliceScore(state, 1).next;
  assert.equal(state.score, 2);
  assert.equal(state.comboCount, 2);

  // Deducting 20 from score 2 clamps safely to 0 and discards combo bonus.
  const hitLow = applyRottenFruitPenalty(state, ROTTEN_PENALTY_POINTS);
  assert.equal(hitLow.next.score, 0);
  assert.equal(hitLow.next.rottenHits, 1);
  assert.equal(hitLow.next.comboCount, 0);
  assert.equal(finalizeCombo(hitLow.next).bonusAwarded, 0);

  // Deducting from 50 yields exactly 30.
  let rich = createInitialScoreState(0);
  rich = { ...rich, score: 50 };
  const hitRich = applyRottenFruitPenalty(rich);
  assert.equal(hitRich.next.score, 30);
  assert.equal(hitRich.pointsDeducted, 20);
});

test('combo bonus schedule awards 2:+10, 3:+30, 4:+60, 5:+100, 6+:+150 once on finalize', () => {
  assert.equal(getComboBonus(1), 0);
  assert.equal(getComboBonus(2), 10);
  assert.equal(getComboBonus(3), 30);
  assert.equal(getComboBonus(4), 60);
  assert.equal(getComboBonus(5), 100);
  assert.equal(getComboBonus(6), 150);
  assert.equal(getComboBonus(9), 150);

  // Slice 4 fruits in a single streak -> base 4, then finalize yields +60 ONCE.
  let state = createInitialScoreState(10);
  let sawNewBest = false;
  for (let i = 0; i < 4; i++) {
    const r = applyFruitSliceScore(state, 1, false, 180 + i * 10, 300);
    state = r.next;
    sawNewBest = sawNewBest || r.newHighScoreTriggered;
  }
  assert.equal(state.score, 4);
  assert.equal(state.comboCount, 4);

  const fin1 = finalizeCombo(state);
  assert.equal(fin1.bonusAwarded, 60);
  assert.equal(fin1.next.score, 64);
  assert.equal(fin1.next.bestScore, 64);
  assert.equal(fin1.newHighScoreTriggered, true);
  assert.equal(fin1.next.comboFinalized, true);

  // Finalizing again MUST be a no-op (no duplicate bonus!).
  const fin2 = finalizeCombo(fin1.next);
  assert.equal(fin2.bonusAwarded, 0);
  assert.equal(fin2.next.score, 64);

  // Timer expiration finalizes properly.
  let s2 = createInitialScoreState(0);
  s2 = applyFruitSliceScore(s2, 1).next;
  s2 = applyFruitSliceScore(s2, 1).next;
  const expired = tickComboTimer(s2, COMBO_WINDOW_SEC + 0.05);
  assert.equal(expired.bonusAwarded, 10);
  assert.equal(expired.next.score, 12);

  // Cancelling discards combo with zero bonus.
  let s3 = createInitialScoreState(0);
  s3 = applyFruitSliceScore(s3, 1).next;
  s3 = applyFruitSliceScore(s3, 1).next;
  const cancelled = cancelCombo(s3);
  assert.equal(finalizeCombo(cancelled).bonusAwarded, 0);
});

test('DifficultyManager interpolates Easy -> Medium -> Hard and freezes while paused', () => {
  const dm = new DifficultyManager();
  const easy = dm.getParams();
  assert.equal(easy.tier, 'easy');
  assert.ok(Math.abs(easy.spawnInterval - 1.5) < 0.01);
  assert.ok(Math.abs(easy.bombProbability - 0.05) < 0.001);
  assert.ok(Math.abs(easy.rottenProbability - 0.03) < 0.001);

  // Advancing while paused does NOT change elapsed time or difficulty.
  dm.advance(25, false);
  assert.equal(dm.getElapsedSeconds(), 0);

  // Advance to Medium (30s).
  dm.advance(30, true);
  const medium = dm.getParams();
  assert.equal(medium.tier, 'medium');
  assert.ok(Math.abs(medium.spawnInterval - 1.1) < 0.02);
  assert.ok(Math.abs(medium.bombProbability - 0.12) < 0.005);
  assert.ok(Math.abs(medium.rottenProbability - 0.06) < 0.005);

  // Smooth midpoint between Easy (0s) and Medium (30s).
  const midEM = dm.getParams(15);
  assert.ok(midEM.spawnInterval < easy.spawnInterval && midEM.spawnInterval > medium.spawnInterval);

  // Advance to Hard (90s+) and confirm maximum clamps.
  dm.advance(120, true);
  const hard = dm.getParams();
  assert.equal(hard.tier, 'hard');
  assert.equal(hard.spawnInterval, 0.8);
  assert.ok(hard.bombProbability <= 0.2);
  assert.ok(hard.rottenProbability <= 0.1);

  // Reset restores Easy state cleanly.
  dm.reset();
  assert.equal(dm.getElapsedSeconds(), 0);
  assert.equal(dm.getTier(), 'easy');
});

test('all 6 spawn patterns create bounded, capped volleys without losing fruits to blind edges', () => {
  const dm = new DifficultyManager();
  const params = dm.getParams(60);
  const bounds = computeBounds(390, 844, 2);
  const patterns: SpawnPattern[] = ['single', 'double', 'arc', 'shower', 'cross', 'mixed'];
  let nextId = 1;

  for (const pattern of patterns) {
    const volley = spawnVolley(pattern, 4, params, bounds, [], () => nextId++);
    assert.ok(volley.length >= 1, `${pattern} produced at least 1 entity`);
    for (const e of volley) {
      assert.ok(e.y > bounds.height, `${pattern} spawns below bottom edge`);
      assert.ok(e.vy < 0, `${pattern} launches upward`);
      assert.ok(e.x >= e.radius * 0.5 && e.x <= bounds.width - e.radius * 0.5, `${pattern} spawn X in view`);
    }
  }

  // Active entity cap prevents runaway flooding.
  const full = Array.from({ length: params.maxActiveObjects }, (_, i) =>
    makeEntity({ id: i + 1 })
  );
  assert.equal(spawnVolley('shower', 5, params, bounds, full, () => nextId++).length, 0);
});

test('three-life system triggers game over on the third miss and never drops below zero', () => {
  let state = createInitialScoreState(0);
  let miss = applyFruitMiss(state);
  assert.equal(miss.next.lives, 2);
  miss = applyFruitMiss(miss.next);
  assert.equal(miss.next.lives, 1);
  miss = applyFruitMiss(miss.next);
  assert.equal(miss.gameOver, true);
  assert.equal(miss.next.lives, 0);
  miss = applyFruitMiss(miss.next);
  assert.equal(miss.lifeLost, false);
  assert.equal(miss.next.lives, 0);
});

test('stepFruitHalf expires halves that leave the bottom screen bounds', () => {
  const bounds = computeBounds(390, 844, 2);
  const half = {
    id: 1,
    kind: 'orange' as const,
    rotten: false,
    side: 'left' as const,
    x: 180,
    y: bounds.height + 130,
    vx: -40,
    vy: 400,
    radius: 34,
    rotation: 0,
    angularVelocity: -3,
    cutAngle: 0,
    age: 0.4,
  };
  assert.equal(stepFruitHalf(half, 0.016, bounds).expired, true);
});

test('createSpawnedFruit launches fruits inside portrait bounds', () => {
  const bounds = computeBounds(390, 844, 2);
  for (let i = 0; i < 12; i++) {
    const f = createSpawnedFruit(i + 1, bounds, 10, 1, 0, 1);
    assert.ok(f.y > bounds.height);
    assert.ok(f.vy < 0);
    assert.ok(f.x >= f.radius && f.x <= bounds.width - f.radius);
  }
});

test('EffectsPool separates simultaneous callouts vertically and caps splatters', async () => {
  const { EffectsPool } = await import('./particles');
  const pool = new EffectsPool();
  pool.spawnCallout('CRITICAL SLICE', 200, 300, '#fde047', 1, '+1 · +25 CRIT');
  pool.spawnCallout('2× COMBO', 204, 302, '#fde047', 1.14, '+10');

  assert.equal(pool.callouts.length, 2);
  const gap = Math.abs(pool.callouts[0].y - pool.callouts[1].y);
  assert.ok(gap >= 44, `expected vertical spacing >= 44px, got ${gap}`);

  // Bursting 25 slices keeps splatter count capped at 16.
  for (let i = 0; i < 25; i++) {
    pool.spawnSliceBurst(150, 300, 'orange', 0, 34, 1, false);
  }
  const activeSplats = pool.splats.filter((s) => s.active).length;
  assert.ok(activeSplats <= 16, `expected active splats <= 16, got ${activeSplats}`);
});
