import React, { useState, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Receipt,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  optimizeReceiptImage,
  ReceiptScanData,
  scanReceiptViaApi,
} from '@/lib/receiptImage';

interface ReceiptScannerPanelProps {
  todayStr: string;
  defaultExpanded?: boolean;
  onExtracted: (data: ReceiptScanData) => void;
  onScanError?: (message: string) => void;
  onClearAutoFill?: () => void;
}

type ScanStatus = 'idle' | 'scanning' | 'success' | 'not_receipt' | 'error';

export const ReceiptScannerPanel: React.FC<ReceiptScannerPanelProps> = ({
  todayStr,
  defaultExpanded = false,
  onExtracted,
  onScanError,
  onClearAutoFill,
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [sizeInfo, setSizeInfo] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lastResult, setLastResult] = useState<ReceiptScanData | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (defaultExpanded) {
      setIsExpanded(true);
    }
  }, [defaultExpanded]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const resetInputs = () => {
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const handleCancelOrRetake = (collapse = false) => {
    abortRef.current?.abort();
    abortRef.current = null;
    resetInputs();
    setStatus('idle');
    setPreviewUrl('');
    setSizeInfo('');
    setStatusMessage('');
    setLastResult(null);
    if (collapse) {
      setIsExpanded(false);
    }
  };

  const handleClearScanned = () => {
    handleCancelOrRetake(false);
    onClearAutoFill?.();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    resetInputs();
    if (!file) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsExpanded(true);
    setStatus('scanning');
    setStatusMessage('');
    setLastResult(null);

    try {
      const optimized = await optimizeReceiptImage(file);
      if (controller.signal.aborted) return;

      setPreviewUrl(optimized.previewUrl);
      setSizeInfo(`${optimized.compressedSizeKB} KB`);

      const extracted = await scanReceiptViaApi({
        imageBase64: optimized.base64,
        mimeType: optimized.mimeType,
        today: todayStr,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      if (!extracted.is_receipt) {
        const msg = "This doesn't look like a receipt. Try another photo or enter details manually.";
        setStatus('not_receipt');
        setStatusMessage(msg);
        onScanError?.("This doesn't look like a receipt.");
        return;
      }

      setLastResult(extracted);
      setStatus('success');
      onExtracted(extracted);
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      const friendly =
        err?.message ||
        'Could not scan this receipt. Please try a clearer photo or enter manually.';
      setStatus('error');
      setStatusMessage(friendly);
      onScanError?.(friendly);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  return (
    <div className="space-y-2">
      {/* Hidden native inputs: Rear camera capture + Gallery picker */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Collapsed prominent "Scan Receipt" CTA */}
      {!isExpanded ? (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="w-full py-3 px-4 rounded-2xl border border-dashed border-accent/55 bg-accent/[0.07] hover:bg-accent/[0.12] text-slate-900 dark:text-white flex items-center justify-between gap-3 transition active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent text-accent-fg flex items-center justify-center shrink-0 shadow-sm">
              <Camera className="w-4 h-4" />
            </div>
            <div className="text-left min-w-0">
              <div className="text-xs sm:text-sm font-bold flex items-center gap-1.5">
                <span>Scan Receipt</span>
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-accent/15 text-accent">
                  AI
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Take a photo or upload from gallery to auto-fill
              </div>
            </div>
          </div>
          <Sparkles className="w-4 h-4 text-accent shrink-0" />
        </button>
      ) : (
        <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-slate-950/70 space-y-3 animate-in fade-in duration-150">
          {/* Panel Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <Receipt className="w-4 h-4 text-accent" />
              <span>Scan Receipt</span>
            </div>
            <button
              type="button"
              onClick={() => handleCancelOrRetake(true)}
              title="Close receipt scanner"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Idle State: Two clear capture options */}
          {status === 'idle' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[52px] px-3 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition cursor-pointer"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Take Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[52px] px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-white/15 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 shrink-0 text-accent" />
                  <span>Gallery</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                Supports JPG, PNG, WebP &amp; HEIC · Auto-resized before upload
              </p>
            </div>
          )}

          {/* Scanning State: Clean preview + loading state + Cancel */}
          {status === 'scanning' && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10">
              <div className="w-16 h-20 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 shrink-0 relative flex items-center justify-center">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Receipt preview"
                    className="w-full h-full object-cover opacity-75"
                  />
                ) : (
                  <Receipt className="w-6 h-6 text-slate-400" />
                )}
                <div className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 text-white animate-spin" />
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span>Scanning receipt...</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Extracting merchant, total, date &amp; items
                  {sizeInfo ? ` (${sizeInfo})` : ''}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => handleCancelOrRetake(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Success State: Thumbnail + Auto-filled confirmation + Retake/Clear */}
          {status === 'success' && lastResult && (
            <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-center gap-3">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Scanned receipt"
                  className="w-12 h-16 rounded-lg object-cover border border-emerald-300/60 dark:border-emerald-500/30 shrink-0 bg-white"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Auto-filled from receipt — please verify</span>
                </div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300/90 truncate">
                  {lastResult.merchant || 'Receipt detected'}
                  {lastResult.payment_method ? ` · Paid via ${lastResult.payment_method}` : ''}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleCancelOrRetake(false)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-white/90 dark:bg-slate-900/80 hover:bg-white text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-500/30 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retake</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearScanned}
                    className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Not-a-Receipt or Error State */}
          {(status === 'not_receipt' || status === 'error') && (
            <div
              role="alert"
              className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                status === 'not_receipt'
                  ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
              }`}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Uploaded image preview"
                  className="w-11 h-14 rounded-lg object-cover border border-black/10 dark:border-white/15 shrink-0"
                />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <p className="font-semibold leading-relaxed">{statusMessage}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCancelOrRetake(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-white/15 hover:border-accent transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retake / Try Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCancelOrRetake(true)}
                    className="text-[11px] font-semibold opacity-80 hover:opacity-100 underline cursor-pointer"
                  >
                    Enter Manually
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
