import React, { useState, useEffect } from 'react';
import { X, Check } from 'lucide-react';
import { Account } from '../types';
import { formatCurrency } from '../lib/formatters';

interface EditBalanceModalProps {
  account: Account | null;
  onClose: () => void;
  onSave: (accountId: string, newBalance: number) => void;
}

export const EditBalanceModal: React.FC<EditBalanceModalProps> = ({
  account,
  onClose,
  onSave,
}) => {
  const [balance, setBalance] = useState<string>('');

  useEffect(() => {
    if (account) {
      setBalance(account.balance.toString());
    }
  }, [account]);

  if (!account) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(balance);
    if (!isNaN(val)) {
      onSave(account.id, val);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-slate-900 p-6 shadow-2xl glass-panel relative">
        <button
          onClick={onClose}
          className="absolute right-5 top-5 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-lg font-bold text-white mb-0.5">Edit {account.name} Balance</h2>
        <p className="text-xs text-slate-400 mb-4">
          Current: {formatCurrency(account.balance)}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              New Accurate Balance
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                ₱
              </span>
              <input
                type="number"
                step="0.01"
                required
                autoFocus
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white font-mono text-lg font-bold placeholder-slate-400 focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition shadow-lg shadow-emerald-500/20"
            >
              Save Balance
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

