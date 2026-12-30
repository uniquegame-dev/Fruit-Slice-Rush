/**
 * Versioned Player Progression Save Manager (Schema v3, Phase 06).
 *
 * Preserves all Phase 01–05 localStorage keys:
 *  - fruit-slice-rush:best-score  (Classic personal best)
 *  - fruit-slice-rush:muted       (Audio mute flag)
 *  - fruit-slice-rush:settings
 *  - fruit-slice-rush:stats
 *  - fruit-slice-rush:tutorial
 *
 * Adds:
 *  - fruit-slice-rush:progression (coins, level, xp, cosmetics, achievements,
 *    daily missions, daily rewards, settled session IDs)
 *
 * All mutating writes surface `{ ok: boolean; error?: string }` so UI never
 * falsely reports a successful purchase, reward claim, or import on failure.
 */

import {
  createDefaultAchievementState,
  evaluateAchievements,
  migrateHistoricalAchievements,
  normalizeAchievementState,
  type AchievementDefinition,
  type AchievementState,
} from './achievements';
import {
  DEFAULT_BACKGROUND_ID,
  DEFAULT_BLADE_ID,
  getDefaultOwnedItemIds,
  type BackgroundId,
  type BladeId,
  type CosmeticItemId,
} from './cosmeticCatalog';
import {
  claimDailyMission,
  ensureDailyMissionsForDate,
  getLocalDateKey,
  type DailyMissionState,
  type DailyMissionTemplateId,
} from './dailyMissions';
import {
  claimDailyReward,
  createDefaultDailyRewardState,
  normalizeDailyRewardState,
  type DailyRewardState,
} from './dailyRewards';
import { creditCoins, normalizeCoinBalance } from './economy';
import {
  equipCosmetic,
  normalizeInventory,
  purchaseCosmetic,
  type EquipResult,
  type InventoryState,
  type PurchaseResult,
} from './inventory';
import { normalizeLevelState } from './progression';
import {
  computeSessionSettlement,
  MAX_SETTLED_SESSION_KEYS,
  type SettledRunResult,
} from './rewardCalculator';
import {
  createDefaultSettings,
  createDefaultStats,
  loadSettings,
  loadStats,
  loadTutorialCompleted,
  resetAllStats,
  saveSettings,
  saveStats,
  saveTutorialCompleted,
  STORAGE_KEYS,
  type CompletedRunSummary,
  type GameSettings,
  type PersistentStats,
  type StorageLike,
} from './storage';

export const PROGRESSION_STORAGE_KEY = 'fruit-slice-rush:progression';
export const SAVE_SCHEMA_VERSION = 3;

export interface PlayerProgression {
  version: number;
  coins: number;
  level: number;
  xp: number;
  ownedItemIds: CosmeticItemId[];
  equippedBladeId: BladeId;
  equippedBackgroundId: BackgroundId;
  achievements: AchievementState;
  dailyMissions: DailyMissionState;
  dailyRewards: DailyRewardState;
  settledSessionKeys: string[];
  historicalAchievementMigrated: boolean;
}

export interface SaveResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface ExportedSaveBundle {
  app: 'fruit-slice-rush';
  schemaVersion: number;
  exportedAt: string;
  settings: GameSettings;
  stats: PersistentStats;
  tutorialCompleted: boolean;
  progression: PlayerProgression;
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage environment.
  }
  return null;
}

export function createDefaultProgression(
  todayKey: string = getLocalDateKey()
): PlayerProgression {
  return {
    version: SAVE_SCHEMA_VERSION,
    coins: 0,
    level: 1,
    xp: 0,
    ownedItemIds: getDefaultOwnedItemIds(),
    equippedBladeId: DEFAULT_BLADE_ID,
    equippedBackgroundId: DEFAULT_BACKGROUND_ID,
    achievements: createDefaultAchievementState(),
    dailyMissions: ensureDailyMissionsForDate(null, todayKey),
    dailyRewards: createDefaultDailyRewardState(),
    settledSessionKeys: [],
    historicalAchievementMigrated: true,
  };
}

export function normalizeProgression(
  raw: unknown,
  todayKey: string = getLocalDateKey()
): PlayerProgression {
  if (!raw || typeof raw !== 'object') {
    return createDefaultProgression(todayKey);
  }
  const r = raw as Partial<PlayerProgression>;
  const inv = normalizeInventory({
    coins: r.coins,
    ownedItemIds: r.ownedItemIds,
    equippedBladeId: r.equippedBladeId,
    equippedBackgroundId: r.equippedBackgroundId,
  });
  const lvl = normalizeLevelState(r.level, r.xp);
  const settledSessionKeys = Array.isArray(r.settledSessionKeys)
    ? Array.from(
        new Set(r.settledSessionKeys.filter((k): k is string => typeof k === 'string' && k.length > 0))
      ).slice(-MAX_SETTLED_SESSION_KEYS)
    : [];

  return {
    version: SAVE_SCHEMA_VERSION,
    coins: normalizeCoinBalance(inv.coins),
    level: lvl.level,
    xp: lvl.xp,
    ownedItemIds: inv.ownedItemIds,
    equippedBladeId: inv.equippedBladeId,
    equippedBackgroundId: inv.equippedBackgroundId,
    achievements: normalizeAchievementState(r.achievements),
    dailyMissions: ensureDailyMissionsForDate(r.dailyMissions, todayKey),
    dailyRewards: normalizeDailyRewardState(r.dailyRewards),
    settledSessionKeys,
    historicalAchievementMigrated: Boolean(r.historicalAchievementMigrated),
  };
}

function writeJsonStrict(
  storage: StorageLike | null,
  key: string,
  value: unknown
): SaveResult {
  if (!storage) {
    return { ok: false, error: 'Local storage is unavailable on this device.' };
  }
  try {
    storage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Storage write failed (quota or privacy restriction).';
    return { ok: false, error: message };
  }
}

export function loadProgression(
  storage: StorageLike | null = getBrowserStorage(),
  todayKey: string = getLocalDateKey()
): PlayerProgression {
  const stats = loadStats(storage);
  if (!storage) {
    return createDefaultProgression(todayKey);
  }

  let parsed: unknown = null;
  let hadValidRaw = false;
  try {
    const raw = storage.getItem(PROGRESSION_STORAGE_KEY);
    if (raw) {
      parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        hadValidRaw = true;
      }
    }
  } catch {
    // Recover non-destructively from malformed JSON.
    parsed = null;
  }

  if (!hadValidRaw) {
    const fresh = createDefaultProgression(todayKey);
    // Historical migration: grant qualifying cumulative achievements once from prior stats.
    if (stats.totalFruitsSliced > 0 || stats.totalCriticalSlices > 0 || stats.highestCombo > 0) {
      const migrated = migrateHistoricalAchievements(
        stats,
        fresh.ownedItemIds.length,
        fresh.level
      );
      fresh.achievements = migrated.next;
      fresh.coins = creditCoins(fresh.coins, migrated.coinsAwarded).balance;
    }
    writeJsonStrict(storage, PROGRESSION_STORAGE_KEY, fresh);
    return fresh;
  }

  const normalized = normalizeProgression(parsed, todayKey);
  if (!normalized.historicalAchievementMigrated) {
    const evalRes = evaluateAchievements(normalized.achievements, {
      stats,
      ownedItemCount: normalized.ownedItemIds.length,
      playerLevel: normalized.level,
    });
    normalized.achievements = evalRes.next;
    normalized.coins = creditCoins(normalized.coins, evalRes.coinsAwarded).balance;
    normalized.historicalAchievementMigrated = true;
    writeJsonStrict(storage, PROGRESSION_STORAGE_KEY, normalized);
  }
  return normalized;
}

export function saveProgression(
  progression: PlayerProgression,
  storage: StorageLike | null = getBrowserStorage(),
  todayKey: string = getLocalDateKey()
): SaveResult<PlayerProgression> {
  const normalized = normalizeProgression(progression, todayKey);
  const res = writeJsonStrict(storage, PROGRESSION_STORAGE_KEY, normalized);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true, data: normalized };
}

export function extractInventory(progression: PlayerProgression): InventoryState {
  return {
    coins: progression.coins,
    ownedItemIds: progression.ownedItemIds,
    equippedBladeId: progression.equippedBladeId,
    equippedBackgroundId: progression.equippedBackgroundId,
  };
}

/**
 * Settle a completed gameplay session atomically (best-effort rollback on failure).
 * Duplicate session keys are safely ignored without modifying storage.
 */
export function settleRunAndSave(params: {
  summary: CompletedRunSummary;
  sessionKey: string;
  isCompletedRun: boolean;
  previousBestScore?: number;
  storage?: StorageLike | null;
  todayKey?: string;
}): SaveResult<SettledRunResult> {
  const storage = params.storage ?? getBrowserStorage();
  const todayKey = params.todayKey ?? getLocalDateKey();

  const currentStats = loadStats(storage);
  const currentProgression = loadProgression(storage, todayKey);

  const settled = computeSessionSettlement({
    stats: currentStats,
    progression: currentProgression,
    summary: params.summary,
    sessionKey: params.sessionKey,
    isCompletedRun: params.isCompletedRun,
    previousBestScore: params.previousBestScore,
    todayKey,
  });

  if (!settled.settled) {
    return { ok: true, data: settled };
  }

  if (!storage) {
    return { ok: false, error: 'Local storage is unavailable on this device.' };
  }

  // Backup prior serialized snapshots for rollback if the second write fails.
  let prevStatsRaw: string | null = null;
  let prevBestRaw: string | null = null;
  let prevProgRaw: string | null = null;
  try {
    prevStatsRaw = storage.getItem(STORAGE_KEYS.stats);
    prevBestRaw = storage.getItem(STORAGE_KEYS.bestScore);
    prevProgRaw = storage.getItem(PROGRESSION_STORAGE_KEY);
  } catch {
    // Continue and surface write error if setItem throws.
  }

  const progWrite = writeJsonStrict(storage, PROGRESSION_STORAGE_KEY, settled.progression);
  if (!progWrite.ok) {
    return { ok: false, error: progWrite.error };
  }

  try {
    storage.setItem(STORAGE_KEYS.stats, JSON.stringify(settled.stats));
    storage.setItem(STORAGE_KEYS.bestScore, String(settled.stats.modes.classic.bestScore));
  } catch (err) {
    // Roll back progression write so stats & coins never drift out of sync.
    try {
      if (prevProgRaw !== null) storage.setItem(PROGRESSION_STORAGE_KEY, prevProgRaw);
      else storage.removeItem?.(PROGRESSION_STORAGE_KEY);
      if (prevStatsRaw !== null) storage.setItem(STORAGE_KEYS.stats, prevStatsRaw);
      if (prevBestRaw !== null) storage.setItem(STORAGE_KEYS.bestScore, prevBestRaw);
    } catch {
      // Best-effort rollback only.
    }
    const message = err instanceof Error ? err.message : 'Failed to save run statistics.';
    return { ok: false, error: message };
  }

  return { ok: true, data: settled };
}

/**
 * Purchase a cosmetic item, evaluate Collector achievement, and persist strictly.
 * Never reports success if storage write fails.
 */
export function purchaseCosmeticAndSave(
  itemId: string,
  storage: StorageLike | null = getBrowserStorage(),
  todayKey: string = getLocalDateKey()
): {
  ok: boolean;
  purchase?: PurchaseResult;
  progression: PlayerProgression;
  newlyUnlockedAchievements: AchievementDefinition[];
  error?: string;
} {
  const stats = loadStats(storage);
  const current = loadProgression(storage, todayKey);
  const result = purchaseCosmetic(extractInventory(current), itemId);

  if (!result.ok) {
    return {
      ok: false,
      purchase: result,
      progression: current,
      newlyUnlockedAchievements: [],
      error:
        result.error === 'insufficient-coins'
          ? 'Not enough coins for this item.'
          : result.error === 'already-owned'
            ? 'You already own this item.'
            : 'Invalid cosmetic item.',
    };
  }

  // Evaluate Collector / Level achievements once (never recursive).
  const achEval = evaluateAchievements(current.achievements, {
    stats,
    ownedItemCount: result.state.ownedItemIds.length,
    playerLevel: current.level,
  });

  const nextCoins = creditCoins(result.state.coins, achEval.coinsAwarded).balance;
  const candidate: PlayerProgression = {
    ...current,
    coins: nextCoins,
    ownedItemIds: result.state.ownedItemIds,
    equippedBladeId: result.state.equippedBladeId,
    equippedBackgroundId: result.state.equippedBackgroundId,
    achievements: achEval.next,
  };

  const saved = saveProgression(candidate, storage, todayKey);
  if (!saved.ok || !saved.data) {
    return {
      ok: false,
      progression: current,
      newlyUnlockedAchievements: [],
      error: saved.error ?? 'Could not save purchase to this device.',
    };
  }

  return {
    ok: true,
    purchase: result,
    progression: saved.data,
    newlyUnlockedAchievements: achEval.newlyUnlocked,
  };
}

export function equipCosmeticAndSave(
  itemId: string,
  storage: StorageLike | null = getBrowserStorage(),
  todayKey: string = getLocalDateKey()
): {
  ok: boolean;
  equip?: EquipResult;
  progression: PlayerProgression;
  error?: string;
} {
  const current = loadProgression(storage, todayKey);
  const result = equipCosmetic(extractInventory(current), itemId);
  if (!result.ok) {
    return {
      ok: false,
      equip: result,
      progression: current,
      error: result.error === 'not-owned' ? 'Unlock this item before equipping.' : 'Invalid item.',
    };
  }

  const candidate: PlayerProgression = {
    ...current,
    equippedBladeId: result.state.equippedBladeId,
    equippedBackgroundId: result.state.equippedBackgroundId,
  };

  const saved = saveProgression(candidate, storage, todayKey);
  if (!saved.ok || !saved.data) {
    return {
      ok: false,
      progression: current,
      error: saved.error ?? 'Could not save equipped item.',
    };
  }

  return { ok: true, equip: result, progression: saved.data };
}

export function claimMissionAndSave(
  missionId: DailyMissionTemplateId,
  storage: StorageLike | null = getBrowserStorage(),
  todayKey: string = getLocalDateKey()
): {
  ok: boolean;
  progression: PlayerProgression;
  rewardCoins: number;
  error?: string;
} {
  const current = loadProgression(storage, todayKey);
  const res = claimDailyMission(current.dailyMissions, missionId, todayKey);
  if (!res.ok) {
    return {
      ok: false,
      progression: current,
      rewardCoins: 0,
      error:
        res.error === 'already-claimed'
          ? 'Mission reward already claimed.'
          : res.error === 'incomplete'
            ? 'Complete this mission first.'
            : 'Mission not found.',
    };
  }

  const credited = creditCoins(current.coins, res.rewardCoins);
  const candidate: PlayerProgression = {
    ...current,
    coins: credited.balance,
    dailyMissions: res.state,
  };

  const saved = saveProgression(candidate, storage, todayKey);
  if (!saved.ok || !saved.data) {
    return {
      ok: false,
      progression: current,
      rewardCoins: 0,
      error: saved.error ?? 'Could not save mission claim.',
    };
  }

  return { ok: true, progression: saved.data, rewardCoins: res.rewardCoins };
}

export function claimDailyRewardAndSave(
  storage: StorageLike | null = getBrowserStorage(),
  todayKey: string = getLocalDateKey()
): {
  ok: boolean;
  progression: PlayerProgression;
  dayNumber: number;
  rewardCoins: number;
  error?: string;
} {
  const current = loadProgression(storage, todayKey);
  const res = claimDailyReward(current.dailyRewards, todayKey);
  if (!res.ok) {
    return {
      ok: false,
      progression: current,
      dayNumber: res.dayNumber,
      rewardCoins: 0,
      error: "Today's reward has already been claimed.",
    };
  }

  const credited = creditCoins(current.coins, res.rewardCoins);
  const candidate: PlayerProgression = {
    ...current,
    coins: credited.balance,
    dailyRewards: res.state,
  };

  const saved = saveProgression(candidate, storage, todayKey);
  if (!saved.ok || !saved.data) {
    return {
      ok: false,
      progression: current,
      dayNumber: res.dayNumber,
      rewardCoins: 0,
      error: saved.error ?? 'Could not save daily reward claim.',
    };
  }

  return {
    ok: true,
    progression: saved.data,
    dayNumber: res.dayNumber,
    rewardCoins: res.rewardCoins,
  };
}

/**
 * Reset gameplay statistics ONLY. Preserves coins, XP, level, achievements,
 * owned cosmetics, equipped items, daily missions, and daily rewards.
 */
export function resetStatisticsOnly(
  storage: StorageLike | null = getBrowserStorage()
): PersistentStats {
  return resetAllStats(storage);
}

/**
 * Reset ALL player progression AND statistics (coins, XP, level, achievements,
 * cosmetics, daily missions, daily rewards, stats, best scores).
 * Preserves user audio/accessibility settings and tutorial preference.
 */
export function resetAllProgressionAndStats(
  storage: StorageLike | null = getBrowserStorage(),
  todayKey: string = getLocalDateKey()
): SaveResult<{ stats: PersistentStats; progression: PlayerProgression }> {
  const freshStats = createDefaultStats(0);
  const freshProg = createDefaultProgression(todayKey);

  const progWrite = writeJsonStrict(storage, PROGRESSION_STORAGE_KEY, freshProg);
  if (!progWrite.ok) {
    return { ok: false, error: progWrite.error };
  }

  resetAllStats(storage);
  return { ok: true, data: { stats: freshStats, progression: freshProg } };
}

export function exportSaveBundle(
  storage: StorageLike | null = getBrowserStorage()
): ExportedSaveBundle {
  return {
    app: 'fruit-slice-rush',
    schemaVersion: SAVE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: loadSettings(storage),
    stats: loadStats(storage),
    tutorialCompleted: loadTutorialCompleted(storage),
    progression: loadProgression(storage),
  };
}

export function serializeSaveBundle(
  storage: StorageLike | null = getBrowserStorage()
): string {
  return JSON.stringify(exportSaveBundle(storage), null, 2);
}

export interface SaveImportValidation {
  ok: boolean;
  bundle?: ExportedSaveBundle;
  error?: string;
}

export function validateImportedSaveJson(jsonText: string): SaveImportValidation {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invalid backup format.' };
  }

  const record = parsed as Partial<ExportedSaveBundle>;
  if (record.app !== 'fruit-slice-rush') {
    return { ok: false, error: 'This file is not a Fruit Slice Rush backup.' };
  }
  if (
    typeof record.schemaVersion !== 'number' ||
    !Number.isFinite(record.schemaVersion) ||
    record.schemaVersion < 1 ||
    record.schemaVersion > SAVE_SCHEMA_VERSION
  ) {
    return { ok: false, error: 'Unsupported backup schema version.' };
  }

  const normalizedProg = normalizeProgression(record.progression);
  const rawSettings = record.settings;
  const defaultsSettings = createDefaultSettings();
  const normalizedSettings: GameSettings =
    rawSettings && typeof rawSettings === 'object'
      ? {
          version: SAVE_SCHEMA_VERSION,
          soundEnabled:
            typeof rawSettings.soundEnabled === 'boolean'
              ? rawSettings.soundEnabled
              : defaultsSettings.soundEnabled,
          vibrationEnabled:
            typeof rawSettings.vibrationEnabled === 'boolean'
              ? rawSettings.vibrationEnabled
              : defaultsSettings.vibrationEnabled,
          reducedMotion:
            typeof rawSettings.reducedMotion === 'boolean'
              ? rawSettings.reducedMotion
              : defaultsSettings.reducedMotion,
          vfxQuality:
            rawSettings.vfxQuality === 'low' ||
            rawSettings.vfxQuality === 'medium' ||
            rawSettings.vfxQuality === 'high' ||
            rawSettings.vfxQuality === 'auto'
              ? rawSettings.vfxQuality
              : defaultsSettings.vfxQuality,
        }
      : defaultsSettings;

  // Validate stats safely through temporary in-memory shim.
  const rawStats = record.stats;
  let normalizedStats = createDefaultStats(0);
  if (rawStats && typeof rawStats === 'object') {
    const tempMap = new Map<string, string>();
    tempMap.set(STORAGE_KEYS.stats, JSON.stringify(rawStats));
    const memStorage: StorageLike = {
      getItem: (k) => tempMap.get(k) ?? null,
      setItem: (k, v) => {
        tempMap.set(k, v);
      },
    };
    normalizedStats = loadStats(memStorage);
  }

  return {
    ok: true,
    bundle: {
      app: 'fruit-slice-rush',
      schemaVersion: SAVE_SCHEMA_VERSION,
      exportedAt:
        typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString(),
      settings: normalizedSettings,
      stats: normalizedStats,
      tutorialCompleted: Boolean(record.tutorialCompleted),
      progression: normalizedProg,
    },
  };
}

export function importSaveBundle(
  jsonText: string,
  storage: StorageLike | null = getBrowserStorage()
): SaveResult<ExportedSaveBundle> {
  const validated = validateImportedSaveJson(jsonText);
  if (!validated.ok || !validated.bundle) {
    return { ok: false, error: validated.error };
  }
  if (!storage) {
    return { ok: false, error: 'Local storage is unavailable on this device.' };
  }

  const b = validated.bundle;
  const progWrite = writeJsonStrict(storage, PROGRESSION_STORAGE_KEY, b.progression);
  if (!progWrite.ok) {
    return { ok: false, error: progWrite.error };
  }

  saveStats(b.stats, storage);
  saveSettings(b.settings, storage);
  saveTutorialCompleted(b.tutorialCompleted, storage);
  return { ok: true, data: b };
}
