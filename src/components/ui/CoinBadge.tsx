import React from 'react';
import { Coins } from 'lucide-react';

interface CoinBadgeProps {
  coins: number;
  size?: 'sm' | 'md';
  className?: string;
}

export const CoinBadge: React.FC<CoinBadgeProps> = ({
  coins,
  size = 'md',
  className = '',
}) => (
  <div
    data-testid="coin-balance"
    className={`inline-flex items-center gap-1.5 rounded-full bg-[#2b1a10]/92 border border-[#ffbd42]/38 font-extrabold tabular-nums text-[#ffbd42] shadow-[0_2px_0_rgba(15,8,4,0.85)] whitespace-nowrap ${
      size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'
    } ${className}`}
  >
    <Coins className={size === 'sm' ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} aria-hidden="true" />
    <span className="text-[#fff0d6]">{Math.max(0, Math.floor(coins)).toLocaleString()}</span>
  </div>
);
