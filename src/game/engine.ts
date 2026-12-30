import { SoundEffects } from './audio';
import { getBladeStyle } from './bladeRenderer';
import { getBombFuseTipWorld } from './bombRenderer';
import { detectSwipeHits } from './collision';
import {
  DEFAULT_BACKGROUND_ID,
  DEFAULT_BLADE_ID,
  getCosmeticById,
  type BackgroundId,
  type BladeId,
} from './cosmeticCatalog';
import { CountdownController } from './countdown';
import { DifficultyManager } from './difficulty';
import { clampDt, computeBounds } from './geometry';
import { HapticsFeedback } from './haptics';
import { SwipeInput } from './input';
import { computeAccuracyPercent, GameModeManager, type GameModeConfig } from './modes';
import { EffectsPool } from './particles';
import { isEntityOffscreen, stepFruit, stepFruitHalf } from './physics';
import { POWERUP_CATALOG, PowerUpManager } from './powerups';
import { GameRenderer } from './renderer';
import {
  applyArcadeBombPenalty,
  applyBombGameOver,
  applyFruitMiss,
  applyFruitSliceScore,
  applyRottenFruitPenalty,
  cancelCombo,
  createInitialScoreState,
  finalizeCombo,
  tickComboTimer,
  type ScoreState,
} from './scoring';
import { splitFruitIntoHalves } from './slicing';
import { spawnVolley } from './spawner';
import {
  createDefaultSettings,
  getVfxQualityProfile,
  readBestScore as readStoredBestScore,
  writeBestScore as writeStoredBestScore,
  type CompletedRunSummary,
  type ConcreteVfxQuality,
  type GameSettings,
} from './storage';
import {
  BOMB_BASE_RADIUS,
  FRUIT_CATALOG,
  MAX_LIVES,
  POWERUP_BASE_RADIUS,
  type FruitEntity,
  type FruitHalf,
  type GameBounds,
  type GameModeId,
  type GameOverReason,
  type GamePhase,
  type HudSnapshot,
  type PowerUpKind,
} from './types';

export interface EngineCallbacks {
  onHudChange: (snapshot: HudSnapshot) => void;
  onRunComplete?: (
    summary: CompletedRunSummary,
    reason: GameOverReason,
    meta?: { sessionKey: string; previousBestScore: number }
  ) => void;
}

export type DevFixtureKind =
  | 'bomb'
  | 'rotten'
  | 'crit-combo'
  | 'new-best'
  | 'arcade-powerups'
  | 'arcade-multi-powerup'
  | 'arcade-final-countdown'
  | 'powerup-freeze'
  | 'powerup-frenzy'
  | 'powerup-double-score'
  | 'powerup-shield'
  | 'powerup-extra-time'
  | 'time-attack-playing'
  | 'results-classic'
  | 'results-arcade'
  | 'results-time-attack';

/**
 * Shared simulation & rendering engine running outside React state.
 * Supports Classic, Arcade, and Time Attack through configurable GameModeManager
 * rules and modular PowerUpManager without duplicating the simulation loop.
 */
export class FruitSliceEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new GameRenderer();
  private effects = new EffectsPool();
  private input: SwipeInput;
  private audio = new SoundEffects();
  private haptics = new HapticsFeedback();
  private modeManager = new GameModeManager('classic');
  private difficulty = new DifficultyManager(this.modeManager.getConfig().difficulty);
  private powerUps = new PowerUpManager();
  private countdown = new CountdownController();
  private resizeObserver: ResizeObserver | null = null;
  private onHudChange: (snapshot: HudSnapshot) => void;
  private onRunComplete?: (
    summary: CompletedRunSummary,
    reason: GameOverReason,
    meta?: { sessionKey: string; previousBestScore: number }
  ) => void;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private bounds: GameBounds;

  private phase: GamePhase = 'title';
  private gameOverReason: GameOverReason | null = null;
  private fruits: FruitEntity[] = [];
  private halves: FruitHalf[] = [];
  private scoreState: ScoreState;
  private nextEntityId = 1;
  private sessionId = 0;
  private runEpoch = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  private settings: GameSettings = createDefaultSettings();
  private effectiveQuality: ConcreteVfxQuality = 'medium';
  private enableEdgeGlow = true;
  private enableBladeGlow = true;
  private enableDropShadows = true;
  private dprCap = 2.0;
  private occluded = false;
  private autoFrameSumMs = 0;
  private autoFrameCount = 0;
  private autoLastSwitchMs = 0;
  private equippedBladeId: BladeId = DEFAULT_BLADE_ID;
  private equippedBackgroundId: BackgroundId = DEFAULT_BACKGROUND_ID;
  private bladeSparkTimer = 0;

  // Timed session & accuracy state
  private timeRemainingSec: number | null = null;
  private lastAnnouncedWholeSec: number | null = null;
  private fruitsSpawned = 0;
  private fruitsMissed = 0;
  private hudSyncAccum = 0;
  private completionEmittedForSession = -1;

  // Visual & timing state
  private spawnTimer = 0.55;
  private sparkEmitTimer = 0;
  private titleShowcaseTimer = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private missFlashAlpha = 0;
  private explosionFlashAlpha = 0;
  private criticalFlashAlpha = 0;
  private freezeVisualAlpha = 0;
  private frenzyVisualAlpha = 0;
  private shieldFlashAlpha = 0;
  private gameOverDelayTimer = 0;
  private pendingGameOver = false;
  private needsPausedRender = false;
  private bombDetonatedThisRun = false;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: EngineCallbacks | ((snapshot: HudSnapshot) => void)
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    if (typeof callbacks === 'function') {
      this.onHudChange = callbacks;
    } else {
      this.onHudChange = callbacks.onHudChange;
      this.onRunComplete = callbacks.onRunComplete;
    }
    this.scoreState = createInitialScoreState(this.readBestScore('classic'), MAX_LIVES);
    this.bounds = computeBounds(
      canvas.clientWidth || 390,
      canvas.clientHeight || 693,
      window.devicePixelRatio || 1
    );

    this.input = new SwipeInput(canvas, {
      onFirstGesture: () => this.audio.unlock(),
      onSwipeSwoosh: (speed) => this.audio.playSwoosh(speed),
      onSwipeEnd: () => this.handleSwipeEnd(),
    });

    this.bindVisibilityAutoPause();
    this.updateCanvasSize();
    this.bindResizeObserver();
    this.seedTitleFruits();
    this.emitHud();
  }

  applySettings(settings: GameSettings): void {
    this.settings = settings;
    this.audio.setMuted(!settings.soundEnabled);
    this.haptics.setEnabled(settings.vibrationEnabled);
    if (settings.vfxQuality === 'auto') {
      this.autoFrameSumMs = 0;
      this.autoFrameCount = 0;
      this.autoLastSwitchMs = performance.now();
      this.applyConcreteQuality(this.effectiveQuality);
    } else {
      this.applyConcreteQuality(settings.vfxQuality);
    }
    if (settings.reducedMotion) {
      this.trauma = 0;
    }
    this.needsPausedRender = true;
    this.emitHud();
  }

  private applyConcreteQuality(quality: ConcreteVfxQuality): void {
    this.effectiveQuality = quality;
    const vfx = getVfxQualityProfile(quality);
    this.effects.applyVfxProfile(vfx);
    this.input.setMaxTrailPoints(vfx.maxTrailPoints);
    this.enableEdgeGlow = vfx.enableEdgeGlow;
    this.enableBladeGlow = vfx.enableBladeGlow;
    this.enableDropShadows = vfx.enableDropShadows;
    this.dprCap = vfx.dprCap;
    this.updateCanvasSize();
  }

  setOccluded(occluded: boolean): void {
    if (this.occluded === occluded) return;
    this.occluded = occluded;
    if (!occluded) {
      this.lastFrameMs = performance.now();
      this.needsPausedRender = true;
    }
  }

  getDiagnostics(): {
    effectiveQuality: ConcreteVfxQuality;
    configuredQuality: GameSettings['vfxQuality'];
    dpr: number;
    fruits: number;
    halves: number;
    activeCounts: ReturnType<EffectsPool['getActiveCounts']>;
    trailPoints: number;
    occluded: boolean;
    phase: GamePhase;
  } {
    return {
      effectiveQuality: this.effectiveQuality,
      configuredQuality: this.settings.vfxQuality,
      dpr: this.bounds.dpr,
      fruits: this.fruits.length,
      halves: this.halves.length,
      activeCounts: this.effects.getActiveCounts(),
      trailPoints: this.input.trail.length,
      occluded: this.occluded,
      phase: this.phase,
    };
  }

  applyCosmetics(bladeId: BladeId, backgroundId: BackgroundId): void {
    this.equippedBladeId = bladeId;
    this.equippedBackgroundId = backgroundId;
    this.needsPausedRender = true;
    if (this.phase !== 'playing') {
      this.renderFrame();
    }
  }

  getWoodImageState(): { image: HTMLImageElement | null; loaded: boolean } {
    return this.renderer.getWoodImageState();
  }

  playLevelUpSound(): void {
    this.audio.playLevelUp();
  }

  playCoinSound(): void {
    this.audio.playCoin();
  }

  refreshBestScore(): void {
    const modeId = this.modeManager.getModeId();
    const stored = this.readBestScore(modeId);
    if (this.phase === 'title' || this.phase === 'gameover') {
      this.scoreState = {
        ...this.scoreState,
        bestScore: stored,
        startingBestScore: stored,
      };
      this.emitHud();
    }
  }

  getModeId(): GameModeId {
    return this.modeManager.getModeId();
  }

  private getModeConfig(): GameModeConfig {
    return this.modeManager.getConfig();
  }

  private readBestScore(modeId: GameModeId = this.modeManager.getModeId()): number {
    return readStoredBestScore(undefined, modeId);
  }

  private writeBestScore(score: number, modeId: GameModeId = this.modeManager.getModeId()): void {
    writeStoredBestScore(score, undefined, modeId);
  }

  private getActiveScoreMultiplier(): number {
    if (!this.getModeConfig().scoring.allowDoubleScoreMultiplier) return 1;
    return this.powerUps.getScoreMultiplier();
  }

  private syncBodyState(): void {
    if (
      this.phase === 'countdown' ||
      this.phase === 'playing' ||
      this.phase === 'paused' ||
      this.phase === 'gameover' ||
      this.phase === 'restarting'
    ) {
      document.body.dataset.state = this.phase === 'gameover' ? 'results' : this.phase;
    }
  }

  private allocId = (): number => {
    return this.nextEntityId++;
  };

  private bindVisibilityAutoPause(): void {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pagehide', this.handlePageHide);
  }

  private handlePageHide = (): void => {
    this.handleAppBackground();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.handleAppBackground();
    } else {
      this.handleAppForeground();
    }
  };

  /**
   * Called on Android native pause/appStateChange(false) as well as pagehide/hidden.
   * Stops active touches, haptics, and audio immediately and pauses active runs
   * without allowing background timers or spawning to continue.
   */
  handleAppBackground(): void {
    this.input.clearAll();
    this.haptics.setSuspended(true);
    this.audio.suspend();
    if (this.phase === 'playing' || this.phase === 'countdown') {
      this.pauseGame();
    }
  }

  /**
   * Called when returning from background. Resets frame delta tracking to avoid
   * dt spikes and restores haptics, while keeping paused runs intentionally paused.
   */
  handleAppForeground(): void {
    this.input.clearAll();
    this.lastFrameMs = performance.now();
    if (this.phase === 'playing' || this.phase === 'countdown') {
      this.haptics.setSuspended(false);
      this.audio.resume();
    }
  }

  private bindResizeObserver(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.updateCanvasSize();
      });
      this.resizeObserver.observe(this.canvas);
    }
    window.addEventListener('resize', this.updateCanvasSize);
  }

  private updateCanvasSize = (): void => {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(240, rect.width || this.canvas.clientWidth || 390);
    const height = Math.max(360, rect.height || this.canvas.clientHeight || 693);
    const dpr = Math.min(Math.max(1, window.devicePixelRatio || 1), this.dprCap);

    this.bounds = computeBounds(width, height, dpr);
    this.input.invalidateRect();
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.needsPausedRender = true;
    }
  };

  private seedTitleFruits(): void {
    const w = this.bounds.width;
    const h = this.bounds.height;
    const s = this.bounds.scale;

    const makeTitle = (
      kind: FruitEntity['kind'],
      x: number,
      y: number,
      rotation: number,
      angularVelocity: number,
      scaleMul = 1
    ): FruitEntity => ({
      id: this.allocId(),
      entityType: 'fruit',
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: FRUIT_CATALOG[kind].baseRadius * s * scaleMul,
      rotation,
      angularVelocity,
      sliced: false,
      exploded: false,
      criticalAwarded: false,
      enteredPlayfield: true,
      spawnTime: 0,
      fusePhase: 0,
    });

    const anchors = this.getTitleShowcaseAnchors(w, h);
    const scaleBoost = h < 700 ? 0.88 : 1;

    this.fruits = [
      makeTitle('watermelon', w * anchors[0].bx, h * anchors[0].by, -0.35, 0.45, 0.96 * scaleBoost),
      makeTitle('orange', w * anchors[1].bx, h * anchors[1].by, 0.28, -0.58, 1 * scaleBoost),
      makeTitle('strawberry', w * anchors[2].bx, h * anchors[2].by, 0.16, 0.5, 1.05 * scaleBoost),
      makeTitle('kiwi', w * anchors[3].bx, h * anchors[3].by, -0.5, 0.42, 0.92 * scaleBoost),
      makeTitle('lemon', w * anchors[4].bx, h * anchors[4].by, 0.45, -0.38, 0.95 * scaleBoost),
    ];
    this.halves = [];
  }

  private getTitleShowcaseAnchors(w: number, h: number) {
    const compact = w < 440 && h < 720;
    return [
      { bx: compact ? 0.17 : 0.22, by: compact ? 0.785 : 0.73, amp: compact ? 9 : 14, freq: 1.0, phase: 0.0 },
      { bx: compact ? 0.83 : 0.78, by: compact ? 0.765 : 0.69, amp: compact ? 10 : 16, freq: 1.15, phase: 1.4 },
      { bx: 0.51, by: compact ? 0.845 : 0.84, amp: compact ? 7 : 11, freq: 0.9, phase: 2.3 },
      { bx: 0.82, by: compact ? 0.18 : 0.16, amp: compact ? 8 : 12, freq: 0.85, phase: 0.7 },
      { bx: 0.18, by: compact ? 0.2 : 0.18, amp: compact ? 9 : 13, freq: 0.95, phase: 1.9 },
    ];
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    const loop = (now: number) => {
      const rawMs = now - this.lastFrameMs;
      this.lastFrameMs = now;
      const dt = clampDt(rawMs / 1000, 0.05);

      if (this.occluded && this.phase === 'title') {
        this.rafId = window.requestAnimationFrame(loop);
        return;
      }

      if (this.settings.vfxQuality === 'auto' && this.phase === 'playing' && rawMs > 0 && rawMs < 250) {
        this.sampleAutoQuality(rawMs, now);
      }

      this.update(dt);
      if (this.phase !== 'paused' || this.needsPausedRender) {
        this.renderFrame();
        this.needsPausedRender = false;
      }

      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  private sampleAutoQuality(frameMs: number, nowMs: number): void {
    this.autoFrameSumMs += frameMs;
    this.autoFrameCount += 1;
    if (this.autoFrameCount < 45) return;

    const avgMs = this.autoFrameSumMs / this.autoFrameCount;
    this.autoFrameSumMs = 0;
    this.autoFrameCount = 0;

    // Respect 6s cooldown to prevent quality oscillation.
    if (nowMs - this.autoLastSwitchMs < 6000) return;

    if (avgMs > 26 && this.effectiveQuality !== 'low') {
      this.autoLastSwitchMs = nowMs;
      this.applyConcreteQuality(this.effectiveQuality === 'high' ? 'medium' : 'low');
    } else if (avgMs < 17.5 && this.effectiveQuality !== 'high') {
      this.autoLastSwitchMs = nowMs;
      this.applyConcreteQuality(this.effectiveQuality === 'low' ? 'medium' : 'high');
    }
  }

  destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.haptics.stop();
    this.audio.destroy();
    this.input.destroy();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.updateCanvasSize);
    window.removeEventListener('pagehide', this.handlePageHide);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private resetRunState(modeId: GameModeId = this.modeManager.getModeId()): void {
    const modeConfig = this.modeManager.setMode(modeId);
    this.sessionId += 1;
    this.fruits = [];
    this.halves = [];
    this.effects.clear();
    this.input.clearAll();
    this.input.setEnabled(false);

    this.difficulty = new DifficultyManager(modeConfig.difficulty);
    this.difficulty.reset();
    this.powerUps.reset();
    this.countdown.cancel();

    const startingLives = modeConfig.startingLives ?? 0;
    this.scoreState = createInitialScoreState(this.readBestScore(modeConfig.id), startingLives);
    this.timeRemainingSec = modeConfig.durationSeconds;
    this.lastAnnouncedWholeSec =
      modeConfig.durationSeconds !== null ? Math.ceil(modeConfig.durationSeconds) : null;
    this.fruitsSpawned = 0;
    this.fruitsMissed = 0;
    this.hudSyncAccum = 0;
    this.gameOverReason = null;
    this.bombDetonatedThisRun = false;

    this.spawnTimer = modeConfig.id === 'classic' ? 0.55 : 0.42;
    this.sparkEmitTimer = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.missFlashAlpha = 0;
    this.explosionFlashAlpha = 0;
    this.criticalFlashAlpha = 0;
    this.freezeVisualAlpha = 0;
    this.frenzyVisualAlpha = 0;
    this.shieldFlashAlpha = 0;
    this.pendingGameOver = false;
    this.gameOverDelayTimer = 0;
    this.lastFrameMs = performance.now();
  }

  /** Start a new run in the requested mode with the 3-2-1-SLICE countdown freeze. */
  startWithCountdown(modeId?: GameModeId): void {
    this.audio.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    this.phase = 'restarting';
    this.syncBodyState();
    this.resetRunState(modeId ?? this.modeManager.getModeId());

    this.countdown.start();
    this.phase = 'countdown';
    this.audio.playCountdownTick(false);
    this.syncBodyState();
    this.emitHud();
  }

  /** Start gameplay immediately in the requested mode. */
  startGame(modeId?: GameModeId): void {
    this.audio.unlock();
    this.audio.playStart();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    this.phase = 'restarting';
    this.syncBodyState();
    this.resetRunState(modeId ?? this.modeManager.getModeId());

    this.phase = 'playing';
    this.input.setEnabled(true);
    this.syncBodyState();
    this.emitHud();
  }

  cancelCountdown(): void {
    if (this.phase === 'countdown') {
      this.countdown.cancel();
      this.returnToTitle();
    }
  }

  pauseGame(): void {
    if (this.phase === 'playing' && !this.pendingGameOver) {
      this.commitCombo();
      this.input.clearAll();
      this.haptics.setSuspended(true);
      this.audio.suspend();
      this.phase = 'paused';
      this.input.setEnabled(false);
      this.needsPausedRender = true;
      this.syncBodyState();
      this.emitHud();
    } else if (this.phase === 'countdown') {
      this.countdown.cancel();
      this.input.clearAll();
      this.haptics.setSuspended(true);
      this.audio.suspend();
      this.phase = 'paused';
      this.input.setEnabled(false);
      this.needsPausedRender = true;
      this.syncBodyState();
      this.emitHud();
    }
  }

  resumeGame(): void {
    if (this.phase === 'paused') {
      this.haptics.setSuspended(false);
      this.audio.resume();
      this.phase = 'playing';
      this.input.setEnabled(true);
      this.lastFrameMs = performance.now();
      this.syncBodyState();
      this.emitHud();
    }
  }

  togglePause(): void {
    if (this.phase === 'playing' || this.phase === 'countdown') {
      this.pauseGame();
    } else if (this.phase === 'paused') {
      this.resumeGame();
    }
  }

  returnToTitle(): void {
    this.countdown.cancel();
    this.phase = 'title';
    this.input.clearAll();
    this.input.setEnabled(false);
    this.effects.clear();
    this.difficulty.reset();
    this.powerUps.reset();
    this.timeRemainingSec = null;
    this.fruitsSpawned = 0;
    this.fruitsMissed = 0;
    this.gameOverReason = null;
    this.bombDetonatedThisRun = false;
    this.pendingGameOver = false;
    this.gameOverDelayTimer = 0;
    this.trauma = 0;
    this.missFlashAlpha = 0;
    this.explosionFlashAlpha = 0;
    this.criticalFlashAlpha = 0;
    this.freezeVisualAlpha = 0;
    this.frenzyVisualAlpha = 0;
    this.shieldFlashAlpha = 0;
    this.seedTitleFruits();
    this.emitHud();
  }

  toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  getPhase(): GamePhase {
    return this.phase;
  }

  private handleSwipeEnd(): void {
    if (this.phase !== 'playing' || this.pendingGameOver) {
      return;
    }
    if (this.commitCombo()) {
      this.emitHud();
    }
  }

  private commitCombo(): boolean {
    const mult = this.getActiveScoreMultiplier();
    const res = finalizeCombo(this.scoreState, mult);
    this.scoreState = res.next;

    if (res.bonusAwarded > 0) {
      if (this.scoreState.isNewBest) {
        this.writeBestScore(this.scoreState.bestScore);
      }
      const clampedX = Math.max(76, Math.min(this.bounds.width - 76, res.x));
      const clampedY = Math.max(92, Math.min(this.bounds.height - 92, res.y - 36));
      const sub = res.multiplierApplied > 1 ? `+${res.bonusAwarded} (2×)` : `+${res.bonusAwarded}`;
      this.effects.spawnCallout(
        `${res.comboCount}× COMBO`,
        clampedX,
        clampedY,
        res.multiplierApplied > 1 ? '#ffbd42' : '#fde047',
        1.14,
        sub
      );
      this.audio.playCombo(res.comboCount);
      this.haptics.combo(res.comboCount);
      if (res.newHighScoreTriggered) {
        this.celebrateNewBest();
      }
      return true;
    }
    return false;
  }

  private celebrateNewBest(): void {
    this.audio.playNewBest();
    this.effects.spawnCallout(
      'NEW BEST!',
      this.bounds.width * 0.5,
      Math.max(110, this.bounds.height * 0.22),
      '#fde047',
      1.15
    );
  }

  private finalizeRunCompletion(): void {
    if (this.completionEmittedForSession === this.sessionId) return;
    this.completionEmittedForSession = this.sessionId;
    if (!this.gameOverReason) return;

    const modeId = this.modeManager.getModeId();
    const accuracyPercent = computeAccuracyPercent(
      this.scoreState.slicedCount,
      this.fruitsMissed
    );
    this.onRunComplete?.(
      {
        sessionId: this.sessionId,
        modeId,
        score: this.scoreState.score,
        slicedCount: this.scoreState.slicedCount,
        criticalSlices: this.scoreState.criticalSlices,
        bestCombo: this.scoreState.bestCombo,
        activeTimeSec: this.difficulty.getElapsedSeconds(),
        powerUpsCollected: this.powerUps.getCollectedCount(),
        bombPenalties: this.scoreState.bombPenalties,
        fruitsMissed: this.fruitsMissed,
        accuracyPercent,
        combosOf5Plus: this.scoreState.combosOf5Plus,
      },
      this.gameOverReason,
      {
        sessionKey: `${this.runEpoch}:${this.sessionId}`,
        previousBestScore: this.scoreState.startingBestScore,
      }
    );
  }

  private emitHud(): void {
    const modeConfig = this.getModeConfig();
    const elapsed = this.difficulty.getElapsedSeconds();
    const accuracyPercent = computeAccuracyPercent(
      this.scoreState.slicedCount,
      this.fruitsMissed
    );

    this.onHudChange({
      phase: this.phase,
      modeId: modeConfig.id,
      score: this.scoreState.score,
      bestScore: this.scoreState.bestScore,
      lives: this.scoreState.lives,
      maxLives: modeConfig.startingLives ?? 0,
      unlimitedLives: modeConfig.startingLives === null,
      timeRemainingSec: this.timeRemainingSec,
      maxDurationSec: modeConfig.maxDurationSeconds,
      slicedCount: this.scoreState.slicedCount,
      bestCombo: this.scoreState.bestCombo,
      criticalSlices: this.scoreState.criticalSlices,
      rottenHits: this.scoreState.rottenHits,
      bombPenalties: this.scoreState.bombPenalties,
      powerUpsCollected: this.powerUps.getCollectedCount(),
      fruitsSpawned: this.fruitsSpawned,
      fruitsMissed: this.fruitsMissed,
      accuracyPercent,
      scoreMultiplier: this.getActiveScoreMultiplier(),
      shieldActive: this.powerUps.isShieldActive(),
      activePowerUps: this.powerUps.getActiveSnapshots(),
      difficultyTier: this.difficulty.getTier(elapsed),
      gameOverReason: this.gameOverReason,
      muted: this.audio.isMuted(),
      elapsedSeconds: elapsed,
      isNewBest: this.scoreState.isNewBest,
      sessionId: this.sessionId,
      countdownLabel: this.countdown.getLabel(),
      countdownStepIndex: this.countdown.getStepIndex(),
    });
  }

  private update(dt: number): void {
    // Visual decays continue even during hitstop.
    this.trauma = Math.max(0, this.trauma - dt * 2.5);
    this.missFlashAlpha = Math.max(0, this.missFlashAlpha - dt * 1.9);
    this.explosionFlashAlpha = Math.max(0, this.explosionFlashAlpha - dt * 2.4);
    this.criticalFlashAlpha = Math.max(0, this.criticalFlashAlpha - dt * 2.8);
    this.shieldFlashAlpha = Math.max(0, this.shieldFlashAlpha - dt * 2.2);

    const freezeTarget = this.powerUps.isFreezeActive() ? 1 : 0;
    const frenzyTarget = this.powerUps.isFrenzyActive() ? 1 : 0;
    this.freezeVisualAlpha += (freezeTarget - this.freezeVisualAlpha) * Math.min(1, dt * 8);
    this.frenzyVisualAlpha += (frenzyTarget - this.frenzyVisualAlpha) * Math.min(1, dt * 8);

    if (this.phase === 'title') {
      this.updateTitleShowcase(dt);
      return;
    }

    if (this.phase === 'countdown') {
      const res = this.countdown.advance(dt);
      if (res.completed) {
        this.phase = 'playing';
        this.input.setEnabled(true);
        this.audio.playStart();
        this.lastFrameMs = performance.now();
        this.syncBodyState();
        this.emitHud();
      } else if (res.changed) {
        this.audio.playCountdownTick(this.countdown.isFinalStep());
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'paused' || this.phase === 'restarting') {
      return;
    }

    // Blade trail & particle effects always stay responsive regardless of Freeze scaling.
    this.input.step(dt);
    this.emitBladeMotionSparks(dt);
    this.effects.step(dt, this.bounds.gravity);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.phase === 'gameover') {
      this.stepHalves(dt);
      return;
    }

    if (this.pendingGameOver) {
      this.stepHalves(dt);
      this.gameOverDelayTimer -= dt;
      if (this.gameOverDelayTimer <= 0) {
        this.pendingGameOver = false;
        this.phase = 'gameover';
        this.input.setEnabled(false);
        this.syncBodyState();
        this.finalizeRunCompletion();
        this.emitHud();
      }
      return;
    }

    const modeConfig = this.getModeConfig();
    let hudDirty = false;

    // 1. Advance active gameplay difficulty timer & power-up timers using UNSCALED dt.
    //    (Freeze slows flying objects, NEVER the main session countdown or UI timers!)
    this.difficulty.advance(dt, true);
    if (this.powerUps.advance(dt, true)) {
      hudDirty = true;
    }

    // 2. Process swipe segments FIRST so boundary-step hits are counted cleanly.
    const segments = this.input.consumeSegments();
    for (let s = 0; s < segments.length; s++) {
      if (this.pendingGameOver) break;
      const seg = segments[s];
      const hits = detectSwipeHits(this.fruits, seg.ax, seg.ay, seg.bx, seg.by, 7);
      for (let h = 0; h < hits.length; h++) {
        const hit = hits[h];
        if (hit.fruit.entityType === 'powerup' && hit.fruit.powerUpKind) {
          this.activatePowerUpEntity(hit.fruit, hit.fruit.powerUpKind);
          hudDirty = true;
        } else if (hit.fruit.entityType === 'bomb') {
          this.handleBombHit(hit.fruit);
          hudDirty = true;
          if (this.pendingGameOver) break;
        } else if (hit.fruit.entityType === 'rotten') {
          this.sliceRottenFruit(hit.fruit, hit.cutAngle);
          hudDirty = true;
        } else {
          this.sliceFreshFruit(hit.fruit, hit.cutAngle, hit.isCritical);
          hudDirty = true;
        }
      }
    }

    // 3. Advance session countdown (strictly unscaled by Freeze).
    if (!this.pendingGameOver && this.timeRemainingSec !== null) {
      this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dt);
      const wholeSec = Math.ceil(this.timeRemainingSec);
      if (this.lastAnnouncedWholeSec !== wholeSec) {
        this.lastAnnouncedWholeSec = wholeSec;
        if (wholeSec > 0 && wholeSec <= 10) {
          this.audio.playFinalTick(wholeSec <= 3);
        }
        hudDirty = true;
      }

      if (this.timeRemainingSec <= 0) {
        // Timer expired: lock input, finalize pending combo ONCE with current multiplier,
        // stop spawning, and DO NOT count fruits still active on screen as misses.
        this.commitCombo();
        this.gameOverReason = 'time-up';
        this.audio.playGameOver();
        this.input.clearAll();
        this.input.setEnabled(false);
        this.pendingGameOver = true;
        this.gameOverDelayTimer = 0.45;
        this.emitHud();
        return;
      }
    }

    // 4. Finalize combo if its timer expired (only when not interrupted by fatal bomb).
    if (!this.pendingGameOver) {
      const comboTick = tickComboTimer(
        this.scoreState,
        dt,
        this.getActiveScoreMultiplier()
      );
      if (comboTick.bonusAwarded > 0) {
        this.scoreState = comboTick.next;
        if (this.scoreState.isNewBest) {
          this.writeBestScore(this.scoreState.bestScore);
        }
        const clampedX = Math.max(76, Math.min(this.bounds.width - 76, comboTick.x));
        const clampedY = Math.max(92, Math.min(this.bounds.height - 92, comboTick.y - 36));
        const sub =
          comboTick.multiplierApplied > 1
            ? `+${comboTick.bonusAwarded} (2×)`
            : `+${comboTick.bonusAwarded}`;
        this.effects.spawnCallout(
          `${comboTick.comboCount}× COMBO`,
          clampedX,
          clampedY,
          comboTick.multiplierApplied > 1 ? '#ffbd42' : '#fde047',
          1.18,
          sub
        );
        this.audio.playCombo(comboTick.comboCount);
        this.haptics.combo(comboTick.comboCount);
        if (comboTick.newHighScoreTriggered) {
          this.celebrateNewBest();
        }
        hudDirty = true;
      } else {
        this.scoreState = comboTick.next;
      }
    }

    // 5. Remove sliced or exploded entities immediately so they cannot re-trigger.
    for (let i = this.fruits.length - 1; i >= 0; i--) {
      if (this.fruits[i].sliced || this.fruits[i].exploded) {
        this.fruits.splice(i, 1);
      }
    }

    // 6. Step active entities with Freeze worldDt scaling (unscaled for normal play).
    const worldDt = dt * this.powerUps.getTimeScale();
    const diffParams = this.difficulty.getParams();

    this.sparkEmitTimer += dt;
    const emitSparkThisFrame = this.sparkEmitTimer >= 0.045;
    if (emitSparkThisFrame) {
      this.sparkEmitTimer = 0;
    }

    for (let i = this.fruits.length - 1; i >= 0; i--) {
      const entity = this.fruits[i];
      const { missed } = stepFruit(
        entity,
        worldDt,
        this.bounds,
        diffParams.launchSpeedScale
      );

      if (entity.entityType === 'bomb' && emitSparkThisFrame && entity.enteredPlayfield) {
        const tip = getBombFuseTipWorld(entity);
        this.effects.spawnFuseSpark(tip.x, tip.y, this.bounds.scale);
      }

      if (missed && !this.pendingGameOver) {
        this.fruits.splice(i, 1);
        this.fruitsMissed += 1;

        if (modeConfig.missCostsLife) {
          const result = applyFruitMiss(this.scoreState);
          this.scoreState = result.next;
          if (result.lifeLost) {
            this.audio.playMiss();
            this.haptics.miss();
            this.missFlashAlpha = 0.9;
            this.trauma = Math.min(1, this.trauma + 0.44);
            this.effects.spawnMissMarker(
              Math.max(40, Math.min(this.bounds.width - 40, entity.x)),
              this.bounds.height - 52
            );
            hudDirty = true;
          }
          if (result.gameOver) {
            this.gameOverReason = 'missed';
            this.audio.playGameOver();
            this.pendingGameOver = true;
            this.gameOverDelayTimer = 0.58;
            this.input.setEnabled(false);
            hudDirty = true;
            break;
          }
        } else {
          // Timed modes: missing fresh fruit never ends the run (no life loss).
          hudDirty = true;
        }
      } else if (entity.entityType !== 'fruit' && isEntityOffscreen(entity, this.bounds)) {
        // Missing bombs, rotten fruits, or power-ups NEVER penalizes.
        this.fruits.splice(i, 1);
      }
    }

    // 7. Step halves & clean up off-screen halves.
    this.stepHalves(worldDt);

    // 8. Spawn volleys & power-ups respecting mode rules, Frenzy & Freeze adjustments.
    if (!this.pendingGameOver) {
      const effectiveParams = {
        ...diffParams,
        bombProbability:
          modeConfig.bombBehavior === 'disabled' || this.powerUps.shouldSuppressHazardSpawning()
            ? 0
            : diffParams.bombProbability,
        rottenProbability:
          !modeConfig.rottenEnabled || this.powerUps.shouldSuppressHazardSpawning()
            ? 0
            : diffParams.rottenProbability,
      };

      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const pattern = this.difficulty.pickPattern(effectiveParams);
        const baseCount = this.difficulty.pickVolleyCount(effectiveParams);
        const desiredCount = Math.min(
          effectiveParams.maxActiveObjects,
          baseCount + this.powerUps.getExtraVolleyCount()
        );
        const spawned = spawnVolley(
          pattern,
          desiredCount,
          effectiveParams,
          this.bounds,
          this.fruits,
          this.allocId
        );
        for (let i = 0; i < spawned.length; i++) {
          this.fruits.push(spawned[i]);
          if (spawned[i].entityType === 'fruit') {
            this.fruitsSpawned += 1;
          }
        }
        const intervalScale = this.powerUps.getSpawnIntervalScale();
        this.spawnTimer =
          effectiveParams.spawnInterval * intervalScale * (0.88 + Math.random() * 0.24);
      }

      if (
        modeConfig.powerUpsEnabled &&
        this.powerUps.tickSpawnOpportunity(
          dt,
          true,
          this.timeRemainingSec,
          this.fruits,
          effectiveParams.maxActiveObjects
        )
      ) {
        const kind = this.powerUps.pickKind();
        const powerEntity = this.powerUps.spawnPowerUpEntity(
          kind,
          this.allocId(),
          this.bounds,
          this.fruits,
          this.difficulty.getElapsedSeconds()
        );
        if (powerEntity) {
          this.fruits.push(powerEntity);
        }
      }
    }

    // Gentle ~10 Hz sync while active power-ups or timed countdown ticks are running.
    this.hudSyncAccum += dt;
    if (
      hudDirty ||
      (this.hudSyncAccum >= 0.1 && this.powerUps.getActiveSnapshots().length > 0)
    ) {
      this.hudSyncAccum = 0;
      this.emitHud();
    }
  }

  private stepHalves(dt: number): void {
    for (let i = this.halves.length - 1; i >= 0; i--) {
      const { expired } = stepFruitHalf(this.halves[i], dt, this.bounds);
      if (expired) {
        this.halves.splice(i, 1);
      }
    }
  }

  private activatePowerUpEntity(entity: FruitEntity, kind: PowerUpKind): void {
    if (entity.sliced || entity.exploded) return;
    const modeConfig = this.getModeConfig();
    const res = this.powerUps.activate(
      kind,
      entity.id,
      this.timeRemainingSec,
      modeConfig.maxDurationSeconds
    );
    entity.sliced = true;
    if (!res.activated) return;

    const spec = POWERUP_CATALOG[kind];
    if (kind === 'extra-time' && res.extraTimeGranted > 0 && this.timeRemainingSec !== null) {
      const cap = modeConfig.maxDurationSeconds ?? 80;
      this.timeRemainingSec = Math.min(cap, this.timeRemainingSec + res.extraTimeGranted);
      this.lastAnnouncedWholeSec = Math.ceil(this.timeRemainingSec);
    }

    this.effects.spawnPowerUpBurst(entity.x, entity.y, spec.color, this.bounds.scale);

    const cx = Math.max(82, Math.min(this.bounds.width - 82, entity.x));
    const cy = Math.max(96, Math.min(this.bounds.height - 96, entity.y - entity.radius * 0.5));
    const calloutText =
      kind === 'extra-time'
        ? '+10 SEC'
        : kind === 'double-score'
          ? '2× SCORE'
          : kind === 'freeze'
            ? 'FREEZE'
            : kind === 'frenzy'
              ? 'FRENZY'
              : 'SHIELD';
    const subtext =
      kind === 'freeze'
        ? 'SLOW MOTION'
        : kind === 'frenzy'
          ? 'FRUIT RUSH'
          : kind === 'double-score'
            ? '8s MULTIPLIER'
            : kind === 'shield'
              ? res.shieldAlreadyActive
                ? 'ACTIVE'
                : 'BOMB GUARD'
              : undefined;

    this.effects.spawnCallout(cx === entity.x ? calloutText : calloutText, cx, cy, spec.color, 1.15, subtext);
    this.trauma = Math.min(1, this.trauma + 0.16);
    this.audio.playPowerUp(kind);
    this.haptics.powerUp();
  }

  private sliceFreshFruit(
    fruit: FruitEntity,
    cutAngle: number,
    isCritical: boolean
  ): void {
    if (fruit.sliced || fruit.exploded) return;
    fruit.sliced = true;

    const grantCritical = isCritical && !fruit.criticalAwarded;
    if (grantCritical) {
      fruit.criticalAwarded = true;
    }

    const modeConfig = this.getModeConfig();
    const spec = FRUIT_CATALOG[fruit.kind];
    const [left, right] = splitFruitIntoHalves(
      fruit,
      cutAngle,
      this.allocId,
      this.bounds.scale
    );
    this.halves.push(left, right);

    const basePoints = Math.max(1, spec.points * modeConfig.scoring.fruitPointsMultiplier);
    const mult = this.getActiveScoreMultiplier();
    const scoreRes = applyFruitSliceScore(
      this.scoreState,
      basePoints,
      grantCritical,
      fruit.x,
      fruit.y,
      mult,
      modeConfig.scoring.criticalBonusPoints
    );
    this.scoreState = scoreRes.next;
    if (scoreRes.next.isNewBest) {
      this.writeBestScore(scoreRes.next.bestScore);
    }

    this.effects.spawnSliceBurst(
      fruit.x,
      fruit.y,
      fruit.kind,
      cutAngle,
      fruit.radius,
      this.bounds.scale,
      grantCritical
    );

    if (grantCritical) {
      const cx = Math.max(88, Math.min(this.bounds.width - 88, fruit.x));
      const cy = Math.max(96, Math.min(this.bounds.height - 96, fruit.y - fruit.radius * 0.65));
      const critSub =
        scoreRes.multiplierApplied > 1
          ? `+${scoreRes.baseAwarded} · +${scoreRes.criticalBonus} CRIT (2×)`
          : `+${scoreRes.baseAwarded} · +${scoreRes.criticalBonus} CRIT`;
      this.effects.spawnCallout(
        'CRITICAL SLICE',
        cx,
        cy,
        '#fde047',
        0.96,
        critSub
      );
      this.criticalFlashAlpha = 0.72;
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.044);
      this.trauma = Math.min(1, this.trauma + 0.32);
      this.audio.playSlice(fruit.kind, scoreRes.next.comboCount);
      this.audio.playCritical();
      this.haptics.critical();
    } else {
      this.effects.spawnCallout(
        `+${scoreRes.pointsAwarded}`,
        fruit.x,
        fruit.y - fruit.radius * 0.55,
        scoreRes.multiplierApplied > 1 ? '#ffbd42' : '#fff7ed',
        scoreRes.multiplierApplied > 1 ? 1.06 : 0.95
      );
      this.trauma = Math.min(1, this.trauma + 0.14);
      if (fruit.kind === 'watermelon') {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.024);
      }
      this.audio.playSlice(fruit.kind, scoreRes.next.comboCount);
      this.haptics.slice();
    }

    if (scoreRes.newHighScoreTriggered) {
      this.celebrateNewBest();
    }
  }

  private sliceRottenFruit(fruit: FruitEntity, cutAngle: number): void {
    if (fruit.sliced || fruit.exploded) return;
    fruit.sliced = true;

    const [left, right] = splitFruitIntoHalves(
      fruit,
      cutAngle,
      this.allocId,
      this.bounds.scale
    );
    this.halves.push(left, right);

    const penalty = this.getModeConfig().scoring.rottenPenaltyPoints;
    const res = applyRottenFruitPenalty(this.scoreState, penalty);
    this.scoreState = res.next;

    this.effects.spawnRottenBurst(
      fruit.x,
      fruit.y,
      cutAngle,
      fruit.radius,
      this.bounds.scale
    );

    const cx = Math.max(70, Math.min(this.bounds.width - 70, fruit.x));
    const cy = Math.max(92, Math.min(this.bounds.height - 92, fruit.y - fruit.radius * 0.5));
    this.effects.spawnCallout(
      `-${penalty}`,
      cx,
      cy,
      '#fca5a5',
      1.08,
      'ROTTEN'
    );
    this.missFlashAlpha = Math.max(this.missFlashAlpha, 0.58);
    this.trauma = Math.min(1, this.trauma + 0.28);
    this.audio.playRotten();
    this.haptics.rotten();
  }

  private handleBombHit(bomb: FruitEntity): void {
    if (bomb.exploded || this.pendingGameOver) return;
    const modeConfig = this.getModeConfig();

    if (modeConfig.bombBehavior === 'gameover') {
      this.triggerClassicBombExplosion(bomb);
      return;
    }

    if (modeConfig.bombBehavior === 'penalty') {
      bomb.exploded = true;
      bomb.sliced = true;
      const blocked = this.powerUps.consumeShield();
      const penalty = modeConfig.scoring.bombPenaltyPoints;
      const res = applyArcadeBombPenalty(this.scoreState, penalty, blocked);
      this.scoreState = res.next;

      const cx = Math.max(82, Math.min(this.bounds.width - 82, bomb.x));
      const cy = Math.max(106, Math.min(this.bounds.height - 106, bomb.y - 24));

      if (blocked) {
        this.effects.spawnShieldBlockBurst(bomb.x, bomb.y, this.bounds.scale);
        this.effects.spawnCallout('BLOCKED!', cx, cy, '#34d399', 1.22, 'SHIELD USED');
        this.shieldFlashAlpha = 1.0;
        this.trauma = Math.min(1, this.trauma + 0.36);
        this.audio.playShieldBlock();
        this.haptics.shieldBlock();
      } else {
        this.effects.spawnExplosion(bomb.x, bomb.y, this.bounds.scale * 0.86);
        this.effects.spawnCallout(`-${penalty}`, cx, cy, '#fca5a5', 1.24, 'BOMB');
        this.explosionFlashAlpha = 0.55;
        this.missFlashAlpha = 0.85;
        this.trauma = Math.min(1, this.trauma + 0.68);
        this.audio.playExplosion();
        this.haptics.explosion();
      }
    }
  }

  private triggerClassicBombExplosion(bomb: FruitEntity): void {
    if (bomb.exploded || this.bombDetonatedThisRun || this.pendingGameOver) {
      return;
    }
    bomb.exploded = true;
    bomb.sliced = true;
    this.bombDetonatedThisRun = true;
    this.gameOverReason = 'bomb';

    this.scoreState = applyBombGameOver(cancelCombo(this.scoreState));
    this.input.clearAll();
    this.input.setEnabled(false);

    this.effects.spawnExplosion(bomb.x, bomb.y, this.bounds.scale);
    this.effects.spawnCallout(
      'BOOM!',
      Math.max(80, Math.min(this.bounds.width - 80, bomb.x)),
      Math.max(110, Math.min(this.bounds.height - 110, bomb.y - 24)),
      '#fecaca',
      1.3
    );

    this.explosionFlashAlpha = 1.0;
    this.missFlashAlpha = 1.0;
    this.hitstopTimer = 0.065;
    this.trauma = 1.0;
    this.pendingGameOver = true;
    this.gameOverDelayTimer = 0.78;
    this.audio.playExplosion();
    this.haptics.explosion();
  }

  private updateTitleShowcase(dt: number): void {
    if (this.settings.reducedMotion) {
      return;
    }
    this.titleShowcaseTimer += dt;
    const t = this.titleShowcaseTimer;
    const w = this.bounds.width;
    const h = this.bounds.height;

    const anchors = this.getTitleShowcaseAnchors(w, h);

    for (let i = 0; i < this.fruits.length && i < anchors.length; i++) {
      const f = this.fruits[i];
      const a = anchors[i];
      f.x = w * a.bx + Math.sin(t * a.freq * 0.6 + a.phase) * 5;
      f.y = h * a.by + Math.sin(t * a.freq + a.phase) * a.amp;
      f.rotation += f.angularVelocity * dt;
    }
  }

  private makeFixtureFruit(
    kind: FruitEntity['kind'],
    x: number,
    y: number,
    entityType: FruitEntity['entityType'] = 'fruit',
    powerUpKind?: PowerUpKind
  ): FruitEntity {
    const s = this.bounds.scale;
    const radius =
      entityType === 'bomb'
        ? BOMB_BASE_RADIUS * s
        : entityType === 'powerup'
          ? POWERUP_BASE_RADIUS * s
          : FRUIT_CATALOG[kind].baseRadius * s;
    return {
      id: this.allocId(),
      entityType,
      kind,
      powerUpKind,
      x,
      y,
      vx: 0,
      vy: 0,
      radius,
      rotation: entityType === 'powerup' ? 0.08 : -0.2,
      angularVelocity: 0.4,
      sliced: false,
      exploded: false,
      criticalAwarded: false,
      enteredPlayfield: true,
      spawnTime: 0,
      fusePhase: 0.6,
    };
  }

  /**
   * Development-only deterministic scene fixture hooks for automated screenshot
   * verification. Never exposed as visible UI and stripped from production builds.
   */
  applyDevFixture(kind: DevFixtureKind): void {
    if (!import.meta.env.DEV) return;
    const w = this.bounds.width;
    const h = this.bounds.height;

    if (kind === 'bomb') {
      this.startGame('classic');
      const bomb = this.makeFixtureFruit('orange', w * 0.5, h * 0.48, 'bomb');
      this.triggerClassicBombExplosion(bomb);
      this.effects.step(0.12, this.bounds.gravity);
      this.explosionFlashAlpha = 0.25;
      this.missFlashAlpha = 0.5;
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'rotten') {
      this.startGame('classic');
      const rotten = this.makeFixtureFruit('apple', w * 0.5, h * 0.46, 'rotten');
      this.scoreState = { ...this.scoreState, score: 45, bestScore: 60 };
      this.sliceRottenFruit(rotten, -0.4);
      this.stepHalves(0.18);
      this.effects.step(0.08, this.bounds.gravity);
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'crit-combo') {
      this.startGame('classic');
      const watermelon = this.makeFixtureFruit('watermelon', w * 0.48, h * 0.5);
      const orange = this.makeFixtureFruit('orange', w * 0.54, h * 0.54);
      this.sliceFreshFruit(watermelon, -0.32, true);
      this.sliceFreshFruit(orange, -0.32, false);
      this.commitCombo();
      this.stepHalves(0.16);
      this.effects.step(0.05, this.bounds.gravity);
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'arcade-powerups') {
      this.startGame('arcade');
      this.scoreState = { ...this.scoreState, score: 124, bestScore: 210 };
      this.timeRemainingSec = 42;
      this.fruits = [
        this.makeFixtureFruit('watermelon', w * 0.24, h * 0.36),
        this.makeFixtureFruit('orange', w * 0.76, h * 0.4),
        this.makeFixtureFruit('apple', w * 0.5, h * 0.68),
        this.makeFixtureFruit('orange', w * 0.32, h * 0.56, 'powerup', 'freeze'),
        this.makeFixtureFruit('orange', w * 0.68, h * 0.56, 'powerup', 'double-score'),
      ];
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'powerup-freeze') {
      this.startGame('arcade');
      this.scoreState = { ...this.scoreState, score: 88, bestScore: 150 };
      this.timeRemainingSec = 38;
      this.fruits = [
        this.makeFixtureFruit('watermelon', w * 0.28, h * 0.42),
        this.makeFixtureFruit('kiwi', w * 0.72, h * 0.36),
        this.makeFixtureFruit('orange', w * 0.5, h * 0.55, 'powerup', 'freeze'),
      ];
      this.powerUps.activate('freeze', this.allocId());
      this.freezeVisualAlpha = 1;
      this.effects.spawnPowerUpBurst(w * 0.5, h * 0.55, POWERUP_CATALOG.freeze.color, this.bounds.scale);
      this.effects.spawnCallout('FREEZE', w * 0.5, h * 0.44, POWERUP_CATALOG.freeze.color, 1.18, 'SLOW MOTION');
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'powerup-frenzy') {
      this.startGame('arcade');
      this.scoreState = { ...this.scoreState, score: 156, bestScore: 220 };
      this.timeRemainingSec = 31;
      this.fruits = [
        this.makeFixtureFruit('watermelon', w * 0.2, h * 0.38),
        this.makeFixtureFruit('orange', w * 0.45, h * 0.32),
        this.makeFixtureFruit('lemon', w * 0.74, h * 0.4),
        this.makeFixtureFruit('strawberry', w * 0.32, h * 0.62),
        this.makeFixtureFruit('apple', w * 0.68, h * 0.64),
        this.makeFixtureFruit('orange', w * 0.5, h * 0.5, 'powerup', 'frenzy'),
      ];
      this.powerUps.activate('frenzy', this.allocId());
      this.frenzyVisualAlpha = 1;
      this.effects.spawnPowerUpBurst(w * 0.5, h * 0.5, POWERUP_CATALOG.frenzy.color, this.bounds.scale);
      this.effects.spawnCallout('FRENZY', w * 0.5, h * 0.42, POWERUP_CATALOG.frenzy.color, 1.18, 'FRUIT RUSH');
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'powerup-double-score') {
      this.startGame('arcade');
      this.scoreState = { ...this.scoreState, score: 192, bestScore: 240 };
      this.timeRemainingSec = 27;
      this.fruits = [
        this.makeFixtureFruit('orange', w * 0.26, h * 0.44),
        this.makeFixtureFruit('watermelon', w * 0.74, h * 0.46),
        this.makeFixtureFruit('orange', w * 0.5, h * 0.56, 'powerup', 'double-score'),
      ];
      this.powerUps.activate('double-score', this.allocId());
      this.effects.spawnPowerUpBurst(w * 0.5, h * 0.56, POWERUP_CATALOG['double-score'].color, this.bounds.scale);
      this.effects.spawnCallout('2× SCORE', w * 0.5, h * 0.44, POWERUP_CATALOG['double-score'].color, 1.18, '8s MULTIPLIER');
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'powerup-shield') {
      this.startGame('arcade');
      this.scoreState = { ...this.scoreState, score: 112, bestScore: 200 };
      this.timeRemainingSec = 44;
      this.fruits = [
        this.makeFixtureFruit('kiwi', w * 0.28, h * 0.42),
        this.makeFixtureFruit('orange', w * 0.72, h * 0.42, 'bomb'),
        this.makeFixtureFruit('orange', w * 0.5, h * 0.56, 'powerup', 'shield'),
      ];
      this.powerUps.activate('shield', this.allocId());
      this.shieldFlashAlpha = 0.65;
      this.effects.spawnShieldBlockBurst(w * 0.5, h * 0.56, this.bounds.scale);
      this.effects.spawnCallout('SHIELD', w * 0.5, h * 0.44, POWERUP_CATALOG.shield.color, 1.18, 'BOMB GUARD');
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'powerup-extra-time') {
      this.startGame('arcade');
      this.scoreState = { ...this.scoreState, score: 134, bestScore: 200 };
      this.timeRemainingSec = 36;
      this.fruits = [
        this.makeFixtureFruit('lemon', w * 0.26, h * 0.44),
        this.makeFixtureFruit('strawberry', w * 0.74, h * 0.46),
        this.makeFixtureFruit('orange', w * 0.5, h * 0.56, 'powerup', 'extra-time'),
      ];
      this.powerUps.activate('extra-time', this.allocId(), this.timeRemainingSec, 80);
      this.timeRemainingSec = 46;
      this.effects.spawnPowerUpBurst(w * 0.5, h * 0.56, POWERUP_CATALOG['extra-time'].color, this.bounds.scale);
      this.effects.spawnCallout('+10 SEC', w * 0.5, h * 0.44, POWERUP_CATALOG['extra-time'].color, 1.2);
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'arcade-multi-powerup') {
      this.startGame('arcade');
      this.scoreState = { ...this.scoreState, score: 248, bestScore: 300 };
      this.timeRemainingSec = 24;
      this.fruits = [
        this.makeFixtureFruit('watermelon', w * 0.26, h * 0.46),
        this.makeFixtureFruit('orange', w * 0.62, h * 0.38),
        this.makeFixtureFruit('apple', w * 0.74, h * 0.62),
        this.makeFixtureFruit('lemon', w * 0.34, h * 0.72),
      ];
      this.powerUps.activate('frenzy', this.allocId());
      this.powerUps.activate('double-score', this.allocId());
      this.powerUps.activate('shield', this.allocId());
      this.frenzyVisualAlpha = 0.85;
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'arcade-final-countdown') {
      this.startGame('arcade');
      this.scoreState = { ...this.scoreState, score: 312, bestScore: 300, isNewBest: true };
      this.timeRemainingSec = 7.4;
      this.fruits = [
        this.makeFixtureFruit('watermelon', w * 0.32, h * 0.44),
        this.makeFixtureFruit('orange', w * 0.68, h * 0.5),
        this.makeFixtureFruit('kiwi', w * 0.5, h * 0.68),
      ];
      this.powerUps.activate('double-score', this.allocId());
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'time-attack-playing') {
      this.startGame('time-attack');
      this.scoreState = { ...this.scoreState, score: 174, bestScore: 220, slicedCount: 42 };
      this.fruitsSpawned = 47;
      this.fruitsMissed = 2;
      this.timeRemainingSec = 58.6;
      this.fruits = [
        this.makeFixtureFruit('watermelon', w * 0.26, h * 0.44),
        this.makeFixtureFruit('orange', w * 0.52, h * 0.36),
        this.makeFixtureFruit('apple', w * 0.76, h * 0.52),
        this.makeFixtureFruit('strawberry', w * 0.4, h * 0.66),
      ];
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'new-best' || kind === 'results-classic') {
      this.startGame('classic');
      this.scoreState = {
        ...this.scoreState,
        score: 186,
        bestScore: 186,
        startingBestScore: 120,
        isNewBest: true,
        slicedCount: 34,
        criticalSlices: 4,
        bestCombo: 5,
        lives: 0,
      };
      this.difficulty.advance(64, true);
      this.gameOverReason = 'missed';
      this.phase = 'gameover';
      this.input.setEnabled(false);
      this.syncBodyState();
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'results-arcade') {
      this.startGame('arcade');
      this.scoreState = {
        ...this.scoreState,
        score: 368,
        bestScore: 368,
        startingBestScore: 280,
        isNewBest: true,
        slicedCount: 58,
        criticalSlices: 7,
        bestCombo: 6,
        bombPenalties: 1,
      };
      this.powerUps.activate('freeze', this.allocId());
      this.powerUps.activate('frenzy', this.allocId());
      this.powerUps.activate('double-score', this.allocId());
      this.powerUps.activate('shield', this.allocId());
      this.powerUps.activate('extra-time', this.allocId());
      this.timeRemainingSec = 0;
      this.difficulty.advance(70, true);
      this.gameOverReason = 'time-up';
      this.phase = 'gameover';
      this.input.setEnabled(false);
      this.syncBodyState();
      this.emitHud();
      this.renderFrame();
      return;
    }

    if (kind === 'results-time-attack') {
      this.startGame('time-attack');
      this.scoreState = {
        ...this.scoreState,
        score: 294,
        bestScore: 320,
        startingBestScore: 320,
        isNewBest: false,
        slicedCount: 81,
        criticalSlices: 8,
        bestCombo: 5,
      };
      this.fruitsSpawned = 88;
      this.fruitsMissed = 4;
      this.timeRemainingSec = 0;
      this.difficulty.advance(90, true);
      this.gameOverReason = 'time-up';
      this.phase = 'gameover';
      this.input.setEnabled(false);
      this.syncBodyState();
      this.emitHud();
      this.renderFrame();
    }
  }

  private emitBladeMotionSparks(dt: number): void {
    if (this.settings.reducedMotion) return;
    const trail = this.input.trail;
    if (trail.length < 2) return;
    const tip = trail[trail.length - 1];
    if (tip.age > 0.06 || tip.speed < 280) return;

    const item = getCosmeticById(this.equippedBladeId);
    const kind = item?.particleKind;
    if (!kind || kind === 'none') return;

    const style = getBladeStyle(this.equippedBladeId);
    if (style.sparkColors.length === 0) return;

    this.bladeSparkTimer -= dt;
    if (this.bladeSparkTimer > 0) return;
    this.bladeSparkTimer = 0.045;

    if (Math.random() <= style.sparkChance) {
      const color = style.sparkColors[Math.floor(Math.random() * style.sparkColors.length)];
      this.effects.spawnBladeMotionParticle(tip.x, tip.y, color, this.bounds.scale, kind);
    }
  }

  private renderFrame(): void {
    const shakeScale = this.settings.reducedMotion ? 0.15 : 1;
    const shakeAmount = this.trauma * this.trauma * 10 * this.bounds.scale * shakeScale;
    const shakeX = shakeAmount > 0.1 ? (Math.random() * 2 - 1) * shakeAmount : 0;
    const shakeY = shakeAmount > 0.1 ? (Math.random() * 2 - 1) * shakeAmount : 0;
    const flashScale = this.settings.reducedMotion ? 0.25 : 1;

    this.renderer.render(this.ctx, {
      fruits: this.fruits,
      halves: this.halves,
      trail: this.input.trail,
      effects: this.effects,
      bounds: this.bounds,
      shakeX,
      shakeY,
      missFlashAlpha: this.missFlashAlpha * flashScale,
      explosionFlashAlpha: this.explosionFlashAlpha * flashScale,
      criticalFlashAlpha: this.criticalFlashAlpha * flashScale,
      freezeActiveAlpha: this.freezeVisualAlpha * (this.settings.reducedMotion ? 0.55 : 1),
      frenzyActiveAlpha: this.frenzyVisualAlpha * (this.settings.reducedMotion ? 0.55 : 1),
      shieldFlashAlpha: this.shieldFlashAlpha * flashScale,
      enableEdgeGlow: this.enableEdgeGlow,
      enableBladeGlow: this.enableBladeGlow,
      enableDropShadows: this.enableDropShadows,
      bladeId: this.equippedBladeId,
      backgroundId: this.equippedBackgroundId,
    });
  }
}
