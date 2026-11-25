import React, { useState, useMemo } from 'react';
import { Check, Edit3, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Account, PendingOccurrence, RecurringItem, RecurringKind } from '@/types';
import { BankLogo } from './BankLogo';
import { ActionButton } from '@/components/ui/ActionButton';
import { formatCurrency } from '@/lib/formatters';
import {
  describeDueSchedule,
  describeDuration,
  formatRecurringAmount,
  getCycleDisplayStatus,
  getDueOccurrencesForItem,
  getOccurrencesInDateRange,
  parseLocalDate,
  ProjectedOccurrence,
  startOfLocalDay,
  toCycleKey,
} from '@/lib/recurringEngine';

type ScheduleRangePreset = 'month' | 'next_14' | 'custom' | 'all';

interface RecurringBillsSectionProps {
  recurringItems: RecurringItem[];
  accounts: Account[];
  pendingOccurrences: PendingOccurrence[];
  onAddNew: (kind: RecurringKind) => void;
  onEditItem: (item: RecurringItem) => void;
  onDeleteItem: (item: RecurringItem) => void;
  onOpenDueReview: () => void;
  onQuickConfirmItem: (item: RecurringItem) => void;
  onQuickConfirmOccurrence: (occurrence: PendingOccurrence) => void;
  onUndoPaidCycle: (item: RecurringItem, cycleKey: string) => void;
  onLogSalaryNow: () => void;
  onOpenSalaryCalculator: () => void;
}

export const RecurringBillsSection: React.FC<RecurringBillsSectionProps> = ({
  recurringItems,
  accounts,
  pendingOccurrences,
  onAddNew,
  onEditItem,
  onDeleteItem,
  onOpenDueReview,
  onQuickConfirmItem,
  onQuickConfirmOccurrence,
  onUndoPaidCycle,
  onLogSalaryNow,
  onOpenSalaryCalculator,
}) => {
  const today = startOfLocalDay();
  const [activeTab, setActiveTab] = useState<RecurringKind>('expense');
  const [rangePreset, setRangePreset] = useState<ScheduleRangePreset>('month');
  const [monthOffset, setMonthOffset] = useState<number>(0);

  const defaultCustomStart = toCycleKey(new Date(today.getFullYear(), today.getMonth(), 1));
  const defaultCustomEnd = toCycleKey(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  const [customStart, setCustomStart] = useState<string>(defaultCustomStart);
  const [customEnd, setCustomEnd] = useState<string>(defaultCustomEnd);

  const { rangeStart, rangeEnd, rangeLabel, activeMonthLabel } = useMemo(() => {
    const now = startOfLocalDay();
    const targetMonthBase = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const monthStart = new Date(targetMonthBase.getFullYear(), targetMonthBase.getMonth(), 1);
    const monthEnd = new Date(targetMonthBase.getFullYear(), targetMonthBase.getMonth() + 1, 0);
    const monthName = new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
    }).format(monthStart);

    if (rangePreset === 'month') {
      return {
        rangeStart: monthStart,
        rangeEnd: monthEnd,
        rangeLabel: monthName,
        activeMonthLabel: monthName,
      };
    }

    if (rangePreset === 'next_14') {
      const end14 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14);
      const fmt = (d: Date) =>
        new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(d);
      return {
        rangeStart: now,
        rangeEnd: end14,
        rangeLabel: `${fmt(now)} – ${fmt(end14)}`,
        activeMonthLabel: monthName,
      };
    }

    if (rangePreset === 'custom') {
      const s = parseLocalDate(customStart || defaultCustomStart);
      const e = parseLocalDate(customEnd || defaultCustomEnd);
      const orderedStart = s <= e ? s : e;
      const orderedEnd = s <= e ? e : s;
      const fmt = (d: Date) =>
        new Intl.DateTimeFormat('en-US', {
          month: 'short',
          day: 'numeric',
          year:
            orderedStart.getFullYear() !== orderedEnd.getFullYear() ? 'numeric' : undefined,
        }).format(d);
      return {
        rangeStart: orderedStart,
        rangeEnd: orderedEnd,
        rangeLabel: `${fmt(orderedStart)} – ${fmt(orderedEnd)}`,
        activeMonthLabel: monthName,
      };
    }

    return {
      rangeStart: null,
      rangeEnd: null,
      rangeLabel: 'All Schedules',
      activeMonthLabel: monthName,
    };
  }, [rangePreset, monthOffset, customStart, customEnd, defaultCustomStart, defaultCustomEnd]);

  const expenseItems = useMemo(
    () => recurringItems.filter((i) => i.kind === 'expense'),
    [recurringItems]
  );
  const incomeItems = useMemo(
    () => recurringItems.filter((i) => i.kind === 'income'),
    [recurringItems]
  );

  const projectedExpenses = useMemo(() => {
    if (!rangeStart || !rangeEnd) return [];
    return getOccurrencesInDateRange(expenseItems, rangeStart, rangeEnd, today);
  }, [expenseItems, rangeStart, rangeEnd, today]);

  const projectedIncomes = useMemo(() => {
    if (!rangeStart || !rangeEnd) return [];
    return getOccurrencesInDateRange(incomeItems, rangeStart, rangeEnd, today);
  }, [incomeItems, rangeStart, rangeEnd, today]);

  const activeProjectedList =
    activeTab === 'expense' ? projectedExpenses : projectedIncomes;
  const allTemplatesList = activeTab === 'expense' ? expenseItems : incomeItems;

  const getEstimatedAmount = (item: RecurringItem) =>
    item.amountMax && item.amountMax > item.amount
      ? (item.amount + item.amountMax) / 2
      : item.amount;

  const summaryMetrics = useMemo(() => {
    if (rangePreset !== 'all' && rangeStart && rangeEnd) {
      const totalBills = projectedExpenses
        .filter((o) => o.state !== 'skipped')
        .reduce((sum, o) => sum + getEstimatedAmount(o.item), 0);
      const paidBills = projectedExpenses.filter((o) => o.state === 'paid');
      const unpaidBillsTotal = projectedExpenses
        .filter((o) => o.state !== 'paid' && o.state !== 'skipped')
        .reduce((sum, o) => sum + getEstimatedAmount(o.item), 0);
      const totalSalary = projectedIncomes
        .filter((o) => o.state !== 'skipped')
        .reduce((sum, o) => sum + getEstimatedAmount(o.item), 0);

      return {
        billsTotal: totalBills,
        billsPaidCount: paidBills.length,
        billsTotalCount: projectedExpenses.length,
        unpaidBillsTotal,
        salaryTotal: totalSalary,
        salaryCount: projectedIncomes.length,
      };
    }

    const calcMonthlyWeight = (item: RecurringItem) => {
      const base = getEstimatedAmount(item);
      if (item.recurrence === 'semi_monthly') return base * 2;
      if (item.recurrence === 'weekly') return base * 4;
      if (item.recurrence === 'quarterly') return base / 3;
      if (item.recurrence === 'yearly') return base / 12;
      return base;
    };

    const activeExp = expenseItems.filter(
      (i) => getCycleDisplayStatus(i, today).state !== 'completed'
    );
    const activeInc = incomeItems.filter(
      (i) => getCycleDisplayStatus(i, today).state !== 'completed'
    );
    const paidCount = expenseItems.filter(
      (i) => getCycleDisplayStatus(i, today).state === 'paid'
    ).length;
    const totalBills = activeExp.reduce((s, i) => s + calcMonthlyWeight(i), 0);
    const totalSalary = activeInc.reduce((s, i) => s + calcMonthlyWeight(i), 0);

    return {
      billsTotal: totalBills,
      billsPaidCount: paidCount,
      billsTotalCount: expenseItems.length,
      unpaidBillsTotal: null as number | null,
      salaryTotal: totalSalary,
      salaryCount: incomeItems.length,
    };
  }, [
    rangePreset,
    rangeStart,
    rangeEnd,
    projectedExpenses,
    projectedIncomes,
    expenseItems,
    incomeItems,
    today,
  ]);

  const findAccountBankId = (accName: string) =>
    accounts.find((a) => a.name === accName)?.bankId;

  const formatShortDate = (d: Date) =>
    new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined,
    }).format(d);

  const renderStatusPill = (
    state: 'completed' | 'paid' | 'overdue' | 'due_today' | 'upcoming' | 'skipped',
    label: string
  ) => {
    switch (state) {
      case 'paid':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
            {label}
          </span>
        );
      case 'overdue':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
            {label}
          </span>
        );
      case 'due_today':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30">
            {label}
          </span>
        );
      case 'completed':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10">
            {label}
          </span>
        );
      case 'skipped':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-white/10">
            {label}
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-sky-100 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/20">
            {label}
          </span>
        );
    }
  };

  const handleOccurrenceCheckbox = (occ: ProjectedOccurrence) => {
    if (occ.state === 'paid') {
      onUndoPaidCycle(occ.item, occ.cycleKey);
    } else {
      onQuickConfirmOccurrence({
        item: occ.item,
        cycleKey: occ.cycleKey,
        dueDate: occ.dueDate,
        daysPastDue: occ.daysPastDue,
      });
    }
  };

  const netProjected = summaryMetrics.salaryTotal - summaryMetrics.billsTotal;

  return (
    <section className="p-4 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-sm dark:shadow-2xl space-y-5">
      {/* Header Row — clean typography, no decorative icon boxes */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Bills &amp; Salary Schedule
            </h2>
            {pendingOccurrences.length > 0 && (
              <button
                type="button"
                onClick={onOpenDueReview}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 transition cursor-pointer"
              >
                {pendingOccurrences.length} due
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Recurring and one-time schedules for{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {rangeLabel}
            </span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenSalaryCalculator}
            className="min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 transition cursor-pointer truncate"
          >
            <span className="sm:hidden">Payroll Calc</span>
            <span className="hidden sm:inline">Salary Calculator</span>
          </button>

          <button
            type="button"
            onClick={onLogSalaryNow}
            className="min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 transition cursor-pointer truncate"
          >
            Log Salary
          </button>

          <ActionButton
            size="sm"
            icon={activeTab === 'income' ? 'salary' : 'add'}
            label={activeTab === 'income' ? 'Add Salary' : 'Add Bill'}
            onClick={() => onAddNew(activeTab)}
            className="col-span-2 sm:col-span-1 w-full sm:w-auto"
          />
        </div>
      </div>

      {/* Date Range & Month Selector Bar */}
      <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 flex flex-col gap-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-0.5 shadow-sm">
              <button
                type="button"
                title="Previous month"
                onClick={() => {
                  setRangePreset('month');
                  setMonthOffset((m) => m - 1);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRangePreset('month')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer min-w-[132px] text-center ${
                  rangePreset === 'month'
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {activeMonthLabel}
              </button>
              <button
                type="button"
                title="Next month"
                onClick={() => {
                  setRangePreset('month');
                  setMonthOffset((m) => m + 1);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {rangePreset === 'month' && monthOffset !== 0 && (
              <button
                type="button"
                onClick={() => setMonthOffset(0)}
                className="text-[11px] font-bold text-accent hover:underline cursor-pointer"
              >
                Back to Today
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => {
                setRangePreset('month');
                setMonthOffset(0);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                rangePreset === 'month' && monthOffset === 0
                  ? 'bg-accent text-accent-fg shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => {
                setRangePreset('month');
                setMonthOffset(1);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                rangePreset === 'month' && monthOffset === 1
                  ? 'bg-accent text-accent-fg shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Next Month
            </button>
            <button
              type="button"
              onClick={() => setRangePreset('next_14')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                rangePreset === 'next_14'
                  ? 'bg-accent text-accent-fg shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Next 14 Days
            </button>
            <button
              type="button"
              onClick={() => setRangePreset('custom')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                rangePreset === 'custom'
                  ? 'bg-accent text-accent-fg shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Custom Range
            </button>
            <button
              type="button"
              onClick={() => setRangePreset('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                rangePreset === 'all'
                  ? 'bg-accent text-accent-fg shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Schedules
            </button>
          </div>
        </div>

        {rangePreset === 'custom' && (
          <div className="pt-2 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-500 dark:text-slate-400">From</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-accent"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-500 dark:text-slate-400">To</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-accent"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 ml-auto">
              {[
                { label: '1st–15th', s: 1, e: 15 },
                {
                  label: '16th–End',
                  s: 16,
                  e: new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate(),
                },
              ].map((cut) => (
                <button
                  key={cut.label}
                  type="button"
                  onClick={() => {
                    setCustomStart(
                      toCycleKey(new Date(today.getFullYear(), today.getMonth(), cut.s))
                    );
                    setCustomEnd(
                      toCycleKey(new Date(today.getFullYear(), today.getMonth(), cut.e))
                    );
                  }}
                  className="px-2 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-accent cursor-pointer"
                >
                  {cut.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Dynamic Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
              {rangePreset === 'all' ? 'Est. Monthly Bills' : `Bills (${rangeLabel})`}
            </div>
            <div className="text-lg font-extrabold font-mono text-rose-600 dark:text-rose-300 mt-0.5">
              {formatCurrency(summaryMetrics.billsTotal)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {summaryMetrics.billsPaidCount}/{summaryMetrics.billsTotalCount} paid
            </div>
            {summaryMetrics.unpaidBillsTotal !== null && summaryMetrics.unpaidBillsTotal > 0 && (
              <div className="text-[10px] font-mono text-amber-600 dark:text-amber-300 mt-0.5">
                {formatCurrency(summaryMetrics.unpaidBillsTotal)} left
              </div>
            )}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
              {rangePreset === 'all' ? 'Monthly Salary' : `Salary (${rangeLabel})`}
            </div>
            <div className="text-lg font-extrabold font-mono text-emerald-600 dark:text-emerald-300 mt-0.5">
              {formatCurrency(summaryMetrics.salaryTotal)}
            </div>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {summaryMetrics.salaryCount}{' '}
            {summaryMetrics.salaryCount === 1 ? 'deposit' : 'deposits'}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/5 flex items-center justify-between gap-2">
          {summaryMetrics.salaryTotal > 0 && rangePreset !== 'all' ? (
            <>
              <div>
                <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                  Projected Net
                </div>
                <div
                  className={`text-lg font-extrabold font-mono mt-0.5 ${
                    netProjected >= 0
                      ? 'text-emerald-600 dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-300'
                  }`}
                >
                  {netProjected >= 0 ? '+' : ''}
                  {formatCurrency(netProjected)}
                </div>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Salary − Bills
              </span>
            </>
          ) : (
            <>
              <div>
                <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                  Pending Check-ins
                </div>
                <div
                  className={`text-lg font-extrabold font-mono mt-0.5 ${
                    pendingOccurrences.length > 0
                      ? 'text-amber-600 dark:text-amber-300'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {pendingOccurrences.length}
                </div>
              </div>
              {pendingOccurrences.length > 0 ? (
                <button
                  type="button"
                  onClick={onOpenDueReview}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 transition cursor-pointer"
                >
                  Review
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  All caught up
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Sub-Tabs (clean text, no redundant icons) */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('expense')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'expense'
              ? 'bg-accent/15 text-accent border border-accent/30'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
          }`}
        >
          Bills ({rangePreset === 'all' ? expenseItems.length : projectedExpenses.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('income')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'income'
              ? 'bg-accent/15 text-accent border border-accent/30'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
          }`}
        >
          Salary ({rangePreset === 'all' ? incomeItems.length : projectedIncomes.length})
        </button>
      </div>

      {/* Table */}
      {rangePreset !== 'all' ? (
        activeProjectedList.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No {activeTab === 'income' ? 'scheduled salaries' : 'bills'} due during{' '}
                {rangeLabel}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Switch months, pick a custom date range, or add a new schedule.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onAddNew(activeTab)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white/10 hover:bg-slate-800 dark:hover:bg-white/15 text-white transition cursor-pointer"
              >
                {activeTab === 'income' ? 'Add Salary Schedule' : 'Add Bill'}
              </button>
              {allTemplatesList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRangePreset('all')}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  All Schedules ({allTemplatesList.length})
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards — zero horizontal scrolling */}
            <div className="md:hidden space-y-2.5">
              {activeProjectedList.map((occ) => {
                const { item } = occ;
                const isPaid = occ.state === 'paid';
                const isAttention = occ.state === 'overdue' || occ.state === 'due_today';

                return (
                  <div
                    key={`${item.id}::${occ.cycleKey}`}
                    className={`p-3.5 rounded-2xl border transition space-y-2.5 ${
                      isAttention
                        ? 'bg-amber-50/75 dark:bg-amber-500/[0.06] border-amber-300/80 dark:border-amber-500/30'
                        : 'bg-slate-50/75 dark:bg-slate-950/50 border-slate-200/80 dark:border-white/10'
                    }`}
                  >
                    {/* Top row: Paid Checkbox + Bill Name + Amount */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleOccurrenceCheckbox(occ)}
                          title={
                            isPaid
                              ? `Marked paid for ${occ.cycleKey} (click to undo)`
                              : `Confirm payment for ${formatShortDate(occ.dueDate)}`
                          }
                          className={`mt-0.5 w-7 h-7 rounded-lg border shrink-0 flex items-center justify-center transition cursor-pointer ${
                            isPaid
                              ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
                              : isAttention
                              ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-400 hover:bg-amber-200 dark:hover:bg-amber-500/30 text-transparent'
                              : 'bg-white dark:bg-slate-800/80 border-slate-300 dark:border-slate-600 hover:border-accent text-transparent'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </button>

                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                            <span className="truncate">{item.name}</span>
                            {item.recurrence === 'one_time' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                                One-time
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1 mt-0.5">
                            <span>{item.category}</span>
                            {item.notes && (
                              <>
                                <span>·</span>
                                <span className="truncate max-w-[160px]">{item.notes}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono font-extrabold text-sm text-slate-900 dark:text-white whitespace-nowrap">
                          {formatRecurringAmount(item)}
                        </div>
                        <div className="mt-1 flex items-center justify-end gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatShortDate(occ.dueDate)}
                          </span>
                          {renderStatusPill(occ.state, occ.statusLabel)}
                        </div>
                      </div>
                    </div>

                    {/* Footer row: Account Card + Duration + Actions */}
                    <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-white/10">
                          <BankLogo
                            bankIdOrName={findAccountBankId(item.accountName)}
                            accountName={item.accountName}
                            size="xs"
                          />
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {item.accountName}
                          </span>
                        </div>

                        <span className="inline-flex items-center px-2 py-1 rounded-full text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 whitespace-nowrap">
                          {item.durationType === 'fixed_count' && item.totalOccurrences
                            ? `Payment ${occ.occurrenceNumber} of ${item.totalOccurrences}`
                            : describeDuration(item)}
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          title="Edit schedule"
                          className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item)}
                          title="Delete schedule"
                          className="p-2 rounded-xl text-slate-500 hover:text-rose-500 bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Full Table */}
            <div className="hidden md:block overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse min-w-[740px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
                    <th className="py-3 px-3">{activeTab === 'income' ? 'Source' : 'Bill'}</th>
                    <th className="py-3 px-3">Amount</th>
                    <th className="py-3 px-3">
                      {activeTab === 'income' ? 'Deposit Card' : 'Charged Card'}
                    </th>
                    <th className="py-3 px-3 text-center">Paid</th>
                    <th className="py-3 px-3">Due Date</th>
                    <th className="py-3 px-3">Duration</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-sm">
                  {activeProjectedList.map((occ) => {
                    const { item } = occ;
                    const isPaid = occ.state === 'paid';
                    const isAttention = occ.state === 'overdue' || occ.state === 'due_today';

                    return (
                      <tr
                        key={`${item.id}::${occ.cycleKey}`}
                        className={`group hover:bg-slate-50 dark:hover:bg-white/[0.03] transition ${
                          isAttention ? 'bg-amber-50/70 dark:bg-amber-500/[0.04]' : ''
                        }`}
                      >
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span>{item.name}</span>
                            {item.recurrence === 'one_time' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300">
                                One-time
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <span>{item.category}</span>
                            {item.notes && (
                              <>
                                <span>·</span>
                                <span className="truncate max-w-[160px]">{item.notes}</span>
                              </>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          {formatRecurringAmount(item)}
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10">
                            <BankLogo
                              bankIdOrName={findAccountBankId(item.accountName)}
                              accountName={item.accountName}
                              size="xs"
                            />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              {item.accountName}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleOccurrenceCheckbox(occ)}
                            title={
                              isPaid
                                ? `Marked paid for ${occ.cycleKey} (click to undo)`
                                : `Confirm payment for ${formatShortDate(occ.dueDate)}`
                            }
                            className={`w-6 h-6 rounded-lg border mx-auto flex items-center justify-center transition cursor-pointer ${
                              isPaid
                                ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
                                : isAttention
                                ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-400 hover:bg-amber-200 dark:hover:bg-amber-500/30 text-transparent'
                                : 'bg-white dark:bg-slate-800/80 border-slate-300 dark:border-slate-600 hover:border-accent text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                          </button>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {formatShortDate(occ.dueDate)}
                          </div>
                          <div className="mt-1">
                            {renderStatusPill(occ.state, occ.statusLabel)}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 whitespace-nowrap">
                            {item.durationType === 'fixed_count' && item.totalOccurrences
                              ? `Payment ${occ.occurrenceNumber} of ${item.totalOccurrences}`
                              : describeDuration(item)}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditItem(item)}
                              title="Edit schedule"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item)}
                              title="Delete schedule"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )
      ) : allTemplatesList.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {activeTab === 'income' ? 'No salary schedule yet' : 'No recurring bills yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Add bills or paydays with their amount, account card, due day, and duration.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onAddNew(activeTab)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white/10 hover:bg-slate-800 dark:hover:bg-white/15 text-white transition cursor-pointer"
          >
            {activeTab === 'income' ? 'Add Salary Schedule' : 'Add First Bill'}
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Stacked Cards (All Schedules view) — zero horizontal scrolling */}
          <div className="md:hidden space-y-2.5">
            {allTemplatesList.map((item) => {
              const status = getCycleDisplayStatus(item, today);
              const isPaid = status.state === 'paid' || status.state === 'completed';
              const hasDuePending = getDueOccurrencesForItem(item, today).length > 0;

              return (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-2xl border transition space-y-2.5 ${
                    hasDuePending
                      ? 'bg-amber-50/75 dark:bg-amber-500/[0.06] border-amber-300/80 dark:border-amber-500/30'
                      : 'bg-slate-50/75 dark:bg-slate-950/50 border-slate-200/80 dark:border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (status.state === 'paid') {
                            onUndoPaidCycle(item, status.activeCycleKey);
                          } else if (status.state !== 'completed') {
                            onQuickConfirmItem(item);
                          }
                        }}
                        className={`mt-0.5 w-7 h-7 rounded-lg border shrink-0 flex items-center justify-center transition cursor-pointer ${
                          isPaid
                            ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
                            : hasDuePending
                            ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-400 hover:bg-amber-200 dark:hover:bg-amber-500/30 text-transparent'
                            : 'bg-white dark:bg-slate-800/80 border-slate-300 dark:border-slate-600 hover:border-accent text-transparent'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </button>

                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1 mt-0.5">
                          <span>{item.category}</span>
                          {item.notes && (
                            <>
                              <span>·</span>
                              <span className="truncate max-w-[160px]">{item.notes}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono font-extrabold text-sm text-slate-900 dark:text-white whitespace-nowrap">
                        {formatRecurringAmount(item)}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center justify-end gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {describeDueSchedule(item)}
                        </span>
                        {renderStatusPill(status.state, status.label)}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-white/10">
                        <BankLogo
                          bankIdOrName={findAccountBankId(item.accountName)}
                          accountName={item.accountName}
                          size="xs"
                        />
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {item.accountName}
                        </span>
                      </div>

                      <span className="inline-flex items-center px-2 py-1 rounded-full text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 whitespace-nowrap">
                        {describeDuration(item)}
                      </span>
                    </div>

                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditItem(item)}
                        title="Edit"
                        className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item)}
                        title="Delete"
                        className="p-2 rounded-xl text-slate-500 hover:text-rose-500 bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Full Table (All Schedules view) */}
          <div className="hidden md:block overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left border-collapse min-w-[740px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
                  <th className="py-3 px-3">{activeTab === 'income' ? 'Source' : 'Bill'}</th>
                  <th className="py-3 px-3">Amount</th>
                  <th className="py-3 px-3">
                    {activeTab === 'income' ? 'Deposit Card' : 'Charged Card'}
                  </th>
                  <th className="py-3 px-3 text-center">Paid</th>
                  <th className="py-3 px-3">Schedule</th>
                  <th className="py-3 px-3">Duration</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-sm">
                {allTemplatesList.map((item) => {
                  const status = getCycleDisplayStatus(item, today);
                  const isPaid = status.state === 'paid' || status.state === 'completed';
                  const hasDuePending = getDueOccurrencesForItem(item, today).length > 0;

                  return (
                    <tr
                      key={item.id}
                      className={`group hover:bg-slate-50 dark:hover:bg-white/[0.03] transition ${
                        hasDuePending ? 'bg-amber-50/70 dark:bg-amber-500/[0.04]' : ''
                      }`}
                    >
                      <td className="py-3.5 px-3">
                        <div className="font-bold text-slate-900 dark:text-white">{item.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span>{item.category}</span>
                          {item.notes && (
                            <>
                              <span>·</span>
                              <span className="truncate max-w-[160px]">{item.notes}</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {formatRecurringAmount(item)}
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10">
                          <BankLogo
                            bankIdOrName={findAccountBankId(item.accountName)}
                            accountName={item.accountName}
                            size="xs"
                          />
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {item.accountName}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (status.state === 'paid') {
                              onUndoPaidCycle(item, status.activeCycleKey);
                            } else if (status.state !== 'completed') {
                              onQuickConfirmItem(item);
                            }
                          }}
                          className={`w-6 h-6 rounded-lg border mx-auto flex items-center justify-center transition cursor-pointer ${
                            isPaid
                              ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
                              : hasDuePending
                              ? 'bg-amber-100 dark:bg-amber-500/15 border-amber-400 hover:bg-amber-200 dark:hover:bg-amber-500/30 text-transparent'
                              : 'bg-white dark:bg-slate-800/80 border-slate-300 dark:border-slate-600 hover:border-accent text-transparent'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </button>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {describeDueSchedule(item)}
                        </div>
                        <div className="mt-1">{renderStatusPill(status.state, status.label)}</div>
                      </td>

                      <td className="py-3.5 px-3">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 whitespace-nowrap">
                          {describeDuration(item)}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            title="Edit"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item)}
                            title="Delete"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
