import { Account, Transaction, UserProfile } from '../types';

export const initialAccounts: Account[] = [
  {
    id: 'acc-cash',
    name: 'Cash',
    bankId: 'cash',
    accountType: 'On-Hand Cash',
    balance: 3120.0,
    currency: 'PHP',
    color: '#059669',
    icon: 'Wallet',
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
    color: '#15803d',
    icon: 'Building2',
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
    icon: 'Smartphone',
    isDefault: true,
    updatedAt: new Date().toISOString(),
  },
];

export const initialTransactions: Transaction[] = [
  {
    id: 'tx-1',
    accountName: 'GCash',
    amount: 320.0,
    intent: 'expense',
    category: 'Food & Dining',
    notes: 'Jollibee 2pc Chicken w/ Drink',
    rawMessage: 'Jollibee 320 gcash lunch',
    createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
  },
  {
    id: 'tx-2',
    accountName: 'Cash',
    amount: 150.0,
    intent: 'expense',
    category: 'Transportation',
    notes: 'Jeepney and Tricycle fare',
    rawMessage: 'Trike and jeep 150 cash',
    createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
  {
    id: 'tx-4',
    accountName: 'Landbank',
    amount: 25000.0,
    intent: 'income',
    category: 'Salary',
    notes: 'Bi-monthly salary disbursement',
    rawMessage: 'Salary 25000 landbank',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
];

export const initialProfile: UserProfile = {
  id: 'usr-google-demo',
  email: 'lordgallego@gmail.com',
  fullName: 'Lord Gallego',
  avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Lord',
  telegramChatId: 1321635071,
  telegramUsername: 'olifosho',
};
