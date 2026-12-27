import type { ThemeMode, ThemePalette } from './lib/themes';

export type AccountName = string;

export type TransactionIntent = 'expense' | 'income' | 'edit_balance' | 'transfer';

export const TOTAL_BALANCE_CARD_ID = 'total_balance' as const;

export interface Account {
  id: string;
  workspaceId?: string | null;
  name: AccountName;
  bankId: string;
  accountType: string;
  balance: number;
  currency: string;
  color: string;
  icon: string;
  last4?: string | null;
  isDefault?: boolean;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  userId?: string;
  workspaceId?: string | null;
  actorName?: string | null;
  accountName: AccountName;
  amount: number;
  intent: TransactionIntent;
  category: string;
  notes: string;
  rawMessage?: string;
  createdAt: string;
}

export type RecurringKind = 'expense' | 'income';

export type RecurrenceFrequency =
  | 'monthly'
  | 'semi_monthly'
  | 'weekly'
  | 'quarterly'
  | 'yearly'
  | 'one_time';

export type DurationType = 'ongoing' | 'fixed_count' | 'until_date';

export interface RecurringItem {
  id: string;
  userId?: string;
  workspaceId?: string | null;
  name: string;
  kind: RecurringKind;
  amount: number;
  amountMax?: number | null;
  accountName: AccountName;
  category: string;
  recurrence: RecurrenceFrequency;
  dueDay: number;
  secondDueDay?: number | null;
  startDate: string; // YYYY-MM-DD
  durationType: DurationType;
  totalOccurrences?: number | null;
  completedOccurrences: number;
  endDate?: string | null; // YYYY-MM-DD
  paidCycles: string[]; // YYYY-MM-DD occurrence keys
  skippedCycles: string[]; // YYYY-MM-DD occurrence keys
  notes?: string;
  isActive: boolean;
  createdAt: string;
}

export interface PendingOccurrence {
  item: RecurringItem;
  cycleKey: string; // YYYY-MM-DD
  dueDate: Date;
  daysPastDue: number; // 0 = due today, >0 = overdue
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  telegramChatId?: number | null;
  telegramUsername?: string | null;
  themeMode?: ThemeMode;
  themePalette?: ThemePalette;
}

export interface JointMember {
  userId: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  joinedAt: string;
}

export interface JointWorkspace {
  id: string;
  name: string;
  createdBy?: string | null;
  createdAt: string;
  members: JointMember[];
}

export type PairRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface JointPairRequest {
  id: string;
  requesterId: string;
  requesterEmail: string;
  requesterName: string;
  recipientId?: string | null;
  recipientEmail: string;
  recipientName?: string | null;
  workspaceId?: string | null;
  workspaceName: string;
  status: PairRequestStatus;
  createdAt: string;
  respondedAt?: string | null;
}

export type CategoryColorMap = Record<string, { bg: string; text: string; border: string }>;

export type GmailEmailKind = 'receipt' | 'bill' | 'ignored';

export type GmailEmailStatus = 'pending_review' | 'applied' | 'matched_bill' | 'dismissed';

export interface GmailConnection {
  userId: string;
  gmailAddress: string;
  syncEnabled: boolean;
  autoApplyReceipts: boolean;
  autoCreateBills: boolean;
  defaultAccountName?: string | null;
  targetWorkspaceId?: string | null;
  lastSyncedAt?: string | null;
  lastError?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface GmailProcessedEmail {
  id: string;
  userId: string;
  gmailMessageId: string;
  kind: GmailEmailKind;
  status: GmailEmailStatus;
  sender: string;
  subject: string;
  merchant: string;
  amount: number | null;
  category?: string | null;
  paymentMethod?: string | null;
  emailDate?: string | null;
  dueDate?: string | null;
  matchedRecurringId?: string | null;
  createdTransactionId?: string | null;
  createdRecurringId?: string | null;
  rawSnippet: string;
  createdAt: string;
}

export interface GmailSyncSummary {
  scanned: number;
  newlyRecorded: number;
  autoAppliedReceipts: number;
  autoCreatedBills: number;
  matchedExistingBills: number;
  pendingReview: number;
  ignored: number;
  lastSyncedAt: string;
}
