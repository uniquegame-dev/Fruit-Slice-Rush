import React, { useState } from 'react';
import { Settings } from 'lucide-react';
import { GAME_MODE_CONFIGS } from '../../game/modes';
import { formatCountdownClock } from '../../game/storage';
import type { GameModeId } from '../../game/types';
import { ConfirmDialog, GameButton, GameModal, StatCard } from '../ui';

interface PauseModalProps {
  modeId: GameModeId;
  score: number;
  bestScore: number;
  slicedCount: number;
  timeRemainingSec: number | null;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onHome: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  modeId,
  score,
  bestScore,
  slicedCount,
  timeRemainingSec,
  onResume,
  onRestart,
  onOpenSettings,
  onHome,
}) => {
  const [confirmAction, setConfirmAction] = useState<'restart' | 'home' | null>(null);
  const modeTitle = GAME_MODE_CONFIGS[modeId].title;

  if (confirmAction === 'restart') {
    return (
      <ConfirmDialog
        title="Restart Run?"
        message="Your current progress will be discarded. Any new personal best is already saved."
        confirmLabel="Restart"
        cancelLabel="Keep Playing"
        onConfirm={() => {
          setConfirmAction(null);
          onRestart();
        }}
        onCancel={() => setConfirmAction(null)}
      />
    );
  }

  if (confirmAction === 'home') {
    return (
      <ConfirmDialog
        title="Return Home?"
        message="Leave this active run? Abandoned runs are not counted in completed statistics."
        confirmLabel="Home"
        cancelLabel="Stay"
        onConfirm={() => {
          setConfirmAction(null);
          onHome();
        }}
        onCancel={() => setConfirmAction(null)}
      />
    );
  }

  return (
    <GameModal titleId="pause-modal-title" maxWidthClass="max-w-[320px]">
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#ffbd42]">
          {modeTitle}
          {timeRemainingSec !== null ? ` · ${formatCountdownClock(timeRemainingSec)}` : ''}
        </span>
        <h2
          id="pause-modal-title"
          className="text-3xl font-extrabold uppercase tracking-[0.04em] text-[#fff0d6]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Paused
        </h2>
      </div>

      <div className="w-full grid grid-cols-3 gap-2 py-2.5 border-y border-[#fff0d6]/14">
        <StatCard label="Score" value={Math.round(score)} accent="cream" size="sm" boxed={false} />
        <StatCard label="Best" value={Math.round(bestScore)} accent="mango" size="sm" boxed={false} />
        <StatCard label="Sliced" value={Math.round(slicedCount)} accent="lime" size="sm" boxed={false} />
      </div>

      <div className="w-full flex flex-col gap-2.5">
        <GameButton data-start="true" variant="primary" size="md" fullWidth onClick={onResume}>
          Resume
        </GameButton>

        <GameButton variant="secondary" size="sm" fullWidth onClick={onOpenSettings}>
          <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Settings</span>
        </GameButton>

        <div className="grid grid-cols-2 gap-2.5">
          <GameButton
            variant="secondary"
            size="sm"
            fullWidth
            onClick={() => setConfirmAction('restart')}
          >
            Restart
          </GameButton>
          <GameButton
            variant="secondary"
            size="sm"
            fullWidth
            onClick={() => setConfirmAction('home')}
          >
            Home
          </GameButton>
        </div>
      </div>
    </GameModal>
  );
};
