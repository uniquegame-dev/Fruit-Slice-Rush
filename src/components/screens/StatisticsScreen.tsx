import React, { useState } from 'react';
import { GAME_MODE_CONFIGS, GAME_MODE_IDS } from '../../game/modes';
import { formatPlayDuration, type PersistentStats } from '../../game/storage';
import type { GameModeId } from '../../game/types';
import { GameButton, ScreenHeader, ScreenTransition, StatCard } from '../ui';

interface StatisticsScreenProps {
  stats: PersistentStats;
  initialMode?: GameModeId;
  onBack: () => void;
}

export const StatisticsScreen: React.FC<StatisticsScreenProps> = ({
  stats,
  initialMode = 'classic',
  onBack,
}) => {
  const [selectedMode, setSelectedMode] = useState<GameModeId>(initialMode);
  const modeStats = stats.modes[selectedMode];
  const modeConfig = GAME_MODE_CONFIGS[selectedMode];

  return (
    <ScreenTransition className="bg-[#20140e]">
      <ScreenHeader title="Statistics" onBack={onBack} backLabel="Back to main menu" />

      <div className="flex-1 fsr-scroll flex flex-col justify-between gap-4 pt-1 pb-3 max-w-[440px] w-full mx-auto">
        <div className="flex flex-col gap-3.5">
          {/* Mode filter tabs */}
          <div
            role="tablist"
            aria-label="Filter statistics by mode"
            className="grid grid-cols-3 gap-1.5 p-1 rounded-[14px] bg-[#2c1c14] border border-[#fff0d6]/14"
          >
            {GAME_MODE_IDS.map((modeId) => {
              const active = selectedMode === modeId;
              return (
                <button
                  key={modeId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-stats-tab={modeId}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setSelectedMode(modeId);
                  }}
                  className={`fsr-btn min-h-[42px] px-2 rounded-[10px] text-xs font-extrabold uppercase tracking-[0.06em] cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#ffbd42] text-[#211207] shadow-[0_2px_0_#9b5a08]'
                      : 'text-[#fff0d6]/74 hover:text-[#fff0d6] hover:bg-[#39271d]/80'
                  }`}
                >
                  {GAME_MODE_CONFIGS[modeId].title}
                </button>
              );
            })}
          </div>

          <div className="tropical-panel rounded-[20px] p-5 flex flex-col items-center text-center">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#ffbd42]">
              {modeConfig.title} Best
            </span>
            <span
              data-testid="stats-best-score"
              className="text-[3.75rem] font-extrabold leading-none tabular-nums text-[#fff0d6] mt-1 hud-text-shadow"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {Math.round(modeStats.bestScore)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <StatCard label="Completed Runs" value={modeStats.totalRuns} accent="cream" />
            <StatCard label="Fresh Sliced" value={modeStats.totalFruitsSliced} accent="lime" />
            <StatCard label="Critical Slices" value={modeStats.totalCriticalSlices} accent="mango" />
            <StatCard
              label="Highest Combo"
              value={modeStats.highestCombo >= 2 ? `${modeStats.highestCombo}×` : '—'}
              accent="mango"
            />

            {selectedMode === 'arcade' && (
              <>
                <StatCard
                  label="Power-ups"
                  value={modeStats.totalPowerUpsCollected}
                  accent="lime"
                />
                <StatCard
                  label="Bomb Hits"
                  value={modeStats.totalBombPenalties}
                  accent={modeStats.totalBombPenalties > 0 ? 'danger' : 'cream'}
                />
              </>
            )}

            {selectedMode === 'time-attack' && (
              <>
                <StatCard
                  label="Best Accuracy"
                  value={
                    modeStats.totalRuns > 0
                      ? `${modeStats.bestAccuracyPercent.toFixed(1)}%`
                      : '—'
                  }
                  accent="lime"
                />
                <StatCard
                  label="Fruits Missed"
                  value={modeStats.totalFruitsMissed}
                  accent="cream"
                />
              </>
            )}
          </div>

          <div className="tropical-card rounded-[16px] px-4 py-3.5 flex items-center justify-between gap-3">
            <span className="text-xs font-bold uppercase tracking-[0.09em] text-[#fff0d6]/68">
              Active Time
            </span>
            <span
              className="text-2xl font-extrabold tabular-nums text-[#fff0d6]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {formatPlayDuration(modeStats.totalPlayTimeSec)}
            </span>
          </div>

          <p className="text-xs text-[#fff0d6]/58 leading-relaxed text-center px-2">
            Saved offline on this device per mode. Only completed runs are counted; tutorial and abandoned runs are excluded.
          </p>
        </div>

        <GameButton variant="secondary" size="md" fullWidth onClick={onBack}>
          Back to Menu
        </GameButton>
      </div>
    </ScreenTransition>
  );
};
