import React, { useState, useMemo } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Plus,
  Calendar,
  TrendingUp,
  TrendingDown,
  Tag,
  Clock,
  Calculator,
  ChevronDown,
  Trash2,
} from 'lucide-react';
import { Account, RecurringItem, Transaction } from '@/types';
import { formatCurrency } from '@/lib/formatters';
import {
  getCycleDisplayStatus,
  startOfLocalDay,
  toCycleKey,
  diffCalendarDays,
} from '@/lib/recurringEngine';
import { BankLogo } from './BankLogo';

type SummaryPeriod = 'today' | 'week' | 'month' | 'last30' | 'year' | 'all' | 'custom';

interface TotalNetWorthProps {
  totalBalance: number;
  accounts: Account[];
  transactions: Transaction[];
  recurringItems: RecurringItem[];
  onOpenSalaryModal: () => void;
  onOpenSalaryCalculator: () => void;
  onOpenAddModal: () => void;
  onCreditUpcomingSalary: (item: RecurringItem) => void;
  onDeleteUpcomingSalary: (item: RecurringItem) => void;
}

const PERIOD_OPTIONS: { id: SummaryPeriod; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'last30', label: '30 Days' },
  { id: 'year', label: 'This Year' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom' },
];

export const TotalNetWorth: React.FC<TotalNetWorthProps> = ({
  totalBalance,
  accounts,
  transactions,
  recurringItems,
  onOpenSalaryModal,
  onOpenSalaryCalculator,
  onOpenAddModal,
  onCreditUpcomingSalary,
  onDeleteUpcomingSalary,
}) => {
  const today = startOfLocalDay();
  const todayStr = toCycleKey(today);
  const firstOfMonthStr = toCycleKey(new Date(today.getFullYear(), today.getMonth(), 1));

  const [period, setPeriod] = useState<SummaryPeriod>('month');
  const [customStart, setCustomStart] = useState<string>(firstOfMonthStr);
  const [customEnd, setCustomEnd] = useState<string>(todayStr);
  const [showAllUpcoming, setShowAllUpcoming] = useState<boolean>(false);

  // Filter transactions by selected period
  const { periodTransactions, periodLabel, periodDays } = useMemo(() => {
    const now = startOfLocalDay();
    let start: Date | null = null;
    let end: Date | null = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    let label = 'This Month';
    let days = Math.max(1, now.getDate());

    if (period === 'today') {
      start = now;
      label = 'Today';
      days = 1;
    } else if (period === 'week') {
      // Monday-start week
      const dow = (now.getDay() + 6) % 7;
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow);
      label = 'This Week';
      days = dow + 1;
    } else if (period === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      label = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(now);
      days = Math.max(1, now.getDate());
    } else if (period === 'last30') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      label = 'Last 30 Days';
      days = 30;
    } else if (period === 'year') {
      start = new Date(now.getFullYear(), 0, 1);
      label = `${now.getFullYear()}`;
      days = Math.max(1, diffCalendarDays(now, start) + 1);
    } else if (period === 'custom') {
      const [sy, sm, sd] = customStart.split('-').map(Number);
      const [ey, em, ed] = customEnd.split('-').map(Number);
      start = sy && sm && sd ? new Date(sy, sm - 1, sd) : null;
      end = ey && em && ed ? new Date(ey, em - 1, ed, 23, 59, 59, 999) : null;
      const fmt = (d: Date) =>
        new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(d);
      label = start && end ? `${fmt(start)} – ${fmt(end)}` : 'Custom Range';
      days = start && end ? Math.max(1, diffCalendarDays(end, start) + 1) : 1;
    } else {
      start = null;
      end = null;
      label = 'All Time';
      days = 0;
    }

    const filtered = transactions.filter((t) => {
      const txDate = new Date(t.createdAt);
      if (isNaN(txDate.getTime())) return false;
      if (start && txDate < start) return false;
      if (end && txDate > end) return false;
      return true;
    });

    return { periodTransactions: filtered, periodLabel: label, periodDays: days };
  }, [transactions, period, customStart, customEnd]);

  const periodIncomeTx = periodTransactions.filter((t) => t.intent === 'income');
  const periodExpenseTx = periodTransactions.filter((t) => t.intent === 'expense');

  const periodIncome = periodIncomeTx.reduce((sum, t) => sum + t.amount, 0);
  const periodExpense = periodExpenseTx.reduce((sum, t) => sum + t.amount, 0);
  const netCashFlow = periodIncome - periodExpense;
  const avgDailyExpense = periodDays > 0 ? periodExpense / periodDays : 0;

  // Top spending category for the selected period
  const topCategory = useMemo(() => {
    const totals: Record<string, number> = {};
    periodExpenseTx.forEach((t) => {
      const cat = t.category || 'Other';
      totals[cat] = (totals[cat] || 0) + t.amount;
    });
    const sorted = Object.entries(totals).sort(([, a], [, b]) => b - a);
    return sorted[0] ? { name: sorted[0][0], amount: sorted[0][1] } : null;
  }, [periodExpenseTx]);

  // Upcoming scheduled salary deposits (within next 14 days)
  const upcomingSalaries = useMemo(() => {
    const now = startOfLocalDay();
    return recurringItems
      .filter((item) => item.kind === 'income' && item.isActive)
      .map((item) => {
        const status = getCycleDisplayStatus(item, now);
        if (status.state !== 'upcoming' || !status.activeDueDate) return null;
        const daysUntil = diffCalendarDays(status.activeDueDate, now);
        if (daysUntil < 1 || daysUntil > 31) return null;
        return { item, dueDate: status.activeDueDate, daysUntil };
      })
      .filter((x): x is { item: RecurringItem; dueDate: Date; daysUntil: number } => Boolean(x))
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [recurringItems]);

  const accountSummary =
    accounts.length > 0
      ? accounts
          .slice(0, 4)
          .map((a) => a.name)
          .join(', ') + (accounts.length > 4 ? ` +${accounts.length - 4} more` : '')
      : 'No accounts yet';

  return (
    <section className="space-y-4">
      {/* Hero Balance + Prominent Primary Action Buttons */}
      <div className="p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900/95 dark:to-slate-950 shadow-sm dark:shadow-2xl relative overflow-hidden space-y-6">
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-accent/10 rounded-full blur-3xl pointer-events-none" />

        {/* Top Row: Total Balance + Prominent Action Buttons */}
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                Total Balance ({accounts.length}{' '}
                {accounts.length === 1 ? 'Account' : 'Accounts'})
              </span>
              <span className="w-2 h-2 rounded-full bg-accent" />
            </div>
            <div className="text-4xl sm:text-5xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
              {formatCurrency(totalBalance)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-0.5">
              {accountSummary}
            </p>
          </div>

          {/* Relocated, High-Visibility Primary Actions */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenSalaryCalculator}
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl text-sm font-bold bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white border border-slate-200 dark:border-white/15 active:scale-[0.98] transition cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-accent shrink-0" />
              <div className="text-left">
                <div className="leading-none">Payroll Calc</div>
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 hidden sm:block">
                  Net pay &amp; late rate
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenSalaryModal}
              className="flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 active:scale-[0.98] transition cursor-pointer"
            >
              <Banknote className="w-5 h-5 shrink-0" />
              <div className="text-left">
                <div className="leading-none">Log Salary</div>
                <div className="text-[10px] font-semibold opacity-75 mt-0.5 hidden sm:block">
                  Now or scheduled date
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenAddModal}
              className="flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl text-sm font-bold bg-accent hover:bg-accent-hover text-accent-fg shadow-lg active:scale-[0.98] transition cursor-pointer"
            >
              <Plus className="w-5 h-5 stroke-[2.75] shrink-0" />
              <div className="text-left">
                <div className="leading-none">Add Entry</div>
                <div className="text-[10px] font-semibold opacity-75 mt-0.5 hidden sm:block">
                  Expense or balance
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Upcoming Scheduled Salary Banner (expandable to view all scheduled deposits!) */}
        {upcomingSalaries.length > 0 && (
          <div className="relative rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 overflow-hidden">
            <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center gap-1.5">
                    <span>Upcoming Deposit:</span>
                    <span className="font-mono">
                      {formatCurrency(upcomingSalaries[0].item.amount)}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900/70 text-[11px] text-slate-700 dark:text-slate-200 border border-emerald-200/70 dark:border-white/10">
                      <BankLogo
                        bankIdOrName={
                          accounts.find((a) => a.name === upcomingSalaries[0].item.accountName)
                            ?.bankId
                        }
                        accountName={upcomingSalaries[0].item.accountName}
                        size="xs"
                      />
                      {upcomingSalaries[0].item.accountName}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300/85 mt-0.5">
                    {upcomingSalaries[0].item.name} • Deposits{' '}
                    {new Intl.DateTimeFormat('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    }).format(upcomingSalaries[0].dueDate)}{' '}
                    (
                    {upcomingSalaries[0].daysUntil === 1
                      ? 'tomorrow'
                      : `in ${upcomingSalaries[0].daysUntil} days`}
                    )
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {upcomingSalaries.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowAllUpcoming((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-white/80 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-900 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-500/30 transition cursor-pointer"
                  >
                    <span>
                      {showAllUpcoming
                        ? 'Hide'
                        : `View all (${upcomingSalaries.length})`}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        showAllUpcoming ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onCreditUpcomingSalary(upcomingSalaries[0].item)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
                >
                  Credit Early
                </button>
              </div>
            </div>

            {showAllUpcoming && upcomingSalaries.length > 1 && (
              <div className="border-t border-emerald-200/80 dark:border-emerald-500/20 divide-y divide-emerald-200/60 dark:divide-emerald-500/15 bg-white/55 dark:bg-slate-950/35">
                {upcomingSalaries.slice(1).map((entry) => (
                  <div
                    key={entry.item.id}
                    className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BankLogo
                        bankIdOrName={
                          accounts.find((a) => a.name === entry.item.accountName)?.bankId
                        }
                        accountName={entry.item.accountName}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                          <span className="truncate">{entry.item.name}</span>
                          <span className="font-mono text-emerald-700 dark:text-emerald-300">
                            +{formatCurrency(entry.item.amount)}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            → {entry.item.accountName}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Deposits{' '}
                          {new Intl.DateTimeFormat('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          }).format(entry.dueDate)}{' '}
                          ({entry.daysUntil === 1 ? 'tomorrow' : `in ${entry.daysUntil} days`})
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onCreditUpcomingSalary(entry.item)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-100 dark:bg-emerald-500/20 hover:bg-emerald-200 dark:hover:bg-emerald-500/30 text-emerald-800 dark:text-emerald-200 transition cursor-pointer"
                      >
                        Credit Early
                      </button>
                      <button
                        type="button"
                        title="Delete scheduled deposit"
                        onClick={() => onDeleteUpcomingSalary(entry.item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Period Filter Controls + Summary Cards */}
        <div className="relative pt-5 border-t border-slate-200/80 dark:border-white/10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <Calendar className="w-4 h-4 text-accent" />
              <span>Summary for {periodLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    period === opt.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-500 dark:text-slate-400">From</span>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-500 dark:text-slate-400">To</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-xs"
                />
              </div>
            </div>
          )}

          {/* 4-Card Period Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Period Expenses */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Expenses
                </div>
                <div className="text-lg font-extrabold text-slate-900 dark:text-white font-mono truncate">
                  -{formatCurrency(periodExpense)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {periodExpenseTx.length}{' '}
                  {periodExpenseTx.length === 1 ? 'entry' : 'entries'}
                  {periodDays > 1 && periodExpense > 0
                    ? ` • ${formatCurrency(avgDailyExpense)}/day`
                    : ''}
                </div>
              </div>
            </div>

            {/* Period Income */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ArrowDownRight className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Income
                </div>
                <div className="text-lg font-extrabold text-slate-900 dark:text-white font-mono truncate">
                  +{formatCurrency(periodIncome)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {periodIncomeTx.length}{' '}
                  {periodIncomeTx.length === 1 ? 'deposit' : 'deposits'}
                </div>
              </div>
            </div>

            {/* Net Cash Flow */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 flex items-start gap-3.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  netCashFlow >= 0
                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                    : 'bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400'
                }`}
              >
                {netCashFlow >= 0 ? (
                  <TrendingUp className="w-5 h-5" />
                ) : (
                  <TrendingDown className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Net Cash Flow
                </div>
                <div
                  className={`text-lg font-extrabold font-mono truncate ${
                    netCashFlow >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {netCashFlow >= 0 ? '+' : ''}
                  {formatCurrency(netCashFlow)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {periodIncome > 0
                    ? `${Math.round((netCashFlow / periodIncome) * 100)}% saved`
                    : 'Income minus expenses'}
                </div>
              </div>
            </div>

            {/* Top Expense Category */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
                <Tag className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Top Category
                </div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                  {topCategory ? topCategory.name : '—'}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  {topCategory ? formatCurrency(topCategory.amount) : 'No expenses in period'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
