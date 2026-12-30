import React from 'react';

export type GameButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type GameButtonSize = 'sm' | 'md' | 'lg';

interface GameButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: GameButtonVariant;
  size?: GameButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<GameButtonVariant, string> = {
  primary: 'fsr-btn-primary',
  secondary: 'fsr-btn-secondary',
  danger: 'fsr-btn-danger',
  ghost: 'fsr-btn-ghost',
};

const SIZE_CLASSES: Record<GameButtonSize, string> = {
  sm: 'min-h-[44px] px-4 py-2 text-sm rounded-[12px] font-bold',
  md: 'min-h-[48px] px-6 py-2.5 text-base rounded-[14px] font-extrabold',
  lg: 'min-h-[54px] px-9 py-3 text-xl rounded-[15px] font-extrabold',
};

export const GameButton = React.forwardRef<HTMLButtonElement, GameButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      fullWidth = false,
      className = '',
      onClick,
      type = 'button',
      children,
      ...rest
    },
    ref
  ) => (
    <button
      ref={ref}
      type={type}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick?.(e);
      }}
      className={`fsr-btn pointer-events-auto inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer tracking-wide ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
);
GameButton.displayName = 'GameButton';
