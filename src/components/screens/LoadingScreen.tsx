import React, { useMemo } from 'react';
import { getFruitPreviewUrl } from '../../game/assets';
import { TitleLockup } from '../HudIcons';

interface LoadingScreenProps {
  completed: number;
  total: number;
  label: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ completed, total, label }) => {
  const safeTotal = Math.max(1, total);
  const pct = Math.min(100, Math.round((completed / safeTotal) * 100));

  const previewFruits = useMemo(
    () => [
      { src: getFruitPreviewUrl('watermelon', false), alt: 'Watermelon' },
      { src: getFruitPreviewUrl('orange', false), alt: 'Orange' },
      { src: getFruitPreviewUrl('kiwi', false), alt: 'Kiwi' },
    ],
    []
  );

  return (
    <div
      className="absolute inset-0 z-50 flex flex-col items-center justify-center px-7 bg-[#241710] gap-7"
      role="status"
      aria-live="polite"
      aria-label="Loading Fruit Slice Rush"
    >
      <div className="flex flex-col items-center gap-4">
        <TitleLockup />

        <div className="flex items-center justify-center gap-3 pt-1">
          {previewFruits.map((fruit) => (
            <img
              key={fruit.alt}
              src={fruit.src}
              alt={fruit.alt}
              className="w-14 h-14 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.48)]"
            />
          ))}
        </div>
      </div>

      <div className="w-full max-w-[260px] flex flex-col gap-2">
        <div
          className="w-full h-3 rounded-full bg-[#170e09] border border-[#fff0d6]/16 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className="h-full rounded-full bg-[#ffbd42] transition-[width] duration-150 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs font-semibold text-[#fff0d6]/72 tabular-nums">
          <span className="truncate pr-2">{label}</span>
          <span className="shrink-0">{pct}%</span>
        </div>
      </div>
    </div>
  );
};
