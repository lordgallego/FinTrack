import React, { useState, useEffect, useRef } from 'react';
import { X, CalendarClock, Banknote, Repeat, AlertCircle } from 'lucide-react';
import {
  Account,
  DurationType,
  RecurrenceFrequency,
  RecurringItem,
  RecurringKind,
} from '@/types';
import { BankLogo } from './BankLogo';
import { formatOrdinal, startOfLocalDay, toCycleKey } from '@/lib/recurringEngine';

interface AddRecurringModalProps {
  isOpen: boolean;
  initialKind?: RecurringKind;
  editingItem?: RecurringItem | null;
  accounts: Account[];
  onClose: () => void;
  onSave: (
    data: Omit<RecurringItem, 'id' | 'userId' | 'createdAt' | 'completedOccurrences' | 'skippedCycles'> & {
      id?: string;
    }
  ) => Promise<void> | void;
}

const EXPENSE_CATEGORIES = [
  'Utilities & Bills',
  'Subscriptions',
  'Loan / Installment',
  'Rent / Housing',
  'Internet / Wifi',
  'Child Care',
  'Insurance',
  'Savings / Investment',
  'Transportation',
  'Other',
];

const INCOME_CATEGORIES = [
  'Salary',
  'Freelance / Sideline',
  'Allowance',
  'Business Income',
  'Commission / Bonus',
  'Other Income',
];

export const AddRecurringModal: React.FC<AddRecurringModalProps> = ({
  isOpen,
  initialKind = 'expense',
  editingItem = null,
  accounts,
  onClose,
  onSave,
}) => {
  const today = startOfLocalDay();
  const todayStr = toCycleKey(today);
  const firstOfMonthStr = toCycleKey(new Date(today.getFullYear(), today.getMonth(), 1));

  const [kind, setKind] = useState<RecurringKind>(initialKind);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [isRange, setIsRange] = useState(false);
  const [amountMax, setAmountMax] = useState('');
  const [accountName, setAccountName] = useState(accounts[0]?.name || 'GCash');
  const [category, setCategory] = useState('Utilities & Bills');
  const [recurrence, setRecurrence] = useState<RecurrenceFrequency>('monthly');
  const [dueDay, setDueDay] = useState<number>(8);
  const [secondDueDay, setSecondDueDay] = useState<number>(20);
  const [startDate, setStartDate] = useState<string>(firstOfMonthStr);
  const [durationType, setDurationType] = useState<DurationType>('ongoing');
  const [totalOccurrences, setTotalOccurrences] = useState<string>('2');
  const [endDate, setEndDate] = useState<string>('');
  const [alreadyPaidThisMonth, setAlreadyPaidThisMonth] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const wasOpenRef = useRef(false);

  // Only populate/reset form when modal first opens (never clear user input on background re-renders)
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setError(null);

    if (editingItem) {
      setKind(editingItem.kind);
      setName(editingItem.name);
      setAmount(editingItem.amount.toString());
      setIsRange(Boolean(editingItem.amountMax && editingItem.amountMax > editingItem.amount));
      setAmountMax(editingItem.amountMax ? editingItem.amountMax.toString() : '');
      setAccountName(editingItem.accountName || accounts[0]?.name || 'GCash');
      setCategory(editingItem.category);
      setRecurrence(editingItem.recurrence);
      setDueDay(editingItem.dueDay);
      setSecondDueDay(editingItem.secondDueDay || 20);
      setStartDate(editingItem.startDate || firstOfMonthStr);
      setDurationType(editingItem.durationType);
      setTotalOccurrences(
        editingItem.totalOccurrences ? editingItem.totalOccurrences.toString() : '2'
      );
      setEndDate(editingItem.endDate || '');
      setAlreadyPaidThisMonth(false);
      setNotes(editingItem.notes || '');
    } else {
      setKind(initialKind);
      setName('');
      setAmount('');
      setIsRange(false);
      setAmountMax('');
      const preferred =
        initialKind === 'income'
          ? accounts.find((a) => a.bankId === 'landbank')?.name || accounts[0]?.name || 'Landbank'
          : accounts.find((a) => a.bankId === 'gcash')?.name || accounts[0]?.name || 'GCash';
      setAccountName(preferred);
      setCategory(initialKind === 'income' ? 'Salary' : 'Utilities & Bills');
      setRecurrence(initialKind === 'income' ? 'semi_monthly' : 'monthly');
      setDueDay(initialKind === 'income' ? 5 : 8);
      setSecondDueDay(20);
      setStartDate(firstOfMonthStr);
      setDurationType('ongoing');
      setTotalOccurrences('2');
      setEndDate('');
      setAlreadyPaidThisMonth(false);
      setNotes('');
    }
  }, [isOpen, editingItem, initialKind, accounts, firstOfMonthStr]);

  if (!isOpen) return null;

  const categories = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const selectedAccount = accounts.find((a) => a.name === accountName);

  const currentDay = today.getDate();
  const hasPassedThisMonth =
    !editingItem &&
    (recurrence === 'monthly' || recurrence === 'semi_monthly') &&
    (dueDay <= currentDay || (recurrence === 'semi_monthly' && secondDueDay <= currentDay));

  const handleKindSwitch = (newKind: RecurringKind) => {
    setKind(newKind);
    if (newKind === 'income') {
      if (!INCOME_CATEGORIES.includes(category)) setCategory('Salary');
    } else {
      if (!EXPENSE_CATEGORIES.includes(category)) setCategory('Utilities & Bills');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 80) {
      setError('Please enter a name (1–80 characters).');
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 999_999_999_999) {
      setError('Please enter a valid amount greater than 0.');
      return;
    }

    let parsedMax: number | null = null;
    if (isRange) {
      const m = parseFloat(amountMax);
      if (!Number.isFinite(m) || m <= parsedAmount || m > 999_999_999_999) {
        setError('Maximum estimated amount must be greater than the minimum amount.');
        return;
      }
      parsedMax = m;
    }

    if (durationType === 'fixed_count') {
      const count = parseInt(totalOccurrences, 10);
      if (isNaN(count) || count < 1 || count > 240) {
        setError('Total installments must be between 1 and 240.');
        return;
      }
    }

    if (durationType === 'until_date' && !endDate) {
      setError('Please choose an end date.');
      return;
    }

    const initialPaidCycles: string[] = editingItem ? [...editingItem.paidCycles] : [];
    if (hasPassedThisMonth && alreadyPaidThisMonth) {
      const daysToMark = recurrence === 'semi_monthly' ? [dueDay, secondDueDay] : [dueDay];
      for (const d of daysToMark) {
        if (d <= currentDay) {
          const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
          const dt = new Date(today.getFullYear(), today.getMonth(), Math.min(d, lastDay));
          const key = toCycleKey(dt);
          if (!initialPaidCycles.includes(key)) initialPaidCycles.push(key);
        }
      }
    }

    const effectiveStartDate =
      recurrence === 'one_time' || recurrence === 'weekly' || recurrence === 'yearly'
        ? startDate || todayStr
        : startDate || firstOfMonthStr;

    const effectiveDueDay =
      recurrence === 'one_time' || recurrence === 'yearly'
        ? parseInt(effectiveStartDate.split('-')[2] || '1', 10)
        : dueDay;

    setIsSubmitting(true);
    try {
      await onSave({
        id: editingItem?.id,
        name: cleanName,
        kind,
        amount: Math.round(parsedAmount * 100) / 100,
        amountMax: parsedMax ? Math.round(parsedMax * 100) / 100 : null,
        accountName,
        category,
        recurrence,
        dueDay: Math.min(31, Math.max(1, effectiveDueDay)),
        secondDueDay:
          recurrence === 'semi_monthly' ? Math.min(31, Math.max(1, secondDueDay)) : null,
        startDate: effectiveStartDate,
        durationType: recurrence === 'one_time' ? 'fixed_count' : durationType,
        totalOccurrences:
          recurrence === 'one_time'
            ? 1
            : durationType === 'fixed_count'
            ? parseInt(totalOccurrences, 10)
            : null,
        endDate: durationType === 'until_date' ? endDate : null,
        paidCycles: initialPaidCycles,
        notes: notes.trim().slice(0, 200),
        isActive: true,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save schedule.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/75 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-6 shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <div className="p-2 rounded-xl bg-accent/15 text-accent">
            {kind === 'income' ? (
              <Banknote className="w-5 h-5" />
            ) : (
              <CalendarClock className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {editingItem
                ? `Edit ${kind === 'income' ? 'Salary Schedule' : 'Recurring Bill'}`
                : kind === 'income'
                ? 'Add Salary Schedule'
                : 'Add Recurring Bill'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Set the due date, account, and duration
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10 mb-5">
          <button
            type="button"
            onClick={() => handleKindSwitch('expense')}
            className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              kind === 'expense'
                ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Recurring Bill
          </button>
          <button
            type="button"
            onClick={() => handleKindSwitch('income')}
            className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              kind === 'income'
                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Salary / Income
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {kind === 'income' ? 'Income Name' : 'Bill Name'}
              </label>
              <input
                type="text"
                required
                maxLength={80}
                placeholder={
                  kind === 'income' ? 'e.g. Company Payroll' : 'e.g. Netflix, Billease, Wifi'
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-accent"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isRange ? 'Estimated Range (₱)' : 'Amount (₱)'}
              </label>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isRange}
                  onChange={(e) => setIsRange(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600"
                />
                <span>Variable range</span>
              </label>
            </div>

            <div className={`grid gap-3 ${isRange ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                  ₱
                </span>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder={isRange ? 'Min (e.g. 1700)' : '0.00'}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono text-sm font-bold placeholder-slate-400 focus:outline-none focus:border-accent"
                />
              </div>

              {isRange && (
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                    ₱
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="Max (e.g. 1800)"
                    value={amountMax}
                    onChange={(e) => setAmountMax(e.target.value)}
                    className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono text-sm font-bold placeholder-slate-400 focus:outline-none focus:border-accent"
                  />
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {kind === 'income' ? 'Deposit Account' : 'Charged Account'}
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
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-accent"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.name}>
                    {acc.name} ({acc.accountType})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <Repeat className="w-3.5 h-3.5 text-accent" />
              <span>Schedule &amp; Duration</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Frequency
                </label>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as RecurrenceFrequency)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-accent"
                >
                  <option value="monthly">Monthly</option>
                  <option value="semi_monthly">Semi-Monthly (2 dates/mo)</option>
                  <option value="weekly">Weekly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                  <option value="one_time">One-Time Date</option>
                </select>
              </div>

              {(recurrence === 'monthly' || recurrence === 'quarterly') && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Due Day
                  </label>
                  <select
                    value={dueDay}
                    onChange={(e) => setDueDay(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-accent"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                      <option key={day} value={day}>
                        {formatOrdinal(day)} of the month
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {recurrence === 'semi_monthly' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      1st Day
                    </label>
                    <select
                      value={dueDay}
                      onChange={(e) => setDueDay(parseInt(e.target.value, 10))}
                      className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                    >
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                        <option key={day} value={day}>
                          {formatOrdinal(day)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      2nd Day
                    </label>
                    <select
                      value={secondDueDay}
                      onChange={(e) => setSecondDueDay(parseInt(e.target.value, 10))}
                      className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                    >
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                        <option key={day} value={day}>
                          {formatOrdinal(day)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {(recurrence === 'one_time' || recurrence === 'weekly' || recurrence === 'yearly') && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {recurrence === 'one_time' ? 'Due Date' : 'Start Date'}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>
              )}
            </div>

            {recurrence !== 'one_time' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Duration
                  </label>
                  <select
                    value={durationType}
                    onChange={(e) => setDurationType(e.target.value as DurationType)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="ongoing">Ongoing</option>
                    <option value="fixed_count">Fixed Installments</option>
                    <option value="until_date">Until End Date</option>
                  </select>
                </div>

                {durationType === 'fixed_count' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Number of Payments
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={totalOccurrences}
                      onChange={(e) => setTotalOccurrences(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                )}

                {durationType === 'until_date' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                    />
                  </div>
                )}

                {durationType === 'ongoing' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                    />
                  </div>
                )}
              </div>
            )}

            {hasPassedThisMonth && (
              <label className="flex items-start gap-2.5 pt-2 border-t border-slate-200 dark:border-white/5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={alreadyPaidThisMonth}
                  onChange={(e) => setAlreadyPaidThisMonth(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 dark:border-slate-600"
                />
                <span className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Already {kind === 'income' ? 'received' : 'paid'} this month?{' '}
                  <span className="text-slate-400">
                    Leave unchecked to prompt confirmation right away.
                  </span>
                </span>
              </label>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Remarks <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              maxLength={200}
              placeholder="Optional note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-sm text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-accent"
            />
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-xl text-xs font-bold bg-accent hover:bg-accent-hover text-accent-fg transition shadow-md cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : editingItem ? 'Save Changes' : 'Save Schedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
