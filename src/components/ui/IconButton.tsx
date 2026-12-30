import React from 'react';

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  compact?: boolean;
}

export const IconButton: React.FC<IconButtonProps> = ({
  label,
  compact = false,
  className = '',
  onClick,
  type = 'button',
  children,
  ...rest
}) => (
  <button
    type={type}
    aria-label={label}
    onPointerDown={(e) => {
      // Prevent HUD or overlay button presses from propagating to Canvas slicing input.
      e.stopPropagation();
    }}
    onClick={(e) => {
      e.stopPropagation();
      e.currentTarget.blur();
      onClick?.(e);
    }}
    className={`fsr-btn fsr-btn-secondary pointer-events-auto inline-flex items-center justify-center shrink-0 cursor-pointer rounded-[12px] ${
      compact ? 'w-11 h-11' : 'w-11 h-11'
    } ${className}`}
    {...rest}
  >
    {children}
  </button>
);
