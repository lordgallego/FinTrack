import React, { useState, useEffect } from 'react';
import { X, ArrowUpRight, ArrowDownRight, RefreshCw } from 'lucide-react';
import { Account, AccountName, TransactionIntent } from '../types';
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
    if (isNaN(parsedAmount) || parsedAmount <= 0) return;

    await onAdd({
      accountName,
      amount: parsedAmount,
      intent,
      category: intent === 'edit_balance' ? 'Balance Adjustment' : category,
      notes:
        notes.trim() ||
        (intent === 'income' && category === 'Salary'
          ? `Salary credited to ${accountName}`
          : `${intent} on ${accountName}`),
    });

    setAmount('');
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-slate-900 p-6 shadow-2xl glass-panel relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-5 top-5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-white mb-1">
          {intent === 'income' && category === 'Salary'
            ? 'Log Salary Income'
            : 'Add Transaction'}
        </h2>
        <p className="text-xs text-slate-400 mb-5">
          Record a manual expense, salary/income deposit, or balance sync
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Intent Selector Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950 border border-white/10">
            <button
              type="button"
              onClick={() => handleIntentChange('expense')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                intent === 'expense'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  : 'text-slate-400 hover:text-white'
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
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white'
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
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Set Balance
            </button>
          </div>

          {/* Amount Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Amount (PHP ₱)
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
                className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white font-mono text-lg font-bold placeholder-slate-400 focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>

          {/* Dynamic Account Target */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {intent === 'income' ? 'Deposit Into Account' : 'Account Card'}
            </label>
            <div className="flex items-center gap-2.5">
              <BankLogo
                bankIdOrName={selectedAccount?.bankId || accountName}
                size="sm"
              />
              <select
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-slate-200 text-sm focus:outline-none focus:border-emerald-500/50"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.name}>
                    {acc.name} ({acc.accountType})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Category (if not set balance) */}
          {intent !== 'edit_balance' && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-slate-200 text-sm focus:outline-none focus:border-emerald-500/50"
              >
                {commonCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Notes / Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Description / Notes
            </label>
            <input
              type="text"
              placeholder={
                intent === 'income'
                  ? 'e.g. 15th Salary / Payroll credit'
                  : 'e.g. Jollibee lunch with friends'
              }
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-slate-200 text-sm placeholder-slate-400 focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-3 rounded-xl font-bold text-sm bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition shadow-lg shadow-emerald-500/20 active:scale-[0.99] cursor-pointer"
            >
              {intent === 'edit_balance'
                ? 'Update Account Balance'
                : intent === 'income'
                ? 'Credit Income to Account'
                : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
