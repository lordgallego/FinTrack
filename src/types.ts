export type AccountName = 'Landbank' | 'Maribank' | 'GoTyme' | 'Cash';

export type TransactionIntent = 'expense' | 'income' | 'edit_balance';

export interface Account {
  id: string;
  name: AccountName;
  balance: number;
  currency: string;
  color: string;
  icon: string;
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

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  telegramChatId?: number | null;
  telegramUsername?: string | null;
}

export type CategoryColorMap = Record<string, { bg: string; text: string; border: string }>;

