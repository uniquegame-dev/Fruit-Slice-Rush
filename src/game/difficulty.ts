import type { DifficultyTier, SpawnPattern } from './types';

export interface DifficultyStageConfig {
  timeSeconds: number;
  spawnInterval: number;
  minVolley: number;
  maxVolley: number;
  launchSpeedScale: number;
  horizontalSpeedScale: number;
  bombProbability: number;
  rottenProbability: number;
  patternWeights: Record<SpawnPattern, number>;
}

export interface DifficultyConfig {
  easy: DifficultyStageConfig;
  medium: DifficultyStageConfig;
  hard: DifficultyStageConfig;
  maxActiveObjects: number;
}

/**
 * Configurable balancing curve for Fruit Slice Rush Phase 02.
 * Easy:   0–30s  (1–3 fruits, ~1.5s interval, 5% bomb, 3% rotten)
 * Medium: 30–90s (2–5 fruits, ~1.1s interval, 12% bomb, 6% rotten)
 * Hard:   90s+   (3–7 fruits, ~0.8s interval, max 20% bomb, max 10% rotten)
 */
export const DEFAULT_DIFFICULTY_CONFIG: DifficultyConfig = {
  easy: {
    timeSeconds: 0,
    spawnInterval: 1.5,
    minVolley: 1,
    maxVolley: 3,
    launchSpeedScale: 1.0,
    horizontalSpeedScale: 0.92,
    bombProbability: 0.05,
    rottenProbability: 0.03,
    patternWeights: {
      single: 48,
      double: 30,
      arc: 12,
      cross: 6,
      shower: 2,
      mixed: 2,
    },
  },
  medium: {
    timeSeconds: 30,
    spawnInterval: 1.1,
    minVolley: 2,
    maxVolley: 5,
    launchSpeedScale: 1.08,
    horizontalSpeedScale: 1.08,
    bombProbability: 0.12,
    rottenProbability: 0.06,
    patternWeights: {
      single: 16,
      double: 26,
      arc: 22,
      cross: 16,
      shower: 10,
      mixed: 10,
    },
  },
  hard: {
    timeSeconds: 90,
    spawnInterval: 0.8,
    minVolley: 3,
    maxVolley: 7,
    launchSpeedScale: 1.18,
    horizontalSpeedScale: 1.2,
    bombProbability: 0.2,
    rottenProbability: 0.1,
    patternWeights: {
      single: 6,
      double: 16,
      arc: 22,
      cross: 20,
      shower: 18,
      mixed: 18,
    },
  },
  maxActiveObjects: 12,
};

export interface DifficultyParams {
  tier: DifficultyTier;
  elapsedSeconds: number;
  spawnInterval: number;
  minVolley: number;
  maxVolley: number;
  launchSpeedScale: number;
  horizontalSpeedScale: number;
  bombProbability: number;
  rottenProbability: number;
  patternWeights: Record<SpawnPattern, number>;
  maxActiveObjects: number;
}

const PATTERN_LIST: SpawnPattern[] = [
  'single',
  'double',
  'arc',
  'shower',
  'cross',
  'mixed',
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothStep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function interpolateStage(
  a: DifficultyStageConfig,
  b: DifficultyStageConfig,
  t: number
): Omit<DifficultyStageConfig, 'timeSeconds'> {
  const e = smoothStep(t);
  const patternWeights: Record<SpawnPattern, number> = {
    single: lerp(a.patternWeights.single, b.patternWeights.single, e),
    double: lerp(a.patternWeights.double, b.patternWeights.double, e),
    arc: lerp(a.patternWeights.arc, b.patternWeights.arc, e),
    shower: lerp(a.patternWeights.shower, b.patternWeights.shower, e),
    cross: lerp(a.patternWeights.cross, b.patternWeights.cross, e),
    mixed: lerp(a.patternWeights.mixed, b.patternWeights.mixed, e),
  };

  return {
    spawnInterval: lerp(a.spawnInterval, b.spawnInterval, e),
    minVolley: lerp(a.minVolley, b.minVolley, e),
    maxVolley: lerp(a.maxVolley, b.maxVolley, e),
    launchSpeedScale: lerp(a.launchSpeedScale, b.launchSpeedScale, e),
    horizontalSpeedScale: lerp(a.horizontalSpeedScale, b.horizontalSpeedScale, e),
    bombProbability: lerp(a.bombProbability, b.bombProbability, e),
    rottenProbability: lerp(a.rottenProbability, b.rottenProbability, e),
    patternWeights,
  };
}

/**
 * Manages smooth, pause-safe difficulty progression driven strictly by active
 * elapsed gameplay time.
 */
export class DifficultyManager {
  private readonly config: DifficultyConfig;
  private elapsedActiveSeconds = 0;

  constructor(config: DifficultyConfig = DEFAULT_DIFFICULTY_CONFIG) {
    this.config = config;
  }

  reset(): void {
    this.elapsedActiveSeconds = 0;
  }

  advance(dt: number, isActivePlaying: boolean): void {
    if (!isActivePlaying || dt <= 0) {
      return;
    }
    this.elapsedActiveSeconds += dt;
  }

  getElapsedSeconds(): number {
    return this.elapsedActiveSeconds;
  }

  getTier(elapsedSeconds = this.elapsedActiveSeconds): DifficultyTier {
    if (elapsedSeconds < this.config.medium.timeSeconds) return 'easy';
    if (elapsedSeconds < this.config.hard.timeSeconds) return 'medium';
    return 'hard';
  }

  getParams(elapsedSeconds = this.elapsedActiveSeconds): DifficultyParams {
    const safeTime = Math.max(0, elapsedSeconds);
    const { easy, medium, hard } = this.config;
    const tier = this.getTier(safeTime);

    let blended: Omit<DifficultyStageConfig, 'timeSeconds'>;
    if (safeTime < medium.timeSeconds) {
      const t = safeTime / Math.max(1, medium.timeSeconds - easy.timeSeconds);
      blended = interpolateStage(easy, medium, t);
    } else if (safeTime < hard.timeSeconds) {
      const t = (safeTime - medium.timeSeconds) / Math.max(1, hard.timeSeconds - medium.timeSeconds);
      blended = interpolateStage(medium, hard, t);
    } else {
      // Clamp probabilities and interval firmly at Hard maximums.
      blended = {
        spawnInterval: hard.spawnInterval,
        minVolley: hard.minVolley,
        maxVolley: hard.maxVolley,
        launchSpeedScale: hard.launchSpeedScale,
        horizontalSpeedScale: hard.horizontalSpeedScale,
        bombProbability: hard.bombProbability,
        rottenProbability: hard.rottenProbability,
        patternWeights: { ...hard.patternWeights },
      };
    }

    const minV = Math.max(1, Math.round(blended.minVolley));
    const maxV = Math.max(minV, Math.round(blended.maxVolley));

    return {
      tier,
      elapsedSeconds: safeTime,
      spawnInterval: Math.max(hard.spawnInterval, blended.spawnInterval),
      minVolley: minV,
      maxVolley: maxV,
      launchSpeedScale: blended.launchSpeedScale,
      horizontalSpeedScale: blended.horizontalSpeedScale,
      bombProbability: Math.min(hard.bombProbability, blended.bombProbability),
      rottenProbability: Math.min(hard.rottenProbability, blended.rottenProbability),
      patternWeights: blended.patternWeights,
      maxActiveObjects: this.config.maxActiveObjects,
    };
  }

  pickVolleyCount(params: DifficultyParams, rng: () => number = Math.random): number {
    // Keep very first 4 seconds welcoming with 1–2 fruits.
    if (params.elapsedSeconds < 4) {
      return rng() < 0.72 ? 1 : 2;
    }
    const span = params.maxVolley - params.minVolley + 1;
    const roll = Math.floor(Math.max(0, Math.min(0.9999, rng())) * span);
    return Math.min(params.maxVolley, params.minVolley + roll);
  }

  pickPattern(params: DifficultyParams, rng: () => number = Math.random): SpawnPattern {
    // First volley of a run is always a clean single or double launch.
    if (params.elapsedSeconds < 3.5) {
      return rng() < 0.65 ? 'single' : 'double';
    }
    let total = 0;
    for (let i = 0; i < PATTERN_LIST.length; i++) {
      total += params.patternWeights[PATTERN_LIST[i]];
    }
    let cursor = Math.max(0, Math.min(0.9999, rng())) * total;
    for (let i = 0; i < PATTERN_LIST.length; i++) {
      const p = PATTERN_LIST[i];
      cursor -= params.patternWeights[p];
      if (cursor <= 0) return p;
    }
    return 'single';
  }
}
