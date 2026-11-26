import React, { useState, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Account, AccountName, RecurrenceFrequency, TransactionIntent } from '@/types';
import { BankLogo } from './BankLogo';
import { AmountCalculatorInput } from './AmountCalculatorInput';
import { ReceiptScannerPanel } from './ReceiptScannerPanel';
import { COMMON_CATEGORIES } from '@/lib/categories';
import {
  evaluateExpressionPreview,
  evaluateMathExpression,
  formatCalcResult,
} from '@/lib/mathEval';
import {
  formatReceiptNotes,
  matchAccountFromPaymentMethod,
  ReceiptScanData,
} from '@/lib/receiptImage';
import {
  diffCalendarDays,
  formatOrdinal,
  parseLocalDate,
  startOfLocalDay,
  toCycleKey,
} from '@/lib/recurringEngine';

export interface ScheduledIncomeInput {
  name: string;
  amount: number;
  accountName: AccountName;
  category: string;
  depositDate: string; // YYYY-MM-DD
  repeatMonthly: boolean;
  recurrence: RecurrenceFrequency;
  notes: string;
}

type AutoFillField = 'amount' | 'account' | 'date' | 'category' | 'notes';

interface AddTransactionModalProps {
  isOpen: boolean;
  accounts: Account[];
  initialIntent?: TransactionIntent;
  initialCategory?: string;
  initialOpenScanner?: boolean;
  onClose: () => void;
  onAdd: (data: {
    accountName: AccountName;
    amount: number;
    intent: TransactionIntent;
    category: string;
    notes: string;
    entryDate?: string;
  }) => Promise<void> | void;
  onScheduleFutureIncome: (data: ScheduledIncomeInput) => Promise<void> | void;
  onOpenSalaryCalculator?: () => void;
  onScanError?: (message: string) => void;
}

function getNextOccurrenceOfDay(day: number): string {
  const today = startOfLocalDay();
  const thisMonthLast = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const candidate = new Date(today.getFullYear(), today.getMonth(), Math.min(day, thisMonthLast));
  if (diffCalendarDays(candidate, today) >= 0) {
    return toCycleKey(candidate);
  }
  const nextMonthLast = new Date(today.getFullYear(), today.getMonth() + 2, 0).getDate();
  return toCycleKey(
    new Date(today.getFullYear(), today.getMonth() + 1, Math.min(day, nextMonthLast))
  );
}

const AutoFillBadge: React.FC = () => (
  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/25">
    Auto-filled
  </span>
);

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  accounts,
  initialIntent = 'expense',
  initialCategory,
  initialOpenScanner = false,
  onClose,
  onAdd,
  onScheduleFutureIncome,
  onOpenSalaryCalculator,
  onScanError,
}) => {
  const today = startOfLocalDay();
  const todayStr = toCycleKey(today);
  const in7DaysStr = toCycleKey(
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7)
  );

  const [intent, setIntent] = useState<TransactionIntent>(initialIntent);
  const [accountName, setAccountName] = useState<AccountName>(accounts[0]?.name || 'Cash');
  const [amount, setAmount] = useState<string>('');
  const [category, setCategory] = useState<string>(initialCategory || 'Food & Dining');
  const [depositDate, setDepositDate] = useState<string>(todayStr);
  const [repeatMonthly, setRepeatMonthly] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [autoFilledFields, setAutoFilledFields] = useState<Set<AutoFillField>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const wasOpenRef = useRef(false);

  // Only initialize defaults when transitioning from closed -> open (never wipe user input while open!)
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setIntent(initialIntent);
    setDepositDate(todayStr);
    setRepeatMonthly(false);
    setAutoFilledFields(new Set());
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
  }, [isOpen, initialIntent, initialCategory, accounts, todayStr, accountName]);

  if (!isOpen) return null;

  const selectedAccount = accounts.find((a) => a.name === accountName);
  const parsedDate = parseLocalDate(depositDate || todayStr);
  const daysFromToday = diffCalendarDays(parsedDate, today);
  const isFutureDeposit = intent === 'income' && daysFromToday > 0;
  const formattedSelectedDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsedDate);

  const clearAutoFillField = (field: AutoFillField) => {
    setAutoFilledFields((prev) => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  };

  const handleIntentChange = (next: TransactionIntent) => {
    setIntent(next);
    if (next !== 'expense') {
      setAutoFilledFields(new Set());
    }
    if (next === 'income') {
      setCategory('Salary');
    } else if (next === 'expense' && category === 'Salary') {
      setCategory('Food & Dining');
    }
  };

  const handleReceiptExtracted = (data: ReceiptScanData) => {
    const filled = new Set<AutoFillField>();

    if (data.amount > 0) {
      setAmount(formatCalcResult(data.amount));
      filled.add('amount');
    }

    if (data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
      setDepositDate(data.date);
      filled.add('date');
    }

    if (data.category) {
      setCategory(data.category);
      filled.add('category');
    }

    const formattedNotes = formatReceiptNotes(data.merchant, data.notes);
    if (formattedNotes) {
      setNotes(formattedNotes);
      filled.add('notes');
    }

    const matchedAcc = matchAccountFromPaymentMethod(data.payment_method, accounts);
    if (matchedAcc) {
      setAccountName(matchedAcc.name);
      filled.add('account');
    }

    setAutoFilledFields(filled);
  };

  const handleClearReceiptAutoFill = () => {
    setAmount('');
    setNotes('');
    setDepositDate(todayStr);
    setCategory('Food & Dining');
    setAutoFilledFields(new Set());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = evaluateMathExpression(amount) ?? evaluateExpressionPreview(amount);
    if (
      parsedAmount === null ||
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0 ||
      parsedAmount > 999_999_999_999
    ) {
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanAmount = Math.round(parsedAmount * 100) / 100;
      const cleanNotes = notes.trim().slice(0, 200);

      if (isFutureDeposit) {
        await onScheduleFutureIncome({
          name: cleanNotes || (category === 'Salary' ? 'Salary' : category),
          amount: cleanAmount,
          accountName,
          category,
          depositDate,
          repeatMonthly,
          recurrence: repeatMonthly ? 'monthly' : 'one_time',
          notes: cleanNotes,
        });
      } else {
        await onAdd({
          accountName,
          amount: cleanAmount,
          intent,
          category: intent === 'edit_balance' ? 'Balance Adjustment' : category,
          notes:
            cleanNotes ||
            (intent === 'income' && category === 'Salary'
              ? `Salary deposited to ${accountName}`
              : `${intent} on ${accountName}`),
          entryDate: intent !== 'edit_balance' && depositDate !== todayStr ? depositDate : undefined,
        });
      }

      setAmount('');
      setNotes('');
      setDepositDate(todayStr);
      setRepeatMonthly(false);
      setAutoFilledFields(new Set());
      onClose();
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
          {intent === 'income' && category === 'Salary'
            ? 'Log Salary'
            : 'Add Entry'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
          {intent === 'income'
            ? 'Log salary now or schedule a future deposit date (e.g. 1 week ahead)'
            : 'Record an expense manually, scan a receipt, or update a balance'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => handleIntentChange('expense')}
              className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                intent === 'expense'
                  ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => handleIntentChange('income')}
              className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                intent === 'income'
                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Salary / Income
            </button>
            <button
              type="button"
              onClick={() => handleIntentChange('edit_balance')}
              className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                intent === 'edit_balance'
                  ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Set Balance
            </button>
          </div>

          {/* Prominent Receipt Scanner for Expenses */}
          {intent === 'expense' && (
            <ReceiptScannerPanel
              todayStr={todayStr}
              defaultExpanded={initialOpenScanner}
              onExtracted={handleReceiptExtracted}
              onScanError={onScanError}
              onClearAutoFill={handleClearReceiptAutoFill}
            />
          )}

          {/* Amount */}
          <div>
            <div className="flex items-center justify-between mb-1 gap-2">
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Amount (₱)
                </label>
                {autoFilledFields.has('amount') && <AutoFillBadge />}
              </div>
              {intent === 'income' && onOpenSalaryCalculator && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSalaryCalculator();
                  }}
                  className="text-[11px] font-bold text-accent hover:underline cursor-pointer"
                >
                  Compute deductions &amp; late rate
                </button>
              )}
            </div>
            <AmountCalculatorInput
              value={amount}
              onChange={(val) => {
                setAmount(val);
                clearAutoFillField('amount');
              }}
              required
              placeholder={
                intent === 'income' ? '0.00 or 15000 + 2500' : '0.00 or 120 + 85 + 45'
              }
            />
          </div>

          {/* Account */}
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {intent === 'income' ? 'Deposit Into Account' : 'Account Card'}
              </label>
              {autoFilledFields.has('account') && <AutoFillBadge />}
            </div>
            <div className="flex items-center gap-2.5">
              <BankLogo
                bankIdOrName={selectedAccount?.bankId}
                accountName={accountName}
                size="sm"
              />
              <select
                value={accountName}
                onChange={(e) => {
                  setAccountName(e.target.value);
                  clearAutoFillField('account');
                }}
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

          {/* Deposit / Entry Date (with quick chips for Salary!) */}
          {intent !== 'edit_balance' && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {intent === 'income' ? 'Deposit Date' : 'Date'}
                </label>
                {autoFilledFields.has('date') && <AutoFillBadge />}
              </div>
              <input
                type="date"
                value={depositDate}
                onChange={(e) => {
                  setDepositDate(e.target.value);
                  clearAutoFillField('date');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-accent"
              />

              {intent === 'income' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'Today', value: todayStr },
                    { label: 'In 7 Days', value: in7DaysStr },
                    { label: 'Next 5th', value: getNextOccurrenceOfDay(5) },
                    { label: 'Next 15th', value: getNextOccurrenceOfDay(15) },
                    { label: 'Next 20th', value: getNextOccurrenceOfDay(20) },
                    { label: 'Next 30th', value: getNextOccurrenceOfDay(30) },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setDepositDate(chip.value)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                        depositDate === chip.value
                          ? 'bg-accent/15 border-accent text-accent'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-accent/50'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Future Deposit Info Banner + Monthly Repeat Option */}
              {isFutureDeposit && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 space-y-2.5">
                  <div className="text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
                    Scheduled for <strong>{formattedSelectedDate}</strong> (in {daysFromToday}{' '}
                    {daysFromToday === 1 ? 'day' : 'days'}). Your{' '}
                    <strong>{accountName}</strong> balance will stay unchanged until that date,
                    when you&apos;ll be prompted to confirm the deposit.
                  </div>

                  <label className="flex items-center gap-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-500/20 text-xs text-emerald-900 dark:text-emerald-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={repeatMonthly}
                      onChange={(e) => setRepeatMonthly(e.target.checked)}
                      className="rounded border-emerald-400 text-emerald-600"
                    />
                    <span>
                      Repeat monthly on the {formatOrdinal(parsedDate.getDate())}
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Category */}
          {intent !== 'edit_balance' && (
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Category
                </label>
                {autoFilledFields.has('category') && <AutoFillBadge />}
              </div>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  clearAutoFillField('category');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 text-sm focus:outline-none focus:border-accent"
              >
                {COMMON_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Notes */}
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {intent === 'income' ? 'Label / Notes' : 'Notes'}
              </label>
              {autoFilledFields.has('notes') && <AutoFillBadge />}
            </div>
            <input
              type="text"
              maxLength={200}
              placeholder={
                intent === 'income'
                  ? 'e.g. 15th Salary, Mid-month payroll'
                  : 'e.g. Lunch, groceries, bill payment'
              }
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                clearAutoFillField('notes');
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 text-sm placeholder-slate-400 focus:outline-none focus:border-accent"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full py-3 rounded-xl font-bold text-sm transition shadow-md active:scale-[0.99] cursor-pointer disabled:opacity-50 ${
                intent === 'income'
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-accent hover:bg-accent-hover text-accent-fg'
              }`}
            >
              {isSubmitting
                ? 'Saving...'
                : isFutureDeposit
                ? `Schedule Deposit for ${formattedSelectedDate}`
                : intent === 'edit_balance'
                ? 'Update Balance'
                : intent === 'income'
                ? `Credit ${accountName} Now`
                : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
