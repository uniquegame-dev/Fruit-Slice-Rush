import React, { useEffect } from 'react';
import { Award, Coins } from 'lucide-react';
import type { AchievementDefinition } from '../../game/achievements';

interface AchievementToastProps {
  achievement: AchievementDefinition | null;
  onDone: () => void;
}

/**
 * Non-blocking queued achievement toast rendered near the top edge.
 */
export const AchievementToast: React.FC<AchievementToastProps> = ({ achievement, onDone }) => {
  useEffect(() => {
    if (!achievement) return;
    const id = window.setTimeout(onDone, 3100);
    return () => window.clearTimeout(id);
  }, [achievement, onDone]);

  if (!achievement) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="achievement-toast"
      className="pointer-events-none fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-50 w-[min(92vw,340px)] fsr-modal-enter"
    >
      <div className="tropical-panel rounded-[16px] px-3.5 py-2.5 flex items-center gap-3 border-[#ffbd42]/50">
        <div className="w-9 h-9 rounded-[11px] bg-[#ffbd42]/20 border border-[#ffbd42]/45 flex items-center justify-center shrink-0 text-[#ffbd42]">
          <Award className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#ffbd42]">
            Achievement Unlocked
          </div>
          <div className="text-sm font-extrabold text-[#fff0d6] truncate">
            {achievement.title}
          </div>
        </div>
        <div className="inline-flex items-center gap-1 text-xs font-extrabold text-[#ffbd42] tabular-nums shrink-0">
          <Coins className="w-3.5 h-3.5" aria-hidden="true" />
          <span>+{achievement.rewardCoins}</span>
        </div>
      </div>
    </div>
  );
};
