import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, ArrowUpDown, ArrowRight, AlertTriangle, Users, User } from 'lucide-react';
import { Account, AccountName, JointWorkspace } from '@/types';
import { BankLogo } from './BankLogo';
import { AmountCalculatorInput } from './AmountCalculatorInput';
import { evaluateExpressionPreview, evaluateMathExpression, formatCalcResult } from '@/lib/mathEval';
import { formatCurrency } from '@/lib/formatters';
import { startOfLocalDay, toCycleKey } from '@/lib/recurringEngine';

export interface TransferPayload {
  fromWorkspaceId: string | null; // null = Personal
  toWorkspaceId: string | null;   // null = Personal
  fromAccountId: string;
  toAccountId: string;
  fromAccountName: AccountName;
  toAccountName: AccountName;
  amount: number;
  fee: number;
  notes: string;
  entryDate?: string;
}

interface TransferModalProps {
  isOpen: boolean;
  accounts: Account[]; // accounts in currently active workspace
  activeWorkspaceId: string | null;
  personalAccounts: Account[];
  jointWorkspaces: JointWorkspace[];
  jointAccountsByWorkspace: Record<string, Account[]>;
  initialFromAccount?: AccountName;
  initialMode?: 'internal' | 'cross';
  initialCrossJointId?: string | null;
  onClose: () => void;
  onTransfer: (payload: TransferPayload) => Promise<void> | void;
}

const FEE_PRESETS = [0, 10, 15, 25];

export const TransferModal: React.FC<TransferModalProps> = ({
  isOpen,
  accounts,
  activeWorkspaceId,
  personalAccounts,
  jointWorkspaces,
  jointAccountsByWorkspace,
  initialFromAccount,
  initialMode = 'internal',
  initialCrossJointId = null,
  onClose,
  onTransfer,
}) => {
  const todayStr = toCycleKey(startOfLocalDay());
  const hasJoint = jointWorkspaces.length > 0;

  const [mode, setMode] = useState<'internal' | 'cross'>(initialMode);
  const [fromWorkspaceId, setFromWorkspaceId] = useState<string | null>(activeWorkspaceId);
  const [toWorkspaceId, setToWorkspaceId] = useState<string | null>(activeWorkspaceId);
  const [fromAccountId, setFromAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [fee, setFee] = useState<string>('');
  const [transferDate, setTransferDate] = useState<string>(todayStr);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  const getWorkspaceAccounts = (wsId: string | null): Account[] => {
    if (wsId === null) return personalAccounts;
    return jointAccountsByWorkspace[wsId] || [];
  };

  const getWorkspaceName = (wsId: string | null): string => {
    if (wsId === null) return 'Personal Account';
    return jointWorkspaces.find((w) => w.id === wsId)?.name || 'Joint Account';
  };

  const defaultJointId = useMemo(() => {
    if (initialCrossJointId && jointWorkspaces.some((w) => w.id === initialCrossJointId)) {
      return initialCrossJointId;
    }
    if (activeWorkspaceId && jointWorkspaces.some((w) => w.id === activeWorkspaceId)) {
      return activeWorkspaceId;
    }
    return jointWorkspaces[0]?.id || null;
  }, [initialCrossJointId, activeWorkspaceId, jointWorkspaces]);

  const initializeForMode = (nextMode: 'internal' | 'cross') => {
    setMode(nextMode);
    setErrorMsg(null);

    if (nextMode === 'cross' && hasJoint && defaultJointId) {
      // Default direction: if currently in Joint, default Joint -> Personal; if in Personal, default Personal -> Joint
      const nextFromWs = activeWorkspaceId ? activeWorkspaceId : null;
      const nextToWs = activeWorkspaceId ? null : defaultJointId;
      const fromList = getWorkspaceAccounts(nextFromWs);
      const toList = getWorkspaceAccounts(nextToWs);

      const pickFrom =
        (initialFromAccount && fromList.find((a) => a.name === initialFromAccount)?.id) ||
        fromList.find((a) => a.balance > 0)?.id ||
        fromList[0]?.id ||
        '';
      const pickTo = toList[0]?.id || '';

      setFromWorkspaceId(nextFromWs);
      setToWorkspaceId(nextToWs);
      setFromAccountId(pickFrom);
      setToAccountId(pickTo);
    } else {
      const list = activeWorkspaceId === null ? personalAccounts : accounts;
      setFromWorkspaceId(activeWorkspaceId);
      setToWorkspaceId(activeWorkspaceId);

      if (list.length >= 2) {
        const preferredFrom =
          (initialFromAccount && list.find((a) => a.name === initialFromAccount)?.id) ||
          list.find((a) => a.balance > 0)?.id ||
          list[0].id;
        const preferredTo = list.find((a) => a.id !== preferredFrom)?.id || list[1].id;
        setFromAccountId(preferredFrom);
        setToAccountId(preferredTo);
      } else if (list.length === 1) {
        setFromAccountId(list[0].id);
        setToAccountId('');
      } else {
        setFromAccountId('');
        setToAccountId('');
      }
    }
  };

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setAmount('');
    setFee('');
    setNotes('');
    setTransferDate(todayStr);
    initializeForMode(initialMode === 'cross' && hasJoint ? 'cross' : 'internal');
  }, [isOpen, initialMode, hasJoint, todayStr]);

  if (!isOpen) return null;

  const fromList =
    mode === 'internal' && fromWorkspaceId === activeWorkspaceId
      ? accounts
      : getWorkspaceAccounts(fromWorkspaceId);
  const toList =
    mode === 'internal' && toWorkspaceId === activeWorkspaceId
      ? accounts
      : getWorkspaceAccounts(toWorkspaceId);

  const fromAcc = fromList.find((a) => a.id === fromAccountId) || fromList[0];
  const toAcc = toList.find((a) => a.id === toAccountId) || toList[0];

  const isSameWorkspace = fromWorkspaceId === toWorkspaceId;
  const canTransferInCurrentMode = isSameWorkspace
    ? fromList.length >= 2
    : fromList.length >= 1 && toList.length >= 1;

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

  const handleFromAccountChange = (nextId: string) => {
    if (isSameWorkspace && nextId === toAccountId) {
      setToAccountId(fromAccountId);
    }
    setFromAccountId(nextId);
    setErrorMsg(null);
  };

  const handleToAccountChange = (nextId: string) => {
    if (isSameWorkspace && nextId === fromAccountId) {
      setFromAccountId(toAccountId);
    }
    setToAccountId(nextId);
    setErrorMsg(null);
  };

  const handleCrossWorkspaceSelect = (side: 'from' | 'to', wsKey: string) => {
    const nextWs = wsKey === 'personal' ? null : wsKey;
    const otherDefault = nextWs === null ? defaultJointId : null;

    if (side === 'from') {
      const nextTo = nextWs === toWorkspaceId ? otherDefault : toWorkspaceId;
      const nextFromList = getWorkspaceAccounts(nextWs);
      const nextToList = getWorkspaceAccounts(nextTo);
      setFromWorkspaceId(nextWs);
      setToWorkspaceId(nextTo);
      setFromAccountId(nextFromList[0]?.id || '');
      if (nextTo !== toWorkspaceId) {
        setToAccountId(nextToList[0]?.id || '');
      }
    } else {
      const nextFrom = nextWs === fromWorkspaceId ? otherDefault : fromWorkspaceId;
      const nextFromList = getWorkspaceAccounts(nextFrom);
      const nextToList = getWorkspaceAccounts(nextWs);
      setToWorkspaceId(nextWs);
      setFromWorkspaceId(nextFrom);
      setToAccountId(nextToList[0]?.id || '');
      if (nextFrom !== fromWorkspaceId) {
        setFromAccountId(nextFromList[0]?.id || '');
      }
    }
    setErrorMsg(null);
  };

  const handleSwapDirection = () => {
    const prevFromWs = fromWorkspaceId;
    const prevToWs = toWorkspaceId;
    const prevFromId = fromAcc?.id || fromAccountId;
    const prevToId = toAcc?.id || toAccountId;

    setFromWorkspaceId(prevToWs);
    setToWorkspaceId(prevFromWs);
    setFromAccountId(prevToId);
    setToAccountId(prevFromId);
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

    if (!fromAcc || !toAcc) {
      setErrorMsg('Please select both a source and destination card.');
      return;
    }
    if (fromWorkspaceId === toWorkspaceId && fromAcc.id === toAcc.id) {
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
        fromWorkspaceId,
        toWorkspaceId,
        fromAccountId: fromAcc.id,
        toAccountId: toAcc.id,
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

  const activeWsLabel = activeWorkspaceId ? getWorkspaceName(activeWorkspaceId) : 'Personal';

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
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          {mode === 'cross'
            ? 'Move funds between your Personal Account and Joint Account'
            : 'Move money between cards without affecting income or expense totals'}
        </p>

        {/* Scope Switcher when user has a Joint Account */}
        {hasJoint && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10 mb-4">
            <button
              type="button"
              onClick={() => initializeForMode('internal')}
              className={`py-2 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer truncate ${
                mode === 'internal'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Within {activeWsLabel}
            </button>
            <button
              type="button"
              onClick={() => initializeForMode('cross')}
              className={`py-2 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                mode === 'cross'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Personal ↔ Joint</span>
            </button>
          </div>
        )}

        {!canTransferInCurrentMode ? (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
            {isSameWorkspace
              ? 'You need at least 2 account cards in this workspace to transfer between cards. Add another bank or e-wallet card first.'
              : 'Both your Personal Account and Joint Account need at least 1 card to transfer funds between them.'}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* From & To Account Picker with Swap Button */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-3 relative">
              {/* From Side */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      From
                    </label>
                    {mode === 'cross' && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          fromWorkspaceId
                            ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                            : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {fromWorkspaceId ? (
                          <Users className="w-2.5 h-2.5" />
                        ) : (
                          <User className="w-2.5 h-2.5" />
                        )}
                        {getWorkspaceName(fromWorkspaceId)}
                      </span>
                    )}
                  </div>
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

                {mode === 'cross' && jointWorkspaces.length > 1 && (
                  <select
                    value={fromWorkspaceId ?? 'personal'}
                    onChange={(e) => handleCrossWorkspaceSelect('from', e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    <option value="personal">Personal Account</option>
                    {jointWorkspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name} (Joint)
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-2.5">
                  <BankLogo
                    bankIdOrName={fromAcc?.bankId}
                    accountName={fromAcc?.name || ''}
                    size="sm"
                  />
                  <select
                    value={fromAcc?.id || ''}
                    onChange={(e) => handleFromAccountChange(e.target.value)}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:border-accent"
                  >
                    {fromList.map((acc) => (
                      <option key={acc.id} value={acc.id}>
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
                  <span>Swap Direction</span>
                </button>
              </div>

              {/* To Side */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      To
                    </label>
                    {mode === 'cross' && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          toWorkspaceId
                            ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                            : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {toWorkspaceId ? (
                          <Users className="w-2.5 h-2.5" />
                        ) : (
                          <User className="w-2.5 h-2.5" />
                        )}
                        {getWorkspaceName(toWorkspaceId)}
                      </span>
                    )}
                  </div>
                  {toAcc && (
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {formatCurrency(toAcc.balance)}
                    </span>
                  )}
                </div>

                {mode === 'cross' && jointWorkspaces.length > 1 && (
                  <select
                    value={toWorkspaceId ?? 'personal'}
                    onChange={(e) => handleCrossWorkspaceSelect('to', e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    <option value="personal">Personal Account</option>
                    {jointWorkspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name} (Joint)
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-2.5">
                  <BankLogo
                    bankIdOrName={toAcc?.bankId}
                    accountName={toAcc?.name || ''}
                    size="sm"
                  />
                  <select
                    value={toAcc?.id || ''}
                    onChange={(e) => handleToAccountChange(e.target.value)}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:border-accent"
                  >
                    {toList.map((acc) => (
                      <option key={acc.id} value={acc.id}>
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

            {/* Optional Transfer Fee */}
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
                  placeholder={
                    mode === 'cross'
                      ? 'e.g. Monthly household budget'
                      : 'e.g. ATM cash-out, savings'
                  }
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
                    {mode === 'cross'
                      ? `${getWorkspaceName(fromWorkspaceId)} · ${fromAcc.name}`
                      : fromAcc.name}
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
                    {mode === 'cross'
                      ? `${getWorkspaceName(toWorkspaceId)} · ${toAcc.name}`
                      : toAcc.name}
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
                  : validAmount > 0 && toAcc
                  ? mode === 'cross'
                    ? `Transfer ${formatCurrency(validAmount)} to ${getWorkspaceName(toWorkspaceId)}`
                    : `Transfer ${formatCurrency(validAmount)} to ${toAcc.name}`
                  : 'Transfer Funds'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
