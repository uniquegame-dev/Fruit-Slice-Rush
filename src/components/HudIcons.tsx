import React from 'react';

export const TitleLockup: React.FC = () => (
  <svg
    viewBox="0 0 360 156"
    className="w-[min(86vw,340px)] h-auto select-none drop-shadow-[0_10px_22px_rgba(0,0,0,0.68)]"
    role="img"
    aria-label="Fruit Slice Rush"
  >
    <defs>
      <linearGradient id="fsrCream" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fff7e8" />
        <stop offset="100%" stopColor="#f5dfb3" />
      </linearGradient>
      <linearGradient id="fsrCitrus" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ffe17d" />
        <stop offset="52%" stopColor="#ffbd42" />
        <stop offset="100%" stopColor="#e67a19" />
      </linearGradient>
      <linearGradient id="fsrBlade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="rgba(255,255,255,0)" />
        <stop offset="35%" stopColor="rgba(255,248,230,0.9)" />
        <stop offset="70%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="rgba(255,240,214,0.12)" />
      </linearGradient>
    </defs>

    {/* Subtle dark wood plaque shadow band behind slash */}
    <path
      d="M28 95 Q180 56 334 38"
      fill="none"
      stroke="rgba(18, 8, 3, 0.45)"
      strokeWidth="12"
      strokeLinecap="round"
    />

    {/* Line 1: FRUIT */}
    <text
      x="180"
      y="58"
      textAnchor="middle"
      fontFamily='"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", ui-rounded, system-ui, sans-serif'
      fontWeight="900"
      fontSize="60"
      letterSpacing="2.2"
      fill="url(#fsrCream)"
      stroke="#241710"
      strokeWidth="10"
      strokeLinejoin="round"
      style={{ paintOrder: 'stroke fill' }}
    >
      FRUIT
    </text>

    {/* Line 2: SLICE RUSH */}
    <text
      x="180"
      y="112"
      textAnchor="middle"
      fontFamily='"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", ui-rounded, system-ui, sans-serif'
      fontWeight="900"
      fontSize="50"
      letterSpacing="1.6"
      fill="url(#fsrCitrus)"
      stroke="#241710"
      strokeWidth="9"
      strokeLinejoin="round"
      style={{ paintOrder: 'stroke fill' }}
    >
      SLICE RUSH
    </text>

    {/* Dynamic blade slash arc cutting diagonally across the lockup */}
    <path
      d="M22 104 Q174 58 342 36 Q188 67 22 104 Z"
      fill="url(#fsrBlade)"
    />
    <circle cx="332" cy="37" r="4.2" fill="#ffffff" />

    {/* Tiny juice droplet accents beside the slash */}
    <circle cx="316" cy="52" r="3.2" fill="#f43f5e" stroke="#231006" strokeWidth="1.2" />
    <circle cx="328" cy="59" r="2.2" fill="#fb923c" stroke="#231006" strokeWidth="1" />
    <circle cx="46" cy="82" r="2.8" fill="#a3e635" stroke="#231006" strokeWidth="1" />
    <circle cx="36" cy="90" r="1.9" fill="#fde047" stroke="#231006" strokeWidth="1" />
  </svg>
);

export const LifeMarkIcon: React.FC<{ lost: boolean }> = ({ lost }) => (
  <svg
    viewBox="0 0 28 28"
    className="w-7 h-7 transition-transform duration-150"
    style={{ transform: lost ? 'scale(1.08)' : 'scale(1)' }}
    aria-hidden="true"
  >
    {/* Dark recessed wooden X outline */}
    <path
      d="M7 7 L21 21 M21 7 L7 21"
      stroke="#1a0b05"
      strokeWidth="7.5"
      strokeLinecap="round"
    />
    {/* Interior state fill: hollow amber-brown socket vs crimson enamel X */}
    <path
      d="M7 7 L21 21 M21 7 L7 21"
      stroke={lost ? '#ef4444' : 'rgba(255, 224, 178, 0.28)'}
      strokeWidth="4.2"
      strokeLinecap="round"
    />
    {lost && (
      <path
        d="M8.5 7.5 L12.5 11.5 M19.5 7.5 L15.5 11.5"
        stroke="rgba(255, 220, 220, 0.72)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    )}
  </svg>
);

export const SoundIcon: React.FC<{ muted: boolean }> = ({ muted }) => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
    <path
      d="M4 9.5H7.5L12.5 5.5V18.5L7.5 14.5H4V9.5Z"
      fill="currentColor"
      stroke="#1a0b05"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    {muted ? (
      <path
        d="M16 9.5L20.5 14.5M20.5 9.5L16 14.5"
        stroke="#fca5a5"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    ) : (
      <>
        <path
          d="M16 9C17 10 17.5 11 17.5 12C17.5 13 17 14 16 15"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M18.6 6.8C20.2 8.2 21 10 21 12C21 14 20.2 15.8 18.6 17.2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </>
    )}
  </svg>
);

export const PauseIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true">
    <rect x="6" y="5" width="4.5" height="14" rx="1.4" />
    <rect x="13.5" y="5" width="4.5" height="14" rx="1.4" />
  </svg>
);
