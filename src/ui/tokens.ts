/**
 * Centralized Phase 04 design tokens for Fruit Slice Rush.
 * Mirrors CSS custom properties in src/index.css for JS/Canvas interoperability.
 */
export const TOKENS = {
  colors: {
    walnutVoid: '#140c08',
    walnut: '#241710',
    espresso: '#39271d',
    espressoElevated: '#453024',
    limeGreen: '#a8d94a',
    mangoGold: '#ffbd42',
    mangoDeep: '#9b5a08',
    warmCream: '#fff0d6',
    creamMuted: 'rgba(255, 240, 214, 0.72)',
    dangerRed: '#e84d45',
    dangerDeep: '#8c231e',
  },
  fonts: {
    brand: '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", ui-rounded, system-ui, sans-serif',
    display: '"Barlow Condensed", "DIN Condensed", "Arial Narrow", "Trebuchet MS", system-ui, sans-serif',
    button: '"Nunito", "Avenir Next Rounded", "Segoe UI", ui-rounded, system-ui, sans-serif',
    body: '"Nunito Sans", "Avenir Next", "Segoe UI", system-ui, sans-serif',
  },
  radii: {
    panel: 20,
    card: 16,
    button: 14,
  },
  durations: {
    fastMs: 140,
    normalMs: 220,
    countdownStepSec: 0.72,
    countdownGoSec: 0.48,
  },
} as const;
