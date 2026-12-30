export type GamePhase =
  | 'title'
  | 'countdown'
  | 'playing'
  | 'paused'
  | 'gameover'
  | 'restarting';

export type SpawnPattern =
  | 'single'
  | 'double'
  | 'arc'
  | 'shower'
  | 'cross'
  | 'mixed';

export type FruitKind =
  | 'watermelon'
  | 'orange'
  | 'lemon'
  | 'kiwi'
  | 'strawberry'
  | 'apple';

export interface FruitSpec {
  kind: FruitKind;
  label: string;
  baseRadius: number;
  juiceColor: string;
  juiceHighlight: string;
  splatColor: string;
  fleshColor: string;
  seedColor: string;
  points: number;
  weight: number;
  pitchFactor: number;
}

export const FRUIT_CATALOG: Record<FruitKind, FruitSpec> = {
  watermelon: {
    kind: 'watermelon',
    label: 'Watermelon',
    baseRadius: 43,
    juiceColor: '#e11d48',
    juiceHighlight: '#fda4af',
    splatColor: 'rgba(190, 18, 60, 0.48)',
    fleshColor: '#f43f5e',
    seedColor: '#1f1612',
    points: 1,
    weight: 1.0,
    pitchFactor: 0.78,
  },
  orange: {
    kind: 'orange',
    label: 'Orange',
    baseRadius: 34,
    juiceColor: '#f97316',
    juiceHighlight: '#fed7aa',
    splatColor: 'rgba(234, 88, 12, 0.46)',
    fleshColor: '#fb923c',
    seedColor: '#fff7ed',
    points: 1,
    weight: 1.15,
    pitchFactor: 0.98,
  },
  lemon: {
    kind: 'lemon',
    label: 'Lemon',
    baseRadius: 31,
    juiceColor: '#facc15',
    juiceHighlight: '#fef9c3',
    splatColor: 'rgba(234, 179, 8, 0.42)',
    fleshColor: '#fde047',
    seedColor: '#fef3c7',
    points: 1,
    weight: 1.05,
    pitchFactor: 1.18,
  },
  kiwi: {
    kind: 'kiwi',
    label: 'Kiwi',
    baseRadius: 29,
    juiceColor: '#84cc16',
    juiceHighlight: '#d9f99d',
    splatColor: 'rgba(101, 163, 13, 0.42)',
    fleshColor: '#a3e635',
    seedColor: '#1c1917',
    points: 1,
    weight: 1.0,
    pitchFactor: 1.1,
  },
  strawberry: {
    kind: 'strawberry',
    label: 'Strawberry',
    baseRadius: 28,
    juiceColor: '#ef4444',
    juiceHighlight: '#fecaca',
    splatColor: 'rgba(220, 38, 38, 0.44)',
    fleshColor: '#f87171',
    seedColor: '#fde047',
    points: 1,
    weight: 1.1,
    pitchFactor: 1.24,
  },
  apple: {
    kind: 'apple',
    label: 'Green Apple',
    baseRadius: 32,
    juiceColor: '#65a30d',
    juiceHighlight: '#ecfccb',
    splatColor: 'rgba(132, 204, 22, 0.36)',
    fleshColor: '#fefce8',
    seedColor: '#451a03',
    points: 1,
    weight: 1.15,
    pitchFactor: 1.04,
  },
};

export const FRUIT_KINDS: FruitKind[] = [
  'watermelon',
  'orange',
  'lemon',
  'kiwi',
  'strawberry',
  'apple',
];

export const MAX_LIVES = 3;
export const WOOD_BOARD_IMAGE_PATH = '/src/assets/images/dark_wood_board_1798556412459.jpg';

export type GameModeId = 'classic' | 'arcade' | 'time-attack';
export type PowerUpKind =
  | 'freeze'
  | 'frenzy'
  | 'double-score'
  | 'shield'
  | 'extra-time';

export type EntityType = 'fruit' | 'bomb' | 'rotten' | 'powerup';
export type GameOverReason = 'missed' | 'bomb' | 'time-up';
export type DifficultyTier = 'easy' | 'medium' | 'hard';

export const COMBO_BONUSES: Readonly<Record<number, number>> = {
  2: 10,
  3: 30,
  4: 60,
  5: 100,
  6: 150,
};

export const COMBO_WINDOW_SEC = 0.34;
export const ROTTEN_PENALTY_POINTS = 20;
export const ARCADE_BOMB_PENALTY_POINTS = 50;
export const BOMB_BASE_RADIUS = 33;
export const POWERUP_BASE_RADIUS = 32;
export const MAX_ACTIVE_ENTITIES = 12;

export const CRITICAL_SLICE_CONFIG = {
  /** Cut must pass within this fraction of the fruit radius from its center. */
  centerThresholdRatio: 0.28,
  /** Additional bonus points awarded for a precise center cut. */
  bonusPoints: 25,
} as const;

export const ROTTEN_VISUALS = {
  juiceColor: '#645c2a',
  juiceHighlight: '#b0aa66',
  splatColor: 'rgba(66, 58, 26, 0.56)',
  fleshTint: '#8b8352',
} as const;

export interface FruitEntity {
  id: number;
  entityType: EntityType;
  kind: FruitKind;
  powerUpKind?: PowerUpKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  angularVelocity: number;
  sliced: boolean;
  /** Prevents duplicate explosion triggers for bombs. */
  exploded: boolean;
  /** Prevents duplicate critical slice rewards on a fruit. */
  criticalAwarded: boolean;
  /** True once the object has climbed above the bottom spawn boundary. */
  enteredPlayfield: boolean;
  spawnTime: number;
  /** Animated fuse progression for bombs and shimmer phase for power-ups. */
  fusePhase: number;
}

export interface FruitHalf {
  id: number;
  kind: FruitKind;
  rotten: boolean;
  side: 'left' | 'right';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  angularVelocity: number;
  /** Angle of the cut seam in the fruit's local coordinates at spawn. */
  cutAngle: number;
  age: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  speed: number;
}

export interface SliceSlash {
  x: number;
  y: number;
  angle: number;
  length: number;
  color: string;
  critical: boolean;
  age: number;
  maxAge: number;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  age: number;
  maxAge: number;
}

export interface MissMarker {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

export interface FloatingCallout {
  text: string;
  subtext?: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  scale: number;
  age: number;
  maxAge: number;
}

export interface GameBounds {
  width: number;
  height: number;
  dpr: number;
  scale: number;
  gravity: number;
}

export interface ActivePowerUpSnapshot {
  kind: PowerUpKind;
  /** Remaining duration in seconds, or null for until-consumed Shield. */
  remainingSec: number | null;
  durationSec: number | null;
}

export interface HudSnapshot {
  phase: GamePhase;
  modeId: GameModeId;
  score: number;
  bestScore: number;
  lives: number;
  maxLives: number;
  unlimitedLives: boolean;
  timeRemainingSec: number | null;
  maxDurationSec: number | null;
  slicedCount: number;
  bestCombo: number;
  criticalSlices: number;
  rottenHits: number;
  bombPenalties: number;
  powerUpsCollected: number;
  fruitsSpawned: number;
  fruitsMissed: number;
  accuracyPercent: number;
  scoreMultiplier: number;
  shieldActive: boolean;
  activePowerUps: ActivePowerUpSnapshot[];
  difficultyTier: DifficultyTier;
  gameOverReason: GameOverReason | null;
  muted: boolean;
  elapsedSeconds: number;
  isNewBest: boolean;
  sessionId: number;
  countdownLabel: string | null;
  countdownStepIndex: number;
}
