/**
 * Configurable pre-run countdown controller (3 → 2 → 1 → SLICE!).
 * Simulation, spawning, and difficulty timers stay frozen until finished.
 */

export interface CountdownConfig {
  steps: readonly string[];
  stepDurationSec: number;
  finalDurationSec: number;
}

export const DEFAULT_COUNTDOWN_CONFIG: CountdownConfig = {
  steps: ['3', '2', '1', 'SLICE!'],
  stepDurationSec: 0.72,
  finalDurationSec: 0.48,
};

export class CountdownController {
  private readonly config: CountdownConfig;
  private active = false;
  private stepIndex = 0;
  private stepElapsed = 0;

  constructor(config: CountdownConfig = DEFAULT_COUNTDOWN_CONFIG) {
    this.config = config;
  }

  start(): void {
    this.active = true;
    this.stepIndex = 0;
    this.stepElapsed = 0;
  }

  cancel(): void {
    this.active = false;
    this.stepIndex = 0;
    this.stepElapsed = 0;
  }

  isActive(): boolean {
    return this.active;
  }

  getLabel(): string | null {
    if (!this.active) return null;
    return this.config.steps[this.stepIndex] ?? null;
  }

  getStepIndex(): number {
    return this.stepIndex;
  }

  isFinalStep(): boolean {
    return this.active && this.stepIndex === this.config.steps.length - 1;
  }

  /**
   * Advance countdown timer. Returns `{ changed, completed }`.
   */
  advance(dt: number): { changed: boolean; completed: boolean } {
    if (!this.active || dt <= 0) {
      return { changed: false, completed: false };
    }

    this.stepElapsed += dt;
    let changed = false;

    while (this.active) {
      const duration = this.isFinalStep()
        ? this.config.finalDurationSec
        : this.config.stepDurationSec;

      if (this.stepElapsed < duration) {
        break;
      }

      this.stepElapsed -= duration;
      this.stepIndex += 1;
      changed = true;

      if (this.stepIndex >= this.config.steps.length) {
        this.active = false;
        this.stepIndex = 0;
        this.stepElapsed = 0;
        return { changed: true, completed: true };
      }
    }

    return { changed, completed: false };
  }
}
