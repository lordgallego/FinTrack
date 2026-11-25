import React, { useState, useEffect } from 'react';
import { X, ArrowUpRight, ArrowDownRight, RefreshCw } from 'lucide-react';
import { Account, AccountName, TransactionIntent } from '@/types';
import { BankLogo } from './BankLogo';

interface AddTransactionModalProps {
  isOpen: boolean;
  accounts: Account[];
  initialIntent?: TransactionIntent;
  initialCategory?: string;
  onClose: () => void;
  onAdd: (data: {
    accountName: AccountName;
    amount: number;
    intent: TransactionIntent;
    category: string;
    notes: string;
  }) => Promise<void> | void;
}

const commonCategories = [
  'Food & Dining',
  'Transportation',
  'Groceries',
  'Utilities & Bills',
  'Subscriptions',
  'Loan / Installment',
  'Shopping',
  'Entertainment',
  'Health & Medical',
  'Salary',
  'Freelance / Sideline',
  'Allowance',
  'Other',
];

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  accounts,
  initialIntent = 'expense',
  initialCategory,
  onClose,
  onAdd,
}) => {
  const [intent, setIntent] = useState<TransactionIntent>(initialIntent);
  const [accountName, setAccountName] = useState<AccountName>(accounts[0]?.name || 'Cash');
  const [amount, setAmount] = useState<string>('');
  const [category, setCategory] = useState<string>(initialCategory || 'Food & Dining');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setIntent(initialIntent);
    if (initialCategory) {
      setCategory(initialCategory);
    } else {
      setCategory(initialIntent === 'income' ? 'Salary' : 'Food & Dining');
    }

    if (initialIntent === 'income') {
      const payrollCard =
        accounts.find((a) => a.bankId === 'landbank') || accounts[0];
      if (payrollCard) setAccountName(payrollCard.name);
    } else if (accounts.length > 0 && !accounts.some((a) => a.name === accountName)) {
      setAccountName(accounts[0].name);
    }
  }, [isOpen, initialIntent, initialCategory, accounts]);

  if (!isOpen) return null;

  const selectedAccount = accounts.find((a) => a.name === accountName);

  const handleIntentChange = (next: TransactionIntent) => {
    setIntent(next);
    if (next === 'income') setCategory('Salary');
    else if (next === 'expense' && category === 'Salary') setCategory('Food & Dining');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 999_999_999_999) {
      return;
    }

    await onAdd({
      accountName,
      amount: Math.round(parsedAmount * 100) / 100,
      intent,
      category: intent === 'edit_balance' ? 'Balance Adjustment' : category,
      notes:
        notes.trim().slice(0, 200) ||
        (intent === 'income' && category === 'Salary'
          ? `Salary deposited to ${accountName}`
          : `${intent} on ${accountName}`),
    });

    setAmount('');
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-6 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
          {intent === 'income' && category === 'Salary'
            ? 'Log Salary Income'
            : 'Add Transaction'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
          Record an expense, income deposit, or balance update
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => handleIntentChange('expense')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                intent === 'expense'
                  ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Expense
            </button>
            <button
              type="button"
              onClick={() => handleIntentChange('income')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                intent === 'income'
                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              Income
            </button>
            <button
              type="button"
              onClick={() => handleIntentChange('edit_balance')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                intent === 'edit_balance'
                  ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Set Balance
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Amount (₱)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                ₱
              </span>
              <input
                type="number"
                step="0.01"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono text-lg font-bold placeholder-slate-400 focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {intent === 'income' ? 'Deposit Account' : 'Account Card'}
            </label>
            <div className="flex items-center gap-2.5">
              <BankLogo
                bankIdOrName={selectedAccount?.bankId}
                accountName={accountName}
                size="sm"
              />
              <select
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 text-sm focus:outline-none focus:border-accent"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.name}>
                    {acc.name} ({acc.accountType})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {intent !== 'edit_balance' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 text-sm focus:outline-none focus:border-accent"
              >
                {commonCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <input
              type="text"
              maxLength={200}
              placeholder={
                intent === 'income'
                  ? 'e.g. 15th Salary deposit'
                  : 'e.g. Lunch, groceries, bill payment'
              }
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 text-sm placeholder-slate-400 focus:outline-none focus:border-accent"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-3 rounded-xl font-bold text-sm bg-accent hover:bg-accent-hover text-accent-fg transition shadow-md active:scale-[0.99] cursor-pointer"
            >
              {intent === 'edit_balance'
                ? 'Update Balance'
                : intent === 'income'
                ? 'Credit Income'
                : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
