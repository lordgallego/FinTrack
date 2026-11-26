/**
 * Server-side Gemini Vision receipt extraction engine.
 * IMPORTANT: Never import this file from browser/client code under src/.
 * API keys are read exclusively from server environment variables (GEMINI_API_KEY).
 */

export const RECEIPT_EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Transportation',
  'Groceries',
  'Utilities & Bills',
  'Subscriptions',
  'Loan / Installment',
  'Child Care',
  'Shopping',
  'Entertainment',
  'Health & Medical',
  'Other',
] as const;

export interface ReceiptExtractionResult {
  merchant: string;
  amount: number;
  date: string; // YYYY-MM-DD
  category: (typeof RECEIPT_EXPENSE_CATEGORIES)[number];
  payment_method: string | null;
  notes: string;
  is_receipt: boolean;
}

export interface ScanReceiptInput {
  imageBase64: string;
  mimeType: string;
  today?: string;
}

export interface ScanReceiptEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

// ~4 MB base64 string cap (~3 MB binary) — well above compressed 1280px JPEG receipts (~150-300 KB)
const MAX_BASE64_LENGTH = 4_500_000;

const DEFAULT_MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
];

function getValidTodayStr(candidate?: string): string {
  if (candidate && /^\d{4}-\d{2}-\d{2}$/.test(candidate)) {
    return candidate;
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildReceiptPrompt(today: string): string {
  return [
    'You are an accurate receipt OCR and expense extraction assistant for GastoTaka, a Philippine personal finance tracker.',
    'Inspect the attached image and return a strict JSON object matching the provided schema.',
    '',
    'CRITICAL RULES:',
    '1. First decide `is_receipt`: set to `false` if the image is clearly NOT a receipt, sales invoice, utility bill, official receipt, or payment confirmation (e.g., selfie, scenery, meme, blank/completely illegible photo).',
    '2. Philippine Receipts & Currency (PHP / Php / ₱ / P):',
    '   - Extract `amount` as the FINAL GRAND TOTAL / TOTAL AMOUNT DUE / NET PAYABLE.',
    '   - Do NOT confuse `amount` with Subtotal, VATable Sales, 12% VAT, VAT-Exempt Sales, Service Charge alone, Senior/PWD discount line, Cash Tendered / Amount Paid, or Change / Sukli.',
    '   - Ignore BIR metadata such as TIN, MIN, PTU, Serial Number, Permit Number, OR#, SI#, POS Terminal ID, and reference codes when identifying the total amount.',
    '   - Return `amount` as a plain positive number (e.g. 485.50). If `is_receipt` is false or total is completely unreadable, return 0.',
    `3. Date: extract the transaction date in strict YYYY-MM-DD format. If the date is missing or unreadable, default to "${today}".`,
    '4. Merchant: extract the clean store, restaurant, utility, or vendor name (e.g., "Jollibee", "SM Supermarket", "Mercury Drug", "Shell", "Meralco").',
    `5. Category: choose strictly one of these exact categories: ${RECEIPT_EXPENSE_CATEGORIES.join(', ')}.`,
    '   - Fast food, restaurants, cafes, milk tea, food delivery -> "Food & Dining"',
    '   - Supermarkets, wet market, grocery/convenience store food staples -> "Groceries"',
    '   - Fuel/gas stations, Grab/ride-hailing, parking, tolls, transit -> "Transportation"',
    '   - Electricity, water, internet, mobile load/postpaid -> "Utilities & Bills"',
    '   - Pharmacies (Mercury Drug, Watsons meds), clinics, hospitals -> "Health & Medical"',
    '   - Retail apparel, hardware, gadgets, online shopping -> "Shopping"',
    '   - Streaming, SaaS, recurring memberships -> "Subscriptions"',
    '   - Movies, gaming, hobbies, leisure -> "Entertainment"',
    '   - Tuition, diapers, baby supplies, child expenses -> "Child Care"',
    '6. Payment method: if visible on the receipt, return a short label such as "Cash", "GCash", "Maya", "Card", "Debit Card", "Credit Card", "Bank Transfer", "MariBank", "BDO", "BPI", "Landbank", "GoTyme", etc.; otherwise return null.',
    '7. Notes: concise comma-separated summary of the main items purchased (max 120 characters), e.g., "2x Chickenjoy, Iced Coffee, Fries". Leave empty string if items are not legible.',
  ].join('\n');
}

function buildResponseSchema() {
  return {
    type: 'OBJECT',
    properties: {
      is_receipt: { type: 'BOOLEAN' },
      merchant: { type: 'STRING' },
      amount: { type: 'NUMBER' },
      date: { type: 'STRING' },
      category: {
        type: 'STRING',
        enum: [...RECEIPT_EXPENSE_CATEGORIES],
      },
      payment_method: {
        type: 'STRING',
        nullable: true,
      },
      notes: { type: 'STRING' },
    },
    required: [
      'is_receipt',
      'merchant',
      'amount',
      'date',
      'category',
      'payment_method',
      'notes',
    ],
  };
}

function sanitizeExtraction(raw: any, today: string): ReceiptExtractionResult {
  const isReceipt = Boolean(raw?.is_receipt);

  const merchant =
    typeof raw?.merchant === 'string' ? raw.merchant.trim().slice(0, 80) : '';

  const parsedNum = Number(raw?.amount);
  const amount =
    Number.isFinite(parsedNum) && parsedNum >= 0 && parsedNum <= 999_999_999
      ? Math.round(parsedNum * 100) / 100
      : 0;

  let date = today;
  if (typeof raw?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date.trim())) {
    const [y, m, d] = raw.date.trim().split('-').map(Number);
    const check = new Date(y, m - 1, d);
    if (
      y >= 2000 &&
      y <= 2100 &&
      check.getFullYear() === y &&
      check.getMonth() === m - 1 &&
      check.getDate() === d
    ) {
      date = raw.date.trim();
    }
  }

  const rawCategory = typeof raw?.category === 'string' ? raw.category.trim() : '';
  const category = (
    RECEIPT_EXPENSE_CATEGORIES.includes(
      rawCategory as (typeof RECEIPT_EXPENSE_CATEGORIES)[number]
    )
      ? rawCategory
      : 'Other'
  ) as (typeof RECEIPT_EXPENSE_CATEGORIES)[number];

  const paymentMethod =
    typeof raw?.payment_method === 'string' && raw.payment_method.trim().length > 0
      ? raw.payment_method.trim().slice(0, 40)
      : null;

  const notes =
    typeof raw?.notes === 'string' ? raw.notes.trim().slice(0, 140) : '';

  return {
    is_receipt: isReceipt,
    merchant,
    amount,
    date,
    category,
    payment_method: paymentMethod,
    notes,
  };
}

/**
 * Verifies the caller's Supabase access token when Supabase env vars are configured on the server.
 * Prevents unauthorized public abuse of GEMINI_API_KEY on deployed endpoints.
 */
export async function verifySupabaseAuthHeader(
  authHeader: string | undefined,
  env: ScanReceiptEnv
): Promise<{ ok: boolean; error?: string }> {
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnonKey || supabaseUrl.includes('your-project-id')) {
    return { ok: true };
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, error: 'Please sign in to scan receipts.' };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return { ok: false, error: 'Missing authentication token.' };
  }

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      return { ok: false, error: 'Session expired. Please sign in again to scan receipts.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not verify user session.' };
  }
}

export async function scanReceiptWithGemini(
  input: ScanReceiptInput,
  env: ScanReceiptEnv
): Promise<{ status: number; data?: ReceiptExtractionResult; error?: string }> {
  const apiKey = (env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 503,
      error:
        'Receipt scanner is not configured yet. Add GEMINI_API_KEY to your server environment variables.',
    };
  }

  const mimeType = (input.mimeType || '').trim().toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      status: 400,
      error: 'Unsupported image format. Please use JPG, PNG, WebP, or HEIC.',
    };
  }

  const cleanBase64 = (input.imageBase64 || '')
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/\s+/g, '');

  if (!cleanBase64 || cleanBase64.length < 32) {
    return { status: 400, error: 'No receipt image data received.' };
  }

  if (cleanBase64.length > MAX_BASE64_LENGTH) {
    return {
      status: 413,
      error: 'Receipt image is too large. Please try a closer or clearer photo.',
    };
  }

  const today = getValidTodayStr(input.today);
  const configuredModel = (env.GEMINI_MODEL || '').trim();
  const modelsToTry = Array.from(
    new Set([configuredModel, ...DEFAULT_MODEL_CHAIN].filter(Boolean))
  );

  const requestBody = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: buildReceiptPrompt(today) },
          {
            inline_data: {
              mime_type: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
              data: cleanBase64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: buildResponseSchema(),
    },
  };

  let lastErrorMessage = 'Failed to analyze receipt image.';
  let lastStatus = 502;

  for (const model of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(requestBody),
      });

      const payload: any = await response.json().catch(() => null);

      if (!response.ok) {
        const apiMsg = payload?.error?.message || `Gemini API returned ${response.status}`;
        lastErrorMessage = apiMsg;
        lastStatus = response.status === 429 ? 429 : 502;

        // Fall back to next model if this specific model ID is unavailable for the API key
        if (response.status === 404 || /not found|not supported/i.test(apiMsg)) {
          continue;
        }
        if (response.status === 401 || response.status === 403) {
          return {
            status: 502,
            error: 'Invalid or unauthorized GEMINI_API_KEY configured on the server.',
          };
        }
        if (response.status === 429) {
          return {
            status: 429,
            error: 'Receipt scanner rate limit reached. Please wait a few seconds and try again.',
          };
        }
        break;
      }

      const rawText: string | undefined =
        payload?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!rawText) {
        return {
          status: 422,
          error: 'Could not read the receipt clearly. Please retake the photo in better lighting.',
        };
      }

      const parsedJson = JSON.parse(rawText);
      const sanitized = sanitizeExtraction(parsedJson, today);
      return { status: 200, data: sanitized };
    } catch (err: any) {
      lastErrorMessage = err?.message || 'Network error contacting Gemini Vision API.';
      lastStatus = 502;
    }
  }

  return { status: lastStatus, error: lastErrorMessage };
}
