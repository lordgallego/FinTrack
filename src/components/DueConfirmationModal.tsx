import React, { useState, useEffect, useRef } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  SkipForward,
  X,
  Calendar,
  ArrowDownRight,
  ArrowUpRight,
} from 'lucide-react';
import { Account, PendingOccurrence } from '@/types';
import { BankLogo } from './BankLogo';
import { formatCurrency } from '@/lib/formatters';
import { formatRecurringAmount } from '@/lib/recurringEngine';

interface DueConfirmationModalProps {
  isOpen: boolean;
  pendingItems: PendingOccurrence[];
  accounts: Account[];
  onConfirm: (payload: {
    occurrence: PendingOccurrence;
    actualAmount: number;
    accountName: string;
  }) => Promise<void> | void;
  onSkip: (occurrence: PendingOccurrence) => Promise<void> | void;
  onRemindLater: (occurrence: PendingOccurrence) => void;
  onCloseAll: () => void;
}

export const DueConfirmationModal: React.FC<DueConfirmationModalProps> = ({
  isOpen,
  pendingItems,
  accounts,
  onConfirm,
  onSkip,
  onRemindLater,
  onCloseAll,
}) => {
  const current = pendingItems[0];

  const [actualAmount, setActualAmount] = useState('');
  const [selectedAccount, setSelectedAccount] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const lastOccurrenceKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen || !current) {
      lastOccurrenceKeyRef.current = null;
      return;
    }
    const key = `${current.item.id}::${current.cycleKey}`;
    if (lastOccurrenceKeyRef.current === key) return;
    lastOccurrenceKeyRef.current = key;

    const defaultAmt =
      current.item.amountMax && current.item.amountMax > current.item.amount
        ? Math.round(((current.item.amount + current.item.amountMax) / 2) * 100) / 100
        : current.item.amount;
    setActualAmount(defaultAmt.toString());
    setSelectedAccount(current.item.accountName || accounts[0]?.name || 'Cash');
  }, [isOpen, current, accounts]);

  if (!isOpen || !current) return null;

  const isIncome = current.item.kind === 'income';
  const accountObj = accounts.find((a) => a.name === selectedAccount);
  const formattedDueDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(current.dueDate);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(actualAmount);
    if (!Number.isFinite(val) || val <= 0 || val > 999_999_999_999) return;

    setIsProcessing(true);
    try {
      await onConfirm({
        occurrence: current,
        actualAmount: Math.round(val * 100) / 100,
        accountName: selectedAccount,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSkip = async () => {
    setIsProcessing(true);
    try {
      await onSkip(current);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-3xl border border-amber-300 dark:border-amber-500/30 bg-white dark:bg-slate-900 p-6 shadow-2xl relative overflow-hidden">
        <button
          type="button"
          onClick={onCloseAll}
          title="Close"
          className="absolute right-5 top-5 p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer z-10"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative z-10 flex items-center gap-3 mb-4">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              isIncome
                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400'
            }`}
          >
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full ${
                  current.daysPastDue === 0
                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                    : 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                }`}
              >
                {current.daysPastDue === 0
                  ? 'Due Today'
                  : `Passed ${current.daysPastDue} ${current.daysPastDue === 1 ? 'day' : 'days'} ago`}
              </span>
              {pendingItems.length > 1 && (
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  1 of {pendingItems.length}
                </span>
              )}
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
              {isIncome ? 'Did this salary arrive?' : 'Was this bill paid?'}
            </h2>
          </div>
        </div>

        <div className="relative z-10 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/10 mb-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>{current.item.name}</span>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10">
                  {current.item.category}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>Due {formattedDueDate}</span>
              </div>
            </div>
            <div
              className={`font-mono font-bold text-sm px-2.5 py-1 rounded-xl flex items-center gap-1 ${
                isIncome
                  ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
              }`}
            >
              {isIncome ? (
                <ArrowDownRight className="w-3.5 h-3.5" />
              ) : (
                <ArrowUpRight className="w-3.5 h-3.5" />
              )}
              <span>{formatRecurringAmount(current.item)}</span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-200 dark:border-white/5 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {isIncome ? 'Deposit Account' : 'Charged Account'}
            </span>
            <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
              <BankLogo
                bankIdOrName={accountObj?.bankId}
                accountName={selectedAccount}
                size="xs"
              />
              <span>{selectedAccount}</span>
            </div>
          </div>

          {current.item.durationType === 'fixed_count' && current.item.totalOccurrences && (
            <div className="text-[11px] text-sky-700 dark:text-cyan-300 bg-sky-50 dark:bg-cyan-500/10 border border-sky-200 dark:border-cyan-500/20 rounded-lg px-2.5 py-1.5">
              Installment {current.item.completedOccurrences + 1} of {current.item.totalOccurrences}
            </div>
          )}
        </div>

        <form onSubmit={handleConfirm} className="relative z-10 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isIncome ? 'Actual Received (₱)' : 'Actual Paid (₱)'}
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                  ₱
                </span>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={actualAmount}
                  onChange={(e) => setActualAmount(e.target.value)}
                  className="w-full pl-7 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono text-sm font-bold focus:outline-none focus:border-accent"
                />
              </div>
              {current.item.amountMax && current.item.amountMax > current.item.amount && (
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                  Est. {formatCurrency(current.item.amount)} – {formatCurrency(current.item.amountMax)}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isIncome ? 'Account' : 'Paid From'}
              </label>
              <select
                value={selectedAccount}
                onChange={(e) => setSelectedAccount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-accent"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.name}>
                    {acc.name} ({formatCurrency(acc.balance)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={isProcessing}
            className="w-full py-3.5 px-4 rounded-2xl font-bold text-sm bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg flex items-center justify-center gap-2 transition shadow-md cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {isProcessing
                ? 'Updating...'
                : isIncome
                ? `Yes, Received — Credit ${selectedAccount}`
                : `Yes, Paid — Deduct from ${selectedAccount}`}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onRemindLater(current)}
              className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              <span>Not Yet</span>
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleSkip}
              className="py-2.5 px-3 rounded-xl text-xs font-semibold bg-slate-100/70 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Skip Cycle</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
