/**
 * Centralized Coin economy rules & calculation for Fruit Slice Rush (Phase 06).
 *
 * All coin rewards are calculated strictly from validated session statistics —
 * NEVER from the gameplay score or Double Score power-up multiplier.
 */

export interface CoinRewardConfig {
  /** Fresh fruits required per batch coin reward. */
  fruitsPerBatch: number;
  /** Coins awarded per batch of fresh fruits sliced. */
  coinsPerFruitBatch: number;
  /** Coins awarded per critical slice. */
  coinsPerCritical: number;
  /** Coins awarded per finalized combo of 5+ fresh fruits. */
  coinsPerCombo5Plus: number;
  /** Flat bonus for completing a qualifying run (not early abandoned). */
  qualifyingRunCoins: number;
  /** Bonus for improving an already-established personal best score. */
  personalBestCoins: number;
  /** Minimum active gameplay seconds to qualify as a completed run bonus. */
  qualifyingMinActiveSec: number;
  /** Minimum fresh fruits sliced to qualify for run completion bonus. */
  qualifyingMinFruits: number;
  /**
   * Minimum prior personal best required before beating it counts as an
   * "established" personal best improvement (prevents trivial first-run loops).
   */
  establishedBestMinScore: number;
  /** Minimum score delta above the established best required to award bonus. */
  minBestImprovementDelta: number;
}

export const DEFAULT_COIN_REWARD_CONFIG: Readonly<CoinRewardConfig> = {
  fruitsPerBatch: 10,
  coinsPerFruitBatch: 2,
  coinsPerCritical: 1,
  coinsPerCombo5Plus: 5,
  qualifyingRunCoins: 10,
  personalBestCoins: 25,
  qualifyingMinActiveSec: 15,
  qualifyingMinFruits: 8,
  establishedBestMinScore: 50,
  minBestImprovementDelta: 1,
};

export interface CoinCalcInput {
  slicedCount: number;
  criticalSlices: number;
  combosOf5Plus: number;
  activeTimeSec: number;
  score: number;
  previousBestScore: number;
  /** True only for legitimate finished runs (never tutorial or early quit). */
  isCompletedRun: boolean;
}

export interface CoinBreakdown {
  fromFruits: number;
  fromCriticals: number;
  fromCombos: number;
  fromCompletion: number;
  fromPersonalBest: number;
  qualifyingRun: boolean;
  improvedEstablishedBest: boolean;
  total: number;
}

function safeInt(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

function safeSec(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

export function isQualifyingRun(
  activeTimeSec: number,
  slicedCount: number,
  isCompletedRun: boolean,
  config: CoinRewardConfig = DEFAULT_COIN_REWARD_CONFIG
): boolean {
  if (!isCompletedRun) return false;
  return (
    safeSec(activeTimeSec) >= config.qualifyingMinActiveSec &&
    safeInt(slicedCount) >= config.qualifyingMinFruits
  );
}

export function calculateCoinRewards(
  input: CoinCalcInput,
  config: CoinRewardConfig = DEFAULT_COIN_REWARD_CONFIG
): CoinBreakdown {
  const sliced = safeInt(input.slicedCount);
  const criticals = safeInt(input.criticalSlices);
  const combos5 = safeInt(input.combosOf5Plus);
  const score = safeInt(input.score);
  const prevBest = safeInt(input.previousBestScore);

  const qualifyingRun = isQualifyingRun(
    input.activeTimeSec,
    sliced,
    input.isCompletedRun,
    config
  );

  const fromFruits =
    Math.floor(sliced / Math.max(1, config.fruitsPerBatch)) * config.coinsPerFruitBatch;
  const fromCriticals = criticals * config.coinsPerCritical;
  const fromCombos = combos5 * config.coinsPerCombo5Plus;
  const fromCompletion = qualifyingRun ? config.qualifyingRunCoins : 0;

  const improvedEstablishedBest =
    input.isCompletedRun &&
    prevBest >= config.establishedBestMinScore &&
    score >= prevBest + config.minBestImprovementDelta;
  const fromPersonalBest = improvedEstablishedBest ? config.personalBestCoins : 0;

  const total = fromFruits + fromCriticals + fromCombos + fromCompletion + fromPersonalBest;

  return {
    fromFruits,
    fromCriticals,
    fromCombos,
    fromCompletion,
    fromPersonalBest,
    qualifyingRun,
    improvedEstablishedBest,
    total,
  };
}

export function normalizeCoinBalance(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

export function creditCoins(
  balance: number,
  amount: number
): { ok: boolean; balance: number; credited: number; error?: string } {
  const safeBalance = normalizeCoinBalance(balance);
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    return { ok: false, balance: safeBalance, credited: 0, error: 'Invalid coin amount.' };
  }
  const safeAmount = Math.floor(amount);
  return {
    ok: true,
    balance: safeBalance + safeAmount,
    credited: safeAmount,
  };
}

export function debitCoins(
  balance: number,
  price: number
): { ok: boolean; balance: number; debited: number; error?: string } {
  const safeBalance = normalizeCoinBalance(balance);
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    return { ok: false, balance: safeBalance, debited: 0, error: 'Invalid coin price.' };
  }
  const safePrice = Math.floor(price);
  if (safeBalance < safePrice) {
    return { ok: false, balance: safeBalance, debited: 0, error: 'Not enough coins.' };
  }
  return {
    ok: true,
    balance: safeBalance - safePrice,
    debited: safePrice,
  };
}
