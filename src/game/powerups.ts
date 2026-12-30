import {
  POWERUP_BASE_RADIUS,
  type ActivePowerUpSnapshot,
  type FruitEntity,
  type GameBounds,
  type PowerUpKind,
} from './types';

export interface PowerUpSpec {
  kind: PowerUpKind;
  label: string;
  shortLabel: string;
  color: string;
  glowColor: string;
  /** Effect duration in seconds (null for instant or until-consumed effects). */
  durationSec: number | null;
  /** Relative weighted spawn probability. */
  weight: number;
  /** Optional cap on successful activations per run. */
  maxActivationsPerRun: number | null;
}

export const POWERUP_CATALOG: Readonly<Record<PowerUpKind, PowerUpSpec>> = {
  freeze: {
    kind: 'freeze',
    label: 'Freeze',
    shortLabel: 'FREEZE',
    color: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.36)',
    durationSec: 5,
    weight: 22,
    maxActivationsPerRun: null,
  },
  frenzy: {
    kind: 'frenzy',
    label: 'Frenzy',
    shortLabel: 'FRENZY',
    color: '#fb923c',
    glowColor: 'rgba(251, 146, 60, 0.38)',
    durationSec: 6,
    weight: 22,
    maxActivationsPerRun: null,
  },
  'double-score': {
    kind: 'double-score',
    label: 'Double Score',
    shortLabel: '2×',
    color: '#ffbd42',
    glowColor: 'rgba(255, 189, 66, 0.4)',
    durationSec: 8,
    weight: 26,
    maxActivationsPerRun: null,
  },
  shield: {
    kind: 'shield',
    label: 'Shield',
    shortLabel: 'SHIELD',
    color: '#34d399',
    glowColor: 'rgba(52, 211, 153, 0.38)',
    durationSec: null,
    weight: 18,
    maxActivationsPerRun: null,
  },
  'extra-time': {
    kind: 'extra-time',
    label: 'Extra Time',
    shortLabel: '+10S',
    color: '#c084fc',
    glowColor: 'rgba(192, 132, 252, 0.4)',
    durationSec: null,
    weight: 16,
    maxActivationsPerRun: 2,
  },
};

export const POWERUP_KINDS: readonly PowerUpKind[] = [
  'freeze',
  'frenzy',
  'double-score',
  'shield',
  'extra-time',
];

export interface PowerUpSpawnConfig {
  firstDelayMinSec: number;
  firstDelayMaxSec: number;
  repeatDelayMinSec: number;
  repeatDelayMaxSec: number;
  minRemainingTimeToSpawnSec: number;
  freezeTimeScale: number;
  freezeSpawnIntervalScale: number;
  frenzySpawnIntervalScale: number;
  frenzyExtraVolleyCount: number;
  extraTimeSeconds: number;
  maxExtraTimeActivations: number;
}

export const DEFAULT_POWERUP_SPAWN_CONFIG: PowerUpSpawnConfig = {
  firstDelayMinSec: 5,
  firstDelayMaxSec: 8,
  repeatDelayMinSec: 8,
  repeatDelayMaxSec: 12,
  minRemainingTimeToSpawnSec: 3.5,
  freezeTimeScale: 0.4,
  freezeSpawnIntervalScale: 1.65,
  frenzySpawnIntervalScale: 0.55,
  frenzyExtraVolleyCount: 2,
  extraTimeSeconds: 10,
  maxExtraTimeActivations: 2,
};

export interface PowerUpActivationResult {
  activated: boolean;
  kind: PowerUpKind;
  extraTimeGranted: number;
  replacedOpposite: PowerUpKind | null;
  refreshed: boolean;
  shieldAlreadyActive: boolean;
}

/**
 * Deterministic, pause-safe power-up state, stacking, exclusion, and spawning manager.
 * Processing order:
 *  1. Activate new power-up (guarding duplicate entity IDs).
 *  2. Mutual exclusion: Freeze <-> Frenzy replace one another cleanly.
 *  3. Same timed power-up refreshes duration instead of stacking magnitude.
 *  4. Shield stores a single protective charge (never stacks).
 *  5. Extra Time enforces max activations and mode maxDurationSeconds cap.
 */
export class PowerUpManager {
  readonly config: PowerUpSpawnConfig;

  private freezeRemaining = 0;
  private frenzyRemaining = 0;
  private doubleScoreRemaining = 0;
  private shieldActive = false;

  private extraTimeActivations = 0;
  private collectedCount = 0;
  private nextSpawnDelay = 6;
  private activatedEntityIds = new Set<number>();

  constructor(config: PowerUpSpawnConfig = DEFAULT_POWERUP_SPAWN_CONFIG) {
    this.config = config;
  }

  reset(rng: () => number = Math.random): void {
    this.freezeRemaining = 0;
    this.frenzyRemaining = 0;
    this.doubleScoreRemaining = 0;
    this.shieldActive = false;
    this.extraTimeActivations = 0;
    this.collectedCount = 0;
    this.activatedEntityIds.clear();
    this.nextSpawnDelay =
      this.config.firstDelayMinSec +
      rng() * (this.config.firstDelayMaxSec - this.config.firstDelayMinSec);
  }

  /** Advance active effect timers strictly during active gameplay (frozen on pause). */
  advance(dt: number, isActivePlaying: boolean): boolean {
    if (!isActivePlaying || dt <= 0) return false;
    const prevFlags = this.getActiveFlagsKey();

    if (this.freezeRemaining > 0) {
      this.freezeRemaining = Math.max(0, this.freezeRemaining - dt);
    }
    if (this.frenzyRemaining > 0) {
      this.frenzyRemaining = Math.max(0, this.frenzyRemaining - dt);
    }
    if (this.doubleScoreRemaining > 0) {
      this.doubleScoreRemaining = Math.max(0, this.doubleScoreRemaining - dt);
    }

    return prevFlags !== this.getActiveFlagsKey();
  }

  private getActiveFlagsKey(): string {
    return `${this.freezeRemaining > 0 ? 1 : 0}${this.frenzyRemaining > 0 ? 1 : 0}${this.doubleScoreRemaining > 0 ? 1 : 0}${this.shieldActive ? 1 : 0}`;
  }

  /** Tick spawn timer and return true when a power-up spawn opportunity is ready. */
  tickSpawnOpportunity(
    dt: number,
    enabled: boolean,
    remainingRunTimeSec: number | null,
    activeEntities: FruitEntity[],
    maxActiveObjects: number,
    rng: () => number = Math.random
  ): boolean {
    if (!enabled || dt <= 0) return false;
    this.nextSpawnDelay -= dt;
    if (this.nextSpawnDelay > 0) return false;

    const reschedule = () => {
      this.nextSpawnDelay =
        this.config.repeatDelayMinSec +
        rng() * (this.config.repeatDelayMaxSec - this.config.repeatDelayMinSec);
    };

    // Enforce: max 1 uncollected power-up on screen.
    if (activeEntities.some((e) => e.entityType === 'powerup' && !e.sliced && !e.exploded)) {
      reschedule();
      return false;
    }

    // Respect object cap.
    if (activeEntities.length >= maxActiveObjects) {
      this.nextSpawnDelay = 1.25;
      return false;
    }

    // Avoid spawning effects too late to be collected before time runs out.
    if (
      remainingRunTimeSec !== null &&
      remainingRunTimeSec < this.config.minRemainingTimeToSpawnSec
    ) {
      reschedule();
      return false;
    }

    reschedule();
    return true;
  }

  /** Weighted random pick excluding Extra Time once its activation cap is reached. */
  pickKind(rng: () => number = Math.random): PowerUpKind {
    const eligible = POWERUP_KINDS.filter((kind) => {
      if (kind === 'extra-time' && this.extraTimeActivations >= this.config.maxExtraTimeActivations) {
        return false;
      }
      return true;
    });
    let total = 0;
    for (let i = 0; i < eligible.length; i++) {
      total += POWERUP_CATALOG[eligible[i]].weight;
    }
    let roll = Math.max(0, Math.min(0.9999, rng())) * total;
    for (let i = 0; i < eligible.length; i++) {
      const k = eligible[i];
      roll -= POWERUP_CATALOG[k].weight;
      if (roll <= 0) return k;
    }
    return eligible[0] ?? 'double-score';
  }

  spawnPowerUpEntity(
    kind: PowerUpKind,
    id: number,
    bounds: GameBounds,
    activeEntities: FruitEntity[],
    elapsedSeconds: number,
    rng: () => number = Math.random
  ): FruitEntity | null {
    const radius = POWERUP_BASE_RADIUS * bounds.scale;
    const sideMargin = Math.max(radius + 22, bounds.width * 0.16);
    const usableWidth = Math.max(80, bounds.width - sideMargin * 2);

    let spawnX = sideMargin + rng() * usableWidth;
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = sideMargin + rng() * usableWidth;
      const clear = activeEntities.every((other) => {
        const minDist = radius + other.radius + 24 * bounds.scale;
        return Math.abs(candidate - other.x) >= minDist;
      });
      if (clear) {
        spawnX = candidate;
        break;
      }
    }

    const spawnY = bounds.height + radius + 20;
    const peakDist = bounds.height * (0.64 + rng() * 0.14) + Math.max(0, spawnY - bounds.height);
    const vy = -Math.sqrt(2 * bounds.gravity * peakDist);
    const timeToPeak = -vy / bounds.gravity;
    const targetApexX =
      spawnX < bounds.width * 0.5
        ? bounds.width * (0.42 + rng() * 0.24)
        : bounds.width * (0.34 + rng() * 0.24);
    const maxVx = bounds.width * 0.34;
    const vx = Math.max(-maxVx, Math.min(maxVx, (targetApexX - spawnX) / Math.max(0.5, timeToPeak)));

    return {
      id,
      entityType: 'powerup',
      kind: 'orange', // Unused for rendering power-ups; keeps FruitEntity non-nullable.
      powerUpKind: kind,
      x: spawnX,
      y: spawnY,
      vx,
      vy,
      radius,
      rotation: (rng() - 0.5) * 0.35,
      angularVelocity: (rng() < 0.5 ? -1 : 1) * (0.45 + rng() * 0.55),
      sliced: false,
      exploded: false,
      criticalAwarded: false,
      enteredPlayfield: false,
      spawnTime: elapsedSeconds,
      fusePhase: rng() * Math.PI * 2,
    };
  }

  /** Activate a power-up with duplicate entity ID protection and stacking rules. */
  activate(
    kind: PowerUpKind,
    entityId: number,
    currentRemainingTimeSec: number | null = null,
    maxDurationSec: number | null = null
  ): PowerUpActivationResult {
    if (this.activatedEntityIds.has(entityId)) {
      return {
        activated: false,
        kind,
        extraTimeGranted: 0,
        replacedOpposite: null,
        refreshed: false,
        shieldAlreadyActive: false,
      };
    }

    this.activatedEntityIds.add(entityId);
    this.collectedCount += 1;

    switch (kind) {
      case 'freeze': {
        const refreshed = this.freezeRemaining > 0;
        const replacedOpposite = this.frenzyRemaining > 0 ? 'frenzy' : null;
        this.frenzyRemaining = 0;
        this.freezeRemaining = POWERUP_CATALOG.freeze.durationSec ?? 5;
        return {
          activated: true,
          kind,
          extraTimeGranted: 0,
          replacedOpposite,
          refreshed,
          shieldAlreadyActive: false,
        };
      }

      case 'frenzy': {
        const refreshed = this.frenzyRemaining > 0;
        const replacedOpposite = this.freezeRemaining > 0 ? 'freeze' : null;
        this.freezeRemaining = 0;
        this.frenzyRemaining = POWERUP_CATALOG.frenzy.durationSec ?? 6;
        return {
          activated: true,
          kind,
          extraTimeGranted: 0,
          replacedOpposite,
          refreshed,
          shieldAlreadyActive: false,
        };
      }

      case 'double-score': {
        const refreshed = this.doubleScoreRemaining > 0;
        this.doubleScoreRemaining = POWERUP_CATALOG['double-score'].durationSec ?? 8;
        return {
          activated: true,
          kind,
          extraTimeGranted: 0,
          replacedOpposite: null,
          refreshed,
          shieldAlreadyActive: false,
        };
      }

      case 'shield': {
        const already = this.shieldActive;
        this.shieldActive = true; // Single charge — never stacks.
        return {
          activated: true,
          kind,
          extraTimeGranted: 0,
          replacedOpposite: null,
          refreshed: already,
          shieldAlreadyActive: already,
        };
      }

      case 'extra-time': {
        if (this.extraTimeActivations >= this.config.maxExtraTimeActivations) {
          return {
            activated: false,
            kind,
            extraTimeGranted: 0,
            replacedOpposite: null,
            refreshed: false,
            shieldAlreadyActive: false,
          };
        }
        this.extraTimeActivations += 1;
        const baseGrant = this.config.extraTimeSeconds;
        // Total session time cap is enforced by engine (60s start + 2x10s = 80s max);
        // when maxDurationSec is supplied, clamp grant so remaining never exceeds cap.
        const granted =
          currentRemainingTimeSec !== null && maxDurationSec !== null
            ? Math.max(0, Math.min(baseGrant, maxDurationSec - currentRemainingTimeSec))
            : baseGrant;
        return {
          activated: true,
          kind,
          extraTimeGranted: granted,
          replacedOpposite: null,
          refreshed: false,
          shieldAlreadyActive: false,
        };
      }
    }
  }

  /** Consume Shield charge on Arcade bomb contact. Returns true if bomb penalty was blocked. */
  consumeShield(): boolean {
    if (!this.shieldActive) return false;
    this.shieldActive = false;
    return true;
  }

  isFreezeActive(): boolean {
    return this.freezeRemaining > 0;
  }

  isFrenzyActive(): boolean {
    return this.frenzyRemaining > 0;
  }

  isDoubleScoreActive(): boolean {
    return this.doubleScoreRemaining > 0;
  }

  isShieldActive(): boolean {
    return this.shieldActive;
  }

  getTimeScale(): number {
    return this.freezeRemaining > 0 ? this.config.freezeTimeScale : 1;
  }

  getSpawnIntervalScale(): number {
    if (this.freezeRemaining > 0) return this.config.freezeSpawnIntervalScale;
    if (this.frenzyRemaining > 0) return this.config.frenzySpawnIntervalScale;
    return 1;
  }

  getExtraVolleyCount(): number {
    return this.frenzyRemaining > 0 ? this.config.frenzyExtraVolleyCount : 0;
  }

  shouldSuppressHazardSpawning(): boolean {
    return this.frenzyRemaining > 0;
  }

  getScoreMultiplier(): number {
    return this.doubleScoreRemaining > 0 ? 2 : 1;
  }

  getCollectedCount(): number {
    return this.collectedCount;
  }

  getExtraTimeActivations(): number {
    return this.extraTimeActivations;
  }

  getRemainingDurations(): {
    freeze: number;
    frenzy: number;
    doubleScore: number;
  } {
    return {
      freeze: this.freezeRemaining,
      frenzy: this.frenzyRemaining,
      doubleScore: this.doubleScoreRemaining,
    };
  }

  getActiveSnapshots(): ActivePowerUpSnapshot[] {
    const list: ActivePowerUpSnapshot[] = [];
    if (this.freezeRemaining > 0) {
      list.push({
        kind: 'freeze',
        remainingSec: this.freezeRemaining,
        durationSec: POWERUP_CATALOG.freeze.durationSec ?? 5,
      });
    }
    if (this.frenzyRemaining > 0) {
      list.push({
        kind: 'frenzy',
        remainingSec: this.frenzyRemaining,
        durationSec: POWERUP_CATALOG.frenzy.durationSec ?? 6,
      });
    }
    if (this.doubleScoreRemaining > 0) {
      list.push({
        kind: 'double-score',
        remainingSec: this.doubleScoreRemaining,
        durationSec: POWERUP_CATALOG['double-score'].durationSec ?? 8,
      });
    }
    if (this.shieldActive) {
      list.push({
        kind: 'shield',
        remainingSec: null,
        durationSec: null,
      });
    }
    return list;
  }
}
