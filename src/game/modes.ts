import { DEFAULT_DIFFICULTY_CONFIG, type DifficultyConfig } from './difficulty';
import {
  ARCADE_BOMB_PENALTY_POINTS,
  CRITICAL_SLICE_CONFIG,
  MAX_LIVES,
  ROTTEN_PENALTY_POINTS,
  type GameModeId,
} from './types';

export type { GameModeId };

/**
 * Scoring balance documentation (Phase 05 Audit):
 *
 * Classic mode historically awards:
 *  - Base fruit slice: 1 pt
 *  - Critical slice bonus: +25 pts (25x base fruit value)
 *  - Combo bonuses: 2x:+10, 3x:+30, 4x:+60, 5x:+100, 6x+:+150
 *
 * Classic MUST retain those exact values to protect historical personal bests.
 * Arcade & Time Attack reuse the same shared scoring rules by default for
 * consistency, exposed through explicit mode config fields so future balancing
 * passes can tune them without touching Classic.
 */
export interface ModeScoringRules {
  fruitPointsMultiplier: number;
  criticalBonusPoints: number;
  rottenPenaltyPoints: number;
  bombPenaltyPoints: number;
  allowDoubleScoreMultiplier: boolean;
}

export interface GameModeConfig {
  id: GameModeId;
  title: string;
  subtitle: string;
  shortRule: string;
  details: string[];
  /** Starting countdown duration in seconds, or null for endless Classic. */
  durationSeconds: number | null;
  /** Maximum session duration including Extra Time extensions (or null if endless). */
  maxDurationSeconds: number | null;
  /** Starting lives, or null for unlimited lives. */
  startingLives: number | null;
  missCostsLife: boolean;
  bombBehavior: 'gameover' | 'penalty' | 'disabled';
  rottenEnabled: boolean;
  powerUpsEnabled: boolean;
  difficulty: DifficultyConfig;
  scoring: ModeScoringRules;
}

/**
 * Arcade difficulty curve (60s baseline, up to 80s with 2x Extra Time).
 * Faster pace and richer volleys than Classic since lives are unlimited.
 */
export const ARCADE_DIFFICULTY_CONFIG: DifficultyConfig = {
  easy: {
    timeSeconds: 0,
    spawnInterval: 1.25,
    minVolley: 2,
    maxVolley: 3,
    launchSpeedScale: 1.02,
    horizontalSpeedScale: 0.96,
    bombProbability: 0.08,
    rottenProbability: 0.05,
    patternWeights: {
      single: 16,
      double: 34,
      arc: 24,
      cross: 12,
      shower: 8,
      mixed: 6,
    },
  },
  medium: {
    timeSeconds: 20,
    spawnInterval: 0.95,
    minVolley: 3,
    maxVolley: 5,
    launchSpeedScale: 1.1,
    horizontalSpeedScale: 1.08,
    bombProbability: 0.14,
    rottenProbability: 0.08,
    patternWeights: {
      single: 8,
      double: 20,
      arc: 26,
      cross: 20,
      shower: 14,
      mixed: 12,
    },
  },
  hard: {
    timeSeconds: 45,
    spawnInterval: 0.72,
    minVolley: 3,
    maxVolley: 7,
    launchSpeedScale: 1.18,
    horizontalSpeedScale: 1.18,
    bombProbability: 0.18,
    rottenProbability: 0.1,
    patternWeights: {
      single: 4,
      double: 14,
      arc: 24,
      cross: 22,
      shower: 20,
      mixed: 16,
    },
  },
  maxActiveObjects: 13,
};

/**
 * Time Attack difficulty curve (90s skill-focused slicing).
 * Zero bombs, zero rotten fruits, zero power-ups — pure speed & precision.
 */
export const TIME_ATTACK_DIFFICULTY_CONFIG: DifficultyConfig = {
  easy: {
    timeSeconds: 0,
    spawnInterval: 1.32,
    minVolley: 2,
    maxVolley: 3,
    launchSpeedScale: 1.0,
    horizontalSpeedScale: 0.94,
    bombProbability: 0,
    rottenProbability: 0,
    patternWeights: {
      single: 18,
      double: 36,
      arc: 26,
      cross: 12,
      shower: 8,
      mixed: 0,
    },
  },
  medium: {
    timeSeconds: 30,
    spawnInterval: 0.98,
    minVolley: 2,
    maxVolley: 5,
    launchSpeedScale: 1.08,
    horizontalSpeedScale: 1.08,
    bombProbability: 0,
    rottenProbability: 0,
    patternWeights: {
      single: 8,
      double: 22,
      arc: 28,
      cross: 22,
      shower: 20,
      mixed: 0,
    },
  },
  hard: {
    timeSeconds: 65,
    spawnInterval: 0.76,
    minVolley: 3,
    maxVolley: 6,
    launchSpeedScale: 1.16,
    horizontalSpeedScale: 1.18,
    bombProbability: 0,
    rottenProbability: 0,
    patternWeights: {
      single: 4,
      double: 16,
      arc: 28,
      cross: 26,
      shower: 26,
      mixed: 0,
    },
  },
  maxActiveObjects: 13,
};

export const GAME_MODE_CONFIGS: Readonly<Record<GameModeId, GameModeConfig>> = {
  classic: {
    id: 'classic',
    title: 'Classic',
    subtitle: 'Endless slicing with three lives',
    shortRule: '3 lives',
    details: ['3 lives', 'Bombs end run', 'Rotten -20'],
    durationSeconds: null,
    maxDurationSeconds: null,
    startingLives: MAX_LIVES,
    missCostsLife: true,
    bombBehavior: 'gameover',
    rottenEnabled: true,
    powerUpsEnabled: false,
    difficulty: DEFAULT_DIFFICULTY_CONFIG,
    scoring: {
      fruitPointsMultiplier: 1,
      criticalBonusPoints: CRITICAL_SLICE_CONFIG.bonusPoints,
      rottenPenaltyPoints: ROTTEN_PENALTY_POINTS,
      bombPenaltyPoints: 0,
      allowDoubleScoreMultiplier: false,
    },
  },
  arcade: {
    id: 'arcade',
    title: 'Arcade',
    subtitle: '60s rush packed with power-ups',
    shortRule: '60 sec',
    details: ['Unlimited lives', 'Power-ups', 'Bomb -50'],
    durationSeconds: 60,
    maxDurationSeconds: 80,
    startingLives: null,
    missCostsLife: false,
    bombBehavior: 'penalty',
    rottenEnabled: true,
    powerUpsEnabled: true,
    difficulty: ARCADE_DIFFICULTY_CONFIG,
    scoring: {
      fruitPointsMultiplier: 1,
      criticalBonusPoints: CRITICAL_SLICE_CONFIG.bonusPoints,
      rottenPenaltyPoints: ROTTEN_PENALTY_POINTS,
      bombPenaltyPoints: ARCADE_BOMB_PENALTY_POINTS,
      allowDoubleScoreMultiplier: true,
    },
  },
  'time-attack': {
    id: 'time-attack',
    title: 'Time Attack',
    subtitle: 'Pure speed and accuracy for 90 seconds',
    shortRule: '90 sec',
    details: ['No bombs', 'No rotten', 'Accuracy tracked'],
    durationSeconds: 90,
    maxDurationSeconds: 90,
    startingLives: null,
    missCostsLife: false,
    bombBehavior: 'disabled',
    rottenEnabled: false,
    powerUpsEnabled: false,
    difficulty: TIME_ATTACK_DIFFICULTY_CONFIG,
    scoring: {
      fruitPointsMultiplier: 1,
      criticalBonusPoints: CRITICAL_SLICE_CONFIG.bonusPoints,
      rottenPenaltyPoints: 0,
      bombPenaltyPoints: 0,
      allowDoubleScoreMultiplier: false,
    },
  },
};

export const GAME_MODE_IDS: readonly GameModeId[] = ['classic', 'arcade', 'time-attack'];

export function computeAccuracyPercent(sliced: number, missed: number): number {
  const safeSliced = Math.max(0, Math.floor(sliced));
  const safeMissed = Math.max(0, Math.floor(missed));
  const resolved = safeSliced + safeMissed;
  if (resolved <= 0) return 0;
  return Math.round((safeSliced / resolved) * 1000) / 10;
}

/**
 * Holds the active game mode configuration and provides pure rule queries
 * cleanly decoupled from Canvas rendering and React components.
 */
export class GameModeManager {
  private currentModeId: GameModeId = 'classic';

  constructor(initialMode: GameModeId = 'classic') {
    this.currentModeId = initialMode;
  }

  getModeId(): GameModeId {
    return this.currentModeId;
  }

  getConfig(modeId: GameModeId = this.currentModeId): GameModeConfig {
    return GAME_MODE_CONFIGS[modeId] ?? GAME_MODE_CONFIGS.classic;
  }

  setMode(modeId: GameModeId): GameModeConfig {
    this.currentModeId = modeId in GAME_MODE_CONFIGS ? modeId : 'classic';
    return this.getConfig();
  }

  isTimed(): boolean {
    return this.getConfig().durationSeconds !== null;
  }

  getAllConfigs(): readonly GameModeConfig[] {
    return GAME_MODE_IDS.map((id) => GAME_MODE_CONFIGS[id]);
  }
}
