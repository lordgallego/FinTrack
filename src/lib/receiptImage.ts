import { Account } from '@/types';
import { ParsedReceiptData, parsePhilippineReceipt } from '@/utils/receiptParser';

export type ReceiptScanData = ParsedReceiptData;

export interface PreprocessedReceiptImage {
  ocrDataUrl: string;
  previewUrl: string;
  wasDarkMode: boolean;
  width: number;
  height: number;
  originalSizeKB: number;
}

export interface OcrProgressUpdate {
  label: string;
  percent: number; // 0 to 100
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|heic|heif)$/i;
const MAX_ORIGINAL_BYTES = 20 * 1024 * 1024; // 20 MB guard
const MAX_OCR_WIDTH = 1600;
const MAX_PREVIEW_SIDE = 640;
const CONTRAST_FACTOR = 1.35;

export function validateReceiptFile(file: File): string | null {
  if (!file) return 'No file selected.';
  const mime = (file.type || '').toLowerCase();
  const nameMatches = ALLOWED_EXTENSIONS.test(file.name || '');

  if (mime === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) {
    return 'SVG files are not supported. Please choose a JPG, PNG, WebP, or HEIC photo.';
  }

  if (!ALLOWED_MIME_TYPES.has(mime) && !nameMatches) {
    return 'Unsupported file type. Please choose a JPG, PNG, WebP, or HEIC receipt photo.';
  }

  if (file.size > MAX_ORIGINAL_BYTES) {
    return 'Photo is too large (max 20 MB). Please pick a smaller image.';
  }

  return null;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          'Unable to open this image format in your browser. Please try a JPG, PNG, or WebP photo.'
        )
      );
    img.src = src;
  });
}

function clampByte(val: number): number {
  if (val < 0) return 0;
  if (val > 255) return 255;
  return val | 0;
}

/**
 * Preprocesses a receipt photo or e-wallet screenshot client-side on an HTML <canvas>:
 * 1. Resizes large images to max width 1600px (keeping aspect ratio).
 * 2. Detects dark-mode screenshots (average pixel luminance < 128) and inverts RGB
 *    so Tesseract always reads dark text on a light background.
 * 3. Converts to grayscale and applies a mild contrast boost to sharpen fonts & thermal print.
 */
export async function preprocessReceiptImage(file: File): Promise<PreprocessedReceiptImage> {
  const validationError = validateReceiptFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const originalSizeKB = Math.max(1, Math.round(file.size / 1024));
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);

    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) {
      throw new Error('Could not read image dimensions.');
    }

    // 1. Resize to max width 1600px (keep aspect ratio; never upscale)
    const scale = naturalW > MAX_OCR_WIDTH ? MAX_OCR_WIDTH / naturalW : 1;
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Your browser could not prepare the receipt image.');
    }

    // Flatten transparency onto white before reading pixels
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Create a clean natural thumbnail preview for the UI before grayscale/inversion
    const previewScale = Math.min(1, MAX_PREVIEW_SIDE / Math.max(targetW, targetH));
    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = Math.max(1, Math.round(targetW * previewScale));
    previewCanvas.height = Math.max(1, Math.round(targetH * previewScale));
    const previewCtx = previewCanvas.getContext('2d');
    if (previewCtx) {
      previewCtx.drawImage(canvas, 0, 0, previewCanvas.width, previewCanvas.height);
    }
    const previewUrl = previewCtx
      ? previewCanvas.toDataURL('image/jpeg', 0.78)
      : canvas.toDataURL('image/jpeg', 0.78);

    // 2. Measure average luminance to detect dark-mode screenshots
    const imageData = ctx.getImageData(0, 0, targetW, targetH);
    const data = imageData.data;
    const pixelCount = targetW * targetH;

    let totalLuminance = 0;
    for (let i = 0; i < data.length; i += 4) {
      totalLuminance += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const avgLuminance = pixelCount > 0 ? totalLuminance / pixelCount : 255;
    const wasDarkMode = avgLuminance < 128;

    // 3. Invert dark-mode images, convert to grayscale, and apply mild contrast boost
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      if (wasDarkMode) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }

      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      const boosted = clampByte((gray - 128) * CONTRAST_FACTOR + 128);

      data[i] = boosted;
      data[i + 1] = boosted;
      data[i + 2] = boosted;
      data[i + 3] = 255;
    }

    ctx.putImageData(imageData, 0, 0);
    const ocrDataUrl = canvas.toDataURL('image/png');

    return {
      ocrDataUrl,
      previewUrl,
      wasDarkMode,
      width: targetW,
      height: targetH,
      originalSizeKB,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Runs 100% client-side OCR via lazy-loaded tesseract.js (eng) with live progress
 * and clean AbortSignal cancellation. Zero API keys or backend requests!
 */
export async function runLocalReceiptOcr(params: {
  ocrDataUrl: string;
  today: string;
  onProgress?: (update: OcrProgressUpdate) => void;
  signal?: AbortSignal;
}): Promise<ReceiptScanData> {
  const { ocrDataUrl, today, onProgress, signal } = params;

  const createAbortError = () => {
    const err = new Error('Scan cancelled.');
    err.name = 'AbortError';
    return err;
  };

  if (signal?.aborted) {
    throw createAbortError();
  }

  onProgress?.({ label: 'Preparing scanner...', percent: 8 });

  // Dynamic import ensures tesseract.js is lazy-loaded only when the user actually scans
  const { createWorker } = await import('tesseract.js');

  if (signal?.aborted) {
    throw createAbortError();
  }

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  let aborted = false;

  const handleAbort = () => {
    aborted = true;
    if (worker) {
      const w = worker;
      worker = null;
      w.terminate().catch(() => {});
    }
  };

  signal?.addEventListener('abort', handleAbort, { once: true });

  try {
    worker = await createWorker('eng', 1, {
      logger: (msg) => {
        if (aborted || signal?.aborted) return;
        const pct = Math.max(0, Math.min(100, Math.round((msg.progress || 0) * 100)));

        if (msg.status === 'recognizing text') {
          const scaled = 35 + Math.round(pct * 0.65);
          onProgress?.({
            label: `Reading receipt... ${pct}%`,
            percent: Math.min(99, scaled),
          });
        } else if (msg.status === 'loading language traineddata') {
          onProgress?.({
            label: pct > 0 ? `Preparing scanner... ${pct}%` : 'Preparing scanner...',
            percent: Math.max(12, Math.round(pct * 0.32)),
          });
        } else {
          onProgress?.({
            label: 'Preparing scanner...',
            percent: Math.max(10, Math.min(34, Math.round(pct * 0.34))),
          });
        }
      },
    });

    if (aborted || signal?.aborted) {
      throw createAbortError();
    }

    onProgress?.({ label: 'Reading receipt... 0%', percent: 35 });

    const { data } = await worker.recognize(ocrDataUrl);

    if (aborted || signal?.aborted) {
      throw createAbortError();
    }

    onProgress?.({ label: 'Extracting details...', percent: 100 });
    return parsePhilippineReceipt(data.text || '', today);
  } catch (err) {
    if (aborted || signal?.aborted) {
      throw createAbortError();
    }
    throw err;
  } finally {
    signal?.removeEventListener('abort', handleAbort);
    if (worker) {
      const w = worker;
      worker = null;
      await w.terminate().catch(() => {});
    }
  }
}

/**
 * Matches a receipt's detected payment method (e.g. "Cash", "GCash", "Maya", "BPI")
 * against the user's configured account cards.
 */
export function matchAccountFromPaymentMethod(
  paymentMethod: string | null | undefined,
  accounts: Account[]
): Account | null {
  if (!paymentMethod || accounts.length === 0) return null;
  const q = paymentMethod.trim().toLowerCase();
  if (!q) return null;

  // 1. Direct match by account name or bankId
  const exact = accounts.find(
    (a) =>
      a.name.toLowerCase() === q ||
      a.bankId.toLowerCase() === q ||
      q.includes(a.name.toLowerCase()) ||
      a.name.toLowerCase().includes(q)
  );
  if (exact) return exact;

  // 2. Common Philippine payment aliases
  const aliasBankChecks: Array<[RegExp, string]> = [
    [/(?<!g)\bcash\b|\bpeso\b/i, 'cash'],
    [/\bg[\s-]?cash\b/i, 'gcash'],
    [/\bmaya\b|\bpaymaya\b/i, 'maya'],
    [/\bmaribank\b|\bseabank\b/i, 'maribank'],
    [/\bgotyme\b/i, 'gotyme'],
    [/\blandbank\b|\blbp\b/i, 'landbank'],
    [/\bbdo\b/i, 'bdo'],
    [/\bbpi\b/i, 'bpi'],
    [/\bmetrobank\b|\bmbtc\b/i, 'metrobank'],
    [/\bunionbank\b|\bubp\b/i, 'unionbank'],
    [/\brcbc\b/i, 'rcbc'],
    [/\bsecurity\b/i, 'securitybank'],
    [/\bchina\b/i, 'chinabank'],
    [/\bpnb\b/i, 'pnb'],
    [/\beastwest\b/i, 'eastwest'],
    [/\bcimb\b/i, 'cimb'],
  ];

  for (const [pattern, bankId] of aliasBankChecks) {
    if (pattern.test(q)) {
      const matched = accounts.find((a) => a.bankId === bankId);
      if (matched) return matched;
    }
  }

  return null;
}

export function formatReceiptNotes(merchant: string, notes: string): string {
  const cleanMerchant = (merchant || '').trim();
  const cleanNotes = (notes || '').trim();

  if (cleanMerchant && cleanNotes) {
    const combined = cleanNotes.toLowerCase().startsWith(cleanMerchant.toLowerCase())
      ? cleanNotes
      : `${cleanMerchant} — ${cleanNotes}`;
    return combined.slice(0, 200);
  }
  return (cleanMerchant || cleanNotes).slice(0, 200);
}
