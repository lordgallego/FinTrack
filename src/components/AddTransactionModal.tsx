import React, { useState } from 'react';
import { X, ArrowUpRight, ArrowDownRight, RefreshCw } from 'lucide-react';
import { AccountName, TransactionIntent } from '../types';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (data: {
    accountName: AccountName;
    amount: number;
    intent: TransactionIntent;
    category: string;
    notes: string;
  }) => void;
}

const commonCategories = [
  'Food & Dining',
  'Transportation',
  'Groceries',
  'Utilities & Bills',
  'Shopping',
  'Entertainment',
  'Health & Medical',
  'Salary',
  'Allowance',
  'Other',
];

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  onClose,
  onAdd,
}) => {
  const [intent, setIntent] = useState<TransactionIntent>('expense');
  const [accountName, setAccountName] = useState<AccountName>('Cash');
  const [amount, setAmount] = useState<string>('');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [notes, setNotes] = useState<string>('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) return;

    onAdd({
      accountName,
      amount: parsedAmount,
      intent,
      category: intent === 'edit_balance' ? 'Balance Adjustment' : category,
      notes: notes.trim() || `${intent} on ${accountName}`,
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
          className="absolute right-5 top-5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-white mb-1">Add Transaction</h2>
        <p className="text-xs text-slate-400 mb-5">
          Record a manual expense, income, or balance sync
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Intent Selector Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950 border border-white/10">
            <button
              type="button"
              onClick={() => setIntent('expense')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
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
              onClick={() => setIntent('income')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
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
              onClick={() => setIntent('edit_balance')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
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

          {/* Account Target */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Account
            </label>
            <select
              value={accountName}
              onChange={(e) => setAccountName(e.target.value as AccountName)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-800/80 border border-white/10 text-slate-200 text-sm focus:outline-none focus:border-emerald-500/50"
            >
              <option value="Cash">Cash (On-hand)</option>
              <option value="Landbank">Landbank</option>
              <option value="Maribank">Maribank</option>
              <option value="GoTyme">GoTyme</option>
            </select>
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
                className="w-full px-3.5 py-2 rounded-xl bg-slate-800/80 border border-white/10 text-slate-200 text-sm focus:outline-none focus:border-emerald-500/50"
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
              placeholder="e.g. Jollibee lunch with friends"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-800/80 border border-white/10 text-slate-200 text-sm placeholder-slate-400 focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-3 rounded-xl font-bold text-sm bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition shadow-lg shadow-emerald-500/20 active:scale-98"
            >
              {intent === 'edit_balance' ? 'Update Account Balance' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

