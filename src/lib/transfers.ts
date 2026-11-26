import { Transaction, TransactionIntent } from '@/types';

export interface ParsedTransferInfo {
  fromAccount: string;
  toAccount: string | null;
  userNote: string;
  isCrossWorkspace: boolean;
  direction: 'internal' | 'out' | 'in';
}

/**
 * Formats a transfer note in a canonical, human-readable format so both display
 * and deletion/balance reversion work reliably even with older database schemas.
 */
export function formatTransferNotes(
  fromAccount: string,
  toAccount: string,
  userNote?: string
): string {
  const cleanNote = (userNote || '').trim();
  const base = `${fromAccount} → ${toAccount}`;
  return cleanNote ? `${base} · ${cleanNote}` : base;
}

/**
 * Formats a cross-workspace transfer note clearly while keeping each user's
 * personal bank details private inside the shared Joint Account.
 */
export function formatCrossWorkspaceTransferNotes(params: {
  perspective: 'source' | 'destination';
  fromLabel: string;
  toLabel: string;
  userNote?: string;
}): string {
  const prefix = params.perspective === 'source' ? '[Transfer Out]' : '[Transfer In]';
  const cleanNote = (params.userNote || '').trim();
  const base = `${prefix} ${params.fromLabel} → ${params.toLabel}`;
  return cleanNote ? `${base} · ${cleanNote}` : base;
}

/**
 * Extracts source account, destination account, direction, and optional note from a transfer transaction.
 */
export function parseTransferInfo(
  tx: Pick<Transaction, 'accountName' | 'notes'>
): ParsedTransferInfo {
  const raw = (tx.notes || '').trim();
  if (!raw) {
    return {
      fromAccount: tx.accountName,
      toAccount: null,
      userNote: '',
      isCrossWorkspace: false,
      direction: 'internal',
    };
  }

  let direction: 'internal' | 'out' | 'in' = 'internal';
  let isCrossWorkspace = false;
  let cleaned = raw;

  if (/^\[Transfer Out\]\s*/i.test(cleaned)) {
    direction = 'out';
    isCrossWorkspace = true;
    cleaned = cleaned.replace(/^\[Transfer Out\]\s*/i, '');
  } else if (/^\[Transfer In\]\s*/i.test(cleaned)) {
    direction = 'in';
    isCrossWorkspace = true;
    cleaned = cleaned.replace(/^\[Transfer In\]\s*/i, '');
  } else {
    cleaned = cleaned.replace(/^Transfer:\s*/i, '');
  }

  // Split optional " · user note" suffix
  const dotIdx = cleaned.indexOf(' · ');
  const routePart = dotIdx >= 0 ? cleaned.slice(0, dotIdx).trim() : cleaned;
  const userNote = dotIdx >= 0 ? cleaned.slice(dotIdx + 3).trim() : '';

  const arrowMatch = routePart.match(/^(.+?)\s*(?:→|->)\s*(.+)$/);
  if (arrowMatch) {
    return {
      fromAccount: arrowMatch[1].trim() || tx.accountName,
      toAccount: arrowMatch[2].trim() || null,
      userNote,
      isCrossWorkspace,
      direction,
    };
  }

  return {
    fromAccount: tx.accountName,
    toAccount: null,
    userNote: cleaned,
    isCrossWorkspace,
    direction,
  };
}

/**
 * Normalizes a database transaction row's intent: treats rows with category='Transfer'
 * as 'transfer' even if saved via legacy 'edit_balance' DB constraint fallback.
 */
export function resolveTransactionIntent(
  rawIntent: string,
  category?: string | null
): TransactionIntent {
  if (rawIntent === 'transfer' || category === 'Transfer') {
    return 'transfer';
  }
  if (rawIntent === 'income' || rawIntent === 'expense' || rawIntent === 'edit_balance') {
    return rawIntent;
  }
  return 'expense';
}
