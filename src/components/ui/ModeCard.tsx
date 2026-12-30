import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { ModeDefinition } from '../../game/navigation';

interface ModeCardProps {
  mode: ModeDefinition;
  bestScore: number;
  icon: React.ReactNode;
  accentColor?: 'lime' | 'mango' | 'purple';
  onSelect: () => void;
}

const ACCENT_RING: Record<NonNullable<ModeCardProps['accentColor']>, string> = {
  lime: 'border-[#a8d94a]/45',
  mango: 'border-[#ffbd42]/50',
  purple: 'border-[#c084fc]/50',
};

const RULE_TEXT: Record<NonNullable<ModeCardProps['accentColor']>, string> = {
  lime: 'text-[#a8d94a]',
  mango: 'text-[#ffbd42]',
  purple: 'text-[#d8b4fe]',
};

export const ModeCard: React.FC<ModeCardProps> = ({
  mode,
  bestScore,
  icon,
  accentColor = 'mango',
  onSelect,
}) => (
  <button
    type="button"
    data-mode-card={mode.id}
    onClick={(e) => {
      e.currentTarget.blur();
      onSelect();
    }}
    className="fsr-btn w-full text-left rounded-[18px] p-4 flex items-center gap-3.5 bg-[#39271d] border border-[#ffbd42]/45 hover:bg-[#493225] hover:border-[#ffbd42] shadow-[0_4px_0_rgba(16,9,5,0.85),inset_0_1px_0_rgba(255,240,214,0.14)] cursor-pointer transition-colors"
  >
    <div
      className={`w-14 h-14 shrink-0 rounded-[14px] flex items-center justify-center bg-[#241710] border ${ACCENT_RING[accentColor]}`}
    >
      {icon}
    </div>

    <div className="flex-1 min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h2
          className="text-xl sm:text-2xl font-extrabold uppercase tracking-[0.03em] text-[#fff0d6] leading-none"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {mode.title}
        </h2>
        <span
          className={`text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.08em] whitespace-nowrap shrink-0 ${RULE_TEXT[accentColor]}`}
        >
          {mode.shortRule}
        </span>
      </div>

      <p className="text-xs sm:text-[13px] text-[#fff0d6]/78 leading-snug mt-1">
        {mode.subtitle}
      </p>

      <div className="text-[11px] font-semibold text-[#fff0d6]/62 mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
        {mode.details.map((item, idx) => (
          <React.Fragment key={item}>
            {idx > 0 && <span aria-hidden="true">·</span>}
            <span>{item}</span>
          </React.Fragment>
        ))}
        <span aria-hidden="true">·</span>
        <span className="text-[#ffbd42] font-bold">
          Best {Math.round(bestScore)}
        </span>
      </div>
    </div>

    <div className="shrink-0 flex items-center gap-0.5 pl-1">
      <span
        className="hidden sm:inline text-xs font-extrabold uppercase tracking-[0.08em] text-[#ffbd42]"
        style={{ fontFamily: 'var(--font-button)' }}
      >
        Play
      </span>
      <ChevronRight
        className="w-5 h-5 text-[#ffbd42]"
        strokeWidth={2.5}
        aria-hidden="true"
      />
    </div>
  </button>
);
