import { Capacitor } from '@capacitor/core';

export type OtaUpdatePreference = 'ask' | 'auto' | 'manual';

export interface OtaManifest {
  version: string;
  nativeVersion?: string;
  minNativeVersion?: string;
  publishedAt?: string;
  url: string;
  apkUrl?: string;
  sha256?: string;
  sizeKB?: number;
  notes?: string;
}

export interface OtaCheckResult {
  available: boolean;
  requiresNativeApk?: boolean;
  currentVersion: string;
  manifest: OtaManifest | null;
  error?: string;
}

const PREF_STORAGE_KEY = 'gastotaka_ota_update_pref';
const DEFAULT_OTA_BASE_URL = 'https://gastotaka.vercel.app';
const DEFAULT_APK_URL =
  'https://github.com/lordgallego/FinTrack/releases/download/android-latest/GastoTaka.apk';

function parseSemverParts(v: string): [number, number, number] {
  const clean = (v || '').split('-')[0].trim();
  const [maj = 0, min = 0, pat = 0] = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return [maj, min, pat];
}

function isVersionOlder(current: string, minimum: string): boolean {
  const [cMaj, cMin, cPat] = parseSemverParts(current);
  const [mMaj, mMin, mPat] = parseSemverParts(minimum);
  if (cMaj !== mMaj) return cMaj < mMaj;
  if (cMin !== mMin) return cMin < mMin;
  return cPat < mPat;
}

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
    const bundleSha256 =
      typeof data?.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(data.sha256.trim())
        ? data.sha256.trim().toLowerCase()
        : '';

    const manifestUrlObj = new URL(getOtaManifestUrl());
    let parsedBundleUrl: URL | null = null;
    try {
      parsedBundleUrl = new URL(bundleUrl);
    } catch {
      parsedBundleUrl = null;
    }

    if (
      !remoteVersion ||
      !parsedBundleUrl ||
      parsedBundleUrl.protocol !== 'https:' ||
      parsedBundleUrl.origin !== manifestUrlObj.origin ||
      !/\.zip$/i.test(parsedBundleUrl.pathname) ||
      !bundleSha256
    ) {
      return {
        available: false,
        currentVersion,
        manifest: null,
        error: 'Update manifest is incomplete or invalid.',
      };
    }

    let safeApkUrl = DEFAULT_APK_URL;
    if (typeof data.apkUrl === 'string' && data.apkUrl.trim()) {
      const candidateApk = data.apkUrl.trim();
      if (
        candidateApk.startsWith('https://github.com/lordgallego/FinTrack/') ||
        candidateApk.startsWith(`${manifestUrlObj.origin}/`)
      ) {
        safeApkUrl = candidateApk;
      }
    }

    const manifest: OtaManifest = {
      version: remoteVersion,
      nativeVersion: data.nativeVersion,
      minNativeVersion: data.minNativeVersion,
      publishedAt: data.publishedAt,
      url: parsedBundleUrl.toString(),
      apkUrl: safeApkUrl,
      sha256: bundleSha256,
      sizeKB: typeof data.sizeKB === 'number' ? data.sizeKB : undefined,
      notes: typeof data.notes === 'string' ? data.notes : undefined,
    };

    // Check if the update requires a newer native Android APK (e.g., new native plugins/permissions)
    let requiresNativeApk = false;
    if (manifest.minNativeVersion) {
      try {
        const { App } = await import('@capacitor/app');
        const info = await App.getInfo();
        if (info?.version && isVersionOlder(info.version, manifest.minNativeVersion)) {
          requiresNativeApk = true;
        }
      } catch {
        // Ignore if native app info is unavailable
      }
    }

    return {
      available: requiresNativeApk || remoteVersion !== currentVersion,
      requiresNativeApk,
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
  let downloadHandle: { remove: () => Promise<void> } | null = null;
  let failedHandle: { remove: () => Promise<void> } | null = null;
  let nativeFailureReason = '';

  try {
    // Clean up any prior errored/stuck bundles so retries always start fresh
    try {
      const { bundles } = await CapacitorUpdater.list();
      for (const b of bundles || []) {
        if (b?.id && b.id !== 'builtin' && b.status === 'error') {
          await CapacitorUpdater.delete({ id: b.id }).catch(() => {});
        }
      }
    } catch {
      // Ignore cleanup errors
    }

    downloadHandle = await CapacitorUpdater.addListener('download', (event) => {
      const pct = Math.max(0, Math.min(100, Math.round(event.percent || 0)));
      options.onProgress?.(pct);
    });

    failedHandle = await CapacitorUpdater.addListener('downloadFailed', (event: any) => {
      if (event?.error && typeof event.error === 'string') {
        nativeFailureReason = event.error;
      }
    });

    if (!manifest.sha256) {
      throw new Error('Update package checksum is missing. Please try again later.');
    }

    options.onProgress?.(5);
    const bundle = await CapacitorUpdater.download({
      url: manifest.url,
      version: manifest.version,
      checksum: manifest.sha256,
    });

    options.onProgress?.(100);

    if (options.applyMode === 'immediate') {
      await CapacitorUpdater.set({ id: bundle.id });
    } else {
      await CapacitorUpdater.next({ id: bundle.id });
    }
  } catch (err: any) {
    const detail =
      nativeFailureReason ||
      err?.errorMessage ||
      err?.data?.message ||
      err?.message ||
      'Download failed.';
    if (
      nativeFailureReason &&
      err?.message &&
      !String(err.message).includes(nativeFailureReason)
    ) {
      throw new Error(`${err.message} (${nativeFailureReason})`);
    }
    throw new Error(detail);
  } finally {
    if (downloadHandle) {
      await downloadHandle.remove().catch(() => {});
    }
    if (failedHandle) {
      await failedHandle.remove().catch(() => {});
    }
  }
}
