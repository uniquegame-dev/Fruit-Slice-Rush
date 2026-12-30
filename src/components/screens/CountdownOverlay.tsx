import React from 'react';

interface CountdownOverlayProps {
  label: string | null;
  stepIndex: number;
}

export const CountdownOverlay: React.FC<CountdownOverlayProps> = ({ label, stepIndex }) => {
  if (!label) return null;
  const isFinal = label.toUpperCase().includes('SLICE');

  return (
    <div
      className="absolute inset-0 z-25 flex items-center justify-center pointer-events-none select-none"
      role="status"
      aria-live="assertive"
      aria-label={`Starting in ${label}`}
    >
      <div
        key={`${stepIndex}-${label}`}
        className={`fsr-countdown-pop font-black uppercase tracking-wider hud-stroke ${
          isFinal ? 'text-[4.25rem] sm:text-[5rem] text-[#a8d94a]' : 'text-[6.25rem] sm:text-[7rem] text-[#ffbd42]'
        }`}
        style={{ fontFamily: 'var(--font-brand)' }}
      >
        {label}
      </div>
    </div>
  );
};
