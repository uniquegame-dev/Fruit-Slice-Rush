import React, { useMemo } from 'react';
import { Crosshair, HeartCrack, Layers } from 'lucide-react';
import {
  getBombPreviewUrl,
  getFruitPreviewUrl,
  getPowerUpPreviewUrl,
} from '../../game/assets';
import { GAME_MODE_CONFIGS } from '../../game/modes';
import type { GameModeId, PowerUpKind } from '../../game/types';
import { GameButton, ScreenHeader, ScreenTransition } from '../ui';

interface HowToPlayScreenProps {
  isFirstTime: boolean;
  targetMode?: GameModeId;
  onStartPlaying: () => void;
  onSkipOrBack: () => void;
}

interface RuleItem {
  id: string;
  title: string;
  detail: string;
  visual: React.ReactNode;
}

const POWERUP_GUIDE: ReadonlyArray<{ kind: PowerUpKind; title: string; effect: string }> = [
  { kind: 'freeze', title: 'Freeze', effect: 'Slows objects for 5s' },
  { kind: 'frenzy', title: 'Frenzy', effect: 'Fruit rush, no new hazards' },
  { kind: 'double-score', title: '2× Score', effect: 'Doubles rewards for 8s' },
  { kind: 'shield', title: 'Shield', effect: 'Blocks one bomb penalty' },
  { kind: 'extra-time', title: '+10 Sec', effect: 'Adds time (max 2× / run)' },
];

export const HowToPlayScreen: React.FC<HowToPlayScreenProps> = ({
  isFirstTime,
  targetMode = 'classic',
  onStartPlaying,
  onSkipOrBack,
}) => {
  const sprites = useMemo(
    () => ({
      orange: getFruitPreviewUrl('orange', false),
      appleRotten: getFruitPreviewUrl('apple', true),
      bomb: getBombPreviewUrl(),
      powerUps: {
        freeze: getPowerUpPreviewUrl('freeze'),
        frenzy: getPowerUpPreviewUrl('frenzy'),
        'double-score': getPowerUpPreviewUrl('double-score'),
        shield: getPowerUpPreviewUrl('shield'),
        'extra-time': getPowerUpPreviewUrl('extra-time'),
      } as Record<PowerUpKind, string>,
    }),
    []
  );

  const rules: RuleItem[] = [
    {
      id: 'slice',
      title: 'Slice fresh fruits',
      detail: 'Swipe quickly across flying fruits to score points.',
      visual: (
        <img
          src={sprites.orange}
          alt="Fresh orange"
          className="w-11 h-11 object-contain"
        />
      ),
    },
    {
      id: 'bomb',
      title: 'Avoid bombs',
      detail: 'Ends Classic runs. Costs 50 points and breaks combos in Arcade.',
      visual: (
        <img
          src={sprites.bomb}
          alt="Cast-iron bomb"
          className="w-11 h-11 object-contain"
        />
      ),
    },
    {
      id: 'rotten',
      title: 'Skip rotten fruit',
      detail: 'Spoiled fruits cost 20 points and break active combos.',
      visual: (
        <img
          src={sprites.appleRotten}
          alt="Rotten green apple"
          className="w-11 h-11 object-contain"
        />
      ),
    },
    {
      id: 'lives',
      title: 'Guard your lives',
      detail: 'Missing fresh fruits costs a life in Classic. Arcade & Time Attack are timed.',
      visual: <HeartCrack className="w-7 h-7 text-[#e84d45]" aria-hidden="true" />,
    },
    {
      id: 'combo',
      title: 'Chain combos',
      detail: 'Slice two or more fresh fruits in one swipe for bonus points.',
      visual: <Layers className="w-7 h-7 text-[#a8d94a]" aria-hidden="true" />,
    },
    {
      id: 'critical',
      title: 'Hit the center',
      detail: 'Slice close to the core for a +25 Critical Slice bonus.',
      visual: <Crosshair className="w-7 h-7 text-[#ffbd42]" aria-hidden="true" />,
    },
  ];

  const modeTitle = GAME_MODE_CONFIGS[targetMode].title;

  return (
    <ScreenTransition className="bg-[#20140e]">
      <ScreenHeader
        title="How to Play"
        onBack={onSkipOrBack}
        backLabel={isFirstTime ? 'Skip tutorial' : 'Back to main menu'}
      />

      <div className="flex-1 fsr-scroll flex flex-col gap-2.5 pt-1 pb-3 max-w-[440px] w-full mx-auto">
        {rules.map((rule) => (
          <div
            key={rule.id}
            className="tropical-card rounded-[16px] px-3.5 py-2.5 flex items-center gap-3.5"
          >
            <div className="w-12 h-12 shrink-0 rounded-[12px] bg-[#241710] border border-[#fff0d6]/12 flex items-center justify-center">
              {rule.visual}
            </div>
            <div className="min-w-0 text-left">
              <h2
                className="text-lg font-extrabold text-[#fff0d6] leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {rule.title}
              </h2>
              <p className="text-xs text-[#fff0d6]/74 leading-snug mt-0.5">{rule.detail}</p>
            </div>
          </div>
        ))}

        {/* Arcade power-up reference reusing cached procedural sprites */}
        <div className="tropical-card rounded-[16px] p-3.5 flex flex-col gap-2.5 mt-0.5">
          <h2
            className="text-lg font-extrabold uppercase tracking-[0.04em] text-[#ffbd42] leading-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Arcade Power-ups
          </h2>
          <div className="grid grid-cols-1 gap-2">
            {POWERUP_GUIDE.map((item) => (
              <div key={item.kind} className="flex items-center gap-2.5">
                <img
                  src={sprites.powerUps[item.kind]}
                  alt={item.title}
                  className="w-8 h-8 object-contain shrink-0"
                />
                <div className="min-w-0 text-left flex items-baseline gap-2">
                  <span className="text-xs font-extrabold text-[#fff0d6] whitespace-nowrap">
                    {item.title}
                  </span>
                  <span className="text-[11px] text-[#fff0d6]/68 truncate">{item.effect}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="shrink-0 pt-2 max-w-[440px] w-full mx-auto flex flex-col gap-2">
        <GameButton variant="primary" size="md" fullWidth onClick={onStartPlaying}>
          {isFirstTime ? `Start ${modeTitle}` : 'Choose Mode'}
        </GameButton>
        {isFirstTime && (
          <GameButton variant="ghost" size="sm" fullWidth onClick={onSkipOrBack}>
            Skip for now
          </GameButton>
        )}
      </div>
    </ScreenTransition>
  );
};
