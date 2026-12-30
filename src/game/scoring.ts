import {
  COMBO_BONUSES,
  COMBO_WINDOW_SEC,
  CRITICAL_SLICE_CONFIG,
  MAX_LIVES,
  ROTTEN_PENALTY_POINTS,
} from './types';

export { COMBO_WINDOW_SEC, COMBO_BONUSES, ROTTEN_PENALTY_POINTS };

export interface ScoreState {
  score: number;
  bestScore: number;
  /** High score at the start of the current run so we celebrate beating it once. */
  startingBestScore: number;
  newHighScoreAnnounced: boolean;
  lives: number;
  slicedCount: number;
  criticalSlices: number;
  rottenHits: number;
  bombPenalties: number;
  /** Number of valid fresh fruits sliced in the current unfinalized combo streak. */
  comboCount: number;
  comboTimer: number;
  /** Centroid of the current combo's fruit slices for placing the bonus callout. */
  comboLastX: number;
  comboLastY: number;
  comboFinalized: boolean;
  bestCombo: number;
  combosOf5Plus: number;
  isNewBest: boolean;
}

export function createInitialScoreState(bestScore = 0, startingLives = MAX_LIVES): ScoreState {
  const safeBest = Math.max(0, Math.floor(bestScore));
  return {
    score: 0,
    bestScore: safeBest,
    startingBestScore: safeBest,
    newHighScoreAnnounced: false,
    lives: Math.max(0, Math.floor(startingLives)),
    slicedCount: 0,
    criticalSlices: 0,
    rottenHits: 0,
    bombPenalties: 0,
    comboCount: 0,
    comboTimer: 0,
    comboLastX: 0,
    comboLastY: 0,
    comboFinalized: true,
    bestCombo: 0,
    combosOf5Plus: 0,
    isNewBest: false,
  };
}

export function getComboBonus(comboCount: number): number {
  if (comboCount < 2) return 0;
  if (comboCount >= 6) return COMBO_BONUSES[6];
  return COMBO_BONUSES[comboCount] ?? 0;
}

export interface SliceScoreResult {
  next: ScoreState;
  pointsAwarded: number;
  baseAwarded: number;
  criticalBonus: number;
  multiplierApplied: number;
  newHighScoreTriggered: boolean;
}

function normalizeMultiplier(multiplier: number): number {
  if (!Number.isFinite(multiplier) || multiplier < 1) return 1;
  return Math.floor(multiplier);
}

/**
 * Award base points (+ critical slice bonus if applicable), applying any
 * active positive-reward multiplier (e.g. Double Score 2x), and extend the
 * active combo streak. Combo bonus itself is awarded ONCE when finalized.
 */
export function applyFruitSliceScore(
  state: ScoreState,
  basePoints: number,
  isCritical = false,
  sliceX = 0,
  sliceY = 0,
  scoreMultiplier = 1,
  criticalBonusOverride?: number
): SliceScoreResult {
  const mult = normalizeMultiplier(scoreMultiplier);
  const rawBase = Math.max(1, Math.floor(basePoints));
  const rawCrit = isCritical
    ? Math.max(0, Math.floor(criticalBonusOverride ?? CRITICAL_SLICE_CONFIG.bonusPoints))
    : 0;

  const baseAwarded = rawBase * mult;
  const criticalBonus = rawCrit * mult;
  const pointsAwarded = baseAwarded + criticalBonus;
  const score = state.score + pointsAwarded;
  const isNewBest = score > state.bestScore;
  const bestScore = isNewBest ? score : state.bestScore;

  const newHighScoreTriggered =
    state.startingBestScore > 0 &&
    !state.newHighScoreAnnounced &&
    score > state.startingBestScore;

  const continuing = state.comboTimer > 0 && !state.comboFinalized;
  const comboCount = continuing ? state.comboCount + 1 : 1;

  return {
    next: {
      ...state,
      score,
      bestScore,
      newHighScoreAnnounced: state.newHighScoreAnnounced || newHighScoreTriggered,
      slicedCount: state.slicedCount + 1,
      criticalSlices: state.criticalSlices + (isCritical ? 1 : 0),
      comboCount,
      comboTimer: COMBO_WINDOW_SEC,
      comboLastX: sliceX,
      comboLastY: sliceY,
      comboFinalized: false,
      bestCombo: Math.max(state.bestCombo, comboCount),
      isNewBest: state.isNewBest || isNewBest,
    },
    pointsAwarded,
    baseAwarded,
    criticalBonus,
    multiplierApplied: mult,
    newHighScoreTriggered,
  };
}

export interface ComboFinalizeResult {
  next: ScoreState;
  comboCount: number;
  bonusAwarded: number;
  multiplierApplied: number;
  x: number;
  y: number;
  newHighScoreTriggered: boolean;
}

/**
 * Finalize the active combo streak exactly ONCE and award its bonus points.
 * Double Score applies strictly if the multiplier is active AT finalization.
 * Safe to call repeatedly — subsequent calls are no-ops until new slices occur.
 */
export function finalizeCombo(
  state: ScoreState,
  scoreMultiplier = 1
): ComboFinalizeResult {
  if (state.comboFinalized || state.comboCount === 0) {
    return {
      next: {
        ...state,
        comboCount: 0,
        comboTimer: 0,
        comboFinalized: true,
      },
      comboCount: 0,
      bonusAwarded: 0,
      multiplierApplied: 1,
      x: state.comboLastX,
      y: state.comboLastY,
      newHighScoreTriggered: false,
    };
  }

  const mult = normalizeMultiplier(scoreMultiplier);
  const comboCount = state.comboCount;
  const bonusAwarded = getComboBonus(comboCount) * mult;
  const score = state.score + bonusAwarded;
  const isNewBest = score > state.bestScore;
  const bestScore = isNewBest ? score : state.bestScore;
  const newHighScoreTriggered =
    bonusAwarded > 0 &&
    state.startingBestScore > 0 &&
    !state.newHighScoreAnnounced &&
    score > state.startingBestScore;

  return {
    next: {
      ...state,
      score,
      bestScore,
      newHighScoreAnnounced: state.newHighScoreAnnounced || newHighScoreTriggered,
      comboCount: 0,
      comboTimer: 0,
      comboFinalized: true,
      bestCombo: Math.max(state.bestCombo, comboCount),
      combosOf5Plus: state.combosOf5Plus + (comboCount >= 5 ? 1 : 0),
      isNewBest: state.isNewBest || isNewBest,
    },
    comboCount,
    bonusAwarded,
    multiplierApplied: mult,
    x: state.comboLastX,
    y: state.comboLastY,
    newHighScoreTriggered,
  };
}

/** Interrupt & discard any active combo without granting its bonus. */
export function cancelCombo(state: ScoreState): ScoreState {
  if (state.comboCount === 0 && state.comboTimer <= 0 && state.comboFinalized) {
    return state;
  }
  return {
    ...state,
    comboCount: 0,
    comboTimer: 0,
    comboFinalized: true,
  };
}

export interface RottenPenaltyResult {
  next: ScoreState;
  pointsDeducted: number;
}

/**
 * Apply rotten fruit penalty (-20, score never goes negative, NEVER multiplied).
 * Rotten fruits interrupt any active combo and do not grant combo counts.
 */
export function applyRottenFruitPenalty(
  state: ScoreState,
  penalty = ROTTEN_PENALTY_POINTS
): RottenPenaltyResult {
  const safePenalty = Math.max(0, Math.floor(penalty));
  const nextScore = Math.max(0, state.score - safePenalty);
  const actualDeducted = state.score - nextScore;

  return {
    next: {
      ...state,
      score: nextScore,
      rottenHits: state.rottenHits + 1,
      comboCount: 0,
      comboTimer: 0,
      comboFinalized: true,
    },
    pointsDeducted: actualDeducted,
  };
}

export interface BombPenaltyResult {
  next: ScoreState;
  pointsDeducted: number;
  shieldBlocked: boolean;
}

/**
 * Apply Arcade bomb collision penalty (-50 clamped >= 0, NEVER multiplied).
 * Always cancels the active combo, even when blocked by a Shield.
 */
export function applyArcadeBombPenalty(
  state: ScoreState,
  penalty = 50,
  shieldBlocked = false
): BombPenaltyResult {
  const cancelled = cancelCombo(state);
  if (shieldBlocked) {
    return {
      next: cancelled,
      pointsDeducted: 0,
      shieldBlocked: true,
    };
  }
  const safePenalty = Math.max(0, Math.floor(penalty));
  const nextScore = Math.max(0, cancelled.score - safePenalty);
  const actualDeducted = cancelled.score - nextScore;

  return {
    next: {
      ...cancelled,
      score: nextScore,
      bombPenalties: cancelled.bombPenalties + 1,
    },
    pointsDeducted: actualDeducted,
    shieldBlocked: false,
  };
}

export function tickComboTimer(
  state: ScoreState,
  dt: number,
  scoreMultiplier = 1
): ComboFinalizeResult {
  if (state.comboFinalized || state.comboTimer <= 0) {
    return {
      next: state,
      comboCount: 0,
      bonusAwarded: 0,
      multiplierApplied: 1,
      x: state.comboLastX,
      y: state.comboLastY,
      newHighScoreTriggered: false,
    };
  }
  const nextTimer = state.comboTimer - dt;
  if (nextTimer <= 0) {
    return finalizeCombo(state, scoreMultiplier);
  }
  return {
    next: {
      ...state,
      comboTimer: nextTimer,
    },
    comboCount: 0,
    bonusAwarded: 0,
    multiplierApplied: 1,
    x: state.comboLastX,
    y: state.comboLastY,
    newHighScoreTriggered: false,
  };
}

export interface MissResult {
  next: ScoreState;
  lifeLost: boolean;
  gameOver: boolean;
}

/** Deduct one life when an unsliced fresh fruit exits below the bottom edge. */
export function applyFruitMiss(state: ScoreState): MissResult {
  if (state.lives <= 0) {
    return { next: state, lifeLost: false, gameOver: true };
  }
  const lives = Math.max(0, state.lives - 1);
  return {
    next: {
      ...state,
      lives,
      comboCount: 0,
      comboTimer: 0,
      comboFinalized: true,
    },
    lifeLost: true,
    gameOver: lives === 0,
  };
}

/** Immediately end Classic gameplay on bomb collision (preserving score/best). */
export function applyBombGameOver(state: ScoreState): ScoreState {
  return {
    ...state,
    comboCount: 0,
    comboTimer: 0,
    comboFinalized: true,
  };
}
