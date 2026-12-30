import React from 'react';
import {
  Award,
  BarChart3,
  Briefcase,
  CalendarCheck,
  HelpCircle,
  Settings,
  ShoppingBag,
  Trophy,
} from 'lucide-react';
import { getXpProgressRatio, getXpRequiredForLevel } from '../../game/progression';
import { SoundIcon, TitleLockup } from '../HudIcons';
import { CoinBadge, GameButton, IconButton } from '../ui';

interface MainMenuProps {
  bestScore: number;
  coins: number;
  level: number;
  xp: number;
  muted: boolean;
  dailyRewardReady: boolean;
  claimableMissionCount: number;
  onPlay: () => void;
  onOpenShop: () => void;
  onOpenCollection: () => void;
  onOpenMissions: () => void;
  onOpenAchievements: () => void;
  onOpenTutorial: () => void;
  onOpenStats: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  bestScore,
  coins,
  level,
  xp,
  muted,
  dailyRewardReady,
  claimableMissionCount,
  onPlay,
  onOpenShop,
  onOpenCollection,
  onOpenMissions,
  onOpenAchievements,
  onOpenTutorial,
  onOpenStats,
  onOpenSettings,
  onToggleMute,
}) => {
  const xpRatio = getXpProgressRatio({ level, xp });
  const xpReq = getXpRequiredForLevel(level);
  const missionsAlert = dailyRewardReady || claimableMissionCount > 0;

  return (
    <div className="fsr-screen-enter absolute inset-0 z-20 flex flex-col items-center justify-between px-4 sm:px-5 pt-[max(0.85rem,env(safe-area-inset-top))] pb-[max(0.85rem,env(safe-area-inset-bottom))] pointer-events-none">
      {/* Top progression bar: Level/XP + Coins + Audio & Settings */}
      <div className="w-full flex items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex flex-col gap-0.5 min-w-[92px]">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.06em] hud-text-shadow">
              <span className="text-[#ffbd42]">LVL {level}</span>
              <span className="text-[#fff0d6]/62 tabular-nums">
                {xpReq > 0 ? `${xp}/${xpReq}` : 'MAX'}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Player level XP progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(xpRatio * 100)}
              className="w-full h-1.5 rounded-full bg-[#1a100a]/85 border border-[#fff0d6]/16 overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-[#a8d94a]"
                style={{ width: `${Math.max(4, Math.round(xpRatio * 100))}%` }}
              />
            </div>
          </div>

          <CoinBadge coins={coins} size="sm" />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <IconButton
            label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={onToggleMute}
          >
            <SoundIcon muted={muted} />
          </IconButton>
          <IconButton label="Open settings" onClick={onOpenSettings}>
            <Settings className="w-5 h-5" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      {/* Center focal lockup + primary Play button */}
      <div className="flex flex-col items-center gap-3.5 -mt-2 w-full max-w-[296px] pointer-events-auto">
        <TitleLockup />

        <div className="flex items-center gap-1.5 text-xs font-bold text-[#ffbd42] hud-text-shadow tabular-nums -mt-1">
          <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Classic Best · {Math.round(bestScore)}</span>
        </div>

        <GameButton
          data-start="true"
          variant="primary"
          size="lg"
          fullWidth
          className="max-w-[244px]"
          onClick={onPlay}
        >
          Play
        </GameButton>

        {/* Compact 2×2 progression navigation grid */}
        <div className="w-full grid grid-cols-2 gap-2 pt-0.5">
          <GameButton variant="secondary" size="sm" fullWidth onClick={onOpenShop}>
            <ShoppingBag className="w-4 h-4 shrink-0 text-[#ffbd42]" aria-hidden="true" />
            <span>Shop</span>
          </GameButton>
          <GameButton variant="secondary" size="sm" fullWidth onClick={onOpenCollection}>
            <Briefcase className="w-4 h-4 shrink-0 text-[#a8d94a]" aria-hidden="true" />
            <span>Collection</span>
          </GameButton>
          <GameButton
            variant="secondary"
            size="sm"
            fullWidth
            onClick={onOpenMissions}
            className="relative"
          >
            <CalendarCheck className="w-4 h-4 shrink-0 text-[#a8d94a]" aria-hidden="true" />
            <span>Missions</span>
            {missionsAlert && (
              <span
                aria-label="Reward ready"
                className="w-2 h-2 rounded-full bg-[#ffbd42] shrink-0"
              />
            )}
          </GameButton>
          <GameButton variant="secondary" size="sm" fullWidth onClick={onOpenAchievements}>
            <Award className="w-4 h-4 shrink-0 text-[#ffbd42]" aria-hidden="true" />
            <span>Badges</span>
          </GameButton>
        </div>

        {/* Quiet utility links preserving Phase 04 Guide & Stats access */}
        <div className="flex items-center justify-center gap-5 pt-0.5">
          <button
            type="button"
            onClick={onOpenTutorial}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#fff0d6]/78 hover:text-[#fff0d6] hud-text-shadow cursor-pointer py-1 px-1.5"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#a8d94a]" aria-hidden="true" />
            <span>Guide</span>
          </button>
          <button
            type="button"
            onClick={onOpenStats}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#fff0d6]/78 hover:text-[#fff0d6] hud-text-shadow cursor-pointer py-1 px-1.5"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#ffbd42]" aria-hidden="true" />
            <span>Stats</span>
          </button>
        </div>
      </div>

      {/* Single borderless control hint in bottom safe margin */}
      <p className="text-[11px] font-semibold text-[#fff0d6]/72 hud-text-shadow text-center tracking-wide">
        Swipe to slice <span aria-hidden="true">·</span> Esc Pause{' '}
        <span aria-hidden="true">·</span> M Mute
      </p>
    </div>
  );
};
