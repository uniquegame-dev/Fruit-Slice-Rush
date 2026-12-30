/**
 * Optional 7-day Daily Reward cycle (Phase 06).
 * Missing a day NEVER erases previously earned progress or resets the cycle.
 * Only one claim is permitted per local calendar day (YYYY-MM-DD).
 */

import { getLocalDateKey } from './dailyMissions';

export const DAILY_REWARD_SCHEDULE: readonly number[] = [
  25,  // Day 1
  40,  // Day 2
  60,  // Day 3
  80,  // Day 4
  100, // Day 5
  125, // Day 6
  200, // Day 7
];

export interface DailyRewardState {
  /** Zero-based index (0..6) of the NEXT reward to claim. */
  nextDayIndex: number;
  /** Local YYYY-MM-DD string of the most recent successful claim, or null. */
  lastClaimDate: string | null;
  totalClaims: number;
}

export function createDefaultDailyRewardState(): DailyRewardState {
  return {
    nextDayIndex: 0,
    lastClaimDate: null,
    totalClaims: 0,
  };
}

export function normalizeDailyRewardState(raw: unknown): DailyRewardState {
  if (!raw || typeof raw !== 'object') return createDefaultDailyRewardState();
  const r = raw as Partial<DailyRewardState>;
  const rawIdx =
    typeof r.nextDayIndex === 'number' && Number.isFinite(r.nextDayIndex)
      ? Math.floor(r.nextDayIndex)
      : 0;
  const cycleLen = DAILY_REWARD_SCHEDULE.length;
  const nextDayIndex = ((rawIdx % cycleLen) + cycleLen) % cycleLen;
  const lastClaimDate =
    typeof r.lastClaimDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.lastClaimDate)
      ? r.lastClaimDate
      : null;
  const totalClaims =
    typeof r.totalClaims === 'number' && Number.isFinite(r.totalClaims) && r.totalClaims >= 0
      ? Math.floor(r.totalClaims)
      : 0;

  return { nextDayIndex, lastClaimDate, totalClaims };
}

export function canClaimDailyReward(
  state: DailyRewardState,
  todayKey: string = getLocalDateKey()
): boolean {
  return state.lastClaimDate !== todayKey;
}

export function getNextDailyRewardCoins(state: DailyRewardState): number {
  return DAILY_REWARD_SCHEDULE[state.nextDayIndex] ?? DAILY_REWARD_SCHEDULE[0];
}

export function claimDailyReward(
  state: DailyRewardState,
  todayKey: string = getLocalDateKey()
): {
  ok: boolean;
  state: DailyRewardState;
  dayNumber: number;
  rewardCoins: number;
  error?: 'already-claimed';
} {
  const safe = normalizeDailyRewardState(state);
  if (!canClaimDailyReward(safe, todayKey)) {
    return {
      ok: false,
      state: safe,
      dayNumber: safe.nextDayIndex + 1,
      rewardCoins: 0,
      error: 'already-claimed',
    };
  }

  const dayNumber = safe.nextDayIndex + 1;
  const rewardCoins = getNextDailyRewardCoins(safe);
  const nextDayIndex = (safe.nextDayIndex + 1) % DAILY_REWARD_SCHEDULE.length;

  return {
    ok: true,
    state: {
      nextDayIndex,
      lastClaimDate: todayKey,
      totalClaims: safe.totalClaims + 1,
    },
    dayNumber,
    rewardCoins,
  };
}
