/**
 * Safe, lightweight haptic vibration wrapper for mobile devices.
 * Gracefully no-ops on browsers/devices without Vibration API support.
 */
export class HapticsFeedback {
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stop();
    }
  }

  stop(): void {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore blocked cancel calls in restricted contexts.
    }
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.enabled) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore blocked vibration calls (e.g., before user interaction).
    }
  }

  slice(): void {
    this.vibrate(10);
  }

  critical(): void {
    this.vibrate([14, 18, 22]);
  }

  combo(count: number): void {
    this.vibrate(Math.min(32, 12 + count * 3));
  }

  rotten(): void {
    this.vibrate([22, 20, 22]);
  }

  miss(): void {
    this.vibrate(28);
  }

  explosion(): void {
    this.vibrate([50, 24, 70]);
  }

  powerUp(): void {
    this.vibrate([12, 16, 18]);
  }

  shieldBlock(): void {
    this.vibrate([26, 18, 16]);
  }
}
