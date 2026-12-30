import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createDefaultAchievementState,
  evaluateAchievements,
} from './achievements';
import { detectSwipeHits } from './collision';
import {
  BACKGROUND_CATALOG,
  BLADE_CATALOG,
  DEFAULT_BACKGROUND_ID,
  DEFAULT_BLADE_ID,
} from './cosmeticCatalog';
import {
  applyRunToDailyMissions,
  claimDailyMission,
  generateDailyMissions,
} from './dailyMissions';
import {
  canClaimDailyReward,
  claimDailyReward,
  createDefaultDailyRewardState,
  DAILY_REWARD_SCHEDULE,
} from './dailyRewards';
import { calculateCoinRewards, creditCoins, debitCoins } from './economy';
import {
  equipCosmetic,
  getCollectionProgress,
  normalizeInventory,
  purchaseCosmetic,
} from './inventory';
import {
  applyXpGain,
  calculateXpRewards,
  getXpRequiredForLevel,
} from './progression';
import {
  claimDailyRewardAndSave,
  claimMissionAndSave,
  equipCosmeticAndSave,
  loadProgression,
  PROGRESSION_STORAGE_KEY,
  purchaseCosmeticAndSave,
  resetAllProgressionAndStats,
  resetStatisticsOnly,
  saveProgression,
  settleRunAndSave,
} from './saveManager';
import { applyFruitSliceScore, createInitialScoreState, finalizeCombo } from './scoring';
import {
  createDefaultSettings,
  createDefaultStats,
  loadSettings,
  loadStats,
  loadTutorialCompleted,
  saveSettings,
  saveTutorialCompleted,
  STORAGE_KEYS,
  type StorageLike,
} from './storage';
import type { FruitEntity } from './types';

function createMemoryStorage(options?: { failOnKey?: string }): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (options?.failOnKey && k === options.failOnKey) {
        throw new Error('QuotaExceededError');
      }
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('Phase 06 — Economy & XP Progression', () => {
  it('calculates coins strictly from session stats, never multiplying by score', () => {
    const res = calculateCoinRewards({
      slicedCount: 25,       // 2 batches -> 4 coins
      criticalSlices: 3,     // 3 coins
      combosOf5Plus: 2,      // 10 coins
      activeTimeSec: 40,     // qualifying -> 10 coins
      score: 9999,           // exaggerated score from 2x multiplier must NOT inflate fruit coins
      previousBestScore: 100,// established best -> +25 coins
      isCompletedRun: true,
    });
    assert.equal(res.fromFruits, 4);
    assert.equal(res.fromCriticals, 3);
    assert.equal(res.fromCombos, 10);
    assert.equal(res.fromCompletion, 10);
    assert.equal(res.fromPersonalBest, 25);
    assert.equal(res.total, 52);
  });

  it('denies completion bonus for early abandoned runs and trivial first personal best', () => {
    const abandoned = calculateCoinRewards({
      slicedCount: 20,
      criticalSlices: 1,
      combosOf5Plus: 0,
      activeTimeSec: 60,
      score: 200,
      previousBestScore: 100,
      isCompletedRun: false,
    });
    assert.equal(abandoned.qualifyingRun, false);
    assert.equal(abandoned.fromCompletion, 0);
    assert.equal(abandoned.fromPersonalBest, 0);

    const firstTrivial = calculateCoinRewards({
      slicedCount: 10,
      criticalSlices: 0,
      combosOf5Plus: 0,
      activeTimeSec: 20,
      score: 80,
      previousBestScore: 0,
      isCompletedRun: true,
    });
    assert.equal(firstTrivial.qualifyingRun, true);
    assert.equal(firstTrivial.fromCompletion, 10);
    assert.equal(firstTrivial.improvedEstablishedBest, false);
    assert.equal(firstTrivial.fromPersonalBest, 0);
  });

  it('prevents negative coin balances and invalid transactions', () => {
    assert.equal(creditCoins(10, -5).ok, false);
    assert.equal(debitCoins(20, 50).ok, false);
    assert.equal(debitCoins(20, 50).balance, 20);
    const ok = debitCoins(100, 40);
    assert.equal(ok.ok, true);
    assert.equal(ok.balance, 60);
  });

  it('tracks XP growth curve (~15%/level), multiple level-ups, and level 100 cap', () => {
    assert.equal(getXpRequiredForLevel(1), 100);
    assert.equal(getXpRequiredForLevel(2), 115);

    const xp = calculateXpRewards({
      slicedCount: 40,
      criticalSlices: 5,
      combosOf5Plus: 2,
      qualifyingRun: true,
    });
    assert.equal(xp.total, 40 + 15 + 20 + 20);

    // 250 XP from Level 1 (0 XP): clears L1 (100) + L2 (115) = 2 level-ups, 35 XP remaining at L3.
    const multi = applyXpGain({ level: 1, xp: 0 }, 250);
    assert.equal(multi.levelsGained, 2);
    assert.equal(multi.after.level, 3);
    assert.equal(multi.after.xp, 35);
    assert.equal(multi.levelUpCoins, 100);

    // Max level 100 clamp
    const maxed = applyXpGain({ level: 99, xp: 0 }, 999_999_999);
    assert.equal(maxed.after.level, 100);
    assert.equal(maxed.after.xp, 0);
    assert.equal(maxed.reachedMaxLevel, true);

    const beyondMax = applyXpGain({ level: 100, xp: 0 }, 5000);
    assert.equal(beyondMax.levelsGained, 0);
    assert.equal(beyondMax.xpAdded, 0);
    assert.equal(beyondMax.after.xp, 0);
  });

  it('tracks combosOf5Plus inside scoring.ts accurately on combo finalization', () => {
    let st = createInitialScoreState(0, 3);
    for (let i = 0; i < 5; i++) {
      st = applyFruitSliceScore(st, 1, false, 100, 100).next;
    }
    assert.equal(st.combosOf5Plus, 0);
    st = finalizeCombo(st).next;
    assert.equal(st.combosOf5Plus, 1);
  });
});

describe('Phase 06 — Settlement, Cosmetics & Inventory', () => {
  it('settles a session strictly once and blocks duplicates across reloads', () => {
    const store = createMemoryStorage();
    const summary = {
      sessionId: 1,
      modeId: 'classic' as const,
      score: 140,
      slicedCount: 20,
      criticalSlices: 2,
      bestCombo: 6,
      combosOf5Plus: 1,
      activeTimeSec: 35,
    };

    const first = settleRunAndSave({
      summary,
      sessionKey: 'epochA:1',
      isCompletedRun: true,
      previousBestScore: 80,
      storage: store,
      todayKey: '2026-12-30',
    });
    assert.equal(first.ok, true);
    assert.equal(first.data?.settled, true);
    const coinsAfterFirst = loadProgression(store, '2026-12-30').coins;
    assert.ok(coinsAfterFirst > 0);

    // Duplicate settlement attempt with same key (even simulating browser reload) must no-op!
    const dup = settleRunAndSave({
      summary,
      sessionKey: 'epochA:1',
      isCompletedRun: true,
      previousBestScore: 80,
      storage: store,
      todayKey: '2026-12-30',
    });
    assert.equal(dup.ok, true);
    assert.equal(dup.data?.settled, false);
    assert.equal(loadProgression(store, '2026-12-30').coins, coinsAfterFirst);
    assert.equal(loadStats(store).totalRuns, 1);
  });

  it('validates catalog, purchases, rapid duplicate attempts, equips, and fallback defaults', () => {
    assert.equal(BLADE_CATALOG.length, 6);
    assert.equal(BACKGROUND_CATALOG.length, 6);

    let inv = normalizeInventory({ coins: 600 });
    assert.equal(inv.equippedBladeId, DEFAULT_BLADE_ID);
    assert.equal(inv.equippedBackgroundId, DEFAULT_BACKGROUND_ID);

    // Insufficient coins
    const failPoor = purchaseCosmetic(inv, 'blade-royal-gold');
    assert.equal(failPoor.ok, false);
    assert.equal(failPoor.error, 'insufficient-coins');

    // Cannot equip locked item
    const failEquip = equipCosmetic(inv, 'blade-inferno');
    assert.equal(failEquip.ok, false);
    assert.equal(failEquip.error, 'not-owned');

    // Valid purchase
    const buy = purchaseCosmetic(inv, 'blade-inferno');
    assert.equal(buy.ok, true);
    assert.equal(buy.state.coins, 100);
    inv = buy.state;

    // Duplicate rapid purchase rejected
    const dupBuy = purchaseCosmetic(inv, 'blade-inferno');
    assert.equal(dupBuy.ok, false);
    assert.equal(dupBuy.error, 'already-owned');
    assert.equal(dupBuy.state.coins, 100);

    // Equip owned blade
    const eq = equipCosmetic(inv, 'blade-inferno');
    assert.equal(eq.ok, true);
    assert.equal(eq.state.equippedBladeId, 'blade-inferno');

    // Safe fallback if equipped item removed/corrupted
    const recovered = normalizeInventory({
      coins: 50,
      ownedItemIds: ['nonexistent-item'],
      equippedBladeId: 'deleted-blade',
      equippedBackgroundId: 'bg-cosmic-void',
    });
    assert.equal(recovered.equippedBladeId, DEFAULT_BLADE_ID);
    assert.equal(recovered.equippedBackgroundId, DEFAULT_BACKGROUND_ID);
    assert.equal(getCollectionProgress(inv).owned, 3);
  });

  it('persists cosmetic purchases, unlocks Collector at 5 items, and handles write errors safely', () => {
    const store = createMemoryStorage();
    saveProgression({ ...loadProgression(store), coins: 4000 }, store);

    const b1 = purchaseCosmeticAndSave('blade-inferno', store);
    assert.equal(b1.ok, true);
    const b2 = purchaseCosmeticAndSave('blade-frostbite', store);
    assert.equal(b2.ok, true);
    const b3 = purchaseCosmeticAndSave('bg-bamboo-garden', store);
    assert.equal(b3.ok, true); // Now owns 5 total: 2 defaults + 3 bought!
    assert.ok(b3.newlyUnlockedAchievements.some((a) => a.id === 'collector'));

    const eq = equipCosmeticAndSave('bg-bamboo-garden', store);
    assert.equal(eq.ok, true);
    assert.equal(loadProgression(store).equippedBackgroundId, 'bg-bamboo-garden');

    // Simulated storage write failure must NOT report purchase success.
    const failingStore = createMemoryStorage({ failOnKey: PROGRESSION_STORAGE_KEY });
    failingStore.map.set(
      PROGRESSION_STORAGE_KEY,
      JSON.stringify({ ...loadProgression(store), coins: 1000 })
    );
    const failRes = purchaseCosmeticAndSave('bg-volcanic-stone', failingStore);
    assert.equal(failRes.ok, false);
    assert.ok(failRes.error);
  });
});

describe('Phase 06 — Achievements, Daily Missions & Daily Rewards', () => {
  it('evaluates achievements once without circular duplicate payouts', () => {
    const stats = createDefaultStats(100);
    stats.totalFruitsSliced = 120;
    stats.totalCriticalSlices = 100;
    stats.highestCombo = 6;

    const first = evaluateAchievements(createDefaultAchievementState(), {
      stats,
      ownedItemCount: 5,
      playerLevel: 20,
      runModeId: 'time-attack',
      runSlicedCount: 55,
      runFruitsMissed: 0,
      runAccuracyPercent: 100,
    });
    assert.ok(first.newlyUnlocked.some((a) => a.id === 'first-cut'));
    assert.ok(first.newlyUnlocked.some((a) => a.id === 'fruit-hunter'));
    assert.ok(first.newlyUnlocked.some((a) => a.id === 'precision-expert'));
    assert.ok(first.newlyUnlocked.some((a) => a.id === 'combo-king'));
    assert.ok(first.newlyUnlocked.some((a) => a.id === 'perfect-timing'));
    assert.ok(first.newlyUnlocked.some((a) => a.id === 'collector'));
    assert.ok(first.newlyUnlocked.some((a) => a.id === 'level-master'));

    const second = evaluateAchievements(first.next, {
      stats,
      ownedItemCount: 5,
      playerLevel: 20,
    });
    assert.equal(second.coinsAwarded, 0);
    assert.equal(second.newlyUnlocked.length, 0);
  });

  it('generates 3 deterministic daily missions, tracks progress, and blocks double claims', () => {
    const day1 = generateDailyMissions('2026-12-30');
    const day1Again = generateDailyMissions('2026-12-30');
    assert.equal(day1.missions.length, 3);
    assert.deepEqual(
      day1.missions.map((m) => m.id),
      day1Again.missions.map((m) => m.id)
    );
    assert.equal(new Set(day1.missions.map((m) => m.id)).size, 3);

    const store = createMemoryStorage();
    const prog = loadProgression(store, '2026-12-30');
    prog.dailyMissions = {
      dateKey: '2026-12-30',
      missions: [
        { id: 'qualifying-3-runs', progress: 2, target: 3, rewardCoins: 30, completed: false, claimed: false },
        { id: 'slice-100-fruits', progress: 0, target: 100, rewardCoins: 60, completed: false, claimed: false },
        { id: 'combo-5-three', progress: 0, target: 3, rewardCoins: 100, completed: false, claimed: false },
      ],
    };
    saveProgression(prog, store, '2026-12-30');

    const updated = applyRunToDailyMissions(
      prog.dailyMissions,
      {
        modeId: 'classic',
        slicedCount: 25,
        criticalSlices: 2,
        combosOf5Plus: 1,
        powerUpsCollected: 0,
        activeTimeSec: 30,
        fruitsMissed: 0,
        accuracyPercent: 100,
        qualifyingRun: true,
      },
      '2026-12-30'
    );
    assert.deepEqual(updated.newlyCompletedIds, ['qualifying-3-runs']);
    saveProgression({ ...prog, dailyMissions: updated.next }, store, '2026-12-30');

    const claim1 = claimMissionAndSave('qualifying-3-runs', store, '2026-12-30');
    assert.equal(claim1.ok, true);
    assert.equal(claim1.rewardCoins, 30);

    const claim2 = claimMissionAndSave('qualifying-3-runs', store, '2026-12-30');
    assert.equal(claim2.ok, false);

    // Date change regenerates missions cleanly.
    const pureNext = claimDailyMission(claim1.progression.dailyMissions, 'qualifying-3-runs', '2026-12-31');
    assert.equal(pureNext.state.dateKey, '2026-12-31');
  });

  it('cycles 7-day daily rewards without punishing missed days or double-claiming', () => {
    let state = createDefaultDailyRewardState();
    assert.equal(canClaimDailyReward(state, '2026-12-01'), true);

    const r1 = claimDailyReward(state, '2026-12-01');
    assert.equal(r1.ok, true);
    assert.equal(r1.rewardCoins, DAILY_REWARD_SCHEDULE[0]);
    state = r1.state;

    // Duplicate same-day claim blocked.
    const dup = claimDailyReward(state, '2026-12-01');
    assert.equal(dup.ok, false);

    // Missing several days advances to Day 2 instead of resetting.
    const r2 = claimDailyReward(state, '2026-12-10');
    assert.equal(r2.ok, true);
    assert.equal(r2.dayNumber, 2);
    assert.equal(r2.rewardCoins, DAILY_REWARD_SCHEDULE[1]);

    // Rollover after Day 7 returns to Day 1.
    const day7 = claimDailyReward({ nextDayIndex: 6, lastClaimDate: '2026-12-10', totalClaims: 6 }, '2026-12-11');
    assert.equal(day7.rewardCoins, DAILY_REWARD_SCHEDULE[6]);
    assert.equal(day7.state.nextDayIndex, 0);

    // Storage-backed claim guard
    const store = createMemoryStorage();
    assert.equal(claimDailyRewardAndSave(store, '2026-12-30').ok, true);
    assert.equal(claimDailyRewardAndSave(store, '2026-12-30').ok, false);
  });
});

describe('Phase 06 — Save Migration, Automatic Persistence, Resets & Rule Parity', () => {
  it('migrates legacy best-score and historical stats safely & recovers corrupted JSON', () => {
    const store = createMemoryStorage();
    store.map.set(STORAGE_KEYS.bestScore, '250');
    store.map.set(
      STORAGE_KEYS.stats,
      JSON.stringify({
        totalRuns: 5,
        totalFruitsSliced: 110,
        totalCriticalSlices: 10,
        highestCombo: 4,
        bestScore: 250,
        totalPlayTimeSec: 180,
      })
    );
    store.map.set(PROGRESSION_STORAGE_KEY, '{corrupted json');

    const prog = loadProgression(store, '2026-12-30');
    assert.equal(prog.level, 1);
    assert.equal(prog.ownedItemIds.includes(DEFAULT_BLADE_ID), true);
    // Historical migration granted First Cut (50) + Fruit Hunter (100) = 150 coins once!
    assert.equal(prog.coins, 150);
    assert.ok(prog.achievements.completedIds.includes('first-cut'));
    assert.ok(prog.achievements.completedIds.includes('fruit-hunter'));
  });

  it('persists progression, settings, and tutorial automatically and separates resets', () => {
    const store = createMemoryStorage();
    const p = loadProgression(store, '2026-12-30');
    saveProgression({ ...p, coins: 777, level: 5, xp: 40 }, store, '2026-12-30');
    purchaseCosmeticAndSave('blade-inferno', store, '2026-12-30');
    equipCosmeticAndSave('blade-inferno', store, '2026-12-30');
    saveSettings({ ...createDefaultSettings(), soundEnabled: false, vfxQuality: 'low' }, store);
    saveTutorialCompleted(true, store);

    // Reload from same underlying storage confirms automatic persistence.
    assert.equal(loadProgression(store, '2026-12-30').coins, 277);
    assert.equal(loadProgression(store, '2026-12-30').level, 5);
    assert.equal(loadProgression(store, '2026-12-30').xp, 40);
    assert.ok(loadProgression(store, '2026-12-30').ownedItemIds.includes('blade-inferno'));
    assert.equal(loadProgression(store, '2026-12-30').equippedBladeId, 'blade-inferno');
    assert.equal(loadSettings(store).soundEnabled, false);
    assert.equal(loadSettings(store).vfxQuality, 'low');
    assert.equal(loadTutorialCompleted(store), true);

    // Resetting statistics preserves coins, level, cosmetics, settings, and tutorial.
    resetStatisticsOnly(store);
    assert.equal(loadStats(store).totalRuns, 0);
    assert.equal(loadProgression(store).coins, 277);
    assert.ok(loadProgression(store).ownedItemIds.includes('blade-inferno'));
    assert.equal(loadSettings(store).soundEnabled, false);
    assert.equal(loadTutorialCompleted(store), true);

    // Full progression reset removes coins, level, achievements & unlocked items.
    const full = resetAllProgressionAndStats(store, '2026-12-30');
    assert.equal(full.ok, true);
    assert.equal(loadProgression(store).coins, 0);
    assert.equal(loadProgression(store).level, 1);
    assert.equal(loadProgression(store).ownedItemIds.includes('blade-inferno'), false);
    assert.equal(loadProgression(store).ownedItemIds.includes(DEFAULT_BLADE_ID), true);
  });

  it('preserves identical collision detection regardless of equipped cosmetics', () => {
    const entity: FruitEntity = {
      id: 1,
      entityType: 'fruit',
      kind: 'watermelon',
      x: 150,
      y: 250,
      vx: 0,
      vy: 0,
      radius: 40,
      rotation: 0,
      angularVelocity: 0,
      sliced: false,
      exploded: false,
      criticalAwarded: false,
      enteredPlayfield: true,
      spawnTime: 0,
      fusePhase: 0,
    };
    const hits = detectSwipeHits([entity], 90, 250, 210, 250, 7);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].isCritical, true);
    assert.ok(BLADE_CATALOG.every((b) => b.category === 'blade'));
    assert.ok(BACKGROUND_CATALOG.every((bg) => bg.category === 'background'));
  });
});
