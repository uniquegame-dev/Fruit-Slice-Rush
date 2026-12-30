/**
 * Application-level screen navigation state machine, cleanly separated from
 * the 60 Hz Canvas simulation engine and mode config rules.
 */

import { GAME_MODE_CONFIGS, GAME_MODE_IDS } from './modes';
import type { GameModeId } from './types';

export type { GameModeId };

export type AppScreen =
  | 'loading'
  | 'menu'
  | 'modes'
  | 'tutorial'
  | 'countdown'
  | 'playing'
  | 'paused'
  | 'results'
  | 'settings'
  | 'statistics'
  | 'shop'
  | 'collection'
  | 'missions'
  | 'achievements';

export interface ModeDefinition {
  id: GameModeId;
  title: string;
  subtitle: string;
  shortRule: string;
  details: string[];
  available: boolean;
}

export const GAME_MODES: readonly ModeDefinition[] = GAME_MODE_IDS.map((id) => {
  const cfg = GAME_MODE_CONFIGS[id];
  return {
    id: cfg.id,
    title: cfg.title,
    subtitle: cfg.subtitle,
    shortRule: cfg.shortRule,
    details: cfg.details,
    available: true,
  };
});

export interface NavigationState {
  screen: AppScreen;
  selectedMode: GameModeId;
  settingsReturnTo: 'menu' | 'paused';
  tutorialReturnTo: 'menu' | GameModeId;
}

export function createInitialNavigationState(initial: AppScreen = 'loading'): NavigationState {
  return {
    screen: initial,
    selectedMode: 'classic',
    settingsReturnTo: 'menu',
    tutorialReturnTo: 'menu',
  };
}

export function openSettings(state: NavigationState): NavigationState {
  const returnTo: 'menu' | 'paused' = state.screen === 'paused' ? 'paused' : 'menu';
  return {
    ...state,
    screen: 'settings',
    settingsReturnTo: returnTo,
  };
}

export function closeSettings(state: NavigationState): NavigationState {
  return {
    ...state,
    screen: state.settingsReturnTo,
  };
}

export function openTutorial(
  state: NavigationState,
  returnTo: 'menu' | GameModeId
): NavigationState {
  return {
    ...state,
    screen: 'tutorial',
    tutorialReturnTo: returnTo,
  };
}

export function completeTutorial(state: NavigationState): {
  next: NavigationState;
  startMode: GameModeId | null;
} {
  if (state.tutorialReturnTo !== 'menu') {
    const mode = state.tutorialReturnTo;
    return {
      next: { ...state, screen: 'countdown', selectedMode: mode, tutorialReturnTo: 'menu' },
      startMode: mode,
    };
  }
  return {
    next: { ...state, screen: 'menu', tutorialReturnTo: 'menu' },
    startMode: null,
  };
}

export function canLaunchMode(modeId: GameModeId): boolean {
  const found = GAME_MODES.find((m) => m.id === modeId);
  return Boolean(found && found.available);
}

/**
 * Pure Escape/back action resolver ensuring active runs are never accidentally
 * discarded without confirmation and in-game settings always return to Pause.
 */
export type BackResolution =
  | { type: 'none' }
  | { type: 'navigate'; screen: AppScreen }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'cancel-countdown-to-menu' }
  | { type: 'complete-tutorial' };

export function resolveBackAction(state: NavigationState): BackResolution {
  switch (state.screen) {
    case 'modes':
    case 'statistics':
    case 'results':
    case 'shop':
    case 'collection':
    case 'missions':
    case 'achievements':
      return { type: 'navigate', screen: 'menu' };
    case 'settings':
      return { type: 'navigate', screen: state.settingsReturnTo };
    case 'tutorial':
      return { type: 'complete-tutorial' };
    case 'playing':
      return { type: 'pause' };
    case 'countdown':
      return { type: 'cancel-countdown-to-menu' };
    case 'paused':
      return { type: 'resume' };
    case 'loading':
    case 'menu':
    default:
      return { type: 'none' };
  }
}
