import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor 8 configuration for Fruit Slice Rush.
 *
 * NOTE: `appId` is provisional until confirmed for Google Play publication.
 * Release builds strictly load locally bundled `dist/` assets with NO remote
 * server URL and NO live-reload connections.
 */
const config: CapacitorConfig = {
  appId: 'com.unique.fruitslicerush',
  appName: 'Fruit Slice Rush',
  webDir: 'dist',
  backgroundColor: '#241710',
  android: {
    allowMixedContent: false,
    captureInput: false,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#241710',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2500,
      launchAutoHide: false,
      backgroundColor: '#241710',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#241710',
      overlaysWebView: true,
    },
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
      hidden: false,
    },
  },
};

export default config;
