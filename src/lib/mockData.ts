import { Account, Transaction, UserProfile } from '../types';

export const initialAccounts: Account[] = [
  {
    id: 'acc-cash',
    name: 'Cash',
    bankId: 'cash',
    accountType: 'On-Hand Cash',
    balance: 3120.0,
    currency: 'PHP',
    color: '#10b981',
    icon: 'cash',
    isDefault: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'acc-landbank',
    name: 'Landbank',
    bankId: 'landbank',
    accountType: 'Government Bank',
    balance: 28450.0,
    currency: 'PHP',
    color: '#16a34a',
    icon: 'landbank',
    isDefault: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'acc-gcash',
    name: 'GCash',
    bankId: 'gcash',
    accountType: 'E-Wallet',
    balance: 8750.25,
    currency: 'PHP',
    color: '#007dfe',
    icon: 'gcash',
    isDefault: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'acc-maribank',
    name: 'MariBank',
    bankId: 'maribank',
    accountType: 'Digital Bank',
    balance: 14200.5,
    currency: 'PHP',
    color: '#f97316',
    icon: 'maribank',
    isDefault: true,
    updatedAt: new Date().toISOString(),
  },
];

export const initialTransactions: Transaction[] = [];

export const initialProfile: UserProfile = {
  id: 'demo-user',
  email: 'demo@example.com',
  fullName: 'Demo User',
  avatarUrl: null,
  telegramChatId: null,
};
