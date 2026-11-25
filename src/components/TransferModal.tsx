import React, { useState, useEffect, useRef } from 'react';
import { X, ArrowUpDown, ArrowRight, AlertTriangle } from 'lucide-react';
import { Account, AccountName } from '@/types';
import { BankLogo } from './BankLogo';
import { AmountCalculatorInput } from './AmountCalculatorInput';
import { evaluateExpressionPreview, evaluateMathExpression, formatCalcResult } from '@/lib/mathEval';
import { formatCurrency } from '@/lib/formatters';
import { startOfLocalDay, toCycleKey } from '@/lib/recurringEngine';

export interface TransferPayload {
  fromAccountName: AccountName;
  toAccountName: AccountName;
  amount: number;
  fee: number;
  notes: string;
  entryDate?: string;
}

interface TransferModalProps {
  isOpen: boolean;
  accounts: Account[];
  initialFromAccount?: AccountName;
  onClose: () => void;
  onTransfer: (payload: TransferPayload) => Promise<void> | void;
}

const FEE_PRESETS = [0, 10, 15, 25];

export const TransferModal: React.FC<TransferModalProps> = ({
  isOpen,
  accounts,
  initialFromAccount,
  onClose,
  onTransfer,
}) => {
  const todayStr = toCycleKey(startOfLocalDay());

  const [fromAccountName, setFromAccountName] = useState<string>('');
  const [toAccountName, setToAccountName] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [fee, setFee] = useState<string>('');
  const [transferDate, setTransferDate] = useState<string>(todayStr);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setErrorMsg(null);
    setAmount('');
    setFee('');
    setNotes('');
    setTransferDate(todayStr);

    if (accounts.length >= 2) {
      const preferredFrom =
        (initialFromAccount && accounts.find((a) => a.name === initialFromAccount)?.name) ||
        accounts.find((a) => a.balance > 0)?.name ||
        accounts[0].name;

      const preferredTo =
        accounts.find((a) => a.name !== preferredFrom)?.name || accounts[1].name;

      setFromAccountName(preferredFrom);
      setToAccountName(preferredTo);
    } else if (accounts.length === 1) {
      setFromAccountName(accounts[0].name);
      setToAccountName('');
    }
  }, [isOpen, accounts, initialFromAccount, todayStr]);

  if (!isOpen) return null;

  const fromAcc = accounts.find((a) => a.name === fromAccountName);
  const toAcc = accounts.find((a) => a.name === toAccountName);

  const parsedAmount = evaluateMathExpression(amount) ?? evaluateExpressionPreview(amount);
  const validAmount =
    parsedAmount !== null &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount <= 999_999_999_999
      ? Math.round(parsedAmount * 100) / 100
      : 0;

  const parsedFee = fee.trim() ? Math.max(0, Math.round((parseFloat(fee) || 0) * 100) / 100) : 0;
  const totalDeducted = Math.round((validAmount + parsedFee) * 100) / 100;

  const fromAfter = fromAcc ? Math.round((fromAcc.balance - totalDeducted) * 100) / 100 : 0;
  const toAfter = toAcc ? Math.round((toAcc.balance + validAmount) * 100) / 100 : 0;
  const isOverBalance = fromAcc ? totalDeducted > fromAcc.balance && validAmount > 0 : false;

  const handleFromChange = (nextFrom: string) => {
    if (nextFrom === toAccountName) {
      setToAccountName(fromAccountName);
    }
    setFromAccountName(nextFrom);
    setErrorMsg(null);
  };

  const handleToChange = (nextTo: string) => {
    if (nextTo === fromAccountName) {
      setFromAccountName(toAccountName);
    }
    setToAccountName(nextTo);
    setErrorMsg(null);
  };

  const handleSwapDirection = () => {
    setFromAccountName(toAccountName);
    setToAccountName(fromAccountName);
    setErrorMsg(null);
  };

  const handleTransferAll = () => {
    if (!fromAcc) return;
    const available = Math.max(0, Math.round((fromAcc.balance - parsedFee) * 100) / 100);
    if (available > 0) {
      setAmount(formatCalcResult(available));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (accounts.length < 2) {
      setErrorMsg('Add at least two account cards to transfer funds.');
      return;
    }
    if (!fromAcc || !toAcc || fromAcc.name === toAcc.name) {
      setErrorMsg('Please select two different accounts.');
      return;
    }
    if (validAmount <= 0) {
      setErrorMsg('Enter a valid transfer amount greater than ₱0.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onTransfer({
        fromAccountName: fromAcc.name,
        toAccountName: toAcc.name,
        amount: validAmount,
        fee: parsedFee,
        notes: notes.trim().slice(0, 160),
        entryDate: transferDate !== todayStr ? transferDate : undefined,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to complete transfer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/70 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-6 shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
          Transfer Funds
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
          Move money between your accounts without affecting income or expense totals
        </p>

        {accounts.length < 2 ? (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
            You need at least 2 account cards to transfer funds between accounts. Add another
            bank or e-wallet card first.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* From & To Account Picker with Swap Button */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-3 relative">
              {/* From Account */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    From Account
                  </label>
                  {fromAcc && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        {formatCurrency(fromAcc.balance)}
                      </span>
                      {fromAcc.balance > 0 && (
                        <button
                          type="button"
                          onClick={handleTransferAll}
                          className="px-1.5 py-0.5 rounded-md bg-accent/15 text-accent font-bold hover:bg-accent/25 transition cursor-pointer text-[10px]"
                        >
                          All
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <BankLogo
                    bankIdOrName={fromAcc?.bankId}
                    accountName={fromAccountName}
                    size="sm"
                  />
                  <select
                    value={fromAccountName}
                    onChange={(e) => handleFromChange(e.target.value)}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:border-accent"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.name}>
                        {acc.name} ({formatCurrency(acc.balance)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Swap Direction Divider */}
              <div className="relative flex items-center justify-center my-0.5">
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-slate-200 dark:bg-white/10" />
                <button
                  type="button"
                  onClick={handleSwapDirection}
                  title="Swap source and destination"
                  className="relative z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-accent hover:text-accent shadow-sm active:scale-95 transition cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>Swap</span>
                </button>
              </div>

              {/* To Account */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    To Account
                  </label>
                  {toAcc && (
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {formatCurrency(toAcc.balance)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <BankLogo
                    bankIdOrName={toAcc?.bankId}
                    accountName={toAccountName}
                    size="sm"
                  />
                  <select
                    value={toAccountName}
                    onChange={(e) => handleToChange(e.target.value)}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:border-accent"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.name}>
                        {acc.name} ({formatCurrency(acc.balance)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Amount with Built-in Calculator */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Transfer Amount (₱)
              </label>
              <AmountCalculatorInput
                value={amount}
                onChange={setAmount}
                required
                placeholder="0.00 or 500 + 250"
              />
            </div>

            {/* Optional Transfer Fee (InstaPay / PESONet / Withdrawal Fee) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Transfer Fee (optional)
                </label>
                <div className="flex items-center gap-1">
                  {FEE_PRESETS.map((preset) => {
                    const active = (preset === 0 && parsedFee === 0) || parsedFee === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFee(preset === 0 ? '' : String(preset))}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-accent/15 border-accent text-accent'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-accent/50'
                        }`}
                      >
                        {preset === 0 ? 'Free' : `₱${preset}`}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs">
                  ₱
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00 (logged as fee expense if > 0)"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono text-xs font-bold placeholder-slate-400 focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            {/* Date & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  placeholder="e.g. ATM cash-out, savings"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 text-sm placeholder-slate-400 focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            {/* Live Balance Preview */}
            {validAmount > 0 && fromAcc && toAcc && (
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/25 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {fromAcc.name}
                  </span>
                  <div className="flex items-center gap-1.5 font-mono shrink-0">
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatCurrency(fromAcc.balance)}
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-400" />
                    <span
                      className={`font-bold ${
                        fromAfter < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatCurrency(fromAfter)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {toAcc.name}
                  </span>
                  <div className="flex items-center gap-1.5 font-mono shrink-0">
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatCurrency(toAcc.balance)}
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-400" />
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                      {formatCurrency(toAfter)}
                    </span>
                  </div>
                </div>

                {parsedFee > 0 && (
                  <div className="pt-1.5 border-t border-indigo-200/70 dark:border-indigo-500/20 text-[11px] text-indigo-800 dark:text-indigo-200">
                    Includes {formatCurrency(parsedFee)} transfer fee deducted from{' '}
                    <strong>{fromAcc.name}</strong> (logged as expense).
                  </div>
                )}

                {isOverBalance && (
                  <div className="pt-1.5 border-t border-amber-300/60 dark:border-amber-500/25 flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Exceeds {fromAcc.name}&apos;s current balance — you can still proceed if
                      needed.
                    </span>
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="pt-1">
              <button
                type="submit"
                disabled={isSubmitting || validAmount <= 0}
                className="w-full py-3.5 rounded-xl font-bold text-sm bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg transition shadow-md active:scale-[0.99] cursor-pointer"
              >
                {isSubmitting
                  ? 'Transferring...'
                  : validAmount > 0
                  ? `Transfer ${formatCurrency(validAmount)} to ${toAccountName}`
                  : 'Transfer Funds'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
