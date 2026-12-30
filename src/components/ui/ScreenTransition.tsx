import React from 'react';

interface ScreenTransitionProps {
  children: React.ReactNode;
  className?: string;
}

export const ScreenTransition: React.FC<ScreenTransitionProps> = ({
  children,
  className = '',
}) => (
  <div
    className={`fsr-screen-enter absolute inset-0 z-20 flex flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] ${className}`}
  >
    {children}
  </div>
);
