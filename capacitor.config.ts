/**
 * Offline-first Capacitor Android configuration for Tara Yantra (AGPL-3.0-only).
 * Zero backend, zero telemetry, bundled web/dist served from https://localhost.
 */
interface CapacitorAndroidConfig {
  readonly appId: string;
  readonly appName: string;
  readonly webDir: string;
  readonly server: {
    readonly androidScheme: "https";
    readonly cleartext: false;
    readonly allowNavigation: readonly string[];
  };
  readonly android: {
    readonly allowMixedContent: false;
    readonly captureInput: true;
    readonly webContentsDebuggingEnabled: false;
  };
}

const config: CapacitorAndroidConfig = {
  appId: "org.tarayantra.app",
  appName: "Tara Yantra",
  webDir: "web/dist",
  server: {
    androidScheme: "https",
    cleartext: false,
    allowNavigation: [],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
