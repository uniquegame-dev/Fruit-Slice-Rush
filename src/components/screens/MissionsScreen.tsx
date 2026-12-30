import React, { useState } from 'react';
import { CalendarCheck, Check, Coins, Gift } from 'lucide-react';
import {
  getMissionTemplate,
  type DailyMissionState,
  type DailyMissionTemplateId,
} from '../../game/dailyMissions';
import {
  canClaimDailyReward,
  DAILY_REWARD_SCHEDULE,
  type DailyRewardState,
} from '../../game/dailyRewards';
import { CoinBadge, GameButton, GamePanel, ScreenHeader, ScreenTransition } from '../ui';

interface MissionsScreenProps {
  coins: number;
  dailyMissions: DailyMissionState;
  dailyRewards: DailyRewardState;
  onClaimMission: (missionId: DailyMissionTemplateId) => { ok: boolean; error?: string };
  onClaimDailyReward: () => { ok: boolean; dayNumber?: number; rewardCoins?: number; error?: string };
  onBack: () => void;
}

const DIFF_COLORS = {
  easy: '#a8d94a',
  medium: '#ffbd42',
  hard: '#e84d45',
} as const;

export const MissionsScreen: React.FC<MissionsScreenProps> = ({
  coins,
  dailyMissions,
  dailyRewards,
  onClaimMission,
  onClaimDailyReward,
  onBack,
}) => {
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const rewardReady = canClaimDailyReward(dailyRewards);

  const handleDailyClaim = () => {
    const res = onClaimDailyReward();
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: `Day ${res.dayNumber} reward claimed: +${res.rewardCoins} coins!`,
      });
    } else {
      setFeedback({ kind: 'error', text: res.error ?? 'Could not claim daily reward.' });
    }
  };

  const handleMissionClaim = (id: DailyMissionTemplateId, title: string, amount: number) => {
    const res = onClaimMission(id);
    if (res.ok) {
      setFeedback({ kind: 'ok', text: `${title} claimed: +${amount} coins!` });
    } else {
      setFeedback({ kind: 'error', text: res.error ?? 'Could not claim mission reward.' });
    }
  };

  return (
    <ScreenTransition className="bg-[#20140e]">
      <ScreenHeader
        title="Missions"
        onBack={onBack}
        backLabel="Back to main menu"
        rightSlot={<CoinBadge coins={coins} size="sm" />}
      />

      <div className="flex-1 fsr-scroll flex flex-col gap-3.5 pt-1 pb-4 max-w-[460px] w-full mx-auto">
        {feedback && (
          <div
            role="status"
            className={`text-xs font-bold px-3 py-2 rounded-[12px] ${
              feedback.kind === 'error'
                ? 'bg-[#e84d45]/18 text-[#ffb4af] border border-[#e84d45]/35'
                : 'bg-[#a8d94a]/16 text-[#c9f079] border border-[#a8d94a]/35'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Optional 7-Day Daily Rewards Cycle */}
        <GamePanel className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#ffbd42]" aria-hidden="true" />
              <h2
                className="text-lg font-extrabold uppercase tracking-[0.04em] text-[#fff0d6]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                7-Day Daily Rewards
              </h2>
            </div>
            <span className="text-[11px] font-bold text-[#fff0d6]/62">
              Day {dailyRewards.nextDayIndex + 1} of 7
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {DAILY_REWARD_SCHEDULE.map((amount, idx) => {
              const isCurrent = idx === dailyRewards.nextDayIndex && rewardReady;
              const isClaimedToday =
                !rewardReady &&
                idx === (dailyRewards.nextDayIndex + DAILY_REWARD_SCHEDULE.length - 1) % DAILY_REWARD_SCHEDULE.length;
              const isPast = idx < dailyRewards.nextDayIndex;

              return (
                <div
                  key={idx}
                  data-daily-day={idx + 1}
                  className={`rounded-[10px] py-2 px-0.5 flex flex-col items-center justify-center gap-0.5 border text-center ${
                    isCurrent
                      ? 'bg-[#ffbd42]/20 border-[#ffbd42] text-[#fff0d6]'
                      : isClaimedToday || isPast
                        ? 'bg-[#a8d94a]/14 border-[#a8d94a]/40 text-[#a8d94a]'
                        : 'bg-[#241710] border-[#fff0d6]/12 text-[#fff0d6]/62'
                  }`}
                >
                  <span className="text-[9px] font-extrabold uppercase">D{idx + 1}</span>
                  {isClaimedToday || isPast ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Coins className="w-3 h-3 text-[#ffbd42]" aria-hidden="true" />
                  )}
                  <span className="text-[10px] font-extrabold tabular-nums">{amount}</span>
                </div>
              );
            })}
          </div>

          <GameButton
            data-testid="claim-daily-reward-btn"
            variant={rewardReady ? 'primary' : 'secondary'}
            size="sm"
            fullWidth
            disabled={!rewardReady}
            onClick={handleDailyClaim}
          >
            {rewardReady ? (
              <>
                <Coins className="w-4 h-4" aria-hidden="true" />
                <span>
                  Claim Day {dailyRewards.nextDayIndex + 1} (+{DAILY_REWARD_SCHEDULE[dailyRewards.nextDayIndex]})
                </span>
              </>
            ) : (
              <>
                <CalendarCheck className="w-4 h-4 text-[#a8d94a]" aria-hidden="true" />
                <span>Claimed Today · Come Back Tomorrow</span>
              </>
            )}
          </GameButton>

          <p className="text-[10px] text-[#fff0d6]/55 text-center leading-snug">
            Missing a day never resets your reward cycle. Optional bonus coins only.
          </p>
        </GamePanel>

        {/* Daily Missions */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <h2
              className="text-lg font-extrabold uppercase tracking-[0.04em] text-[#fff0d6]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Daily Missions
            </h2>
            <span className="text-[11px] font-bold text-[#fff0d6]/58 tabular-nums">
              {dailyMissions.dateKey}
            </span>
          </div>

          {dailyMissions.missions.map((slot) => {
            const tpl = getMissionTemplate(slot.id);
            if (!tpl) return null;
            const pct = Math.min(100, Math.round((slot.progress / Math.max(1, slot.target)) * 100));

            return (
              <div
                key={slot.id}
                data-mission-card={slot.id}
                className="tropical-card rounded-[16px] p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-[#fff0d6]">{tpl.title}</span>
                      <span
                        className="text-[10px] font-extrabold uppercase tracking-[0.08em]"
                        style={{ color: DIFF_COLORS[tpl.difficulty] }}
                      >
                        {tpl.difficulty}
                      </span>
                    </div>
                    <p className="text-xs text-[#fff0d6]/70 mt-0.5 leading-snug">
                      {tpl.description}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-extrabold text-[#ffbd42] tabular-nums shrink-0">
                    <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>+{slot.rewardCoins}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="flex-1 h-2 rounded-full bg-[#1a100a] overflow-hidden border border-[#fff0d6]/12">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        slot.completed ? 'bg-[#a8d94a]' : 'bg-[#ffbd42]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-[#fff0d6]/75 tabular-nums shrink-0">
                    {slot.progress}/{slot.target}
                  </span>
                </div>

                {slot.claimed ? (
                  <div className="inline-flex items-center gap-1 text-xs font-extrabold text-[#a8d94a]">
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>Claimed</span>
                  </div>
                ) : slot.completed ? (
                  <GameButton
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => handleMissionClaim(slot.id, tpl.title, slot.rewardCoins)}
                  >
                    Claim +{slot.rewardCoins} Coins
                  </GameButton>
                ) : null}
              </div>
            );
          })}

          <p className="text-[10px] text-[#fff0d6]/52 text-center px-2 leading-snug">
            Missions refresh each local calendar day offline. Because dates are read from your device clock, offline timers are not server-verified.
          </p>
        </section>
      </div>
    </ScreenTransition>
  );
};
