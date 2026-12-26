import React, { useState, useEffect } from 'react';
import { Download, Loader2, Sparkles, X } from 'lucide-react';
import { OtaManifest } from '@/lib/otaUpdater';

interface AppUpdateModalProps {
  isOpen: boolean;
  currentVersion: string;
  manifest: OtaManifest | null;
  requiresNativeApk?: boolean;
  isInstalling: boolean;
  downloadPercent: number;
  errorMessage: string | null;
  onInstallNow: (rememberChoice: boolean) => void;
  onDownloadApkFallback?: () => void;
  onLater: (rememberChoice: boolean) => void;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  isOpen,
  currentVersion,
  manifest,
  requiresNativeApk = false,
  isInstalling,
  downloadPercent,
  errorMessage,
  onInstallNow,
  onDownloadApkFallback,
  onLater,
}) => {
  const [rememberChoice, setRememberChoice] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setRememberChoice(false);
    }
  }, [isOpen, manifest?.version]);

  if (!isOpen || !manifest) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ota-update-title"
        className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-6 shadow-2xl relative space-y-4"
      >
        {!isInstalling && (
          <button
            type="button"
            onClick={() => onLater(false)}
            aria-label="Close update prompt"
            className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-accent/15 text-accent border border-accent/25 flex items-center justify-center shrink-0">
            {isInstalling ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Sparkles className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h2
              id="ota-update-title"
              className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight"
            >
              {requiresNativeApk ? 'Android APK update available' : 'New update available'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {requiresNativeApk
                ? 'Includes new Android features — download updated APK?'
                : 'Install now or later?'}
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/10 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Version</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
              {currentVersion} → {manifest.version}
            </span>
          </div>
          {!requiresNativeApk && manifest.sizeKB && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Download size</span>
              <span className="font-mono font-semibold text-accent">
                ~{manifest.sizeKB} KB · Instant in-app
              </span>
            </div>
          )}
          {requiresNativeApk ? (
            <p className="pt-1.5 mt-1 border-t border-slate-200/70 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              This release adds native Android capabilities (such as notifications). Tap Download
              APK to install it right over your current app without losing your data.
            </p>
          ) : manifest.notes ? (
            <p className="pt-1.5 mt-1 border-t border-slate-200/70 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {manifest.notes}
            </p>
          ) : null}
        </div>

        {isInstalling && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>
                {downloadPercent >= 100
                  ? 'Applying update...'
                  : `Downloading update... ${downloadPercent}%`}
              </span>
              <span className="font-mono text-[11px] text-accent">{downloadPercent}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all duration-200"
                style={{ width: `${Math.max(8, downloadPercent)}%` }}
              />
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs text-rose-700 dark:text-rose-200 space-y-2"
          >
            <p className="break-words leading-relaxed">{errorMessage}</p>
            {!requiresNativeApk && onDownloadApkFallback && (
              <button
                type="button"
                onClick={onDownloadApkFallback}
                className="font-bold underline text-rose-800 dark:text-rose-100 hover:opacity-80 cursor-pointer"
              >
                Download latest APK directly instead →
              </button>
            )}
          </div>
        )}

        {!isInstalling && (
          <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberChoice}
              onChange={(e) => setRememberChoice(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 dark:border-white/20 text-accent focus:ring-accent"
            />
            <span className="text-xs leading-snug">
              <span className="block font-bold text-slate-800 dark:text-slate-100">
                Remember my choice
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Won&apos;t prompt on login next time. Change anytime in Profile → App Updates.
              </span>
            </span>
          </label>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={isInstalling}
            onClick={() => onLater(rememberChoice)}
            className="py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 transition disabled:opacity-50 cursor-pointer"
          >
            Later
          </button>
          <button
            type="button"
            disabled={isInstalling}
            onClick={() => onInstallNow(rememberChoice)}
            className="py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold bg-accent hover:bg-accent-hover text-accent-fg shadow-sm inline-flex items-center justify-center gap-1.5 transition disabled:opacity-60 cursor-pointer"
          >
            {isInstalling ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Installing</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>{requiresNativeApk ? 'Download APK' : 'Install Now'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
