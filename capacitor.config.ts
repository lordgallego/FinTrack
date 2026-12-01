import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gastotaka.app',
  appName: 'GastoTaka',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    CapacitorUpdater: {
      // 100% self-hosted manual OTA flow driven by our in-app Update Modal ("Install Now / Later" + "Remember my choice")
      autoUpdate: false,
      statsUrl: '',
      resetWhenUpdate: true,
      appReadyTimeout: 10000,
    },
    StatusBar: {
      overlaysWebView: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_gastotaka',
      iconColor: '#10b981',
    },
  },
};

export default config;
