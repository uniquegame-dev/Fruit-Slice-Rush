import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  accent?: 'cream' | 'mango' | 'lime' | 'danger';
  size?: 'sm' | 'md';
  boxed?: boolean;
}

const ACCENT_MAP = {
  cream: 'text-[#fff0d6]',
  mango: 'text-[#ffbd42]',
  lime: 'text-[#a8d94a]',
  danger: 'text-[#e84d45]',
} as const;

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  accent = 'cream',
  size = 'md',
  boxed = true,
}) => (
  <div
    className={`flex flex-col items-center justify-center text-center min-w-0 ${
      boxed ? 'tropical-card rounded-[16px] px-3 py-3' : 'px-1 py-1'
    }`}
  >
    <span
      className={`font-bold uppercase tracking-[0.09em] text-[#fff0d6]/68 leading-tight ${
        size === 'sm' ? 'text-[10px]' : 'text-[11px]'
      }`}
    >
      {label}
    </span>
    <span
      className={`font-extrabold tabular-nums leading-none mt-1 ${ACCENT_MAP[accent]} ${
        size === 'sm' ? 'text-2xl' : 'text-[2rem]'
      }`}
      style={{ fontFamily: 'var(--font-display)' }}
    >
      {value}
    </span>
  </div>
);
