import React, { useMemo } from 'react';
import { getFruitPreviewUrl, getPowerUpPreviewUrl } from '../../game/assets';
import { GAME_MODES, type GameModeId } from '../../game/navigation';
import { ModeCard, ScreenHeader, ScreenTransition } from '../ui';

interface ModeSelectionScreenProps {
  bestScores: Record<GameModeId, number>;
  onSelectMode: (modeId: GameModeId) => void;
  onBack: () => void;
}

export const ModeSelectionScreen: React.FC<ModeSelectionScreenProps> = ({
  bestScores,
  onSelectMode,
  onBack,
}) => {
  const icons = useMemo(
    () => ({
      classic: getFruitPreviewUrl('watermelon', false),
      arcade: getPowerUpPreviewUrl('frenzy'),
      timeAttack: getPowerUpPreviewUrl('extra-time'),
    }),
    []
  );

  return (
    <ScreenTransition className="bg-[#20140e]">
      <ScreenHeader title="Select Mode" onBack={onBack} backLabel="Back to main menu" />

      <div className="flex-1 fsr-scroll flex flex-col justify-between gap-4 pt-2 pb-3 max-w-[440px] w-full mx-auto">
        <div className="flex flex-col gap-3.5">
          {GAME_MODES.map((mode) => {
            const imgSrc =
              mode.id === 'classic'
                ? icons.classic
                : mode.id === 'arcade'
                  ? icons.arcade
                  : icons.timeAttack;
            const accent =
              mode.id === 'classic' ? 'lime' : mode.id === 'arcade' ? 'mango' : 'purple';

            return (
              <ModeCard
                key={mode.id}
                mode={mode}
                bestScore={bestScores[mode.id] ?? 0}
                accentColor={accent}
                icon={
                  <img
                    src={imgSrc}
                    alt={`${mode.title} mode icon`}
                    className="w-11 h-11 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]"
                  />
                }
                onSelect={() => onSelectMode(mode.id)}
              />
            );
          })}
        </div>

        <p className="text-xs text-[#fff0d6]/58 text-center leading-relaxed px-2">
          Each mode saves its own personal best score and statistics on this device.
        </p>
      </div>
    </ScreenTransition>
  );
};
