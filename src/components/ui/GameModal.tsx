import React from 'react';

interface GameModalProps {
  titleId: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  zIndexClass?: string;
}

export const GameModal: React.FC<GameModalProps> = ({
  titleId,
  children,
  maxWidthClass = 'max-w-[330px]',
  zIndexClass = 'z-30',
}) => (
  <div
    className={`fsr-backdrop-enter absolute inset-0 ${zIndexClass} flex items-center justify-center px-5 py-6 bg-[#100805]/74 pointer-events-auto`}
    onPointerDown={(e) => e.stopPropagation()}
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={`fsr-modal-enter tropical-panel w-full ${maxWidthClass} max-h-full fsr-scroll rounded-[20px] p-5 sm:p-6 flex flex-col items-center text-center gap-4`}
    >
      {children}
    </div>
  </div>
);
