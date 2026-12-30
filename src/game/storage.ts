/**
 * Versioned local persistence layer for Fruit Slice Rush (Schema v2).
 * Maintains strict backward compatibility with Phase 01–04 keys:
 *  - fruit-slice-rush:best-score  (Classic mode personal best)
 *  - fruit-slice-rush:muted       (Audio mute flag)
 *
 * Statistics policy:
 *  Only COMPLETED runs (Out of Lives, Bomb Sliced, or Timer Expired) increment
 *  `totalRuns` and accumulate per-mode stats. Abandoned runs and tutorial visits
 *  never touch cumulative statistics, while any new personal best score earned
 *  during play remains saved immediately.
 */

import type { GameModeId } from './types';

export const STORAGE_KEYS = {
  bestScore: 'fruit-slice-rush:best-score',
  muted: 'fruit-slice-rush:muted',
  settings: 'fruit-slice-rush:settings',
  stats: 'fruit-slice-rush:stats',
  tutorial: 'fruit-slice-rush:tutorial',
} as const;

export const STORAGE_SCHEMA_VERSION = 2;

export type VfxQuality = 'low' | 'medium' | 'high' | 'auto';
export type ConcreteVfxQuality = 'low' | 'medium' | 'high';

export interface GameSettings {
  version: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  reducedMotion: boolean;
  vfxQuality: VfxQuality;
}

export interface ModeStats {
  totalRuns: number;
  bestScore: number;
  totalFruitsSliced: number;
  totalCriticalSlices: number;
  highestCombo: number;
  totalPlayTimeSec: number;
  totalPowerUpsCollected: number;
  totalBombPenalties: number;
  totalFruitsMissed: number;
  bestAccuracyPercent: number;
}

export interface PersistentStats {
  version: number;
  /** Aggregate fields kept synced for quick summary/backward compatibility. */
  totalRuns: number;
  totalFruitsSliced: number;
  totalCriticalSlices: number;
  highestCombo: number;
  /** Classic mode best score (mirrors legacy fruit-slice-rush:best-score). */
  bestScore: number;
  totalPlayTimeSec: number;
  modes: Record<GameModeId, ModeStats>;
}

export interface TutorialState {
  version: number;
  completed: boolean;
}

export interface CompletedRunSummary {
  sessionId: number;
  modeId: GameModeId;
  score: number;
  slicedCount: number;
  criticalSlices: number;
  bestCombo: number;
  activeTimeSec: number;
  powerUpsCollected?: number;
  bombPenalties?: number;
  fruitsMissed?: number;
  accuracyPercent?: number;
  combosOf5Plus?: number;
}

export interface VfxQualityProfile {
  dprCap: number;
  particleMultiplier: number;
  maxActiveParticles: number;
  maxActiveSplats: number;
  maxTrailPoints: number;
  enableBladeGlow: boolean;
  enableShockwaves: boolean;
  enableSlashStreaks: boolean;
  enableEdgeGlow: boolean;
  enableFuseSparks: boolean;
  enableDropShadows: boolean;
}

export const VFX_QUALITY_PROFILES: Readonly<Record<ConcreteVfxQuality, VfxQualityProfile>> = {
  low: {
    dprCap: 1.5,
    particleMultiplier: 0.45,
    maxActiveParticles: 100,
    maxActiveSplats: 8,
    maxTrailPoints: 16,
    enableBladeGlow: false,
    enableShockwaves: false,
    enableSlashStreaks: false,
    enableEdgeGlow: false,
    enableFuseSparks: false,
    enableDropShadows: false,
  },
  medium: {
    dprCap: 2.0,
    particleMultiplier: 0.75,
    maxActiveParticles: 200,
    maxActiveSplats: 12,
    maxTrailPoints: 24,
    enableBladeGlow: true,
    enableShockwaves: true,
    enableSlashStreaks: true,
    enableEdgeGlow: false,
    enableFuseSparks: true,
    enableDropShadows: true,
  },
  high: {
    dprCap: 2.5,
    particleMultiplier: 1.0,
    maxActiveParticles: 280,
    maxActiveSplats: 16,
    maxTrailPoints: 26,
    enableBladeGlow: true,
    enableShockwaves: true,
    enableSlashStreaks: true,
    enableEdgeGlow: true,
    enableFuseSparks: true,
    enableDropShadows: true,
  },
};

export function getVfxQualityProfile(
  quality: VfxQuality,
  autoFallback: ConcreteVfxQuality = 'medium'
): VfxQualityProfile {
  if (quality === 'auto') {
    return VFX_QUALITY_PROFILES[autoFallback] ?? VFX_QUALITY_PROFILES.medium;
  }
  return VFX_QUALITY_PROFILES[quality] ?? VFX_QUALITY_PROFILES.high;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions.
  }
  return null;
}

function toNonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

function toNonNegativeNumber(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return value;
}

function toAccuracyPercent(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.min(100, Math.round(value * 10) / 10);
}

function isVfxQuality(value: unknown): value is VfxQuality {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'auto';
}

export function createDefaultModeStats(bestScore = 0): ModeStats {
  return {
    totalRuns: 0,
    bestScore: toNonNegativeInt(bestScore),
    totalFruitsSliced: 0,
    totalCriticalSlices: 0,
    highestCombo: 0,
    totalPlayTimeSec: 0,
    totalPowerUpsCollected: 0,
    totalBombPenalties: 0,
    totalFruitsMissed: 0,
    bestAccuracyPercent: 0,
  };
}

function normalizeModeStats(raw: unknown, floorBest = 0): ModeStats {
  if (!raw || typeof raw !== 'object') {
    return createDefaultModeStats(floorBest);
  }
  const r = raw as Partial<ModeStats>;
  return {
    totalRuns: toNonNegativeInt(r.totalRuns),
    bestScore: Math.max(toNonNegativeInt(floorBest), toNonNegativeInt(r.bestScore)),
    totalFruitsSliced: toNonNegativeInt(r.totalFruitsSliced),
    totalCriticalSlices: toNonNegativeInt(r.totalCriticalSlices),
    highestCombo: toNonNegativeInt(r.highestCombo),
    totalPlayTimeSec: toNonNegativeNumber(r.totalPlayTimeSec),
    totalPowerUpsCollected: toNonNegativeInt(r.totalPowerUpsCollected),
    totalBombPenalties: toNonNegativeInt(r.totalBombPenalties),
    totalFruitsMissed: toNonNegativeInt(r.totalFruitsMissed),
    bestAccuracyPercent: toAccuracyPercent(r.bestAccuracyPercent),
  };
}

export function createDefaultSettings(): GameSettings {
  return {
    version: STORAGE_SCHEMA_VERSION,
    soundEnabled: true,
    vibrationEnabled: true,
    reducedMotion: false,
    vfxQuality: 'high',
  };
}

export function createDefaultStats(classicBestScore = 0): PersistentStats {
  const safeClassicBest = toNonNegativeInt(classicBestScore);
  return {
    version: STORAGE_SCHEMA_VERSION,
    totalRuns: 0,
    totalFruitsSliced: 0,
    totalCriticalSlices: 0,
    highestCombo: 0,
    bestScore: safeClassicBest,
    totalPlayTimeSec: 0,
    modes: {
      classic: createDefaultModeStats(safeClassicBest),
      arcade: createDefaultModeStats(0),
      'time-attack': createDefaultModeStats(0),
    },
  };
}

function recomputeAggregates(modes: Record<GameModeId, ModeStats>): PersistentStats {
  const list = [modes.classic, modes.arcade, modes['time-attack']];
  return {
    version: STORAGE_SCHEMA_VERSION,
    totalRuns: list.reduce((sum, m) => sum + m.totalRuns, 0),
    totalFruitsSliced: list.reduce((sum, m) => sum + m.totalFruitsSliced, 0),
    totalCriticalSlices: list.reduce((sum, m) => sum + m.totalCriticalSlices, 0),
    highestCombo: Math.max(0, ...list.map((m) => m.highestCombo)),
    bestScore: modes.classic.bestScore,
    totalPlayTimeSec: list.reduce((sum, m) => sum + m.totalPlayTimeSec, 0),
    modes,
  };
}

export function isVibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function readBestScore(
  storage: StorageLike | null = getBrowserStorage(),
  modeId: GameModeId = 'classic'
): number {
  if (!storage) return 0;
  if (modeId !== 'classic') {
    return loadStats(storage).modes[modeId].bestScore;
  }
  try {
    const raw = storage.getItem(STORAGE_KEYS.bestScore);
    if (!raw) return 0;
    const parsed = parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function writeBestScore(
  score: number,
  storage: StorageLike | null = getBrowserStorage(),
  modeId: GameModeId = 'classic'
): void {
  if (!storage) return;
  const safe = toNonNegativeInt(score);
  try {
    if (modeId === 'classic') {
      storage.setItem(STORAGE_KEYS.bestScore, String(safe));
    }
    const stats = loadStats(storage);
    if (safe > stats.modes[modeId].bestScore) {
      const nextModes: Record<GameModeId, ModeStats> = {
        ...stats.modes,
        [modeId]: {
          ...stats.modes[modeId],
          bestScore: safe,
        },
      };
      saveStats(recomputeAggregates(nextModes), storage);
    }
  } catch {
    // Ignore storage quota/privacy errors.
  }
}

export function loadSettings(storage: StorageLike | null = getBrowserStorage()): GameSettings {
  const defaults = createDefaultSettings();
  if (!storage) return defaults;

  let legacyMuted: boolean | null = null;
  try {
    const rawMute = storage.getItem(STORAGE_KEYS.muted);
    if (rawMute === '1') legacyMuted = true;
    else if (rawMute === '0') legacyMuted = false;
  } catch {
    legacyMuted = null;
  }

  let parsed: Partial<GameSettings> | null = null;
  try {
    const raw = storage.getItem(STORAGE_KEYS.settings);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        parsed = data as Partial<GameSettings>;
      }
    }
  } catch {
    parsed = null;
  }

  if (!parsed) {
    return {
      ...defaults,
      soundEnabled: legacyMuted === null ? defaults.soundEnabled : !legacyMuted,
    };
  }

  const soundEnabled =
    typeof parsed.soundEnabled === 'boolean'
      ? parsed.soundEnabled
      : legacyMuted === null
        ? defaults.soundEnabled
        : !legacyMuted;

  return {
    version: STORAGE_SCHEMA_VERSION,
    soundEnabled,
    vibrationEnabled:
      typeof parsed.vibrationEnabled === 'boolean'
        ? parsed.vibrationEnabled
        : defaults.vibrationEnabled,
    reducedMotion:
      typeof parsed.reducedMotion === 'boolean'
        ? parsed.reducedMotion
        : defaults.reducedMotion,
    vfxQuality: isVfxQuality(parsed.vfxQuality) ? parsed.vfxQuality : defaults.vfxQuality,
  };
}

export function saveSettings(
  settings: GameSettings,
  storage: StorageLike | null = getBrowserStorage()
): void {
  if (!storage) return;
  const normalized: GameSettings = {
    version: STORAGE_SCHEMA_VERSION,
    soundEnabled: Boolean(settings.soundEnabled),
    vibrationEnabled: Boolean(settings.vibrationEnabled),
    reducedMotion: Boolean(settings.reducedMotion),
    vfxQuality: isVfxQuality(settings.vfxQuality) ? settings.vfxQuality : 'high',
  };
  try {
    storage.setItem(STORAGE_KEYS.settings, JSON.stringify(normalized));
    storage.setItem(STORAGE_KEYS.muted, normalized.soundEnabled ? '0' : '1');
  } catch {
    // Ignore storage write errors.
  }
}

export function loadStats(storage: StorageLike | null = getBrowserStorage()): PersistentStats {
  let legacyBest = 0;
  if (storage) {
    try {
      const rawLegacy = storage.getItem(STORAGE_KEYS.bestScore);
      const parsed = rawLegacy ? parseInt(rawLegacy, 10) : 0;
      legacyBest = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      legacyBest = 0;
    }
  }

  const defaults = createDefaultStats(legacyBest);
  if (!storage) return defaults;

  try {
    const raw = storage.getItem(STORAGE_KEYS.stats);
    if (!raw) return defaults;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return defaults;

    const record = data as Partial<PersistentStats>;

    // Schema v2: per-mode stats already present.
    if (record.modes && typeof record.modes === 'object') {
      const rawModes = record.modes as Partial<Record<GameModeId, unknown>>;
      const modes: Record<GameModeId, ModeStats> = {
        classic: normalizeModeStats(rawModes.classic, legacyBest),
        arcade: normalizeModeStats(rawModes.arcade, 0),
        'time-attack': normalizeModeStats(rawModes['time-attack'], 0),
      };
      return recomputeAggregates(modes);
    }

    // Schema v1 migration: promote legacy top-level totals cleanly into Classic mode.
    const classicMigrated = createDefaultModeStats(
      Math.max(legacyBest, toNonNegativeInt(record.bestScore))
    );
    classicMigrated.totalRuns = toNonNegativeInt(record.totalRuns);
    classicMigrated.totalFruitsSliced = toNonNegativeInt(record.totalFruitsSliced);
    classicMigrated.totalCriticalSlices = toNonNegativeInt(record.totalCriticalSlices);
    classicMigrated.highestCombo = toNonNegativeInt(record.highestCombo);
    classicMigrated.totalPlayTimeSec = toNonNegativeNumber(record.totalPlayTimeSec);

    const migrated = recomputeAggregates({
      classic: classicMigrated,
      arcade: createDefaultModeStats(0),
      'time-attack': createDefaultModeStats(0),
    });
    saveStats(migrated, storage);
    return migrated;
  } catch {
    // Recover safely from corrupted JSON while preserving legacy best score.
    return defaults;
  }
}

export function saveStats(
  stats: PersistentStats,
  storage: StorageLike | null = getBrowserStorage()
): void {
  if (!storage) return;
  const normalizedModes: Record<GameModeId, ModeStats> = {
    classic: normalizeModeStats(stats.modes?.classic, 0),
    arcade: normalizeModeStats(stats.modes?.arcade, 0),
    'time-attack': normalizeModeStats(stats.modes?.['time-attack'], 0),
  };
  const normalized = recomputeAggregates(normalizedModes);
  try {
    storage.setItem(STORAGE_KEYS.stats, JSON.stringify(normalized));
    storage.setItem(STORAGE_KEYS.bestScore, String(normalized.modes.classic.bestScore));
  } catch {
    // Ignore storage write errors.
  }
}

export function getModeBestScore(stats: PersistentStats, modeId: GameModeId): number {
  return stats.modes[modeId]?.bestScore ?? 0;
}

export function applyCompletedRunToStats(
  current: PersistentStats,
  summary: CompletedRunSummary
): PersistentStats {
  const modeId: GameModeId = summary.modeId in current.modes ? summary.modeId : 'classic';
  const prev = current.modes[modeId];
  const safeScore = toNonNegativeInt(summary.score);
  const safeAccuracy = toAccuracyPercent(summary.accuracyPercent);

  const nextMode: ModeStats = {
    totalRuns: prev.totalRuns + 1,
    bestScore: Math.max(prev.bestScore, safeScore),
    totalFruitsSliced: prev.totalFruitsSliced + toNonNegativeInt(summary.slicedCount),
    totalCriticalSlices: prev.totalCriticalSlices + toNonNegativeInt(summary.criticalSlices),
    highestCombo: Math.max(prev.highestCombo, toNonNegativeInt(summary.bestCombo)),
    totalPlayTimeSec: prev.totalPlayTimeSec + toNonNegativeNumber(summary.activeTimeSec),
    totalPowerUpsCollected:
      prev.totalPowerUpsCollected + toNonNegativeInt(summary.powerUpsCollected),
    totalBombPenalties: prev.totalBombPenalties + toNonNegativeInt(summary.bombPenalties),
    totalFruitsMissed: prev.totalFruitsMissed + toNonNegativeInt(summary.fruitsMissed),
    bestAccuracyPercent: Math.max(prev.bestAccuracyPercent, safeAccuracy),
  };

  return recomputeAggregates({
    ...current.modes,
    [modeId]: nextMode,
  });
}

/**
 * Ensures each completed run session ID can only be recorded once,
 * preventing double-counting on Results screen re-renders.
 */
export class RunStatsGuard {
  private committedIds = new Set<number>();

  commit(
    summary: CompletedRunSummary,
    storage: StorageLike | null = getBrowserStorage()
  ): { stats: PersistentStats; committed: boolean } {
    const current = loadStats(storage);
    if (this.committedIds.has(summary.sessionId)) {
      return { stats: current, committed: false };
    }
    this.committedIds.add(summary.sessionId);
    const updated = applyCompletedRunToStats(current, summary);
    saveStats(updated, storage);
    return { stats: updated, committed: true };
  }

  hasCommitted(sessionId: number): boolean {
    return this.committedIds.has(sessionId);
  }

  resetTracking(): void {
    this.committedIds.clear();
  }
}

export function resetAllStats(
  storage: StorageLike | null = getBrowserStorage()
): PersistentStats {
  const fresh = createDefaultStats(0);
  if (storage) {
    try {
      storage.setItem(STORAGE_KEYS.stats, JSON.stringify(fresh));
      storage.setItem(STORAGE_KEYS.bestScore, '0');
    } catch {
      // Ignore storage errors.
    }
  }
  return fresh;
}

export function loadTutorialCompleted(
  storage: StorageLike | null = getBrowserStorage()
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(STORAGE_KEYS.tutorial);
    if (!raw) return false;
    const data = JSON.parse(raw) as Partial<TutorialState>;
    return Boolean(data && data.completed === true);
  } catch {
    return false;
  }
}

export function saveTutorialCompleted(
  completed: boolean,
  storage: StorageLike | null = getBrowserStorage()
): void {
  if (!storage) return;
  const payload: TutorialState = {
    version: STORAGE_SCHEMA_VERSION,
    completed: Boolean(completed),
  };
  try {
    storage.setItem(STORAGE_KEYS.tutorial, JSON.stringify(payload));
  } catch {
    // Ignore storage errors.
  }
}

export function formatPlayDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

export function formatCountdownClock(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
