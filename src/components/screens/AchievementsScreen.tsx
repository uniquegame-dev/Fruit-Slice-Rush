import React from 'react';
import {
  Apple,
  Check,
  Clock,
  Coins,
  Crown,
  Flame,
  Palette,
  Shield,
  Sparkles,
  Star,
  Target,
  Zap,
} from 'lucide-react';
import {
  ACHIEVEMENT_CATALOG,
  getAchievementProgress,
  type AchievementIconKey,
  type AchievementState,
} from '../../game/achievements';
import type { PersistentStats } from '../../game/storage';
import { CoinBadge, GamePanel, ScreenHeader, ScreenTransition } from '../ui';

interface AchievementsScreenProps {
  coins: number;
  achievementState: AchievementState;
  stats: PersistentStats;
  ownedItemCount: number;
  playerLevel: number;
  onBack: () => void;
}

function renderAchievementIcon(icon: AchievementIconKey, completed: boolean) {
  const cls = `w-5 h-5 ${completed ? 'text-[#ffbd42]' : 'text-[#fff0d6]/56'}`;
  switch (icon) {
    case 'knife':
      return <Sparkles className={cls} aria-hidden="true" />;
    case 'apple':
      return <Apple className={cls} aria-hidden="true" />;
    case 'flame':
      return <Flame className={cls} aria-hidden="true" />;
    case 'crown':
      return <Crown className={cls} aria-hidden="true" />;
    case 'target':
      return <Target className={cls} aria-hidden="true" />;
    case 'zap':
      return <Zap className={cls} aria-hidden="true" />;
    case 'shield':
      return <Shield className={cls} aria-hidden="true" />;
    case 'clock':
      return <Clock className={cls} aria-hidden="true" />;
    case 'palette':
      return <Palette className={cls} aria-hidden="true" />;
    case 'star':
    default:
      return <Star className={cls} aria-hidden="true" />;
  }
}

export const AchievementsScreen: React.FC<AchievementsScreenProps> = ({
  coins,
  achievementState,
  stats,
  ownedItemCount,
  playerLevel,
  onBack,
}) => {
  const completedCount = ACHIEVEMENT_CATALOG.filter((a) =>
    achievementState.completedIds.includes(a.id)
  ).length;
  const overallPct = Math.round((completedCount / ACHIEVEMENT_CATALOG.length) * 100);

  return (
    <ScreenTransition className="bg-[#20140e]">
      <ScreenHeader
        title="Achievements"
        onBack={onBack}
        backLabel="Back to main menu"
        rightSlot={<CoinBadge coins={coins} size="sm" />}
      />

      <div className="flex-1 fsr-scroll flex flex-col gap-3 pt-1 pb-4 max-w-[460px] w-full mx-auto">
        <GamePanel className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#ffbd42]">
              Completion
            </span>
            <span className="text-sm font-extrabold tabular-nums text-[#fff0d6]">
              {completedCount} / {ACHIEVEMENT_CATALOG.length}{' '}
              <span className="text-[#a8d94a]">({overallPct}%)</span>
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#1a100a] overflow-hidden border border-[#fff0d6]/12">
            <div
              className="h-full rounded-full bg-[#ffbd42] transition-[width] duration-300"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </GamePanel>

        <div className="flex flex-col gap-2.5">
          {ACHIEVEMENT_CATALOG.map((def) => {
            const prog = getAchievementProgress(
              def,
              achievementState,
              stats,
              ownedItemCount,
              playerLevel
            );
            const pct = Math.min(100, Math.round((prog.current / Math.max(1, prog.target)) * 100));

            return (
              <div
                key={def.id}
                data-achievement-card={def.id}
                className={`tropical-card rounded-[16px] p-3.5 flex items-start gap-3 ${
                  prog.completed ? 'border-[#ffbd42]/38' : ''
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 border ${
                    prog.completed
                      ? 'bg-[#ffbd42]/18 border-[#ffbd42]/45'
                      : 'bg-[#241710] border-[#fff0d6]/12'
                  }`}
                >
                  {renderAchievementIcon(def.icon, prog.completed)}
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-[#fff0d6] truncate">
                          {def.title}
                        </span>
                        {prog.completed && (
                          <Check className="w-3.5 h-3.5 text-[#a8d94a] shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-xs text-[#fff0d6]/68 leading-snug">{def.description}</p>
                    </div>
                    <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-[#ffbd42] tabular-nums shrink-0">
                      <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{def.rewardCoins}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-[#1a100a] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          prog.completed ? 'bg-[#a8d94a]' : 'bg-[#ffbd42]/80'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold tabular-nums text-[#fff0d6]/68 shrink-0">
                      {prog.completed
                        ? 'Done'
                        : `${prog.current.toLocaleString()}/${prog.target.toLocaleString()}`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ScreenTransition>
  );
};
