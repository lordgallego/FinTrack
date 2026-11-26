import { ExpenseCategory } from '@/lib/categories';

export interface ParsedReceiptData {
  merchant: string;
  amount: number;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  payment_method: string | null;
  notes: string;
  is_receipt: boolean;
  rawText?: string;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

// Lines that are strictly non-total metadata (balances, change, VAT breakdown, IDs, discounts)
const HARD_IGNORE_LINE_RE =
  /\b(available\s*balance|new\s*balance|ending\s*balance|remaining\s*balance|current\s*balance|wallet\s*balance|balance|available|remaining|change|sukli|cash\s*tendered|amount\s*tendered|tendered|vatable|vat[\s-]*sales|vat[\s-]*exempt|vat[\s-]*zero|zero[\s-]*rated|12%\s*vat|vat\s*amount|tin\b|min\b|ptu\b|serial|or\s*#|or\s*no\.?|si\s*#|si\s*no\.?|trace\s*(?:no|num|#)?|approval|auth\s*code|account\s*(?:no|number)|acct\s*no|mobile|phone|contact|order\s*id|transaction\s*id|txn\s*id|invoice\s*no|receipt\s*no|points|reward|voucher|promo|coins|sc\s*disc|pwd\s*disc)\b/i;

// Reference / discount lines that should be ignored ONLY when the line is NOT a Total line
const SOFT_IGNORE_LINE_RE =
  /\b(ref\.?\s*(?:no|num|#|:)|reference\s*(?:no|num|number|#|:)|discount|savings|vat)\b/i;

// High-priority total keywords (e-wallets, digital checkout & paper receipts)
const PRIMARY_TOTAL_LINE_RE =
  /\b(grand\s*total|total\s*amount\s*due|total\s*amount\s*paid|total\s*amount|amount\s*due|amount\s*paid|you\s*paid|payment\s*amount|transfer\s*amount|order\s*total|net\s*payable|net\s*total|total\s*payment|total\s*payable|amount\s*to\s*pay|pay\s*total|successfully\s*paid|total\s*due|total\s*bill|total\s*price|bill\s*amount|total\s*sent|sent\s*amount|paid\s*amount)\b/i;

// Secondary total keywords (exclude subtotal / item count / fee-only lines)
const SECONDARY_TOTAL_LINE_RE = /\b(total|amount|payable|paid)\b/i;
const SUBTOTAL_OR_NOISE_RE =
  /\b(sub[\s-]*total|subtotal|item\s*count|total\s*items?|qty|quantity|discount|saving|savings|delivery\s*fee|shipping\s*fee|service\s*fee|convenience\s*fee|transaction\s*fee|transfer\s*fee|admin\s*fee|processing\s*fee|service\s*charge|handling\s*fee)\b/i;

// Keywords that confirm the image is actually a receipt / e-wallet payment screen
const RECEIPT_SIGNAL_RE =
  /\b(total|amount|paid|payment|receipt|invoice|gcash|maya|paymaya|grab|grabfood|foodpanda|shopee|lazada|gotyme|maribank|seabank|landbank|bdo|bpi|unionbank|metrobank|transfer|express\s*send|send\s*money|pay\s*bills|paid\s*to|sent\s*to|instapay|pesonet|successfully|merchant|biller|subtotal|vatable|vat|php|peso|change|tendered|ref\s*no|reference|order\s*id|transaction|cashier|official\s*receipt|sales\s*invoice|bir|pos)\b|₱/i;

// Known Philippine payment methods (order matters: check GCash before generic Cash!)
const PAYMENT_METHOD_RULES: Array<[RegExp, string]> = [
  [/\bg[\s-]?cash\b/i, 'GCash'],
  [/\bpaymaya\b|\bmaya\b/i, 'Maya'],
  [/\bmaribank\b|\bseabank\b/i, 'MariBank'],
  [/\bgotyme\b/i, 'GoTyme'],
  [/\blandbank\b|\blbp\b|\biaccess\b/i, 'Landbank'],
  [/\bbdo\b/i, 'BDO'],
  [/\bbpi\b|\bvybe\b/i, 'BPI'],
  [/\bunionbank\b|\bubp\b/i, 'UnionBank'],
  [/\bmetrobank\b|\bmbtc\b/i, 'Metrobank'],
  [/\brcbc\b/i, 'RCBC'],
  [/\bsecurity\s*bank\b/i, 'Security Bank'],
  [/\bchinabank\b/i, 'Chinabank'],
  [/\bpnb\b/i, 'PNB'],
  [/\beastwest\b/i, 'EastWest'],
  [/\bcimb\b/i, 'CIMB'],
  [/\btonik\b/i, 'Tonik'],
  [/\bownbank\b/i, 'OwnBank'],
  [/\bcoins\.?ph\b/i, 'Coins.ph'],
  [/\bcredit\s*card\b|\bvisa\b|\bmastercard\b|\bjcb\b/i, 'Card'],
  [/\bdebit\s*card\b/i, 'Debit Card'],
  [/\binstapay\b|\bpesonet\b|\bbank\s*transfer\b/i, 'Bank Transfer'],
  [/(?<!g)\bcash\b/i, 'Cash'],
];

// Known PH merchants / billers for high-accuracy header matching
const KNOWN_MERCHANTS: Array<[RegExp, string]> = [
  [/\bjollibee\b/i, 'Jollibee'],
  [/\bmcdonald'?s?\b|\bmcdo\b/i, "McDonald's"],
  [/\bchowking\b/i, 'Chowking'],
  [/\bmang\s*inasal\b/i, 'Mang Inasal'],
  [/\bgreenwich\b/i, 'Greenwich'],
  [/\bstarbucks\b/i, 'Starbucks'],
  [/\bgrabfood\b/i, 'GrabFood'],
  [/\bgrabcar\b|\bgrab\b/i, 'Grab'],
  [/\bfoodpanda\b/i, 'Foodpanda'],
  [/\bshopee\b/i, 'Shopee'],
  [/\blazada\b/i, 'Lazada'],
  [/\bsm\s*supermarket\b/i, 'SM Supermarket'],
  [/\bsm\s*hypermarket\b/i, 'SM Hypermarket'],
  [/\bsavemore\b/i, 'Savemore'],
  [/\bpuregold\b/i, 'Puregold'],
  [/\brobinsons\s*supermarket\b/i, 'Robinsons Supermarket'],
  [/\bs\s*&\s*r\b/i, 'S&R'],
  [/\blanders\b/i, 'Landers'],
  [/\bdali\b/i, 'DALI'],
  [/\balfamart\b/i, 'Alfamart'],
  [/\b7[\s-]?eleven\b/i, '7-Eleven'],
  [/\bmercury\s*drug\b/i, 'Mercury Drug'],
  [/\bwatsons\b/i, 'Watsons'],
  [/\bmeralco\b/i, 'Meralco'],
  [/\bmaynilad\b/i, 'Maynilad'],
  [/\bmanila\s*water\b/i, 'Manila Water'],
  [/\bpldt\b/i, 'PLDT'],
  [/\bconverge\b/i, 'Converge'],
  [/\bglobe\b/i, 'Globe'],
  [/\bsmart\b/i, 'Smart'],
  [/\bshell\b/i, 'Shell'],
  [/\bpetron\b/i, 'Petron'],
  [/\bcaltex\b/i, 'Caltex'],
  [/\bangkas\b/i, 'Angkas'],
  [/\bjoyride\b/i, 'JoyRide'],
  [/\bnetflix\b/i, 'Netflix'],
  [/\bspotify\b/i, 'Spotify'],
  [/\buniqlo\b/i, 'Uniqlo'],
  [/\bkfc\b/i, 'KFC'],
  [/\bburger\s*king\b/i, 'Burger King'],
  [/\bshakey'?s\b/i, "Shakey's"],
  [/\byellow\s*cab\b/i, 'Yellow Cab'],
  [/\bmax'?s\b/i, "Max's Restaurant"],
];

// Category keyword dictionary mapped strictly to EXPENSE_CATEGORIES
const CATEGORY_KEYWORDS: Array<[ExpenseCategory, RegExp]> = [
  [
    'Food & Dining',
    /\b(jollibee|mcdo|mcdonald|chowking|mang\s*inasal|greenwich|kfc|burger\s*king|starbucks|coffee|cafe|café|milk\s*tea|grabfood|foodpanda|pizza|shakey|yellow\s*cab|max'?s|kenny\s*rogers|army\s*navy|panda\s*express|bakery|breadtalk|goldilocks|red\s*ribbon|dunkin|krispy\s*kreme|tim\s*hortons|restaurant|diner|grill|ramen|samgyup|bistro|canteen|kitchen|eatery|chickenjoy|fries|burger|meal|lunch|dinner|breakfast)\b/i,
  ],
  [
    'Groceries',
    /\b(supermarket|hypermarket|grocery|groceries|puregold|savemore|waltermart|robinsons\s*supermarket|s\s*&\s*r|landers|dali|alfamart|7[\s-]?eleven|ministop|uncle\s*john|lawson|all\s*day|fresh\s*market|palengke|produce|meatshop)\b/i,
  ],
  [
    'Transportation',
    /\b(grabcar|grabtaxi|grab\s*transport|grab\b|angkas|joyride|move\s*it|taxi|shell|petron|caltex|seaoil|unioil|cleanfuel|gasoline|diesel|fuel|petrol|unleaded|autosweep|easytrip|rfid|toll|slex|nlex|skyway|parking|lrt|mrt|bus\s*fare|cebu\s*pacific|philippine\s*airlines|airasia|ferry)\b/i,
  ],
  [
    'Utilities & Bills',
    /\b(meralco|electric|electricity|power\s*bill|maynilad|manila\s*water|primewater|water\s*bill|pldt|globe\s*telecom|globe\s*at\s*home|smart\s*bro|dito|converge|skycable|wifi|internet|broadband|postpaid|prepaid\s*load|load|utility|biller|hoa|association\s*dues|condo\s*dues)\b/i,
  ],
  [
    'Subscriptions',
    /\b(netflix|spotify|youtube\s*premium|apple\.com|icloud|google\s*one|google\s*play|disney\+|hbo|prime\s*video|chatgpt|openai|claude|adobe|microsoft\s*365|canva|membership|subscription|gym)\b/i,
  ],
  [
    'Health & Medical',
    /\b(mercury\s*drug|watsons|southstar|rose\s*pharmacy|generics\s*pharmacy|tgp|pharmacy|drugstore|hospital|medical|clinic|dental|dentist|doctor|laboratory|diagnostic|biogesic|vitamin|medicine|rx\b|health)\b/i,
  ],
  [
    'Loan / Installment',
    /\b(spaylater|sloan|gloan|ggives|billease|home\s*credit|atome|maya\s*credit|installment|amortization|loan\s*payment|mortgage|credit\s*card\s*bill)\b/i,
  ],
  [
    'Child Care',
    /\b(tuition|school|daycare|nursery|diaper|pampers|huggies|eq\s*dry|formula|enfamil|similac|promil|pediatric|baby\s*company|toy\s*kingdom)\b/i,
  ],
  [
    'Entertainment',
    /\b(cinema|movie|ticket|sm\s*cinema|ayala\s*malls\s*cinema|steam|playstation|nintendo|xbox|bowling|karaoke|arcade|concert|resort|hotel|agoda|klook)\b/i,
  ],
  [
    'Shopping',
    /\b(shopee|lazada|tiktok\s*shop|shein|uniqlo|h&m|zara|sm\s*store|department\s*store|ace\s*hardware|true\s*value|handyman|miniso|daiso|national\s*book|power\s*mac|datablitz|decathlon|nike|adidas|boutique|apparel|gadget|store|shop)\b/i,
  ],
];

// Boilerplate header lines to skip when guessing merchant name from top lines
const HEADER_NOISE_RE =
  /^(gcash|g-?cash|maya|paymaya|gotyme|maribank|seabank|landbank|bdo|bpi|unionbank|metrobank|official\s*receipt|sales\s*invoice|acknowledgement|receipt|transaction\s*details|payment\s*details|payment\s*successful|transfer\s*successful|successfully\s*paid|express\s*send|send\s*money|pay\s*bills|pay\s*qr|order\s*summary|order\s*details|e-?receipt|digital\s*receipt|thank\s*you|welcome|vat\s*reg|tin\b|min\b|ptu\b|pos\b|date|time|\d{1,2}:\d{2}\s*(am|pm)?|lte|5g|4g|wifi)$/i;

const MONTH_NAME_RE =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;

function getDefaultToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function formatYmd(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

interface AmountCandidate {
  value: number;
  hasDecimal: boolean;
  hasCurrencyPrefix: boolean;
}

/**
 * Checks whether a line represents an explicit VAT/total inclusive label like
 * "TOTAL (VAT INCLUSIVE) 485.00" or "Amount Due (Incl. VAT)" so we NEVER discard it.
 */
function isTotalLineWithAllowedQualifier(line: string): boolean {
  if (PRIMARY_TOTAL_LINE_RE.test(line)) return true;
  if (SECONDARY_TOTAL_LINE_RE.test(line) && !SUBTOTAL_OR_NOISE_RE.test(line)) {
    if (/\b(incl\.?|inclusive|grand|net|final)\b/i.test(line)) return true;
  }
  return false;
}

/**
 * Returns true if a line should be ignored during general (non-total) amount scans.
 */
function isIgnoredAmountLine(line: string): boolean {
  if (HARD_IGNORE_LINE_RE.test(line)) return true;
  if (SOFT_IGNORE_LINE_RE.test(line) && !isTotalLineWithAllowedQualifier(line)) return true;
  return false;
}

/**
 * Strips trailing metadata segments (Ref No, Available Balance, Change, OR#) that OCR
 * occasionally merges onto the same row as a Total line in two-column digital receipts.
 */
function stripInlineNoiseOnTotalLine(line: string): string {
  return line
    .replace(/\b(?:ref\.?\s*(?:no|num|#|:)?|reference\s*(?:no|num|#|:)?|or\s*#|si\s*#|txn\s*id|order\s*id)\b.*$/i, ' ')
    .replace(/\b(?:available\s*balance|new\s*balance|ending\s*balance|change|sukli|cash\s*tendered)\b.*$/i, ' ')
    .trim();
}

/**
 * Normalizes common Tesseract OCR formatting glitches inside monetary tokens:
 * - Spaces around thousands commas: "1, 250.00" -> "1,250.00"
 * - Spaces around decimal points: "485 . 00" / "485. 00" -> "485.00"
 * - Decimal dot misread as comma: "485,00" or "1,250,00" -> "485.00" / "1,250.00"
 * - Zero misread as letter O in decimal digits: "485.OO" / "485.0O" -> "485.00"
 * - Space as thousands separator before decimal: "1 250.00" -> "1,250.00"
 */
function normalizeOcrNumericNoise(line: string): string {
  let out = line;

  // Fix O/o misread as 0 inside obvious decimal endings (e.g. ".OO", ".0O", ".O0", "5O.00")
  out = out.replace(/(\d)\s*\.\s*([0oO])([0oO])(?!\w)/g, '$1.00');
  out = out.replace(/(\d)\s*\.\s*(\d)[oO](?!\w)/g, '$1.$20');
  out = out.replace(/(\d)\s*\.\s*[oO](\d)(?!\w)/g, '$1.0$2');
  out = out.replace(/(\d)[oO](?=\.\d{2}\b)/g, '$10');

  // Remove spaces around commas between thousands groups (repeat once for millions like "1, 250, 000")
  out = out.replace(/(\d)\s*,\s*(\d{3})(?!\d)/g, '$1,$2');
  out = out.replace(/(\d)\s*,\s*(\d{3})(?!\d)/g, '$1,$2');

  // Remove spaces around decimal point when followed by 2 cents digits
  out = out.replace(/(\d)\s*\.\s*(\d{2})(?!\d)/g, '$1.$2');

  // Fix decimal dot misread as comma: "485,00" or "1,250,00" -> "485.00" / "1,250.00"
  out = out.replace(/(\d),(\d{2})(?!\d)/g, '$1.$2');

  // Fix single space used instead of thousands comma when followed by a valid decimal: "1 250.00" -> "1,250.00"
  out = out.replace(/(?<![\d.,])(\d{1,3}) (\d{3}\.\d{2})(?!\d)/g, '$1,$2');

  return out;
}

/**
 * Extracts plausible monetary amounts from a single line of OCR text.
 * Handles Tesseract's common misreads of ₱ (P, PHP, Php, E, £, €, ¥, F, R, B, P=)
 * while rejecting phone numbers, reference IDs (10+ digits), dates, times, and percentages.
 */
function extractAmountsFromLine(
  line: string,
  options: { allowPlainInteger?: boolean } = {}
): AmountCandidate[] {
  const { allowPlainInteger = false } = options;

  // Remove obvious long digit sequences (10+ digits: ref numbers, mobile numbers, MIN, barcodes),
  // dates, times, and percentages before normalizing monetary numbers
  const preCleaned = line
    .replace(/\b\d{10,}\b/g, ' ')
    .replace(/\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\b/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*%/g, ' ');

  const sanitized = normalizeOcrNumericNoise(preCleaned);
  const lineHasMonthName = MONTH_NAME_RE.test(sanitized);

  const results: AmountCandidate[] = [];

  // 1. Decimal currency amounts (highest precision): optional currency symbol/misread + digits + .dd
  // Examples: ₱1,250.00 | PHP 485.50 | P365.50 | B485.00 | E 899.50 | -₱ 120.00 | P=450.00 | 1,250.00
  const safeDecimalRe =
    /(?:(?:-?\s*)?(?:php|phP|Php|₱|£|€|¥|\$)\s*=?\s*|(?<![a-zA-Z])[PEFRB]\s*[.=]?\s*-?\s*)?(\d{1,3}(?:,\d{3})+|\d{1,7})\.(\d{2})(?!\d)/gi;

  let m: RegExpExecArray | null;
  while ((m = safeDecimalRe.exec(sanitized)) !== null) {
    const fullMatch = m[0];
    const intPart = m[1].replace(/,/g, '');
    const decPart = m[2];
    if (intPart.length >= 10) continue;

    const val = parseFloat(`${intPart}.${decPart}`);
    if (!Number.isFinite(val) || val <= 0 || val > 10_000_000) continue;

    const hasCurrencyPrefix =
      /^(?:-?\s*)?(?:php|₱|£|€|¥|\$|[PEFRB](?:\s*[.=]?\s*(?=\d|-)))/i.test(fullMatch.trim());
    results.push({ value: Math.round(val * 100) / 100, hasDecimal: true, hasCurrencyPrefix });
  }

  // 2. Integer amounts accompanied by an explicit currency prefix (with or without space!)
  // Examples: "PHP 500", "PHP1,250", "₱1,200", "₱ 500", "P500", "P 350", "-₱450"
  if (results.length === 0) {
    const prefixedIntRe =
      /(?:(?:-?\s*)?(?:php|₱|£|€|¥|\$)\s*=?\s*|(?<![a-zA-Z])[PE]\s*=?\s*-?\s*)(\d{1,3}(?:,\d{3})+|\d{1,7})(?!\.\d|\d)/gi;
    while ((m = prefixedIntRe.exec(sanitized)) !== null) {
      const fullMatch = m[0].trim();
      // Require at least one actual currency indicator in the match
      if (!/^(?:-?\s*)?(?:php|₱|£|€|¥|\$|[PE])/i.test(fullMatch)) continue;

      const intPart = m[1].replace(/,/g, '');
      if (intPart.length >= 10) continue;
      const val = parseFloat(intPart);
      if (!Number.isFinite(val) || val <= 0 || val > 10_000_000) continue;
      if (lineHasMonthName && val >= 2000 && val <= 2099) continue;

      results.push({ value: val, hasDecimal: false, hasCurrencyPrefix: true });
    }
  }

  // 3. Plain integers allowed ONLY on explicit Total / Amount lines (e.g. "TOTAL  500", "Amount Paid: 1,250")
  if (results.length === 0 && allowPlainInteger) {
    // Strip item quantity tokens like "2x" or "3 pcs" before grabbing plain integer totals
    const withoutQty = sanitized.replace(/\b\d{1,3}\s*(?:x|pcs?|items?|qty)\b/gi, ' ');
    const plainIntRe = /(?<![a-zA-Z0-9.,])(\d{1,3}(?:,\d{3})+|\d{1,7})(?![a-zA-Z0-9.,])/g;
    while ((m = plainIntRe.exec(withoutQty)) !== null) {
      const intPart = m[1].replace(/,/g, '');
      if (intPart.length >= 9) continue;
      const val = parseFloat(intPart);
      if (!Number.isFinite(val) || val <= 0 || val > 10_000_000) continue;
      if (lineHasMonthName && val >= 2000 && val <= 2099) continue;
      results.push({ value: val, hasDecimal: false, hasCurrencyPrefix: false });
    }
  }

  return results;
}

function pickBestCandidate(candidates: AmountCandidate[]): AmountCandidate | null {
  if (candidates.length === 0) return null;
  // Prefer decimal + currency-prefixed, otherwise take the rightmost/last amount on a total line
  // (on receipts, the final column on a line like "2x Total  485.00" is the amount)
  const decimals = candidates.filter((c) => c.hasDecimal);
  const pool = decimals.length > 0 ? decimals : candidates;
  const prefixed = pool.filter((c) => c.hasCurrencyPrefix);
  if (prefixed.length > 0) return prefixed[prefixed.length - 1];
  return pool[pool.length - 1];
}

function extractBestAmount(lines: string[]): number {
  // Tier 1: Explicit Grand Total / Amount Due / You Paid / Payment Amount / Transfer Amount
  // Never discard these lines for "(VAT Inclusive)" or inline "Ref No."!
  // Check same line first, then next 1–2 lines (digital wallets often place a subtitle or blank line
  // between "Total Amount" and "₱1,250.00"), then immediately preceding line.
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!PRIMARY_TOTAL_LINE_RE.test(line)) continue;
    // Still skip explicit "Cash Tendered / Amount Tendered"
    if (/\b(tendered|available\s*balance|remaining\s*balance|new\s*balance)\b/i.test(line)) {
      continue;
    }

    const cleanedLine = stripInlineNoiseOnTotalLine(line);
    const sameLine = pickBestCandidate(
      extractAmountsFromLine(cleanedLine, { allowPlainInteger: true })
    );
    if (sameLine) return sameLine.value;

    // Look ahead up to 2 lines (stop if we hit a hard-ignored line like Balance / Change / Ref ID)
    for (let offset = 1; offset <= 2; offset++) {
      const idx = i + offset;
      if (idx >= lines.length) break;
      const candidateLine = lines[idx];
      if (HARD_IGNORE_LINE_RE.test(candidateLine)) break;
      const nextCand = pickBestCandidate(
        extractAmountsFromLine(candidateLine, { allowPlainInteger: true })
      );
      if (nextCand) return nextCand.value;
    }

    if (i - 1 >= 0 && !HARD_IGNORE_LINE_RE.test(lines[i - 1])) {
      const prevLine = pickBestCandidate(
        extractAmountsFromLine(lines[i - 1], { allowPlainInteger: false })
      );
      if (prevLine && (prevLine.hasCurrencyPrefix || prevLine.hasDecimal)) {
        return prevLine.value;
      }
    }
  }

  // Tier 2: Standalone "Total" / "Amount" / "Payable" / "Paid" lines (skipping Subtotal, Fees, Balance)
  // Scan bottom-up because the final Total usually appears below intermediate totals.
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (SUBTOTAL_OR_NOISE_RE.test(line)) continue;
    if (HARD_IGNORE_LINE_RE.test(line)) continue;
    if (!SECONDARY_TOTAL_LINE_RE.test(line)) continue;

    const cleanedLine = stripInlineNoiseOnTotalLine(line);
    const sameLine = pickBestCandidate(
      extractAmountsFromLine(cleanedLine, { allowPlainInteger: true })
    );
    if (sameLine) return sameLine.value;

    for (let offset = 1; offset <= 2; offset++) {
      const idx = i + offset;
      if (idx >= lines.length) break;
      const candidateLine = lines[idx];
      if (HARD_IGNORE_LINE_RE.test(candidateLine) || SUBTOTAL_OR_NOISE_RE.test(candidateLine)) {
        break;
      }
      const nextCand = pickBestCandidate(
        extractAmountsFromLine(candidateLine, { allowPlainInteger: true })
      );
      if (nextCand) return nextCand.value;
    }

    if (i - 1 >= 0 && !HARD_IGNORE_LINE_RE.test(lines[i - 1])) {
      const prevCand = pickBestCandidate(
        extractAmountsFromLine(lines[i - 1], { allowPlainInteger: false })
      );
      if (prevCand && (prevCand.hasCurrencyPrefix || prevCand.hasDecimal)) {
        return prevCand.value;
      }
    }
  }

  // Tier 3–5: Scan all clean lines for currency-prefixed decimals, any decimals, or currency-prefixed integers
  const prefixedDecimals: number[] = [];
  const allCleanDecimals: number[] = [];
  const prefixedIntegers: number[] = [];

  for (const line of lines) {
    if (isIgnoredAmountLine(line)) continue;
    const cands = extractAmountsFromLine(line, { allowPlainInteger: false });
    for (const c of cands) {
      if (c.hasDecimal) {
        allCleanDecimals.push(c.value);
        if (c.hasCurrencyPrefix) {
          prefixedDecimals.push(c.value);
        }
      } else if (c.hasCurrencyPrefix) {
        prefixedIntegers.push(c.value);
      }
    }
  }

  if (prefixedDecimals.length > 0) {
    return Math.max(...prefixedDecimals);
  }

  if (allCleanDecimals.length > 0) {
    return Math.max(...allCleanDecimals);
  }

  // Tier 5: Currency-prefixed integer amounts (e.g. GCash / Maya "₱500" or "PHP 1,250" without decimals)
  if (prefixedIntegers.length > 0) {
    return Math.max(...prefixedIntegers);
  }

  return 0;
}

function extractDate(rawText: string, todayStr: string): string {
  // 1. YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = rawText.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarDate(y, m, d)) return formatYmd(y, m, d);
  }

  // 2. "Nov 26, 2026" | "Nov. 26, 2026" | "November 26 2026"
  const monthFirstRe =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/i;
  const mf = rawText.match(monthFirstRe);
  if (mf) {
    const m = MONTH_MAP[mf[1].toLowerCase()];
    const d = Number(mf[2]);
    const y = Number(mf[3]);
    if (m && isValidCalendarDate(y, m, d)) return formatYmd(y, m, d);
  }

  // 3. "26 Nov 2026" | "26 November, 2026"
  const dayFirstRe =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?,?\s+(20\d{2})\b/i;
  const df = rawText.match(dayFirstRe);
  if (df) {
    const d = Number(df[1]);
    const m = MONTH_MAP[df[2].toLowerCase()];
    const y = Number(df[3]);
    if (m && isValidCalendarDate(y, m, d)) return formatYmd(y, m, d);
  }

  // 4. MM/DD/YYYY, DD/MM/YYYY, or MM/DD/YY (PH standard defaults to MM/DD/YYYY when ambiguous)
  const slashRe = /\b(\d{1,2})[-/](\d{1,2})[-/]((?:20)?\d{2})\b/;
  const sm = rawText.match(slashRe);
  if (sm) {
    const a = Number(sm[1]);
    const b = Number(sm[2]);
    const rawYear = Number(sm[3]);
    const y = rawYear < 100 ? 2000 + rawYear : rawYear;

    if (a > 12 && b <= 12 && isValidCalendarDate(y, b, a)) {
      return formatYmd(y, b, a);
    }
    if (isValidCalendarDate(y, a, b)) {
      return formatYmd(y, a, b);
    }
    if (isValidCalendarDate(y, b, a)) {
      return formatYmd(y, b, a);
    }
  }

  return todayStr;
}

function extractPaymentMethod(rawText: string): string | null {
  for (const [pattern, label] of PAYMENT_METHOD_RULES) {
    if (pattern.test(rawText)) {
      return label;
    }
  }
  return null;
}

function cleanMerchantCandidate(str: string): string {
  return str
    .replace(/^[:\-–—•|>]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function isPlausibleMerchantLine(line: string): boolean {
  const cleaned = cleanMerchantCandidate(line);
  if (cleaned.length < 2 || cleaned.length > 70) return false;
  if (HEADER_NOISE_RE.test(cleaned)) return false;
  if (HARD_IGNORE_LINE_RE.test(cleaned)) return false;
  // Reject lines that are mostly digits / symbols / phone numbers / amounts
  const letterCount = (cleaned.match(/[a-zA-Z]/g) || []).length;
  if (letterCount < 2) return false;
  if (/^[₱$€£P\d,.\s+-]+$/.test(cleaned)) return false;
  return true;
}

function extractMerchant(lines: string[], rawText: string): string {
  // 1. Explicit labeled merchant/recipient line: "Paid to: Jollibee", "Merchant: ...", "Recipient\nSM Supermarket"
  const labelRe =
    /^(?:paid\s*to|pay\s*to|sent\s*to|send\s*to|merchant(?:\s*name)?|recipient(?:\s*name)?|shop(?:\s*name)?|store(?:\s*name)?|biller(?:\s*name)?|restaurant|vendor)(?:\s*[:\-]\s*|\s+|$)(.*)$/i;

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(labelRe);
    if (!match) continue;
    const inlineVal = cleanMerchantCandidate(match[1] || '');
    if (inlineVal && isPlausibleMerchantLine(inlineVal)) {
      return inlineVal;
    }
    if (i + 1 < lines.length && isPlausibleMerchantLine(lines[i + 1])) {
      return cleanMerchantCandidate(lines[i + 1]);
    }
  }

  // 2. Known Philippine brands/billers anywhere in the text
  for (const [pattern, canonical] of KNOWN_MERCHANTS) {
    if (pattern.test(rawText)) {
      return canonical;
    }
  }

  // 3. First clean header line near the top of the receipt
  for (const line of lines.slice(0, 8)) {
    if (
      isPlausibleMerchantLine(line) &&
      !PRIMARY_TOTAL_LINE_RE.test(line) &&
      !SECONDARY_TOTAL_LINE_RE.test(line)
    ) {
      return cleanMerchantCandidate(line);
    }
  }

  return '';
}

function inferCategory(merchant: string, rawText: string): ExpenseCategory {
  const merchantText = merchant.trim();
  // Match merchant first so "GrabFood" or "Mercury Drug" overrides generic words in footer
  if (merchantText) {
    for (const [cat, pattern] of CATEGORY_KEYWORDS) {
      if (pattern.test(merchantText)) return cat;
    }
  }
  for (const [cat, pattern] of CATEGORY_KEYWORDS) {
    if (pattern.test(rawText)) return cat;
  }
  return 'Other';
}

function extractItemNotes(lines: string[], merchant: string): string {
  const itemSnippets: string[] = [];

  for (const line of lines) {
    if (itemSnippets.length >= 4) break;
    if (
      isIgnoredAmountLine(line) ||
      PRIMARY_TOTAL_LINE_RE.test(line) ||
      SECONDARY_TOTAL_LINE_RE.test(line) ||
      SUBTOTAL_OR_NOISE_RE.test(line) ||
      HEADER_NOISE_RE.test(line)
    ) {
      continue;
    }

    // Match typical receipt item lines like "2x Chickenjoy 198.00" or "1 Iced Coffee 150.00"
    const qtyItem = line.match(
      /^(\d{1,2}\s*[xX*]?\s+[A-Za-z][A-Za-z0-9\s&'/-]{2,36}?)(?:\s+(?:php|₱|P)?\s*\d{1,3}(?:,\d{3})*\.\d{2})?$/
    );
    if (qtyItem) {
      const itemText = qtyItem[1].replace(/\s+/g, ' ').trim();
      if (
        itemText.length >= 3 &&
        (!merchant || itemText.toLowerCase() !== merchant.toLowerCase())
      ) {
        itemSnippets.push(itemText);
      }
    }
  }

  return itemSnippets.join(', ').slice(0, 140);
}

/**
 * Parses raw Tesseract OCR text from Philippine e-wallet screenshots (GCash, Maya, Grab,
 * Foodpanda, Shopee, Lazada, GoTyme, MariBank, Landbank, BDO, BPI) and BIR paper receipts.
 */
export function parsePhilippineReceipt(
  rawText: string,
  todayStr?: string
): ParsedReceiptData {
  const today =
    todayStr && /^\d{4}-\d{2}-\d{2}$/.test(todayStr) ? todayStr : getDefaultToday();

  const normalized = (rawText || '').replace(/\r/g, '\n');
  const lines = normalized
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0);

  const trimmedRaw = lines.join('\n').slice(0, 2000);
  const alphaNumCount = (normalized.match(/[A-Za-z0-9]/g) || []).length;
  const hasReceiptKeyword = RECEIPT_SIGNAL_RE.test(normalized);
  const amount = extractBestAmount(lines);

  // If no valid amount was found AND no receipt/payment keywords appear (or text is essentially empty),
  // flag as not a receipt so the user can retry or enter manually.
  if (alphaNumCount < 6 || (amount <= 0 && !hasReceiptKeyword)) {
    return {
      merchant: '',
      amount: 0,
      date: today,
      category: 'Other',
      payment_method: null,
      notes: '',
      is_receipt: false,
      rawText: trimmedRaw,
    };
  }

  const merchant = extractMerchant(lines, normalized);
  const date = extractDate(normalized, today);
  const payment_method = extractPaymentMethod(normalized);
  const category = inferCategory(merchant, normalized);
  const notes = extractItemNotes(lines, merchant);

  return {
    merchant,
    amount,
    date,
    category,
    payment_method,
    notes,
    is_receipt: true,
    rawText: trimmedRaw,
  };
}
