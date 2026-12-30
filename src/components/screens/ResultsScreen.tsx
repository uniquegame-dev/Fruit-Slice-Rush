import React, { useEffect, useState } from 'react';
import { Award, Coins, Sparkles, Star } from 'lucide-react';
import { getMissionTemplate } from '../../game/dailyMissions';
import { GAME_MODE_CONFIGS } from '../../game/modes';
import { getXpProgressRatio, getXpRequiredForLevel } from '../../game/progression';
import type { SettledRunResult } from '../../game/rewardCalculator';
import { formatPlayDuration } from '../../game/storage';
import type { GameModeId, GameOverReason } from '../../game/types';
import { GameButton, GameModal, StatCard } from '../ui';

interface ResultsScreenProps {
  modeId: GameModeId;
  score: number;
  bestScore: number;
  slicedCount: number;
  bestCombo: number;
  criticalSlices: number;
  powerUpsCollected: number;
  bombPenalties: number;
  fruitsMissed: number;
  accuracyPercent: number;
  elapsedSeconds: number;
  gameOverReason: GameOverReason | null;
  isNewBest: boolean;
  reducedMotion: boolean;
  settlement: SettledRunResult | null;
  onPlayAgain: () => void;
  onChangeMode: () => void;
  onHome: () => void;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  modeId,
  score,
  bestScore,
  slicedCount,
  bestCombo,
  criticalSlices,
  powerUpsCollected,
  bombPenalties,
  fruitsMissed,
  accuracyPercent,
  elapsedSeconds,
  gameOverReason,
  isNewBest,
  reducedMotion,
  settlement,
  onPlayAgain,
  onChangeMode,
  onHome,
}) => {
  const targetScore = Math.max(0, Math.round(score));
  const [displayedScore, setDisplayedScore] = useState(reducedMotion ? targetScore : 0);
  const [skipAnim, setSkipAnim] = useState(reducedMotion);

  useEffect(() => {
    if (skipAnim || reducedMotion || targetScore === 0) {
      setDisplayedScore(targetScore);
      return;
    }

    let rafId = 0;
    const durationMs = 520;
    const startMs = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayedScore(Math.round(targetScore * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetScore, reducedMotion, skipAnim]);

  const modeTitle = GAME_MODE_CONFIGS[modeId].title;
  const heading = gameOverReason === 'time-up' ? "Time's Up!" : 'Game Over';
  const reasonLabel =
    gameOverReason === 'bomb'
      ? 'Bomb Sliced'
      : gameOverReason === 'time-up'
        ? `${modeTitle} Complete`
        : 'Out of Lives';

  const hasRewards = Boolean(settlement && settlement.settled);
  const levelUp = settlement?.levelUpdate;
  const xpPct = levelUp ? Math.round(getXpProgressRatio(levelUp.after) * 100) : 0;
  const xpNext = levelUp ? getXpRequiredForLevel(levelUp.after.level) : 0;

  return (
    <GameModal titleId="results-modal-title" maxWidthClass="max-w-[372px]">
      <div
        className="w-full max-h-[82dvh] flex flex-col items-center overflow-hidden"
        onClick={() => {
          if (!skipAnim && displayedScore < targetScore) {
            setSkipAnim(true);
            setDisplayedScore(targetScore);
          }
        }}
      >
        {/* Pinned header + final score */}
        <div className="shrink-0 w-full flex flex-col items-center gap-1.5 pb-2.5">
          <div className="flex flex-col items-center gap-0.5">
            {isNewBest && (
              <div className="fsr-best-badge inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#ffbd42]">
                <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>New Personal Best</span>
              </div>
            )}

            <h2
              id="results-modal-title"
              className="text-[1.65rem] font-extrabold uppercase tracking-[0.04em] text-[#fff0d6] leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {heading}
            </h2>

            <span
              className={`text-xs font-bold tracking-wide ${
                gameOverReason === 'bomb' ? 'text-[#e84d45]' : 'text-[#fff0d6]/72'
              }`}
            >
              {reasonLabel}
            </span>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#fff0d6]/62">
              Final Score
            </span>
            <span
              data-testid="results-score"
              className="text-[2.85rem] font-extrabold leading-none tabular-nums text-[#fff0d6] hud-text-shadow"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {displayedScore}
            </span>
            <div className="text-[11px] font-semibold text-[#ffbd42] mt-0.5 tabular-nums">
              {modeTitle} Best · {Math.round(bestScore)}
            </div>
          </div>
        </div>

        {/* Scrollable middle section: level-up, rewards & mode stats */}
        <div className="flex-1 min-h-0 w-full overflow-y-auto fsr-scroll flex flex-col items-center gap-2 pr-0.5 py-0.5">
          {/* Level-up banner when player gained level(s) */}
          {hasRewards && levelUp && levelUp.levelsGained > 0 && (
            <div
              data-testid="results-levelup"
              className="w-full rounded-[12px] px-3 py-2 bg-[#ffbd42]/18 border border-[#ffbd42]/55 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4.5 h-4.5 text-[#ffbd42] shrink-0" aria-hidden="true" />
                <div className="text-left leading-tight">
                  <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#ffbd42]">
                    {levelUp.levelsGained > 1 ? `Level Up ×${levelUp.levelsGained}!` : 'Level Up!'}
                  </div>
                  <div className="text-[13px] font-extrabold text-[#fff0d6]">
                    Reached Level {levelUp.after.level}
                  </div>
                </div>
              </div>
              <div className="inline-flex items-center gap-1 text-xs font-extrabold text-[#ffbd42] tabular-nums shrink-0">
                <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                <span>+{levelUp.levelUpCoins}</span>
              </div>
            </div>
          )}

          {/* Persisted Session Reward Breakdown */}
          {hasRewards && settlement && (
            <div
              data-testid="results-rewards"
              className="w-full rounded-[12px] p-2.5 bg-[#241710]/92 border border-[#fff0d6]/14 flex flex-col gap-1.5 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#fff0d6]/72">
                  Rewards Earned
                </span>
              <div className="flex items-center gap-2.5 text-xs font-extrabold tabular-nums">
                <span className="inline-flex items-center gap-1 text-[#ffbd42]">
                  <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                  +{settlement.totalCoinsGranted}
                </span>
                <span className="inline-flex items-center gap-1 text-[#a8d94a]">
                  <Star className="w-3.5 h-3.5" aria-hidden="true" />
                  +{settlement.xp.total} XP
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#fff0d6]/68 tabular-nums">
              {settlement.coins.fromFruits > 0 && <span>Fruits +{settlement.coins.fromFruits}</span>}
              {settlement.coins.fromCriticals > 0 && <span>Crits +{settlement.coins.fromCriticals}</span>}
              {settlement.coins.fromCombos > 0 && <span>Combos +{settlement.coins.fromCombos}</span>}
              {settlement.coins.fromCompletion > 0 && (
                <span>Run +{settlement.coins.fromCompletion}</span>
              )}
              {settlement.coins.fromPersonalBest > 0 && (
                <span className="text-[#ffbd42]">New Best +{settlement.coins.fromPersonalBest}</span>
              )}
              {settlement.achievementCoins > 0 && (
                <span className="text-[#ffbd42]">Badges +{settlement.achievementCoins}</span>
              )}
            </div>

            {/* XP progress bar */}
            {levelUp && (
              <div className="flex flex-col gap-1 pt-0.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.06em] text-[#fff0d6]/65 tabular-nums">
                  <span>LVL {levelUp.after.level}</span>
                  <span>{xpNext > 0 ? `${levelUp.after.xp}/${xpNext} XP` : 'MAX LEVEL'}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#150c07] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#a8d94a]"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>
            )}

            {settlement.newlyUnlockedAchievements.length > 0 && (
              <div className="pt-1 border-t border-[#fff0d6]/10 flex flex-col gap-0.5">
                {settlement.newlyUnlockedAchievements.map((ach) => (
                  <div
                    key={ach.id}
                    className="flex items-center justify-between text-[11px] font-bold text-[#ffbd42]"
                  >
                    <span className="inline-flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {ach.title}
                    </span>
                    <span className="tabular-nums">+{ach.rewardCoins}</span>
                  </div>
                ))}
              </div>
            )}

            {settlement.newlyCompletedMissions.length > 0 && (
              <div className="pt-1 border-t border-[#fff0d6]/10 flex flex-col gap-0.5">
                {settlement.newlyCompletedMissions.map((id) => {
                  const tpl = getMissionTemplate(id);
                  if (!tpl) return null;
                  return (
                    <div key={id} className="text-[11px] font-bold text-[#a8d94a]">
                      Mission Complete: {tpl.title} (claim in Missions)
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Mode-specific session breakdown */}
        {modeId === 'classic' && (
          <div className="w-full grid grid-cols-2 gap-2">
            <StatCard label="Fruits Sliced" value={Math.round(slicedCount)} accent="lime" size="sm" />
            <StatCard
              label="Highest Combo"
              value={bestCombo >= 2 ? `${bestCombo}×` : '—'}
              accent="mango"
              size="sm"
            />
            <StatCard
              label="Critical Slices"
              value={Math.round(criticalSlices)}
              accent="mango"
              size="sm"
            />
            <StatCard
              label="Survival Time"
              value={formatPlayDuration(elapsedSeconds)}
              accent="cream"
              size="sm"
            />
          </div>
        )}

        {modeId === 'arcade' && (
          <div className="w-full grid grid-cols-2 gap-2">
            <StatCard label="Fruits Sliced" value={Math.round(slicedCount)} accent="lime" size="sm" />
            <StatCard
              label="Highest Combo"
              value={bestCombo >= 2 ? `${bestCombo}×` : '—'}
              accent="mango"
              size="sm"
            />
            <StatCard
              label="Critical Slices"
              value={Math.round(criticalSlices)}
              accent="mango"
              size="sm"
            />
            <StatCard
              label="Power-ups"
              value={Math.round(powerUpsCollected)}
              accent="lime"
              size="sm"
            />
            <StatCard
              label="Bomb Hits"
              value={Math.round(bombPenalties)}
              accent={bombPenalties > 0 ? 'danger' : 'cream'}
              size="sm"
            />
            <StatCard
              label="Duration"
              value={formatPlayDuration(elapsedSeconds)}
              accent="cream"
              size="sm"
            />
          </div>
        )}

        {modeId === 'time-attack' && (
          <div className="w-full grid grid-cols-2 gap-2">
            <StatCard
              label="Accuracy"
              value={`${accuracyPercent.toFixed(1)}%`}
              accent="lime"
              size="sm"
            />
            <StatCard
              label="Fruits Sliced"
              value={Math.round(slicedCount)}
              accent="cream"
              size="sm"
            />
            <StatCard
              label="Fruits Missed"
              value={Math.round(fruitsMissed)}
              accent={fruitsMissed > 0 ? 'danger' : 'lime'}
              size="sm"
            />
            <StatCard
              label="Highest Combo"
              value={bestCombo >= 2 ? `${bestCombo}×` : '—'}
              accent="mango"
              size="sm"
            />
            <div className="col-span-2">
              <StatCard
                label="Critical Slices"
                value={Math.round(criticalSlices)}
                accent="mango"
                size="sm"
              />
            </div>
          </div>
        )}
        </div>

        {/* Pinned immediate retry, Change Mode & Home actions */}
        <div className="shrink-0 w-full flex flex-col gap-2 pt-2.5 mt-2 border-t border-[#fff0d6]/12">
          <GameButton data-start="true" variant="primary" size="md" fullWidth onClick={onPlayAgain}>
            Play Again
          </GameButton>
          <div className="grid grid-cols-2 gap-2">
            <GameButton variant="secondary" size="sm" fullWidth onClick={onChangeMode}>
              Change Mode
            </GameButton>
            <GameButton variant="secondary" size="sm" fullWidth onClick={onHome}>
              Home
            </GameButton>
          </div>
        </div>
      </div>
    </GameModal>
  );
};
