import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { Account } from '@/types';
import { formatCurrency } from '@/lib/formatters';
import { BankLogo } from './BankLogo';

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
  const lastAccountIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (!account) {
      lastAccountIdRef.current = null;
      return;
    }
    if (lastAccountIdRef.current === account.id) return;
    lastAccountIdRef.current = account.id;
    setBalance(account.balance.toString());
  }, [account]);

  if (!account) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(balance);
    if (Number.isFinite(val) && Math.abs(val) <= 999_999_999_999) {
      onSave(account.id, val);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-6 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <BankLogo bankIdOrName={account.bankId} accountName={account.name} size="md" />
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
              Edit {account.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Current: {formatCurrency(account.balance)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              New Balance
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
                className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono text-lg font-bold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-accent hover:bg-accent-hover text-accent-fg transition shadow-md cursor-pointer"
            >
              Save Balance
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
