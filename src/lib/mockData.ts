import { Account, Transaction, UserProfile } from '../types';

export const initialAccounts: Account[] = [
  {
    id: 'acc-1',
    name: 'Landbank',
    balance: 28450.00,
    currency: 'PHP',
    color: '#15803d', // Green
    icon: 'Building2',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'acc-2',
    name: 'Maribank',
    balance: 14200.50,
    currency: 'PHP',
    color: '#ea580c', // Orange
    icon: 'Landmark',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'acc-3',
    name: 'GoTyme',
    balance: 8750.25,
    currency: 'PHP',
    color: '#7c3aed', // Purple/Violet
    icon: 'Smartphone',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'acc-4',
    name: 'Cash',
    balance: 3120.00,
    currency: 'PHP',
    color: '#059669', // Emerald
    icon: 'Wallet',
    updatedAt: new Date().toISOString(),
  },
];

export const initialTransactions: Transaction[] = [
  {
    id: 'tx-1',
    accountName: 'GoTyme',
    amount: 320.00,
    intent: 'expense',
    category: 'Food & Dining',
    notes: 'Jollibee 2pc Chicken w/ Drink',
    rawMessage: 'Jollibee 320 gotyme lunch',
    createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(), // 35 mins ago
  },
  {
    id: 'tx-2',
    accountName: 'Cash',
    amount: 150.00,
    intent: 'expense',
    category: 'Transportation',
    notes: 'Jeepney and Tricycle fare',
    rawMessage: 'Trike and jeep 150 cash',
    createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(), // 2 hours ago
  },
  {
    id: 'tx-3',
    accountName: 'Maribank',
    amount: 1850.00,
    intent: 'expense',
    category: 'Utilities',
    notes: 'Monthly Internet bill',
    rawMessage: 'Wifi bill 1850 maribank',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // 1 day ago
  },
  {
    id: 'tx-4',
    accountName: 'Landbank',
    amount: 25000.00,
    intent: 'income',
    category: 'Salary',
    notes: 'Bi-monthly salary disbursement',
    rawMessage: 'Salary 25000 landbank',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(), // 2 days ago
  },
  {
    id: 'tx-5',
    accountName: 'Landbank',
    amount: 4500.00,
    intent: 'expense',
    category: 'Groceries',
    notes: 'SM Supermarket essentials',
    rawMessage: 'Groceries 4500 landbank SM',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(), // 3 days ago
  },
  {
    id: 'tx-6',
    accountName: 'Maribank',
    amount: 650.00,
    intent: 'expense',
    category: 'Entertainment',
    notes: 'Netflix & Spotify subscriptions',
    rawMessage: 'Netflix 650 maribank',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 96).toISOString(), // 4 days ago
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

