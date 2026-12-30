/**
 * Native platform bridge for Capacitor 8 Android integration.
 *
 * Pure lifecycle/navigation/haptic-routing helpers are exported directly so they
 * can be unit-tested in Node without an Android runtime. Native plugin modules
 * are loaded lazily only when running inside a Capacitor native container so
 * web browsers incur zero overhead and never crash.
 */

import { resolveBackAction, type BackResolution, type NavigationState } from './navigation';

export type NativeHapticKind =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'warning'
  | 'error'
  | 'selection';

export type NativeBackAction =
  | BackResolution
  | { type: 'dismiss-confirm' }
  | { type: 'exit-app' };

export type HapticChannel = 'none' | 'native' | 'web';

/**
 * Determines which single haptic backend should fire for an event.
 * Guarantees native Capacitor haptics and Web Vibration API never double-fire.
 */
export function selectHapticChannel(params: {
  enabled: boolean;
  isNative: boolean;
  hasWebVibrate: boolean;
}): HapticChannel {
  if (!params.enabled) return 'none';
  if (params.isNative) return 'native';
  if (params.hasWebVibrate) return 'web';
  return 'none';
}

/**
 * Resolves the Android hardware/gesture back button across every app state.
 * - Dismisses an open ConfirmDialog first so destructive confirmations stay safe.
 * - Pauses active play/countdown instead of discarding runs.
 * - Returns to Pause when leaving in-game Settings.
 * - Returns to Menu from secondary screens and Results.
 * - Exits cleanly from the Main Menu without trapping the user.
 */
export function resolveNativeBackAction(
  nav: NavigationState,
  options: { hasConfirmDialog: boolean }
): NativeBackAction {
  if (options.hasConfirmDialog) {
    return { type: 'dismiss-confirm' };
  }
  const base = resolveBackAction(nav);
  if (base.type === 'none' && nav.screen === 'menu') {
    return { type: 'exit-app' };
  }
  return base;
}

/**
 * Prevents duplicate background/foreground transitions and tracks listener
 * attachment so React StrictMode remounts never leak duplicate handlers.
 */
export class NativeLifecycleController {
  private isBackgrounded = false;
  private attached = false;
  private onBackground: () => void;
  private onForeground: () => void;

  constructor(callbacks: { onBackground: () => void; onForeground: () => void }) {
    this.onBackground = callbacks.onBackground;
    this.onForeground = callbacks.onForeground;
  }

  markAttached(): boolean {
    if (this.attached) return false;
    this.attached = true;
    return true;
  }

  markDetached(): void {
    this.attached = false;
  }

  handleAppStateChange(isActive: boolean): 'background' | 'foreground' | 'noop' {
    if (!isActive) {
      if (this.isBackgrounded) return 'noop';
      this.isBackgrounded = true;
      this.onBackground();
      return 'background';
    }
    if (!this.isBackgrounded) return 'noop';
    this.isBackgrounded = false;
    this.onForeground();
    return 'foreground';
  }

  getBackgrounded(): boolean {
    return this.isBackgrounded;
  }
}

/**
 * Lightweight runtime detector that checks Capacitor's injected native bridge
 * without importing native plugins in Node or standard desktop browsers.
 */
export function isNativeAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }).Capacitor;
  if (!cap) return false;
  try {
    const isNative = typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : false;
    const platform = typeof cap.getPlatform === 'function' ? cap.getPlatform() : '';
    return Boolean(isNative && platform === 'android');
  } catch {
    return false;
  }
}

/**
 * Triggers a native Android haptic pulse via @capacitor/haptics.
 * Gracefully absorbs plugin errors on devices without a vibration motor.
 */
export async function triggerNativeHaptic(kind: NativeHapticKind): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    switch (kind) {
      case 'light':
        await Haptics.impact({ style: ImpactStyle.Light });
        break;
      case 'medium':
        await Haptics.impact({ style: ImpactStyle.Medium });
        break;
      case 'heavy':
        await Haptics.impact({ style: ImpactStyle.Heavy });
        break;
      case 'warning':
        await Haptics.notification({ type: NotificationType.Warning });
        break;
      case 'error':
        await Haptics.notification({ type: NotificationType.Error });
        break;
      case 'selection':
      default:
        await Haptics.selectionChanged();
        break;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Configures Android edge-to-edge dark system bars to match the walnut arcade theme.
 * Safe no-op on web.
 */
export async function configureNativeChrome(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setOverlaysWebView({ overlay: true });
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#241710' });
  } catch {
    // Ignore on unsupported OEM WebView builds; styles.xml provides defaults.
  }
}

/**
 * Dismisses the native Android splash screen once game assets have warmed up.
 * Safe no-op on web.
 */
export async function hideNativeSplash(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide({ fadeOutDuration: 180 });
  } catch {
    // Ignore if already dismissed or unavailable.
  }
}

/**
 * Exits the Android activity cleanly (used only when pressing Back on Main Menu).
 */
export async function exitNativeApp(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    const { App } = await import('@capacitor/app');
    await App.exitApp();
  } catch {
    // Ignore in web or restricted environments.
  }
}

export interface NativeLifecycleHandles {
  onBackground: () => void;
  onForeground: () => void;
  onBackButton: () => void;
}

/**
 * Attaches @capacitor/app lifecycle and hardware back-button listeners cleanly.
 * Returns an idempotent unsubscribe function that safely handles async setup races
 * (e.g. component unmounting before dynamic import resolves).
 */
export function attachNativeLifecycle(handlers: NativeLifecycleHandles): () => void {
  if (!isNativeAndroid()) {
    return () => {};
  }

  let disposed = false;
  const controller = new NativeLifecycleController({
    onBackground: handlers.onBackground,
    onForeground: handlers.onForeground,
  });
  const removers: Array<() => Promise<void> | void> = [];

  import('@capacitor/app')
    .then(async ({ App }) => {
      if (disposed || !controller.markAttached()) return;

      const stateHandle = await App.addListener('appStateChange', ({ isActive }) => {
        if (disposed) return;
        controller.handleAppStateChange(isActive);
      });
      if (disposed) {
        await stateHandle.remove();
        return;
      }
      removers.push(() => stateHandle.remove());

      const pauseHandle = await App.addListener('pause', () => {
        if (disposed) return;
        controller.handleAppStateChange(false);
      });
      if (disposed) {
        await pauseHandle.remove();
        return;
      }
      removers.push(() => pauseHandle.remove());

      const resumeHandle = await App.addListener('resume', () => {
        if (disposed) return;
        controller.handleAppStateChange(true);
      });
      if (disposed) {
        await resumeHandle.remove();
        return;
      }
      removers.push(() => resumeHandle.remove());

      const backHandle = await App.addListener('backButton', () => {
        if (disposed) return;
        handlers.onBackButton();
      });
      if (disposed) {
        await backHandle.remove();
        return;
      }
      removers.push(() => backHandle.remove());
    })
    .catch(() => {
      // Gracefully ignore missing native bridge at runtime.
    });

  return () => {
    disposed = true;
    controller.markDetached();
    while (removers.length > 0) {
      const remove = removers.pop();
      try {
        remove?.();
      } catch {
        // Ignore cleanup errors during teardown.
      }
    }
  };
}
