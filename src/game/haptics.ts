import {
  isNativeAndroid,
  selectHapticChannel,
  triggerNativeHaptic,
  type NativeHapticKind,
} from './nativePlatform';

/**
 * Safe, lightweight haptic feedback wrapper for Android (Capacitor Haptics)
 * and mobile web browsers (Vibration API).
 *
 * Guarantees strictly ONE channel fires per event so devices never double-vibrate,
 * and blocks new pulses immediately when disabled or stopped during pause/background.
 */
export class HapticsFeedback {
  private enabled = true;
  private suspended = false;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stop();
    }
  }

  setSuspended(suspended: boolean): void {
    this.suspended = suspended;
    if (suspended) {
      this.stop();
    }
  }

  stop(): void {
    if (isNativeAndroid()) {
      // Capacitor Haptics uses discrete OS-managed pulses; nothing persistent to cancel.
      return;
    }
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore blocked cancel calls in restricted contexts.
    }
  }

  private emit(webPattern: number | number[], nativeKind: NativeHapticKind): void {
    const hasWebVibrate =
      typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    const channel = selectHapticChannel({
      enabled: this.enabled && !this.suspended,
      isNative: isNativeAndroid(),
      hasWebVibrate,
    });

    if (channel === 'native') {
      void triggerNativeHaptic(nativeKind);
      return;
    }

    if (channel === 'web') {
      try {
        navigator.vibrate(webPattern);
      } catch {
        // Ignore blocked vibration calls (e.g., before user interaction).
      }
    }
  }

  slice(): void {
    this.emit(10, 'light');
  }

  critical(): void {
    this.emit([14, 18, 22], 'medium');
  }

  combo(count: number): void {
    this.emit(Math.min(32, 12 + count * 3), count >= 5 ? 'heavy' : 'medium');
  }

  rotten(): void {
    this.emit([22, 20, 22], 'warning');
  }

  miss(): void {
    this.emit(28, 'warning');
  }

  explosion(): void {
    this.emit([50, 24, 70], 'error');
  }

  powerUp(): void {
    this.emit([12, 16, 18], 'medium');
  }

  shieldBlock(): void {
    this.emit([26, 18, 16], 'heavy');
  }
}
