import { Account } from '@/types';
import { ParsedReceiptData, parsePhilippineReceipt } from '@/utils/receiptParser';

export type ReceiptScanData = ParsedReceiptData;

export interface PreprocessedReceiptImage {
  ocrInput: string | Blob;
  previewUrl: string;
  wasDarkMode: boolean;
  usedRawFallback: boolean;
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
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/bmp',
  'image/gif',
]);

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i;
const MAX_ORIGINAL_BYTES = 20 * 1024 * 1024; // 20 MB guard
const MAX_OCR_WIDTH = 1600;
const MAX_OCR_HEIGHT = 2400;
const MAX_CANVAS_PIXELS = 3_840_000; // Safe below iOS/Android canvas RAM limits
const SMALL_IMAGE_UPSCALE_THRESHOLD = 900;
const OCR_BORDER_PADDING = 16;
const MAX_PREVIEW_SIDE = 640;
const CONTRAST_FACTOR = 1.35;

export function validateReceiptFile(file: File): string | null {
  if (!file) return 'No file selected.';
  const mime = (file.type || '').toLowerCase();
  const name = file.name || '';
  const nameMatches = ALLOWED_EXTENSIONS.test(name);

  if (mime === 'image/svg+xml' || /\.svg$/i.test(name)) {
    return 'SVG files are not supported. Please choose a JPG, PNG, or WebP receipt image.';
  }

  // Some mobile pickers (Android Photo Picker / gallery intents) return empty MIME or
  // application/octet-stream with a numeric filename; defer final verification to magic bytes.
  const isGenericPickerMime = mime === '' || mime === 'application/octet-stream';
  const isSupportedImageMime =
    ALLOWED_MIME_TYPES.has(mime) || (mime.startsWith('image/') && mime !== 'image/svg+xml');

  if (!isSupportedImageMime && !nameMatches && !isGenericPickerMime) {
    return 'Unsupported file type. Please choose a JPG, PNG, or WebP receipt image.';
  }

  if (file.size === 0) {
    return 'Selected file is empty. Please choose a valid receipt image.';
  }

  if (file.size > MAX_ORIGINAL_BYTES) {
    return 'Photo is too large (max 20 MB). Please pick a smaller image.';
  }

  return null;
}

function sniffImageMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // GIF: GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif';
  }
  // BMP: BM
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'image/bmp';
  }
  // HEIC / HEIF / AVIF: ....ftyp
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
    if (brand.startsWith('hei') || brand.startsWith('mif') || brand.startsWith('msf')) {
      return 'image/heic';
    }
    if (brand === 'avif' || brand === 'avis') {
      return 'image/avif';
    }
  }

  return null;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file data.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read file data.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image element decode failed.'));
    img.src = src;
  });
}

interface DecodedImageSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

/**
 * Multi-stage mobile-resilient image decoder:
 * 1. createImageBitmap(blob) — fast, handles EXIF orientation & avoids Android blob: URL quirks
 * 2. createImageBitmap(blob, { resizeWidth: 1600 }) — handles huge 48MP mobile camera JPEGs safely
 * 3. HTMLImageElement via URL.createObjectURL(blob)
 * 4. HTMLImageElement via FileReader Data URL
 */
async function decodeImageResilient(blob: Blob): Promise<DecodedImageSource | null> {
  // Stage 1: Native createImageBitmap (best on Android Chrome & modern iOS Safari)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close(),
        };
      }
      bitmap.close();
    } catch {
      // Retry resized for ultra-high-megapixel mobile photos that exceed full-frame RAM
      try {
        const bitmap = await createImageBitmap(blob, { resizeWidth: MAX_OCR_WIDTH });
        if (bitmap.width > 0 && bitmap.height > 0) {
          return {
            source: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            cleanup: () => bitmap.close(),
          };
        }
        bitmap.close();
      } catch {
        // Fall through to Stage 2
      }
    }
  }

  // Stage 2: HTMLImageElement via object URL
  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(blob);
    const img = await loadImageElement(objectUrl);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w > 0 && h > 0) {
      return {
        source: img,
        width: w,
        height: h,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      };
    }
    URL.revokeObjectURL(objectUrl);
  } catch {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }

  // Stage 3: HTMLImageElement via FileReader Data URL (bypasses strict blob: quirks in WebViews/PWAs)
  try {
    const dataUrl = await readBlobAsDataUrl(blob);
    const img = await loadImageElement(dataUrl);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w > 0 && h > 0) {
      return {
        source: img,
        width: w,
        height: h,
        cleanup: () => {},
      };
    }
  } catch {
    // Fall through to Stage 4 raw Tesseract fallback
  }

  return null;
}

function clampByte(val: number): number {
  if (val < 0) return 0;
  if (val > 255) return 255;
  return val | 0;
}

function computeTargetDimensions(naturalW: number, naturalH: number): {
  targetW: number;
  targetH: number;
} {
  let scale = 1;

  // Gently upscale small cropped receipt screenshots so Tesseract reads decimal dots accurately
  if (naturalW < SMALL_IMAGE_UPSCALE_THRESHOLD && naturalH < 1200) {
    scale = Math.min(2, 1300 / naturalW, 1800 / naturalH);
  }

  // Clamp within mobile-safe max width, max height, and total pixel area
  const widthCap = MAX_OCR_WIDTH / naturalW;
  const heightCap = MAX_OCR_HEIGHT / naturalH;
  const areaCap = Math.sqrt(MAX_CANVAS_PIXELS / (naturalW * naturalH));
  scale = Math.min(scale, widthCap, heightCap, areaCap);

  return {
    targetW: Math.max(1, Math.round(naturalW * scale)),
    targetH: Math.max(1, Math.round(naturalH * scale)),
  };
}

/**
 * Preprocesses a receipt photo or e-wallet screenshot client-side on an HTML <canvas>:
 * 1. Detaches from transient mobile content:// streams by reading into an in-memory Blob & sniffing magic bytes.
 * 2. Decodes via a 4-stage resilient pipeline (createImageBitmap -> object URL -> Data URL -> raw WASM fallback).
 * 3. Resizes within mobile-safe canvas limits, upscaling small crops and adding white edge padding.
 * 4. Detects dark-mode screenshots (average luminance < 128) and inverts RGB so Tesseract reads dark text on light.
 * 5. Converts to grayscale and applies a mild contrast boost to sharpen digital fonts & thermal print.
 */
export async function preprocessReceiptImage(file: File): Promise<PreprocessedReceiptImage> {
  const validationError = validateReceiptFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const originalSizeKB = Math.max(1, Math.round(file.size / 1024));

  // Read file into an in-memory Blob immediately so mobile content:// URIs never expire mid-decode
  let memoryBlob: Blob = file;
  let detectedMime = (file.type || '').toLowerCase();
  try {
    const buffer = await file.arrayBuffer();
    const header = new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength));
    const sniffed = sniffImageMime(header);

    // Reject files that had empty/octet-stream MIME and failed image magic-byte check
    if (
      !sniffed &&
      (detectedMime === '' || detectedMime === 'application/octet-stream') &&
      !ALLOWED_EXTENSIONS.test(file.name || '')
    ) {
      throw new Error(
        'Unsupported file type. Please choose a JPG, PNG, or WebP receipt image.'
      );
    }

    if (sniffed) {
      detectedMime = sniffed;
    }
    memoryBlob = new Blob([buffer], { type: detectedMime || 'image/jpeg' });
  } catch (err: any) {
    if (err?.message?.includes('Unsupported file type')) {
      throw err;
    }
    memoryBlob = file;
  }

  const decoded = await decodeImageResilient(memoryBlob);

  // Stage 4 Fallback: If the mobile browser cannot decode into <canvas>, pass raw Blob straight to Tesseract WASM!
  if (!decoded) {
    return {
      ocrInput: memoryBlob,
      previewUrl: '',
      wasDarkMode: false,
      usedRawFallback: true,
      width: 0,
      height: 0,
      originalSizeKB,
    };
  }

  try {
    const { targetW, targetH } = computeTargetDimensions(decoded.width, decoded.height);
    const pad = OCR_BORDER_PADDING;
    const canvasW = targetW + pad * 2;
    const canvasH = targetH + pad * 2;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return {
        ocrInput: memoryBlob,
        previewUrl: '',
        wasDarkMode: false,
        usedRawFallback: true,
        width: decoded.width,
        height: decoded.height,
        originalSizeKB,
      };
    }

    // Draw natural image first for clean thumbnail preview
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.drawImage(decoded.source, pad, pad, targetW, targetH);

    // Create a compact preview thumbnail before grayscale/inversion
    let previewUrl = '';
    try {
      const previewScale = Math.min(1, MAX_PREVIEW_SIDE / Math.max(targetW, targetH));
      const previewCanvas = document.createElement('canvas');
      previewCanvas.width = Math.max(1, Math.round(targetW * previewScale));
      previewCanvas.height = Math.max(1, Math.round(targetH * previewScale));
      const previewCtx = previewCanvas.getContext('2d');
      if (previewCtx) {
        previewCtx.drawImage(
          canvas,
          pad,
          pad,
          targetW,
          targetH,
          0,
          0,
          previewCanvas.width,
          previewCanvas.height
        );
        previewUrl = previewCanvas.toDataURL('image/jpeg', 0.78);
      }
    } catch {
      previewUrl = '';
    }

    // Measure average luminance strictly over the receipt content region (excluding padding)
    const imageData = ctx.getImageData(pad, pad, targetW, targetH);
    const data = imageData.data;
    const pixelCount = targetW * targetH;

    let totalLuminance = 0;
    for (let i = 0; i < data.length; i += 4) {
      totalLuminance += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const avgLuminance = pixelCount > 0 ? totalLuminance / pixelCount : 255;
    const wasDarkMode = avgLuminance < 128;

    // Invert dark-mode images, convert to grayscale, and apply mild contrast boost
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

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.putImageData(imageData, pad, pad);
    const ocrDataUrl = canvas.toDataURL('image/png');

    return {
      ocrInput: ocrDataUrl,
      previewUrl,
      wasDarkMode,
      usedRawFallback: false,
      width: targetW,
      height: targetH,
      originalSizeKB,
    };
  } catch {
    // Graceful fallback if mobile GPU/canvas memory is exhausted during getImageData/toDataURL
    return {
      ocrInput: memoryBlob,
      previewUrl: '',
      wasDarkMode: false,
      usedRawFallback: true,
      width: decoded.width,
      height: decoded.height,
      originalSizeKB,
    };
  } finally {
    decoded.cleanup();
  }
}

/**
 * Runs 100% client-side OCR via lazy-loaded tesseract.js (eng) with live progress
 * and clean AbortSignal cancellation. Zero API keys or backend requests!
 */
export async function runLocalReceiptOcr(params: {
  ocrInput: string | Blob;
  today: string;
  onProgress?: (update: OcrProgressUpdate) => void;
  signal?: AbortSignal;
}): Promise<ReceiptScanData> {
  const { ocrInput, today, onProgress, signal } = params;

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

    const { data } = await worker.recognize(ocrInput);

    if (aborted || signal?.aborted) {
      throw createAbortError();
    }

    onProgress?.({ label: 'Extracting details...', percent: 100 });
    return parsePhilippineReceipt(data.text || '', today);
  } catch (err: any) {
    if (aborted || signal?.aborted) {
      throw createAbortError();
    }
    const rawMsg = String(err?.message || '');
    if (/format|decode|image|leptonica|read/i.test(rawMsg)) {
      throw new Error(
        'Could not read this image file on your device. If it is an HEIC photo, try taking a screenshot or saving it as JPG/PNG.'
      );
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
