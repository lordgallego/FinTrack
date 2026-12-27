export type ParsedEmailKind = 'receipt' | 'bill' | 'ignored';

export interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPayloadPart[];
}

export interface FinanceEmailInput {
  sender: string;
  subject: string;
  snippet?: string;
  bodyText: string;
  internalDateMs?: number;
}

export interface ParsedFinanceEmail {
  kind: ParsedEmailKind;
  merchant: string;
  amount: number | null;
  category: string;
  paymentMethod: string | null;
  emailDate: string; // YYYY-MM-DD
  dueDate: string | null; // YYYY-MM-DD
  rawSnippet: string;
}

export interface RecurringBillCandidate {
  id: string;
  name: string;
  kind: 'expense' | 'income';
  amount: number;
  category: string;
  accountName: string;
  dueDay: number;
  isActive?: boolean;
}

/**
 * Broad but finance-focused Gmail search query targeting Philippine banks,
 * e-wallets, utilities, telcos, subscriptions, and payment receipts/e-statements.
 */
export const GMAIL_FINANCE_SEARCH_QUERY = [
  'newer_than:30d',
  '(',
  'receipt OR "e-receipt" OR "e-statement" OR "statement of account" OR "billing statement" OR invoice OR "amount due" OR "due date"',
  'OR "you paid" OR "payment confirmation" OR "payment received" OR "successful payment" OR "transaction alert" OR "has been debited" OR "card purchase"',
  'OR gcash OR maya OR paymaya OR maribank OR seabank OR gotyme OR bdo OR bpi OR unionbank OR landbank OR metrobank OR securitybank OR atome',
  'OR meralco OR pldt OR globe OR smart OR converge OR maynilad OR "manila water" OR netflix OR spotify OR google OR grab OR foodpanda OR shopee OR lazada',
  ')',
].join(' ');

function decodeBase64Url(data: string): string {
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(normalized, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#8369;|&#x20b1;/gi, '₱')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function decodeGmailMessageBody(payload?: GmailPayloadPart | null): string {
  if (!payload) return '';

  const plainParts: string[] = [];
  const htmlParts: string[] = [];

  const visit = (part?: GmailPayloadPart | null) => {
    if (!part) return;
    const mime = String(part.mimeType || '').toLowerCase();
    if (part.body?.data) {
      const decoded = decodeBase64Url(part.body.data);
      if (mime === 'text/plain') {
        plainParts.push(decoded);
      } else if (mime === 'text/html') {
        htmlParts.push(decoded);
      } else if (!part.parts || part.parts.length === 0) {
        plainParts.push(decoded);
      }
    }
    if (Array.isArray(part.parts)) {
      part.parts.forEach(visit);
    }
  };

  visit(payload);

  const plain = plainParts.join('\n').trim();
  if (plain.length >= 25) {
    return plain.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').slice(0, 12000);
  }
  const html = htmlParts.join('\n').trim();
  if (html) {
    return stripHtmlToText(html).slice(0, 12000);
  }
  return plain.slice(0, 12000);
}

function toIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function parseDateFromSnippet(raw: string, fallbackYear: number): string | null {
  const text = raw.replace(/[,]/g, ' ').replace(/\s+/g, ' ').trim();

  // YYYY-MM-DD or YYYY/MM/DD
  let m = /\b(20\d{2})[-\/](\d{1,2})[-\/](\d{1,2})\b/.exec(text);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // Month DD YYYY (e.g., Nov 15 2026 or November 15)
  m = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:\s+(20\d{2}))?\b/i.exec(
    text
  );
  if (m) {
    const mo = MONTH_MAP[m[1].toLowerCase()];
    const d = Number(m[2]);
    const y = m[3] ? Number(m[3]) : fallbackYear;
    if (mo !== undefined && d >= 1 && d <= 31) {
      return `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // DD Month YYYY (e.g., 15 Nov 2026)
  m = /\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(20\d{2}))?\b/i.exec(
    text
  );
  if (m) {
    const d = Number(m[1]);
    const mo = MONTH_MAP[m[2].toLowerCase()];
    const y = m[3] ? Number(m[3]) : fallbackYear;
    if (mo !== undefined && d >= 1 && d <= 31) {
      return `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // MM/DD/YYYY
  m = /\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/.exec(text);
  if (m) {
    const mo = Number(m[1]);
    const d = Number(m[2]);
    const y = Number(m[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

function extractDueDate(fullText: string, emailYear: number): string | null {
  const dueLineRegex = /(?:due\s+date|payment\s+due(?:\s+date)?|please\s+pay\s+(?:on\s+or\s+)?before|pay\s+by)[:\s-]*([^\n]{3,42})/gi;
  let match: RegExpExecArray | null;
  while ((match = dueLineRegex.exec(fullText)) !== null) {
    const parsed = parseDateFromSnippet(match[1], emailYear);
    if (parsed) return parsed;
  }
  return null;
}

const IGNORED_NOISE_PATTERNS: RegExp[] = [
  /\b(?:one[- ]?time\s+(?:password|pin|code)|otp|verification\s+code|security\s+code|login\s+alert|new\s+sign[- ]?in|password\s+reset)\b/i,
  /\b(?:% off|promo\s+code|voucher|cashback\s+promo|flash\s+sale|limited[- ]?time\s+offer|unsubscribe\s+from\s+marketing|win\s+up\s+to|raffle|free\s+delivery)\b/i,
  /\b(?:failed\s+login|suspicious\s+sign[- ]?in|verify\s+your\s+email|confirm\s+your\s+email)\b/i,
];

const BILL_KEYWORDS =
  /\b(?:statement\s+of\s+account|billing\s+statement|e-?statement|e-?bill|electricity\s+bill|water\s+bill|internet\s+bill|monthly\s+bill|amount\s+due|total\s+amount\s+due|minimum\s+amount\s+due|payment\s+due|due\s+date|please\s+pay\s+(?:on\s+or\s+)?before|upcoming\s+bill|bill\s+reminder|bill\s+is\s+ready)\b/i;

const RECEIPT_KEYWORDS =
  /\b(?:e-?receipt|official\s+receipt|payment\s+receipt|receipt\s+for|you\s+paid|you\s+have\s+paid|payment\s+confirmation|payment\s+successful|payment\s+received|successfully\s+paid|transaction\s+alert|debit\s+alert|has\s+been\s+debited|debited\s+from|card\s+purchase|charged\s+to\s+your|thank\s+you\s+for\s+your\s+(?:order|payment|purchase)|order\s+confirmed|purchase\s+alert|transfer\s+successful|sent\s+(?:php|₱|p)\s*[\d,]+)/i;

const IGNORED_AMOUNT_LINE =
  /\b(?:available\s+balance|current\s+balance|ending\s+balance|remaining\s+balance|new\s+balance|running\s+balance|credit\s+limit|available\s+credit|rewards\s+points|points\s+earned|cashback|change\s+due|vat(?:able)?|tax\s+id|tin\b|min\b|reference\s*(?:no|num|#)|ref\s*(?:no|num|#|:)|account\s*(?:no|num|number)|invoice\s*(?:no|#)|meter\s*(?:no|reading))\b/i;

const HIGH_PRIORITY_BILL_LINE =
  /\b(?:total\s+amount\s+due|amount\s+due|total\s+due|bill\s+amount|balance\s+due|current\s+charges|amount\s+to\s+pay)\b/i;

const HIGH_PRIORITY_RECEIPT_LINE =
  /\b(?:total\s+amount|amount\s+paid|you\s+paid|grand\s+total|total\s+charged|payment\s+amount|debit(?:ed)?\s+(?:amount|of)?|order\s+total|total\s+bill|total[:\s])\b/i;

function parseNumericAmount(raw: string): number | null {
  const cleaned = raw.replace(/[,\s]/g, '');
  if (!cleaned || !/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  // Ignore long reference/account numbers
  const intPart = cleaned.split('.')[0];
  if (intPart.length >= 10) return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0 || val > 10_000_000) return null;
  return Math.round(val * 100) / 100;
}

function extractAmountsFromText(text: string, isBill: boolean): number | null {
  const lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const currencyAmountRe = /(?:₱|PHP|Php|php|\bP(?=\s*\d))\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/g;
  const plainDecimalRe = /\b([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}|[0-9]+\.[0-9]{2})\b/g;

  const candidates: Array<{ value: number; score: number }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const context = `${lines[i - 1] || ''} ${line}`.trim();

    if (IGNORED_AMOUNT_LINE.test(line) && !HIGH_PRIORITY_BILL_LINE.test(line) && !HIGH_PRIORITY_RECEIPT_LINE.test(line)) {
      continue;
    }

    const isHighBill = HIGH_PRIORITY_BILL_LINE.test(context);
    const isHighReceipt = HIGH_PRIORITY_RECEIPT_LINE.test(context);
    const baseScore =
      isBill && isHighBill
        ? 100
        : !isBill && isHighReceipt
        ? 100
        : isHighBill || isHighReceipt
        ? 85
        : /\b(?:paid|debited|charged|amount|total|due)\b/i.test(line)
        ? 55
        : 15;

    let match: RegExpExecArray | null;
    currencyAmountRe.lastIndex = 0;
    while ((match = currencyAmountRe.exec(line)) !== null) {
      const val = parseNumericAmount(match[1]);
      if (val !== null) {
        candidates.push({ value: val, score: baseScore + 25 + (match[1].includes('.') ? 5 : 0) });
      }
    }

    if (baseScore >= 55) {
      plainDecimalRe.lastIndex = 0;
      while ((match = plainDecimalRe.exec(line)) !== null) {
        const val = parseNumericAmount(match[1]);
        if (val !== null) {
          candidates.push({ value: val, score: baseScore + 10 });
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score || b.value - a.value);
  return candidates[0].value;
}

const KNOWN_PAYMENT_METHODS: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /\bmaribank\b|\bseabank\b/i, name: 'MariBank' },
  { pattern: /\bgcash\b/i, name: 'GCash' },
  { pattern: /\bpaymaya\b|\bmaya\b/i, name: 'Maya' },
  { pattern: /\bgotyme\b/i, name: 'GoTyme' },
  { pattern: /\blandbank\b|\blbp\b/i, name: 'Landbank' },
  { pattern: /\bbdo\b/i, name: 'BDO' },
  { pattern: /\bbpi\b/i, name: 'BPI' },
  { pattern: /\bunionbank\b|\bubp\b/i, name: 'UnionBank' },
  { pattern: /\bmetrobank\b/i, name: 'Metrobank' },
  { pattern: /\bsecurity\s*bank\b/i, name: 'Security Bank' },
  { pattern: /\brcbc\b/i, name: 'RCBC' },
  { pattern: /\bchinabank\b/i, name: 'China Bank' },
  { pattern: /\bpnb\b/i, name: 'PNB' },
  { pattern: /\batome\b/i, name: 'Atome' },
];

function detectPaymentMethod(sender: string, subject: string, bodyText: string): string | null {
  const headerText = `${sender}\n${subject}`;
  for (const pm of KNOWN_PAYMENT_METHODS) {
    if (pm.pattern.test(headerText)) return pm.name;
  }
  const snippet = bodyText.slice(0, 1200);
  for (const pm of KNOWN_PAYMENT_METHODS) {
    if (pm.pattern.test(snippet)) return pm.name;
  }
  return null;
}

const KNOWN_MERCHANTS: Array<{ pattern: RegExp; label: string; category: string }> = [
  { pattern: /\bmeralco\b/i, label: 'Meralco', category: 'Utilities & Bills' },
  { pattern: /\bmaynilad\b/i, label: 'Maynilad', category: 'Utilities & Bills' },
  { pattern: /\bmanila\s+water\b/i, label: 'Manila Water', category: 'Utilities & Bills' },
  { pattern: /\bpldt\b/i, label: 'PLDT', category: 'Utilities & Bills' },
  { pattern: /\bconverge\b/i, label: 'Converge', category: 'Utilities & Bills' },
  { pattern: /\bglobe\b/i, label: 'Globe', category: 'Utilities & Bills' },
  { pattern: /\bsmart\b/i, label: 'Smart', category: 'Utilities & Bills' },
  { pattern: /\bnetflix\b/i, label: 'Netflix', category: 'Subscriptions' },
  { pattern: /\bspotify\b/i, label: 'Spotify', category: 'Subscriptions' },
  { pattern: /\byoutube\s+premium\b|\bgoogle\s+one\b|\bgoogle\s+play\b|\bgoogle\s+ai\b|\bgemini\b/i, label: 'Google', category: 'Subscriptions' },
  { pattern: /\bapple\.com\b|\bicloud\b/i, label: 'Apple', category: 'Subscriptions' },
  { pattern: /\bgrab\s*food\b/i, label: 'GrabFood', category: 'Food & Dining' },
  { pattern: /\bfoodpanda\b/i, label: 'Foodpanda', category: 'Food & Dining' },
  { pattern: /\bjollibee\b|\bmcdonald|\bstarbucks\b|\bkfc\b|\bchowking\b|\bmang\s+inasal\b/i, label: 'Dining', category: 'Food & Dining' },
  { pattern: /\bgrab\b|\bangkas\b|\bjoyride\b|\bmove\s*it\b|\bpetron\b|\bshell\b|\bcaltex\b/i, label: 'Grab', category: 'Transportation' },
  { pattern: /\bshopee\b/i, label: 'Shopee', category: 'Shopping' },
  { pattern: /\blazada\b/i, label: 'Lazada', category: 'Shopping' },
  { pattern: /\bsm\s+(?:supermarket|markets)\b|\bpuregold\b|\brobinsons\s+supermarket\b|\bs&r\b|\blandmark\b/i, label: 'Groceries', category: 'Groceries' },
  { pattern: /\bmercury\s+drug\b|\bwatsons\b|\bhospital\b|\bclinic\b|\bpharmacy\b/i, label: 'Health & Pharmacy', category: 'Health & Medical' },
  { pattern: /\batome\b|\bspaylater\b|\bgloan\b|\bggives\b|\bhome\s+credit\b/i, label: 'Loan / Installment', category: 'Loan / Installment' },
  { pattern: /\bcinema\b|\bsteam\b|\bplaystation\b|\bnintendo\b/i, label: 'Entertainment', category: 'Entertainment' },
];

function extractSenderDisplayName(sender: string): string {
  const cleaned = sender
    .replace(/<[^>]+>/g, '')
    .replace(/["']/g, '')
    .replace(/\b(no-?reply|noreply|alerts?|notifications?|billing|statements?|e-?receipts?|support)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length >= 2) return cleaned.slice(0, 48);

  const emailDomain = /@([a-z0-9.-]+)/i.exec(sender)?.[1] || '';
  const root = emailDomain.split('.').slice(-2, -1)[0] || emailDomain;
  if (!root) return 'Unknown Merchant';
  return root.charAt(0).toUpperCase() + root.slice(1);
}

function extractMerchant(sender: string, subject: string, bodyText: string): { merchant: string; category: string } {
  // Check explicit "Paid to / Merchant / Recipient / Biller" lines first
  const explicitMatch = /(?:paid\s+to|merchant|recipient|biller|store|vendor|sent\s+to|at)[:\s]+([A-Za-z0-9&.,'’()\/\- ]{2,48})/i.exec(
    `${subject}\n${bodyText.slice(0, 1500)}`
  );
  const explicitMerchant = explicitMatch?.[1]
    ?.split(/\s{2,}|\n|(?:\s+on\s+)|(?:\s+for\s+PHP)|(?:\s+via\s+)/i)[0]
    ?.trim();

  const haystack = `${explicitMerchant || ''}\n${subject}\n${sender}\n${bodyText.slice(0, 1200)}`;
  for (const km of KNOWN_MERCHANTS) {
    if (km.pattern.test(haystack)) {
      const label =
        explicitMerchant &&
        explicitMerchant.length >= 3 &&
        !/^(your|you|the|our|a|an|php|p\d)/i.test(explicitMerchant)
          ? explicitMerchant.slice(0, 44)
          : km.label;
      return { merchant: label, category: km.category };
    }
  }

  if (
    explicitMerchant &&
    explicitMerchant.length >= 3 &&
    !/^(your|you|the|our|account|card|php|amount)/i.test(explicitMerchant)
  ) {
    return { merchant: explicitMerchant.slice(0, 44), category: 'Other' };
  }

  return {
    merchant: extractSenderDisplayName(sender),
    category: 'Other',
  };
}

function categorize(merchant: string, subject: string, bodyText: string, isBill: boolean, fallback: string): string {
  if (fallback !== 'Other') return fallback;
  const text = `${merchant} ${subject} ${bodyText.slice(0, 600)}`.toLowerCase();
  if (/\b(electric|water|internet|wifi|broadband|utility|utilities|bill|statement|postpaid)\b/.test(text)) {
    return 'Utilities & Bills';
  }
  if (/\b(subscription|membership|renewal|monthly plan|streaming)\b/.test(text)) {
    return 'Subscriptions';
  }
  if (/\b(loan|installment|amortization|paylater|due balance)\b/.test(text)) {
    return 'Loan / Installment';
  }
  if (/\b(food|restaurant|cafe|coffee|bakery|burger|pizza|ramen|milk\s*tea)\b/.test(text)) {
    return 'Food & Dining';
  }
  if (/\b(grocery|groceries|supermarket|market|mart)\b/.test(text)) {
    return 'Groceries';
  }
  if (/\b(ride|fuel|gasoline|toll|parking|flight|airline|grab|bus|train)\b/.test(text)) {
    return 'Transportation';
  }
  if (/\b(shop|store|mall|order|delivery|parcel|lazada|shopee)\b/.test(text)) {
    return 'Shopping';
  }
  if (/\b(clinic|hospital|doctor|dental|medicine|pharmacy|health)\b/.test(text)) {
    return 'Health & Medical';
  }
  if (isBill) return 'Utilities & Bills';
  return 'Other';
}

export function parseFinanceEmail(input: FinanceEmailInput): ParsedFinanceEmail {
  const sender = String(input.sender || '').trim();
  const subject = String(input.subject || '').trim();
  const bodyText = String(input.bodyText || '').trim();
  const snippet = String(input.snippet || bodyText.slice(0, 220)).trim();

  const dateObj =
    typeof input.internalDateMs === 'number' && Number.isFinite(input.internalDateMs)
      ? new Date(input.internalDateMs)
      : new Date();
  const emailDate = toIsoDate(dateObj);
  const emailYear = dateObj.getUTCFullYear();

  const headerAndSnippet = `${subject}\n${snippet}`;
  const fullText = `${subject}\n${bodyText}`;

  const baseIgnored: ParsedFinanceEmail = {
    kind: 'ignored',
    merchant: extractSenderDisplayName(sender),
    amount: null,
    category: 'Other',
    paymentMethod: null,
    emailDate,
    dueDate: null,
    rawSnippet: snippet.slice(0, 240),
  };

  // Skip OTPs, logins, promos, marketing emails immediately
  if (IGNORED_NOISE_PATTERNS.some((re) => re.test(headerAndSnippet))) {
    return baseIgnored;
  }

  const isBillSignal = BILL_KEYWORDS.test(fullText);
  const isReceiptSignal = RECEIPT_KEYWORDS.test(fullText);

  // Distinguish: "bill is ready / amount due" vs "payment confirmation / receipt"
  let kind: ParsedEmailKind = 'ignored';
  if (isReceiptSignal && !/\b(?:upcoming\s+bill|billing\s+statement\s+is\s+ready|statement\s+of\s+account)\b/i.test(subject)) {
    kind = 'receipt';
  } else if (isBillSignal) {
    kind = 'bill';
  } else if (isReceiptSignal) {
    kind = 'receipt';
  }

  if (kind === 'ignored') {
    return baseIgnored;
  }

  const amount = extractAmountsFromText(fullText, kind === 'bill');
  if (amount === null || amount <= 0) {
    // Require a valid positive PHP amount to record automatically or queue
    return baseIgnored;
  }

  const dueDate = kind === 'bill' ? extractDueDate(fullText, emailYear) : null;
  const paymentMethod = detectPaymentMethod(sender, subject, bodyText);
  const { merchant, category: detectedCat } = extractMerchant(sender, subject, bodyText);
  const category = categorize(merchant, subject, bodyText, kind === 'bill', detectedCat);

  return {
    kind,
    merchant,
    amount,
    category,
    paymentMethod,
    emailDate,
    dueDate,
    rawSnippet: snippet.slice(0, 240),
  };
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function matchAccountName(
  paymentMethod: string | null | undefined,
  accountNames: string[],
  defaultAccountName?: string | null
): string | null {
  if (accountNames.length === 0) return null;

  if (paymentMethod) {
    const pmNorm = normalizeToken(paymentMethod);
    const exact = accountNames.find((name) => normalizeToken(name) === pmNorm);
    if (exact) return exact;

    const aliasMap: Record<string, string[]> = {
      seabank: ['maribank'],
      maribank: ['seabank'],
      paymaya: ['maya'],
      maya: ['paymaya'],
      lbp: ['landbank'],
      ubp: ['unionbank'],
    };

    const aliases = aliasMap[pmNorm] || [];
    const partial = accountNames.find((name) => {
      const n = normalizeToken(name);
      return (
        n.includes(pmNorm) ||
        pmNorm.includes(n) ||
        aliases.some((alias) => n.includes(alias))
      );
    });
    if (partial) return partial;
  }

  if (defaultAccountName && accountNames.includes(defaultAccountName)) {
    return defaultAccountName;
  }

  return null;
}

const MATCH_STOP_WORDS = new Set([
  'bill',
  'bills',
  'payment',
  'monthly',
  'plan',
  'account',
  'statement',
  'subscription',
  'inc',
  'corp',
  'philippines',
  'ph',
  'utilities',
  'wifi',
  'atome',
  'card',
]);

function extractMatchTokens(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !MATCH_STOP_WORDS.has(t));
}

export function findMatchingRecurringBill(
  merchant: string,
  subject: string,
  recurringItems: RecurringBillCandidate[]
): RecurringBillCandidate | null {
  const expenseBills = recurringItems.filter(
    (item) => item.kind === 'expense' && item.isActive !== false
  );
  if (expenseBills.length === 0) return null;

  const merchantNorm = normalizeToken(merchant);
  const subjectNorm = normalizeToken(subject);
  const emailTokens = new Set([
    ...extractMatchTokens(merchant),
    ...extractMatchTokens(subject),
  ]);

  let best: { item: RecurringBillCandidate; score: number } | null = null;

  for (const item of expenseBills) {
    const itemNorm = normalizeToken(item.name);
    if (!itemNorm) continue;

    let score = 0;

    // Exact normalized match
    if (merchantNorm && itemNorm === merchantNorm) {
      score = 100;
    } else if (
      merchantNorm.length >= 4 &&
      (itemNorm.includes(merchantNorm) || merchantNorm.includes(itemNorm))
    ) {
      score = 88;
    } else {
      // Token-based match (e.g., "PLDT" matches "PLDT/Wifi", "Netflix" matches "Netflix/Atome")
      const itemParts = item.name
        .toLowerCase()
        .split(/[\/,&\-|\s]+/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 3 && !MATCH_STOP_WORDS.has(p));

      const matchedPart = itemParts.some(
        (part) =>
          emailTokens.has(part) ||
          (part.length >= 4 && (merchantNorm.includes(part) || subjectNorm.includes(part)))
      );
      if (matchedPart) {
        score = 80;
      }
    }

    if (score >= 80 && (!best || score > best.score)) {
      best = { item, score };
    }
  }

  return best?.item ?? null;
}
