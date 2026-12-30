import React, { useEffect, useState } from 'react';
import { Shield, Snowflake, Zap } from 'lucide-react';
import { formatCountdownClock } from '../game/storage';
import type { ActivePowerUpSnapshot, GameModeId, PowerUpKind } from '../game/types';
import { LifeMarkIcon, PauseIcon, SoundIcon } from './HudIcons';
import { IconButton } from './ui';

interface GameHudProps {
  modeId: GameModeId;
  score: number;
  bestScore: number;
  lives: number;
  maxLives: number;
  unlimitedLives: boolean;
  timeRemainingSec: number | null;
  scoreMultiplier: number;
  activePowerUps: ActivePowerUpSnapshot[];
  muted: boolean;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

const POWERUP_BADGE_STYLE: Record<
  PowerUpKind,
  { border: string; bg: string; text: string; bar: string; label: string }
> = {
  freeze: {
    border: 'border-[#38bdf8]/70',
    bg: 'bg-[#082f49]/90',
    text: 'text-[#7dd3fc]',
    bar: 'bg-[#38bdf8]',
    label: 'Freeze',
  },
  frenzy: {
    border: 'border-[#fb923c]/75',
    bg: 'bg-[#431407]/90',
    text: 'text-[#fdba74]',
    bar: 'bg-[#fb923c]',
    label: 'Frenzy',
  },
  'double-score': {
    border: 'border-[#ffbd42]/80',
    bg: 'bg-[#451a03]/90',
    text: 'text-[#fde047]',
    bar: 'bg-[#ffbd42]',
    label: '2×',
  },
  shield: {
    border: 'border-[#34d399]/75',
    bg: 'bg-[#022c22]/90',
    text: 'text-[#6ee7b7]',
    bar: 'bg-[#34d399]',
    label: 'Shield',
  },
  'extra-time': {
    border: 'border-[#c084fc]/70',
    bg: 'bg-[#2e1065]/90',
    text: 'text-[#d8b4fe]',
    bar: 'bg-[#c084fc]',
    label: '+10s',
  },
};

export const GameHud: React.FC<GameHudProps> = ({
  modeId,
  score,
  bestScore,
  lives,
  maxLives,
  unlimitedLives,
  timeRemainingSec,
  scoreMultiplier,
  activePowerUps,
  muted,
  onTogglePause,
  onToggleMute,
}) => {
  const lostCount = Math.max(0, maxLives - lives);
  const roundedScore = Math.round(score);
  const [popKey, setPopKey] = useState(0);

  useEffect(() => {
    if (roundedScore > 0) {
      setPopKey((k) => k + 1);
    }
  }, [roundedScore]);

  const isTimed = timeRemainingSec !== null;
  const isFinalTen = isTimed && timeRemainingSec <= 10 && timeRemainingSec > 0;
  const isFinalThree = isTimed && timeRemainingSec <= 3 && timeRemainingSec > 0;

  return (
    <div className="absolute inset-0 z-10 flex flex-col justify-between px-4 pt-[max(0.85rem,env(safe-area-inset-top))] pb-[max(0.9rem,env(safe-area-inset-bottom))] pointer-events-none">
      {/* Top row: Score (left), Timed Clock (center), Utility Buttons & Lives (right) */}
      <div className="flex items-start justify-between gap-2">
        {/* Score cluster */}
        <div className="flex flex-col leading-none pt-0.5 min-w-[78px]" aria-live="polite">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#ffbd42]/92 hud-text-shadow">
              Score
            </span>
            {scoreMultiplier > 1 && (
              <span
                data-testid="hud-multiplier"
                className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#ffbd42] text-[#211207] text-[10px] font-extrabold leading-none shadow-[0_1px_0_#9b5a08]"
              >
                {scoreMultiplier}×
              </span>
            )}
          </div>
          <span
            key={popKey}
            data-testid="hud-score"
            className={`text-[2.9rem] leading-[0.98] font-extrabold tabular-nums text-[#fff0d6] hud-stroke mt-0.5 origin-left ${
              popKey > 0 ? 'fsr-score-pop' : ''
            }`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {roundedScore}
          </span>
          {bestScore > 0 && (
            <span className="flex items-center gap-1 text-xs font-bold tracking-wide tabular-nums text-[#fff0d6]/78 hud-text-shadow mt-1">
              <span>Best</span>
              <span aria-hidden="true" className="text-[#ffbd42]/80">·</span>
              <span>{Math.round(bestScore)}</span>
            </span>
          )}
        </div>

        {/* Center clock for Arcade & Time Attack */}
        {isTimed && (
          <div
            data-testid="hud-timer"
            aria-label={`Time remaining: ${Math.ceil(timeRemainingSec)} seconds`}
            className={`flex flex-col items-center leading-none px-3 py-1.5 rounded-[14px] border shadow-[0_3px_10px_rgba(0,0,0,0.45)] transition-colors ${
              isFinalThree
                ? 'bg-[#5c1614]/95 border-[#e84d45]'
                : isFinalTen
                  ? 'bg-[#451a03]/92 border-[#ffbd42]'
                  : 'bg-[#241710]/88 border-[#fff0d6]/20'
            }`}
          >
            <span
              className={`text-[9px] font-extrabold uppercase tracking-[0.14em] ${
                isFinalThree
                  ? 'text-[#fca5a5]'
                  : isFinalTen
                    ? 'text-[#fde047]'
                    : 'text-[#fff0d6]/62'
              }`}
            >
              {modeId === 'arcade' ? 'Arcade' : 'Time'}
            </span>
            <span
              className={`text-[1.95rem] leading-none font-extrabold tabular-nums mt-0.5 ${
                isFinalThree
                  ? 'text-[#fecaca]'
                  : isFinalTen
                    ? 'text-[#ffbd42]'
                    : 'text-[#fff0d6]'
              }`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {formatCountdownClock(timeRemainingSec)}
            </span>
          </div>
        )}

        {/* Top-right controls + Classic lives */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <IconButton
              label={muted ? 'Unmute audio' : 'Mute audio'}
              tabIndex={-1}
              onClick={onToggleMute}
            >
              <SoundIcon muted={muted} />
            </IconButton>
            <IconButton
              label="Pause game"
              tabIndex={-1}
              onClick={onTogglePause}
            >
              <PauseIcon />
            </IconButton>
          </div>

          {!unlimitedLives && maxLives > 0 && (
            <div
              data-testid="hud-lives"
              data-lives={lives}
              role="status"
              aria-label={`Lives remaining: ${lives} of ${maxLives}`}
              className="flex items-center gap-1 pr-0.5"
            >
              {Array.from({ length: maxLives }).map((_, idx) => (
                <LifeMarkIcon key={idx} lost={idx < lostCount} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom compact active power-up strip (Arcade only, zero clutter when empty) */}
      {activePowerUps.length > 0 && (
        <div
          data-testid="hud-powerups"
          className="flex flex-wrap items-center justify-center gap-2 pb-0.5"
        >
          {activePowerUps.map((p) => {
            const style = POWERUP_BADGE_STYLE[p.kind];
            const ratio =
              p.remainingSec !== null && p.durationSec
                ? Math.max(0, Math.min(1, p.remainingSec / p.durationSec))
                : 1;
            return (
              <div
                key={p.kind}
                data-powerup-active={p.kind}
                className={`relative overflow-hidden rounded-[12px] px-2.5 py-1.5 border ${style.border} ${style.bg} flex items-center gap-1.5 shadow-[0_3px_10px_rgba(0,0,0,0.42)]`}
              >
                {p.kind === 'freeze' && (
                  <Snowflake className={`w-3.5 h-3.5 shrink-0 ${style.text}`} aria-hidden="true" />
                )}
                {p.kind === 'frenzy' && (
                  <Zap className={`w-3.5 h-3.5 shrink-0 ${style.text}`} aria-hidden="true" />
                )}
                {p.kind === 'shield' && (
                  <Shield className={`w-3.5 h-3.5 shrink-0 ${style.text}`} aria-hidden="true" />
                )}
                <span className={`text-[11px] font-extrabold uppercase tracking-[0.06em] leading-none ${style.text}`}>
                  {style.label}
                </span>
                {p.remainingSec !== null && (
                  <span className="text-[11px] font-bold tabular-nums text-[#fff0d6] leading-none">
                    {p.remainingSec.toFixed(1)}s
                  </span>
                )}
                {p.remainingSec !== null && (
                  <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/40">
                    <div
                      className={`h-full ${style.bar} transition-[width] duration-75`}
                      style={{ width: `${ratio * 100}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
