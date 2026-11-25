import type { ThemeMode, ThemePalette } from './lib/themes';

export type AccountName = string;

export type TransactionIntent = 'expense' | 'income' | 'edit_balance' | 'transfer';

export const TOTAL_BALANCE_CARD_ID = 'total_balance' as const;

export interface Account {
  id: string;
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

export type CategoryColorMap = Record<string, { bg: string; text: string; border: string }>;
