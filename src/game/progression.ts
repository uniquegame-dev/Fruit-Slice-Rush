/**
 * Player XP and Level Progression System (Phase 06).
 * Strictly cosmetic & meta-progression — never modifies gameplay speed,
 * hitboxes, scoring, or difficulty.
 */

export interface XpConfig {
  xpPerFruit: number;
  bonusXpPerCritical: number;
  xpPerCombo5Plus: number;
  qualifyingRunXp: number;
  startingLevel: number;
  maxLevel: number;
  baseXpToNext: number;
  /** Multiplicative growth factor per level (1.15 = +15% per level). */
  levelGrowthFactor: number;
  coinsPerLevelUp: number;
}

export const DEFAULT_XP_CONFIG: Readonly<XpConfig> = {
  xpPerFruit: 1,
  bonusXpPerCritical: 3,
  xpPerCombo5Plus: 10,
  qualifyingRunXp: 20,
  startingLevel: 1,
  maxLevel: 100,
  baseXpToNext: 100,
  levelGrowthFactor: 1.15,
  coinsPerLevelUp: 50,
};

export interface XpCalcInput {
  slicedCount: number;
  criticalSlices: number;
  combosOf5Plus: number;
  qualifyingRun: boolean;
}

export interface XpBreakdown {
  fromFruits: number;
  fromCriticals: number;
  fromCombos: number;
  fromCompletion: number;
  total: number;
}

export interface PlayerLevelState {
  level: number;
  xp: number;
}

export interface XpApplyResult {
  before: PlayerLevelState;
  after: PlayerLevelState;
  xpAdded: number;
  levelsGained: number;
  levelUpCoins: number;
  reachedMaxLevel: boolean;
  xpToNextAfter: number;
}

function safeInt(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

/**
 * Required XP to advance from `level` to `level + 1`.
 * Returns 0 at `maxLevel`.
 */
export function getXpRequiredForLevel(
  level: number,
  config: XpConfig = DEFAULT_XP_CONFIG
): number {
  const safeLvl = Math.max(config.startingLevel, Math.floor(level));
  if (safeLvl >= config.maxLevel) return 0;
  const exponent = safeLvl - config.startingLevel;
  // Cap raw exponent growth smoothly while following the ~15% geometric curve.
  return Math.max(
    config.baseXpToNext,
    Math.round(config.baseXpToNext * Math.pow(config.levelGrowthFactor, exponent))
  );
}

export function normalizeLevelState(
  rawLevel: unknown,
  rawXp: unknown,
  config: XpConfig = DEFAULT_XP_CONFIG
): PlayerLevelState {
  const lvl =
    typeof rawLevel === 'number' && Number.isFinite(rawLevel)
      ? Math.min(config.maxLevel, Math.max(config.startingLevel, Math.floor(rawLevel)))
      : config.startingLevel;
  if (lvl >= config.maxLevel) {
    return { level: config.maxLevel, xp: 0 };
  }
  const req = getXpRequiredForLevel(lvl, config);
  const xp =
    typeof rawXp === 'number' && Number.isFinite(rawXp) && rawXp > 0
      ? Math.min(Math.max(0, req - 1), Math.floor(rawXp))
      : 0;
  return { level: lvl, xp };
}

export function calculateXpRewards(
  input: XpCalcInput,
  config: XpConfig = DEFAULT_XP_CONFIG
): XpBreakdown {
  const fromFruits = safeInt(input.slicedCount) * config.xpPerFruit;
  const fromCriticals = safeInt(input.criticalSlices) * config.bonusXpPerCritical;
  const fromCombos = safeInt(input.combosOf5Plus) * config.xpPerCombo5Plus;
  const fromCompletion = input.qualifyingRun ? config.qualifyingRunXp : 0;
  const total = fromFruits + fromCriticals + fromCombos + fromCompletion;
  return {
    fromFruits,
    fromCriticals,
    fromCombos,
    fromCompletion,
    total,
  };
}

/**
 * Apply earned XP to current player level state, handling multiple level-ups
 * in one session and clamping XP cleanly at maxLevel (100).
 */
export function applyXpGain(
  current: PlayerLevelState,
  xpToAdd: number,
  config: XpConfig = DEFAULT_XP_CONFIG
): XpApplyResult {
  const before = normalizeLevelState(current.level, current.xp, config);
  const added = safeInt(xpToAdd);

  if (before.level >= config.maxLevel) {
    return {
      before,
      after: { level: config.maxLevel, xp: 0 },
      xpAdded: 0,
      levelsGained: 0,
      levelUpCoins: 0,
      reachedMaxLevel: true,
      xpToNextAfter: 0,
    };
  }

  let level = before.level;
  let xp = before.xp + added;
  let levelsGained = 0;

  while (level < config.maxLevel) {
    const req = getXpRequiredForLevel(level, config);
    if (xp >= req) {
      xp -= req;
      level += 1;
      levelsGained += 1;
    } else {
      break;
    }
  }

  if (level >= config.maxLevel) {
    level = config.maxLevel;
    xp = 0;
  }

  const after: PlayerLevelState = { level, xp };
  return {
    before,
    after,
    xpAdded: added,
    levelsGained,
    levelUpCoins: levelsGained * config.coinsPerLevelUp,
    reachedMaxLevel: level >= config.maxLevel,
    xpToNextAfter: getXpRequiredForLevel(level, config),
  };
}

export function getXpProgressRatio(
  state: PlayerLevelState,
  config: XpConfig = DEFAULT_XP_CONFIG
): number {
  if (state.level >= config.maxLevel) return 1;
  const req = getXpRequiredForLevel(state.level, config);
  if (req <= 0) return 1;
  return Math.max(0, Math.min(1, state.xp / req));
}
