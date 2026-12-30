/**
 * Deterministic offline Daily Missions system (Phase 06).
 *
 * NOTE: Offline device-clock-based missions cannot provide server-grade
 * anti-cheat guarantees; changing the local device date/timezone can advance
 * or regenerate daily selections. State updates guard against duplicate claims.
 */

export type MissionDifficulty = 'easy' | 'medium' | 'hard';

export type DailyMissionTemplateId =
  | 'slice-100-fruits'
  | 'critical-10'
  | 'qualifying-3-runs'
  | 'combo-5-three'
  | 'arcade-5-powerups'
  | 'classic-survive-60'
  | 'time-attack-accuracy-80';

export interface DailyMissionTemplate {
  id: DailyMissionTemplateId;
  title: string;
  description: string;
  difficulty: MissionDifficulty;
  target: number;
  rewardCoins: number;
}

export const MISSION_REWARDS_BY_DIFFICULTY: Readonly<Record<MissionDifficulty, number>> = {
  easy: 30,
  medium: 60,
  hard: 100,
};

export const DAILY_MISSION_POOL: readonly DailyMissionTemplate[] = [
  {
    id: 'qualifying-3-runs',
    title: 'Steady Blade',
    description: 'Complete 3 qualifying gameplay runs.',
    difficulty: 'easy',
    target: 3,
    rewardCoins: 30,
  },
  {
    id: 'arcade-5-powerups',
    title: 'Power Seeker',
    description: 'Collect 5 Arcade power-ups.',
    difficulty: 'easy',
    target: 5,
    rewardCoins: 30,
  },
  {
    id: 'slice-100-fruits',
    title: 'Orchard Sweep',
    description: 'Slice 100 fresh fruits.',
    difficulty: 'medium',
    target: 100,
    rewardCoins: 60,
  },
  {
    id: 'critical-10',
    title: 'Sharp Center',
    description: 'Score 10 critical slices.',
    difficulty: 'medium',
    target: 10,
    rewardCoins: 60,
  },
  {
    id: 'classic-survive-60',
    title: 'Endurance Cut',
    description: 'Survive Classic Mode for 60 seconds in one run.',
    difficulty: 'medium',
    target: 60,
    rewardCoins: 60,
  },
  {
    id: 'combo-5-three',
    title: 'Combo Rush',
    description: 'Land 3 finalized combos of 5+ fruits.',
    difficulty: 'hard',
    target: 3,
    rewardCoins: 100,
  },
  {
    id: 'time-attack-accuracy-80',
    title: 'Disciplined Hand',
    description: 'Finish Time Attack with 80%+ accuracy (20+ resolved fruits).',
    difficulty: 'hard',
    target: 1,
    rewardCoins: 100,
  },
];

export interface DailyMissionSlot {
  id: DailyMissionTemplateId;
  progress: number;
  target: number;
  rewardCoins: number;
  completed: boolean;
  claimed: boolean;
}

export interface DailyMissionState {
  dateKey: string;
  missions: DailyMissionSlot[];
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickFromBucket<T>(items: readonly T[], seed: number): T {
  return items[seed % items.length];
}

/**
 * Generates three distinct achievable daily missions deterministically from
 * the local YYYY-MM-DD key: always 1 Easy, 1 Medium, and 1 Hard.
 */
export function generateDailyMissions(dateKey: string): DailyMissionState {
  const seed = hashDateKey(dateKey);
  const easy = DAILY_MISSION_POOL.filter((m) => m.difficulty === 'easy');
  const medium = DAILY_MISSION_POOL.filter((m) => m.difficulty === 'medium');
  const hard = DAILY_MISSION_POOL.filter((m) => m.difficulty === 'hard');

  const chosen = [
    pickFromBucket(easy, seed),
    pickFromBucket(medium, Math.imul(seed ^ 0x9e3779b9, 2654435761) >>> 0),
    pickFromBucket(hard, Math.imul(seed ^ 0x85ebca6b, 2246822519) >>> 0),
  ];

  return {
    dateKey,
    missions: chosen.map((tpl) => ({
      id: tpl.id,
      progress: 0,
      target: tpl.target,
      rewardCoins: tpl.rewardCoins,
      completed: false,
      claimed: false,
    })),
  };
}

export function getMissionTemplate(id: DailyMissionTemplateId): DailyMissionTemplate | undefined {
  return DAILY_MISSION_POOL.find((m) => m.id === id);
}

const VALID_TEMPLATE_IDS = new Set<string>(DAILY_MISSION_POOL.map((m) => m.id));

export function ensureDailyMissionsForDate(
  raw: unknown,
  todayKey: string = getLocalDateKey()
): DailyMissionState {
  if (!raw || typeof raw !== 'object') {
    return generateDailyMissions(todayKey);
  }
  const r = raw as Partial<DailyMissionState>;
  if (r.dateKey !== todayKey || !Array.isArray(r.missions) || r.missions.length !== 3) {
    return generateDailyMissions(todayKey);
  }

  const seen = new Set<string>();
  const normalized: DailyMissionSlot[] = [];

  for (const slot of r.missions) {
    if (!slot || typeof slot !== 'object') return generateDailyMissions(todayKey);
    const s = slot as Partial<DailyMissionSlot>;
    if (typeof s.id !== 'string' || !VALID_TEMPLATE_IDS.has(s.id) || seen.has(s.id)) {
      return generateDailyMissions(todayKey);
    }
    const tpl = getMissionTemplate(s.id as DailyMissionTemplateId);
    if (!tpl) return generateDailyMissions(todayKey);
    seen.add(s.id);
    const progress =
      typeof s.progress === 'number' && Number.isFinite(s.progress) && s.progress >= 0
        ? Math.min(tpl.target, Math.floor(s.progress))
        : 0;
    const completed = Boolean(s.completed) || progress >= tpl.target;
    normalized.push({
      id: tpl.id,
      progress: completed ? tpl.target : progress,
      target: tpl.target,
      rewardCoins: tpl.rewardCoins,
      completed,
      claimed: Boolean(s.claimed) && completed,
    });
  }

  return { dateKey: todayKey, missions: normalized };
}

export interface MissionRunDelta {
  modeId: 'classic' | 'arcade' | 'time-attack';
  slicedCount: number;
  criticalSlices: number;
  combosOf5Plus: number;
  powerUpsCollected: number;
  activeTimeSec: number;
  fruitsMissed: number;
  accuracyPercent: number;
  qualifyingRun: boolean;
}

export function applyRunToDailyMissions(
  state: DailyMissionState,
  run: MissionRunDelta,
  todayKey: string = getLocalDateKey()
): { next: DailyMissionState; newlyCompletedIds: DailyMissionTemplateId[] } {
  const base = ensureDailyMissionsForDate(state, todayKey);
  const newlyCompletedIds: DailyMissionTemplateId[] = [];

  const missions = base.missions.map((slot) => {
    if (slot.completed) return slot;

    let nextProgress = slot.progress;
    switch (slot.id) {
      case 'slice-100-fruits':
        nextProgress += Math.max(0, Math.floor(run.slicedCount));
        break;
      case 'critical-10':
        nextProgress += Math.max(0, Math.floor(run.criticalSlices));
        break;
      case 'qualifying-3-runs':
        if (run.qualifyingRun) nextProgress += 1;
        break;
      case 'combo-5-three':
        nextProgress += Math.max(0, Math.floor(run.combosOf5Plus));
        break;
      case 'arcade-5-powerups':
        if (run.modeId === 'arcade') {
          nextProgress += Math.max(0, Math.floor(run.powerUpsCollected));
        }
        break;
      case 'classic-survive-60':
        if (run.modeId === 'classic') {
          nextProgress = Math.max(nextProgress, Math.floor(run.activeTimeSec));
        }
        break;
      case 'time-attack-accuracy-80':
        if (run.modeId === 'time-attack') {
          const resolved = Math.max(0, Math.floor(run.slicedCount)) + Math.max(0, Math.floor(run.fruitsMissed));
          if (resolved >= 20 && run.accuracyPercent >= 80) {
            nextProgress = 1;
          }
        }
        break;
    }

    const clamped = Math.min(slot.target, nextProgress);
    const completed = clamped >= slot.target;
    if (completed && !slot.completed) {
      newlyCompletedIds.push(slot.id);
    }

    return {
      ...slot,
      progress: clamped,
      completed,
    };
  });

  return {
    next: { dateKey: base.dateKey, missions },
    newlyCompletedIds,
  };
}

export function claimDailyMission(
  state: DailyMissionState,
  missionId: DailyMissionTemplateId,
  todayKey: string = getLocalDateKey()
): {
  ok: boolean;
  state: DailyMissionState;
  rewardCoins: number;
  error?: 'not-found' | 'incomplete' | 'already-claimed';
} {
  const base = ensureDailyMissionsForDate(state, todayKey);
  const idx = base.missions.findIndex((m) => m.id === missionId);
  if (idx === -1) {
    return { ok: false, state: base, rewardCoins: 0, error: 'not-found' };
  }
  const slot = base.missions[idx];
  if (!slot.completed) {
    return { ok: false, state: base, rewardCoins: 0, error: 'incomplete' };
  }
  if (slot.claimed) {
    return { ok: false, state: base, rewardCoins: 0, error: 'already-claimed' };
  }

  const nextMissions = base.missions.slice();
  nextMissions[idx] = { ...slot, claimed: true };
  return {
    ok: true,
    state: { dateKey: base.dateKey, missions: nextMissions },
    rewardCoins: slot.rewardCoins,
  };
}
