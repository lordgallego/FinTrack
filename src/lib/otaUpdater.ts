import { Capacitor } from '@capacitor/core';

export type OtaUpdatePreference = 'ask' | 'auto' | 'manual';

export interface OtaManifest {
  version: string;
  nativeVersion?: string;
  minNativeVersion?: string;
  publishedAt?: string;
  url: string;
  sha256?: string;
  sizeKB?: number;
  notes?: string;
}

export interface OtaCheckResult {
  available: boolean;
  currentVersion: string;
  manifest: OtaManifest | null;
  error?: string;
}

const PREF_STORAGE_KEY = 'gastotaka_ota_update_pref';
const DEFAULT_OTA_BASE_URL = 'https://gustotaka.vercel.app';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getOtaManifestUrl(): string {
  const configured = (
    import.meta.env.VITE_OTA_BASE_URL ||
    import.meta.env.VITE_SITE_URL ||
    DEFAULT_OTA_BASE_URL
  )
    .trim()
    .replace(/\/+$/, '');
  const base = /^https:\/\//i.test(configured) ? configured : DEFAULT_OTA_BASE_URL;
  return `${base}/ota/manifest.json`;
}

export function getOtaUpdatePreference(): OtaUpdatePreference {
  try {
    const raw = localStorage.getItem(PREF_STORAGE_KEY);
    if (raw === 'ask' || raw === 'auto' || raw === 'manual') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'ask';
}

export function setOtaUpdatePreference(pref: OtaUpdatePreference): void {
  try {
    localStorage.setItem(PREF_STORAGE_KEY, pref);
  } catch {
    // Ignore storage errors
  }
}

export function getEmbeddedBundleVersion(): string {
  try {
    const meta = document.querySelector('meta[name="gastotaka-bundle-version"]');
    const content = meta?.getAttribute('content')?.trim();
    if (content) return content;
  } catch {
    // Ignore DOM access errors
  }
  return '1.0.0';
}

export async function getCurrentBundleVersion(): Promise<string> {
  const embedded = getEmbeddedBundleVersion();
  if (!isNativeApp()) return embedded;

  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    const current = await CapacitorUpdater.current();
    if (current?.bundle?.id && current.bundle.id !== 'builtin' && current.bundle.version) {
      return current.bundle.version;
    }
  } catch {
    // Fallback cleanly to embedded meta version
  }
  return embedded;
}

export async function checkForOtaUpdate(): Promise<OtaCheckResult> {
  const currentVersion = await getCurrentBundleVersion();

  if (!isNativeApp()) {
    return { available: false, currentVersion, manifest: null };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      available: false,
      currentVersion,
      manifest: null,
      error: 'You appear to be offline.',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);

  try {
    const url = `${getOtaManifestUrl()}?t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        available: false,
        currentVersion,
        manifest: null,
        error: `Update server returned HTTP ${res.status}.`,
      };
    }

    const data = (await res.json()) as Partial<OtaManifest>;
    const remoteVersion = typeof data?.version === 'string' ? data.version.trim() : '';
    const bundleUrl = typeof data?.url === 'string' ? data.url.trim() : '';

    if (!remoteVersion || !/^https:\/\/.+\.zip(\?.*)?$/i.test(bundleUrl)) {
      return {
        available: false,
        currentVersion,
        manifest: null,
        error: 'Update manifest is invalid.',
      };
    }

    const manifest: OtaManifest = {
      version: remoteVersion,
      nativeVersion: data.nativeVersion,
      minNativeVersion: data.minNativeVersion,
      publishedAt: data.publishedAt,
      url: bundleUrl,
      sha256: data.sha256,
      sizeKB: typeof data.sizeKB === 'number' ? data.sizeKB : undefined,
      notes: typeof data.notes === 'string' ? data.notes : undefined,
    };

    return {
      available: remoteVersion !== currentVersion,
      currentVersion,
      manifest,
    };
  } catch (err: any) {
    return {
      available: false,
      currentVersion,
      manifest: null,
      error:
        err?.name === 'AbortError'
          ? 'Update check timed out.'
          : err?.message || 'Unable to check for updates right now.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function downloadAndApplyOtaUpdate(
  manifest: OtaManifest,
  options: {
    applyMode: 'immediate' | 'next';
    onProgress?: (percent: number) => void;
  }
): Promise<void> {
  if (!isNativeApp()) {
    throw new Error('In-app OTA updates are only available in the Android app.');
  }

  const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  try {
    listenerHandle = await CapacitorUpdater.addListener('download', (event) => {
      const pct = Math.max(0, Math.min(100, Math.round(event.percent || 0)));
      options.onProgress?.(pct);
    });

    options.onProgress?.(5);
    const bundle = await CapacitorUpdater.download({
      url: manifest.url,
      version: manifest.version,
    });

    options.onProgress?.(100);

    if (options.applyMode === 'immediate') {
      await CapacitorUpdater.set({ id: bundle.id });
    } else {
      await CapacitorUpdater.next({ id: bundle.id });
    }
  } finally {
    if (listenerHandle) {
      await listenerHandle.remove().catch(() => {});
    }
  }
}
