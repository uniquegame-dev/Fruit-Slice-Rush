/**
 * Stable-ID cosmetic catalog for Blades and Backgrounds (Phase 06).
 * Strictly cosmetic — never alters hitboxes, physics, spawning, or scoring.
 * Rarity is presentation-only; no loot boxes or real-money purchases.
 */

export type CosmeticCategory = 'blade' | 'background';
export type CosmeticRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type BladeId =
  | 'blade-classic'
  | 'blade-inferno'
  | 'blade-frostbite'
  | 'blade-neon-pulse'
  | 'blade-royal-gold'
  | 'blade-cosmic-rift';

export type BackgroundId =
  | 'bg-dark-walnut'
  | 'bg-bamboo-garden'
  | 'bg-volcanic-stone'
  | 'bg-neon-district'
  | 'bg-midnight-lagoon'
  | 'bg-cosmic-void';

export type CosmeticItemId = BladeId | BackgroundId;

export interface CosmeticItem {
  id: CosmeticItemId;
  name: string;
  category: CosmeticCategory;
  description: string;
  price: number;
  rarity: CosmeticRarity;
  defaultOwned: boolean;
  /** Optional milestone hint for display. */
  unlockRequirement?: string;
  /** Preview swatch colors used across cards and shop panels. */
  previewColors: readonly [string, string, string];
  /** Optional blade particle style hint. */
  particleKind?: 'none' | 'ember' | 'crystal' | 'neon' | 'spark' | 'star';
}

export const DEFAULT_BLADE_ID: BladeId = 'blade-classic';
export const DEFAULT_BACKGROUND_ID: BackgroundId = 'bg-dark-walnut';

export const RARITY_LABELS: Readonly<Record<CosmeticRarity, string>> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

export const RARITY_COLORS: Readonly<Record<CosmeticRarity, string>> = {
  common: '#e5d5bf',
  rare: '#67e8f9',
  epic: '#c084fc',
  legendary: '#ffbd42',
};

export const BLADE_CATALOG: readonly CosmeticItem[] = [
  {
    id: 'blade-classic',
    name: 'Classic',
    category: 'blade',
    description: 'Clean white steel ribbon with a warm subtle glow.',
    price: 0,
    rarity: 'common',
    defaultOwned: true,
    previewColors: ['#fff6e8', '#ffe0b2', '#ffffff'],
    particleKind: 'none',
  },
  {
    id: 'blade-inferno',
    name: 'Inferno',
    category: 'blade',
    description: 'Warm orange-red trail shedding lightweight embers.',
    price: 500,
    rarity: 'rare',
    defaultOwned: false,
    previewColors: ['#dc2626', '#fb923c', '#fef08a'],
    particleKind: 'ember',
  },
  {
    id: 'blade-frostbite',
    name: 'Frostbite',
    category: 'blade',
    description: 'Icy glacial ribbon accented with sparse frost crystals.',
    price: 750,
    rarity: 'rare',
    defaultOwned: false,
    previewColors: ['#0284c7', '#67e8f9', '#f0f9ff'],
    particleKind: 'crystal',
  },
  {
    id: 'blade-neon-pulse',
    name: 'Neon Pulse',
    category: 'blade',
    description: 'High-contrast violet and cyan energy ribbon.',
    price: 1000,
    rarity: 'epic',
    defaultOwned: false,
    previewColors: ['#9333ea', '#22d3ee', '#e0f2fe'],
    particleKind: 'neon',
  },
  {
    id: 'blade-royal-gold',
    name: 'Royal Gold',
    category: 'blade',
    description: 'Burnished golden ribbon trailing controlled sparks.',
    price: 1500,
    rarity: 'epic',
    defaultOwned: false,
    previewColors: ['#b45309', '#fbbf24', '#fffbeb'],
    particleKind: 'spark',
  },
  {
    id: 'blade-cosmic-rift',
    name: 'Cosmic Rift',
    category: 'blade',
    description: 'Deep purple-blue rift ribbon with subtle star glints.',
    price: 2500,
    rarity: 'legendary',
    defaultOwned: false,
    previewColors: ['#4c1d95', '#3b82f6', '#e0e7ff'],
    particleKind: 'star',
  },
];

export const BACKGROUND_CATALOG: readonly CosmeticItem[] = [
  {
    id: 'bg-dark-walnut',
    name: 'Dark Walnut',
    category: 'background',
    description: 'Signature oiled walnut planks with warm studio light.',
    price: 0,
    rarity: 'common',
    defaultOwned: true,
    previewColors: ['#241710', '#4a2f20', '#160d08'],
  },
  {
    id: 'bg-bamboo-garden',
    name: 'Bamboo Garden',
    category: 'background',
    description: 'Shaded vertical bamboo stalks with calm jade tones.',
    price: 400,
    rarity: 'common',
    defaultOwned: false,
    previewColors: ['#132419', '#2b4d34', '#0b160f'],
  },
  {
    id: 'bg-volcanic-stone',
    name: 'Volcanic Stone',
    category: 'background',
    description: 'Weathered basalt slate etched with muted ember seams.',
    price: 800,
    rarity: 'rare',
    defaultOwned: false,
    previewColors: ['#1e1b1d', '#3a241e', '#110f10'],
  },
  {
    id: 'bg-neon-district',
    name: 'Neon District',
    category: 'background',
    description: 'Midnight slate wall washed in subtle cyan and plum rim light.',
    price: 1200,
    rarity: 'epic',
    defaultOwned: false,
    previewColors: ['#14162c', '#1e3a5f', '#2e1645'],
  },
  {
    id: 'bg-midnight-lagoon',
    name: 'Midnight Lagoon',
    category: 'background',
    description: 'Calm moonlit teal depths with soft horizontal ripples.',
    price: 1600,
    rarity: 'epic',
    defaultOwned: false,
    previewColors: ['#091e2c', '#144459', '#05121c'],
  },
  {
    id: 'bg-cosmic-void',
    name: 'Cosmic Void',
    category: 'background',
    description: 'Deep obsidian nebula field speckled with quiet starlight.',
    price: 2000,
    rarity: 'legendary',
    defaultOwned: false,
    previewColors: ['#0d091d', '#2b1b54', '#070512'],
  },
];

export const COSMETIC_CATALOG: readonly CosmeticItem[] = [
  ...BLADE_CATALOG,
  ...BACKGROUND_CATALOG,
];

const ITEM_BY_ID = new Map<string, CosmeticItem>(
  COSMETIC_CATALOG.map((item) => [item.id, item])
);

export function getCosmeticById(id: string | null | undefined): CosmeticItem | null {
  if (!id) return null;
  return ITEM_BY_ID.get(id) ?? null;
}

export function getCosmeticsByCategory(category: CosmeticCategory): readonly CosmeticItem[] {
  return category === 'blade' ? BLADE_CATALOG : BACKGROUND_CATALOG;
}

export function getDefaultOwnedItemIds(): CosmeticItemId[] {
  return COSMETIC_CATALOG.filter((item) => item.defaultOwned).map((item) => item.id);
}

export function isValidBladeId(id: unknown): id is BladeId {
  const item = typeof id === 'string' ? ITEM_BY_ID.get(id) : null;
  return Boolean(item && item.category === 'blade');
}

export function isValidBackgroundId(id: unknown): id is BackgroundId {
  const item = typeof id === 'string' ? ITEM_BY_ID.get(id) : null;
  return Boolean(item && item.category === 'background');
}
