/**
 * Centralized Reward Settlement & Session Calculation (Phase 06).
 *
 * Guarantees each unique gameplay session identifier can only be settled ONCE,
 * protecting against React re-renders, results screen revisits, restarts,
 * duplicate game-over calls, and browser refreshes.
 */

import {
  evaluateAchievements,
  type AchievementDefinition,
} from './achievements';
import {
  applyRunToDailyMissions,
  getLocalDateKey,
  type DailyMissionTemplateId,
} from './dailyMissions';
import {
  calculateCoinRewards,
  creditCoins,
  type CoinBreakdown,
} from './economy';
import {
  applyXpGain,
  calculateXpRewards,
  type XpApplyResult,
  type XpBreakdown,
} from './progression';
import {
  applyCompletedRunToStats,
  type CompletedRunSummary,
  type PersistentStats,
} from './storage';
import type { PlayerProgression } from './saveManager';

export const MAX_SETTLED_SESSION_KEYS = 200;

export interface SettledRunResult {
  settled: boolean;
  sessionKey: string;
  stats: PersistentStats;
  progression: PlayerProgression;
  coins: CoinBreakdown;
  xp: XpBreakdown;
  levelUpdate: XpApplyResult;
  newlyUnlockedAchievements: AchievementDefinition[];
  achievementCoins: number;
  newlyCompletedMissions: DailyMissionTemplateId[];
  totalCoinsGranted: number;
}

export function createSessionKey(runEpoch: string, sessionId: number): string {
  return `${runEpoch}:${sessionId}`;
}

/**
 * Pure atomic-style settlement calculator. Does not touch localStorage directly
 * so callers persist `stats` + `progression` together and verify write success
 * before confirming rewards to the UI.
 */
export function computeSessionSettlement(params: {
  stats: PersistentStats;
  progression: PlayerProgression;
  summary: CompletedRunSummary;
  sessionKey: string;
  isCompletedRun: boolean;
  previousBestScore?: number;
  todayKey?: string;
}): SettledRunResult {
  const {
    stats,
    progression,
    summary,
    sessionKey,
    isCompletedRun,
    todayKey = getLocalDateKey(),
  } = params;

  const prevLevelState = { level: progression.level, xp: progression.xp };

  // Already settled? Return exact no-op summary without modifying anything.
  if (
    !isCompletedRun ||
    progression.settledSessionKeys.includes(sessionKey)
  ) {
    const emptyCoins: CoinBreakdown = {
      fromFruits: 0,
      fromCriticals: 0,
      fromCombos: 0,
      fromCompletion: 0,
      fromPersonalBest: 0,
      qualifyingRun: false,
      improvedEstablishedBest: false,
      total: 0,
    };
    const emptyXp: XpBreakdown = {
      fromFruits: 0,
      fromCriticals: 0,
      fromCombos: 0,
      fromCompletion: 0,
      total: 0,
    };
    const noXp = applyXpGain(prevLevelState, 0);
    return {
      settled: false,
      sessionKey,
      stats,
      progression,
      coins: emptyCoins,
      xp: emptyXp,
      levelUpdate: noXp,
      newlyUnlockedAchievements: [],
      achievementCoins: 0,
      newlyCompletedMissions: [],
      totalCoinsGranted: 0,
    };
  }

  const modeId = summary.modeId in stats.modes ? summary.modeId : 'classic';
  const priorBestScore =
    typeof params.previousBestScore === 'number' && Number.isFinite(params.previousBestScore)
      ? Math.max(0, Math.floor(params.previousBestScore))
      : stats.modes[modeId].bestScore;

  // 1. Update persistent gameplay statistics.
  const nextStats = applyCompletedRunToStats(stats, summary);

  // 2. Calculate Coins strictly from validated session stats (never score multiplier).
  const coins = calculateCoinRewards({
    slicedCount: summary.slicedCount,
    criticalSlices: summary.criticalSlices,
    combosOf5Plus: summary.combosOf5Plus ?? 0,
    activeTimeSec: summary.activeTimeSec,
    score: summary.score,
    previousBestScore: priorBestScore,
    isCompletedRun: true,
  });

  // 3. Calculate XP and apply level-ups (including multiple levels in one run).
  const xp = calculateXpRewards({
    slicedCount: summary.slicedCount,
    criticalSlices: summary.criticalSlices,
    combosOf5Plus: summary.combosOf5Plus ?? 0,
    qualifyingRun: coins.qualifyingRun,
  });
  const levelUpdate = applyXpGain(prevLevelState, xp.total);

  // 4. Evaluate achievements once (no circular reward loops).
  const achievementEval = evaluateAchievements(progression.achievements, {
    stats: nextStats,
    ownedItemCount: progression.ownedItemIds.length,
    playerLevel: levelUpdate.after.level,
    runModeId: modeId,
    runActiveTimeSec: summary.activeTimeSec,
    runSlicedCount: summary.slicedCount,
    runFruitsMissed: summary.fruitsMissed ?? 0,
    runAccuracyPercent: summary.accuracyPercent ?? 0,
  });

  // 5. Update Daily Missions progress (rewards are claimed explicitly by player).
  const missionEval = applyRunToDailyMissions(
    progression.dailyMissions,
    {
      modeId,
      slicedCount: summary.slicedCount,
      criticalSlices: summary.criticalSlices,
      combosOf5Plus: summary.combosOf5Plus ?? 0,
      powerUpsCollected: summary.powerUpsCollected ?? 0,
      activeTimeSec: summary.activeTimeSec,
      fruitsMissed: summary.fruitsMissed ?? 0,
      accuracyPercent: summary.accuracyPercent ?? 0,
      qualifyingRun: coins.qualifyingRun,
    },
    todayKey
  );

  // 6. Total coin grant = gameplay coins + level-up bonus coins + one-time achievement coins.
  const totalCoinsGranted =
    coins.total + levelUpdate.levelUpCoins + achievementEval.coinsAwarded;
  const credited = creditCoins(progression.coins, totalCoinsGranted);

  const nextSettledKeys = [
    ...progression.settledSessionKeys,
    sessionKey,
  ].slice(-MAX_SETTLED_SESSION_KEYS);

  const nextProgression: PlayerProgression = {
    ...progression,
    coins: credited.balance,
    level: levelUpdate.after.level,
    xp: levelUpdate.after.xp,
    achievements: achievementEval.next,
    dailyMissions: missionEval.next,
    settledSessionKeys: nextSettledKeys,
  };

  return {
    settled: true,
    sessionKey,
    stats: nextStats,
    progression: nextProgression,
    coins,
    xp,
    levelUpdate,
    newlyUnlockedAchievements: achievementEval.newlyUnlocked,
    achievementCoins: achievementEval.coinsAwarded,
    newlyCompletedMissions: missionEval.newlyCompletedIds,
    totalCoinsGranted,
  };
}
