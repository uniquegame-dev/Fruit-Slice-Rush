import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { IconButton } from './IconButton';

interface ScreenHeaderProps {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  rightSlot?: React.ReactNode;
}

export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title,
  onBack,
  backLabel = 'Go back',
  rightSlot,
}) => (
  <header className="w-full flex items-center justify-between gap-2 shrink-0 pb-3">
    <div className="min-w-[44px] shrink-0 flex items-center justify-start">
      {onBack && (
        <IconButton label={backLabel} onClick={onBack}>
          <ChevronLeft className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
        </IconButton>
      )}
    </div>

    <h1
      className="flex-1 min-w-0 text-xl sm:text-[1.75rem] font-extrabold uppercase tracking-[0.04em] text-[#fff0d6] hud-text-shadow text-center truncate"
      style={{ fontFamily: 'var(--font-display)' }}
    >
      {title}
    </h1>

    <div className="min-w-[44px] shrink-0 flex items-center justify-end">{rightSlot}</div>
  </header>
);
