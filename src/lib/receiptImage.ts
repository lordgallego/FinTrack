import { Account } from '@/types';
import { ExpenseCategory } from '@/lib/categories';
import { supabase } from '@/lib/supabase';

export interface ReceiptScanData {
  merchant: string;
  amount: number;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  payment_method: string | null;
  notes: string;
  is_receipt: boolean;
}

export interface OptimizedReceiptImage {
  base64: string;
  mimeType: string;
  previewUrl: string;
  originalSizeKB: number;
  compressedSizeKB: number;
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
const MAX_ORIGINAL_BYTES = 20 * 1024 * 1024; // 20 MB raw photo guard
const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.8;

function isHeicFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  return (
    type === 'image/heic' ||
    type === 'image/heif' ||
    /\.(heic|heif)$/i.test(file.name || '')
  );
}

export function validateReceiptFile(file: File): string | null {
  if (!file) return 'No file selected.';
  const mime = (file.type || '').toLowerCase();
  const nameMatches = ALLOWED_EXTENSIONS.test(file.name || '');

  // Explicitly reject SVG or non-supported image formats even if MIME starts with image/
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

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image in this browser.'));
    img.src = src;
  });
}

/**
 * Validates, resizes (max 1280px), and compresses a receipt photo to JPEG (~0.8 quality)
 * client-side so mobile photos upload quickly and stay well within API payload limits.
 */
export async function optimizeReceiptImage(file: File): Promise<OptimizedReceiptImage> {
  const validationError = validateReceiptFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const originalSizeKB = Math.max(1, Math.round(file.size / 1024));
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('Could not read image dimensions.');
    }

    const longestSide = Math.max(width, height);
    const scale = longestSide > MAX_DIMENSION ? MAX_DIMENSION / longestSide : 1;
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Your browser could not prepare the receipt image.');
    }

    // Fill white background before drawing so transparent PNGs flatten cleanly
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    const compressedSizeKB = Math.max(1, Math.round((base64.length * 3) / 4 / 1024));

    return {
      base64,
      mimeType: 'image/jpeg',
      previewUrl: dataUrl,
      originalSizeKB,
      compressedSizeKB,
    };
  } catch (err) {
    // Graceful HEIC fallback on browsers (e.g. desktop Chrome) that cannot decode HEIC to canvas:
    // send raw HEIC directly to Gemini Vision (which natively supports image/heic) if <= 3.2 MB
    if (isHeicFile(file)) {
      if (file.size <= 3.2 * 1024 * 1024) {
        const dataUrl = await readFileAsDataUrl(file);
        const base64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
        return {
          base64,
          mimeType: 'image/heic',
          previewUrl: '',
          originalSizeKB,
          compressedSizeKB: originalSizeKB,
        };
      }
      throw new Error(
        'This HEIC photo is too large to send directly from this browser. Please convert it to JPG or take a photo on mobile.'
      );
    }

    if (err instanceof Error) throw err;
    throw new Error('Could not process this image. Please try another photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function scanReceiptViaApi(params: {
  imageBase64: string;
  mimeType: string;
  today: string;
  signal?: AbortSignal;
}): Promise<ReceiptScanData> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (supabase) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }
    } catch {
      // Proceed without bearer if session fetch fails; server will enforce auth if configured
    }
  }

  const response = await fetch('/api/scan-receipt', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      today: params.today,
    }),
  });

  const payload: any = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      payload?.error ||
        (response.status === 404
          ? 'Receipt scanning endpoint (/api/scan-receipt) is unavailable.'
          : 'Could not scan this receipt. Please try again or enter details manually.')
    );
  }

  if (!payload?.data) {
    throw new Error('Unexpected response from receipt scanner. Please enter details manually.');
  }

  return payload.data as ReceiptScanData;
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
    [/\bcash\b|\bpeso\b/i, 'cash'],
    [/\bgcash\b/i, 'gcash'],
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
