/**
 * Data-driven Achievement Manager (Phase 06).
 * Evaluates typed conditions safely against persistent stats, run summaries,
 * inventory ownership, and player level. Each achievement reward is granted
 * strictly ONCE; evaluation avoids circular reward loops.
 */

import type { PersistentStats } from './storage';

export type AchievementId =
  | 'first-cut'
  | 'fruit-hunter'
  | 'slice-master'
  | 'fruit-legend'
  | 'precision-expert'
  | 'combo-king'
  | 'survivor'
  | 'perfect-timing'
  | 'collector'
  | 'level-master';

export type AchievementIconKey =
  | 'knife'
  | 'apple'
  | 'flame'
  | 'crown'
  | 'target'
  | 'zap'
  | 'shield'
  | 'clock'
  | 'palette'
  | 'star';

export interface AchievementDefinition {
  id: AchievementId;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
  icon: AchievementIconKey;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = [
  {
    id: 'first-cut',
    title: 'First Cut',
    description: 'Slice your first fresh fruit.',
    target: 1,
    rewardCoins: 50,
    icon: 'knife',
  },
  {
    id: 'fruit-hunter',
    title: 'Fruit Hunter',
    description: 'Slice 100 total fresh fruits.',
    target: 100,
    rewardCoins: 100,
    icon: 'apple',
  },
  {
    id: 'slice-master',
    title: 'Slice Master',
    description: 'Slice 1,000 total fresh fruits.',
    target: 1000,
    rewardCoins: 250,
    icon: 'flame',
  },
  {
    id: 'fruit-legend',
    title: 'Fruit Legend',
    description: 'Slice 10,000 total fresh fruits.',
    target: 10000,
    rewardCoins: 500,
    icon: 'crown',
  },
  {
    id: 'precision-expert',
    title: 'Precision Expert',
    description: 'Score 100 total critical slices.',
    target: 100,
    rewardCoins: 150,
    icon: 'target',
  },
  {
    id: 'combo-king',
    title: 'Combo King',
    description: 'Perform a finalized combo of 6+ fruits.',
    target: 6,
    rewardCoins: 125,
    icon: 'zap',
  },
  {
    id: 'survivor',
    title: 'Survivor',
    description: 'Survive Classic Mode for 180 seconds.',
    target: 180,
    rewardCoins: 150,
    icon: 'shield',
  },
  {
    id: 'perfect-timing',
    title: 'Perfect Timing',
    description: '100% Time Attack accuracy with 50+ resolved fruits.',
    target: 50,
    rewardCoins: 300,
    icon: 'clock',
  },
  {
    id: 'collector',
    title: 'Collector',
    description: 'Own 5 cosmetic items.',
    target: 5,
    rewardCoins: 150,
    icon: 'palette',
  },
  {
    id: 'level-master',
    title: 'Level Master',
    description: 'Reach Player Level 20.',
    target: 20,
    rewardCoins: 250,
    icon: 'star',
  },
];

export interface AchievementState {
  completedIds: AchievementId[];
  rewardedIds: AchievementId[];
  /** Best recorded Classic survival run duration in seconds. */
  bestClassicSurvivalSec: number;
  /** True once a qualifying 100% / 50+ fruit Time Attack run has occurred. */
  perfectTimingAchieved: boolean;
}

export function createDefaultAchievementState(): AchievementState {
  return {
    completedIds: [],
    rewardedIds: [],
    bestClassicSurvivalSec: 0,
    perfectTimingAchieved: false,
  };
}

const VALID_IDS = new Set<string>(ACHIEVEMENT_CATALOG.map((a) => a.id));

export function normalizeAchievementState(raw: unknown): AchievementState {
  if (!raw || typeof raw !== 'object') return createDefaultAchievementState();
  const r = raw as Partial<AchievementState>;
  const completedIds = Array.isArray(r.completedIds)
    ? Array.from(new Set(r.completedIds.filter((id): id is AchievementId => VALID_IDS.has(id))))
    : [];
  const rewardedIds = Array.isArray(r.rewardedIds)
    ? Array.from(new Set(r.rewardedIds.filter((id): id is AchievementId => VALID_IDS.has(id))))
    : [];
  const bestClassicSurvivalSec =
    typeof r.bestClassicSurvivalSec === 'number' &&
    Number.isFinite(r.bestClassicSurvivalSec) &&
    r.bestClassicSurvivalSec >= 0
      ? r.bestClassicSurvivalSec
      : 0;
  return {
    completedIds,
    rewardedIds,
    bestClassicSurvivalSec,
    perfectTimingAchieved: Boolean(r.perfectTimingAchieved),
  };
}

export interface AchievementEvalContext {
  stats: PersistentStats;
  ownedItemCount: number;
  playerLevel: number;
  /** Optional single-run metrics for Classic Survivor & Time Attack Perfect Timing. */
  runModeId?: 'classic' | 'arcade' | 'time-attack';
  runActiveTimeSec?: number;
  runSlicedCount?: number;
  runFruitsMissed?: number;
  runAccuracyPercent?: number;
}

export interface AchievementEvaluationResult {
  next: AchievementState;
  newlyUnlocked: AchievementDefinition[];
  coinsAwarded: number;
}

export function getAchievementProgress(
  def: AchievementDefinition,
  state: AchievementState,
  stats: PersistentStats,
  ownedItemCount: number,
  playerLevel: number
): { current: number; target: number; completed: boolean } {
  const completed = state.completedIds.includes(def.id);
  let current = 0;

  switch (def.id) {
    case 'first-cut':
    case 'fruit-hunter':
    case 'slice-master':
    case 'fruit-legend':
      current = stats.totalFruitsSliced;
      break;
    case 'precision-expert':
      current = stats.totalCriticalSlices;
      break;
    case 'combo-king':
      current = stats.highestCombo;
      break;
    case 'survivor':
      current = Math.floor(state.bestClassicSurvivalSec);
      break;
    case 'perfect-timing':
      current = state.perfectTimingAchieved ? def.target : 0;
      break;
    case 'collector':
      current = ownedItemCount;
      break;
    case 'level-master':
      current = playerLevel;
      break;
  }

  return {
    current: completed ? def.target : Math.min(def.target, Math.max(0, current)),
    target: def.target,
    completed,
  };
}

/**
 * Single-pass non-circular achievement evaluation.
 * Newly unlocked achievements are recorded in BOTH `completedIds` and `rewardedIds`
 * immediately so rewards can never be granted twice.
 */
export function evaluateAchievements(
  current: AchievementState,
  context: AchievementEvalContext
): AchievementEvaluationResult {
  const completedSet = new Set<AchievementId>(current.completedIds);
  const rewardedSet = new Set<AchievementId>(current.rewardedIds);

  let bestClassicSurvivalSec = current.bestClassicSurvivalSec;
  if (context.runModeId === 'classic' && typeof context.runActiveTimeSec === 'number') {
    if (Number.isFinite(context.runActiveTimeSec) && context.runActiveTimeSec > bestClassicSurvivalSec) {
      bestClassicSurvivalSec = context.runActiveTimeSec;
    }
  }

  let perfectTimingAchieved = current.perfectTimingAchieved;
  if (context.runModeId === 'time-attack') {
    const sliced = Math.max(0, Math.floor(context.runSlicedCount ?? 0));
    const missed = Math.max(0, Math.floor(context.runFruitsMissed ?? 0));
    const resolved = sliced + missed;
    const accuracy = context.runAccuracyPercent ?? 0;
    if (resolved >= 50 && missed === 0 && accuracy >= 100) {
      perfectTimingAchieved = true;
    }
  }

  const nextState: AchievementState = {
    completedIds: [],
    rewardedIds: [],
    bestClassicSurvivalSec,
    perfectTimingAchieved,
  };

  const newlyUnlocked: AchievementDefinition[] = [];
  let coinsAwarded = 0;

  for (const def of ACHIEVEMENT_CATALOG) {
    let qualified = completedSet.has(def.id);
    if (!qualified) {
      switch (def.id) {
        case 'first-cut':
        case 'fruit-hunter':
        case 'slice-master':
        case 'fruit-legend':
          qualified = context.stats.totalFruitsSliced >= def.target;
          break;
        case 'precision-expert':
          qualified = context.stats.totalCriticalSlices >= def.target;
          break;
        case 'combo-king':
          qualified = context.stats.highestCombo >= def.target;
          break;
        case 'survivor':
          qualified = bestClassicSurvivalSec >= def.target;
          break;
        case 'perfect-timing':
          qualified = perfectTimingAchieved;
          break;
        case 'collector':
          qualified = context.ownedItemCount >= def.target;
          break;
        case 'level-master':
          qualified = context.playerLevel >= def.target;
          break;
      }
    }

    if (qualified) {
      completedSet.add(def.id);
      if (!rewardedSet.has(def.id)) {
        rewardedSet.add(def.id);
        coinsAwarded += def.rewardCoins;
        newlyUnlocked.push(def);
      }
    }
  }

  nextState.completedIds = Array.from(completedSet);
  nextState.rewardedIds = Array.from(rewardedSet);

  return {
    next: nextState,
    newlyUnlocked,
    coinsAwarded,
  };
}

/**
 * Historical migration policy: pre-Phase 06 cumulative stats DO qualify for
 * cumulative count achievements (First Cut, Fruit Hunter, etc., Precision Expert,
 * Combo King, Collector, Level Master). Run-specific achievements (Survivor,
 * Perfect Timing) require completing a qualifying run after Phase 06.
 * Coins from historical achievements are granted once during migration.
 */
export function migrateHistoricalAchievements(
  stats: PersistentStats,
  ownedItemCount: number,
  playerLevel: number
): AchievementEvaluationResult {
  return evaluateAchievements(createDefaultAchievementState(), {
    stats,
    ownedItemCount,
    playerLevel,
  });
}
