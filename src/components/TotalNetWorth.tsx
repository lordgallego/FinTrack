import React, { useState, useMemo, useRef } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Layers,
  Trash2,
} from 'lucide-react';
import { Account, RecurringItem, TOTAL_BALANCE_CARD_ID, Transaction } from '@/types';
import { formatCurrency } from '@/lib/formatters';
import { resolveBankOption } from '@/lib/phBanks';
import {
  getCycleDisplayStatus,
  startOfLocalDay,
  toCycleKey,
  diffCalendarDays,
} from '@/lib/recurringEngine';
import { BankLogo } from './BankLogo';
import { ActionButton } from '@/components/ui/ActionButton';
import { RollingBalance } from '@/components/ui/RollingBalance';

type SummaryPeriod = 'today' | 'week' | 'month' | 'last30' | 'year' | 'all' | 'custom';

interface TotalNetWorthProps {
  totalBalance: number;
  featuredAccount: Account | null;
  featuredMonthlyExpense?: number;
  featuredUpcomingBillsCount?: number;
  accounts: Account[];
  transactions: Transaction[];
  recurringItems: RecurringItem[];
  onOpenSalaryModal: () => void;
  onOpenSalaryCalculator: () => void;
  onOpenAddModal: () => void;
  onOpenReceiptScanner?: () => void;
  onOpenTransferModal: () => void;
  onEditFeaturedAccount?: (account: Account) => void;
  onSwapHeroWith: (targetCardId: string) => void;
  isSwapMode?: boolean;
  isHeroSelectedForSwap?: boolean;
  onSelectHeroForSwap?: () => void;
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
  featuredAccount,
  featuredMonthlyExpense = 0,
  featuredUpcomingBillsCount = 0,
  accounts,
  transactions,
  recurringItems,
  onOpenSalaryModal,
  onOpenSalaryCalculator,
  onOpenAddModal,
  onOpenReceiptScanner,
  onOpenTransferModal,
  onEditFeaturedAccount,
  onSwapHeroWith,
  isSwapMode = false,
  isHeroSelectedForSwap = false,
  onSelectHeroForSwap,
  onCreditUpcomingSalary,
  onDeleteUpcomingSalary,
}) => {
  const today = startOfLocalDay();
  const todayStr = toCycleKey(today);
  const firstOfMonthStr = toCycleKey(new Date(today.getFullYear(), today.getMonth(), 1));

  // Slide 0 = Featured Card / Balance, Slide 1 = Cash Flow Summary
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isSwapPickerOpen, setIsSwapPickerOpen] = useState(false);
  const [isDragOverHero, setIsDragOverHero] = useState(false);

  const [period, setPeriod] = useState<SummaryPeriod>('month');
  const [customStart, setCustomStart] = useState<string>(firstOfMonthStr);
  const [customEnd, setCustomEnd] = useState<string>(todayStr);
  const [showAllUpcoming, setShowAllUpcoming] = useState<boolean>(false);

  const touchStartRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(
    null
  );

  const heroCardId = featuredAccount ? featuredAccount.id : TOTAL_BALANCE_CARD_ID;
  const featuredBank = featuredAccount
    ? resolveBankOption(featuredAccount.bankId, featuredAccount.name)
    : null;

  const { periodTransactions, periodLabel, periodDays } = useMemo(() => {
    const now = startOfLocalDay();
    let start: Date | null = null;
    let end: Date | null = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999
    );
    let label = 'This Month';
    let days = Math.max(1, now.getDate());

    if (period === 'today') {
      start = now;
      label = 'Today';
      days = 1;
    } else if (period === 'week') {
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

  const topCategory = useMemo(() => {
    const totals: Record<string, number> = {};
    periodExpenseTx.forEach((t) => {
      const cat = t.category || 'Other';
      totals[cat] = (totals[cat] || 0) + t.amount;
    });
    const sorted = Object.entries(totals).sort(([, a], [, b]) => b - a);
    return sorted[0] ? { name: sorted[0][0], amount: sorted[0][1] } : null;
  }, [periodExpenseTx]);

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
          .join(', ') + (accounts.length > 4 ? ` +${accounts.length - 4}` : '')
      : 'No accounts yet';

  // Touch swipe handlers (axis-locked so vertical scroll is never interrupted)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('select, input')) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY, locked: null };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;

    if (!touchStartRef.current.locked) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        touchStartRef.current.locked = 'x';
        setIsDragging(true);
      } else if (Math.abs(dy) > 8) {
        touchStartRef.current.locked = 'y';
        return;
      } else {
        return;
      }
    }

    if (touchStartRef.current.locked === 'x') {
      const atLeftEdge = activeSlide === 0 && dx > 0;
      const atRightEdge = activeSlide === 1 && dx < 0;
      const damped = atLeftEdge || atRightEdge ? dx * 0.22 : dx;
      setDragOffsetPx(damped);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartRef.current?.locked === 'x') {
      if (dragOffsetPx < -48 && activeSlide === 0) {
        setActiveSlide(1);
      } else if (dragOffsetPx > 48 && activeSlide === 1) {
        setActiveSlide(0);
      }
    }
    touchStartRef.current = null;
    setIsDragging(false);
    setDragOffsetPx(0);
  };

  const heroTabLabel = featuredAccount ? featuredAccount.name : 'Balance';
  const displayedBalance = featuredAccount ? featuredAccount.balance : totalBalance;

  return (
    <section className="space-y-3">
      {/* Integrated Swipeable Hero Card (Slide 0: Featured Card / Cash / Total Balance, Slide 1: Summary) */}
      <div
        draggable={!isSwapMode && activeSlide === 0}
        onDragStart={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('button, input, select')) {
            e.preventDefault();
            return;
          }
          e.dataTransfer.setData('text/plain', heroCardId);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOverHero(true);
        }}
        onDragLeave={() => setIsDragOverHero(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOverHero(false);
          const draggedId = e.dataTransfer.getData('text/plain');
          if (draggedId && draggedId !== heroCardId) {
            onSwapHeroWith(draggedId);
          }
        }}
        onClick={() => {
          if (isSwapMode) {
            onSelectHeroForSwap?.();
          }
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`rounded-3xl border bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900/95 dark:to-slate-950 shadow-sm dark:shadow-2xl relative overflow-hidden transition ${
          isSwapMode ? 'cursor-pointer' : ''
        } ${
          isHeroSelectedForSwap
            ? 'border-accent ring-2 ring-accent ring-offset-2 ring-offset-slate-50 dark:ring-offset-slate-950'
            : isDragOverHero
            ? 'border-accent ring-2 ring-accent/70'
            : isSwapMode
            ? 'border-accent/50 ring-1 ring-accent/35'
            : 'border-slate-200/90 dark:border-white/10'
        }`}
      >
        <div
          className="absolute top-0 right-1/4 w-56 sm:w-96 h-56 sm:h-96 rounded-full blur-3xl pointer-events-none opacity-15 dark:opacity-20"
          style={{
            backgroundColor: featuredBank ? featuredBank.color : 'rgb(var(--accent-rgb))',
          }}
        />

        {/* Clean Top Slide Header */}
        <div className="relative px-4 pt-4 sm:px-6 sm:pt-5 flex items-center justify-between gap-2">
          <div className="inline-flex items-center p-0.5 rounded-full bg-slate-100 dark:bg-slate-950/80 border border-slate-200/80 dark:border-white/10">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveSlide(0);
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer max-w-[120px] truncate ${
                activeSlide === 0
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {heroTabLabel}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveSlide(1);
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                activeSlide === 1
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Summary
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isSwapMode ? (
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  isHeroSelectedForSwap
                    ? 'bg-accent text-accent-fg'
                    : 'bg-accent/15 text-accent border border-accent/30'
                }`}
              >
                {isHeroSelectedForSwap ? 'Selected — tap card below' : 'Tap to swap top'}
              </span>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSlide(0);
                  setIsSwapPickerOpen((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                  isSwapPickerOpen
                    ? 'bg-accent text-accent-fg border-accent'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/10 hover:border-accent hover:text-accent'
                }`}
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Swap</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveSlide(activeSlide === 0 ? 1 : 0);
              }}
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-accent transition cursor-pointer"
            >
              {activeSlide === 0 ? (
                <>
                  <span>{periodLabel}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{heroTabLabel}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Inline Expandable Swap Strip (zero clipping on mobile or desktop) */}
        {isSwapPickerOpen && !isSwapMode && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative mx-4 sm:mx-6 mt-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200/80 dark:border-white/10 space-y-2 animate-in fade-in duration-150"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Swap top position with
              </span>
              <button
                type="button"
                onClick={() => setIsSwapPickerOpen(false)}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onSwapHeroWith(TOTAL_BALANCE_CARD_ID);
                  setIsSwapPickerOpen(false);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  heroCardId === TOTAL_BALANCE_CARD_ID
                    ? 'bg-accent/15 border-accent text-accent'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 hover:border-accent'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                <span>Total Balance</span>
                <span className="font-mono text-[11px] opacity-75">
                  {formatCurrency(totalBalance)}
                </span>
              </button>

              {accounts.map((acc) => {
                const isCurrent = heroCardId === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      onSwapHeroWith(acc.id);
                      setIsSwapPickerOpen(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      isCurrent
                        ? 'bg-accent/15 border-accent text-accent'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 hover:border-accent'
                    }`}
                  >
                    <BankLogo bankIdOrName={acc.bankId} accountName={acc.name} size="xs" />
                    <span>{acc.name}</span>
                    <span className="font-mono text-[11px] opacity-75">
                      {formatCurrency(acc.balance)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Horizontal Slide Track */}
        <div className="relative overflow-hidden">
          <div
            className="flex"
            style={{
              transform: `translate3d(calc(-${activeSlide * 100}% + ${dragOffsetPx}px), 0, 0)`,
              transition: isDragging
                ? 'none'
                : 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* SLIDE 0: Featured Balance (Cash / Any Account / Total Balance) + Large Mobile-Friendly Action Bar */}
            <div className="w-full shrink-0 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5">
                <div className="min-w-0 space-y-1.5">
                  {featuredAccount ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <BankLogo
                          bankIdOrName={featuredAccount.bankId}
                          accountName={featuredAccount.name}
                          size="sm"
                        />
                        <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                          {featuredAccount.name}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{
                              backgroundColor:
                                featuredBank?.id !== 'custom'
                                  ? featuredBank?.color
                                  : featuredAccount.color,
                            }}
                          />
                          {featuredAccount.accountType || featuredBank?.category}
                          {featuredAccount.last4 ? ` • •••• ${featuredAccount.last4}` : ''}
                        </span>
                        {onEditFeaturedAccount && !isSwapMode && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditFeaturedAccount(featuredAccount);
                            }}
                            title={`Adjust ${featuredAccount.name} balance`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-accent hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Adjust</span>
                          </button>
                        )}
                      </div>

                      <div className="text-[clamp(1.65rem,7.2vw,2.25rem)] sm:text-5xl font-black text-slate-900 dark:text-white font-mono tracking-tight max-w-full overflow-hidden">
                        <RollingBalance value={displayedBalance} />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          {featuredMonthlyExpense > 0
                            ? `Spent: -${formatCurrency(featuredMonthlyExpense)}`
                            : 'No expenses logged yet'}
                        </span>
                        <span className="opacity-50">·</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSwapHeroWith(TOTAL_BALANCE_CARD_ID);
                          }}
                          className="hover:text-accent transition cursor-pointer"
                        >
                          Total Balance:{' '}
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                            {formatCurrency(totalBalance)}
                          </span>
                        </button>
                        {featuredUpcomingBillsCount > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/30">
                            {featuredUpcomingBillsCount} recurring{' '}
                            {featuredUpcomingBillsCount === 1 ? 'bill' : 'bills'}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                        Total Balance · {accounts.length}{' '}
                        {accounts.length === 1 ? 'Account' : 'Accounts'}
                      </div>
                      <div className="text-[clamp(1.65rem,7.2vw,2.25rem)] sm:text-5xl font-black text-slate-900 dark:text-white font-mono tracking-tight max-w-full overflow-hidden">
                        <RollingBalance value={totalBalance} />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {accountSummary}
                      </p>
                    </>
                  )}
                </div>

                {/* Responsive Action Bar: Spacious 2-col grid on mobile, crisp row on desktop */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5 shrink-0"
                >
                  <ActionButton
                    icon="add"
                    label="Add Entry"
                    onClick={onOpenAddModal}
                    className="w-full sm:w-auto"
                  />
                  {onOpenReceiptScanner && (
                    <ActionButton
                      icon="scan"
                      label="Scan Receipt"
                      onClick={onOpenReceiptScanner}
                      className="w-full sm:w-auto"
                    />
                  )}
                  <ActionButton
                    icon="salary"
                    label="Log Salary"
                    onClick={onOpenSalaryModal}
                    className="w-full sm:w-auto"
                  />
                  <ActionButton
                    icon="transfer"
                    label="Transfer"
                    onClick={onOpenTransferModal}
                    className="w-full sm:w-auto"
                  />
                  <ActionButton
                    icon="calculator"
                    label="Payroll Calc"
                    onClick={onOpenSalaryCalculator}
                    className={
                      onOpenReceiptScanner
                        ? 'col-span-2 sm:col-span-1 w-full sm:w-auto'
                        : 'w-full sm:w-auto'
                    }
                  />
                </div>
              </div>
            </div>

            {/* SLIDE 1: Integrated Period Summary */}
            <div className="w-full shrink-0 px-4 pt-3.5 pb-3 sm:px-6 sm:pt-4 sm:pb-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                  {periodLabel}
                </span>

                {/* Compact native dropdown on mobile */}
                <select
                  aria-label="Summary period"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as SummaryPeriod)}
                  className="md:hidden px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-accent"
                >
                  {PERIOD_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {/* Crisp single-row pill selector on desktop */}
                <div className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10">
                  {PERIOD_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPeriod(opt.id);
                      }}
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
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      From
                    </span>
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="min-w-0 flex-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-[11px]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      To
                    </span>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="min-w-0 flex-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white text-[11px]"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 min-w-0">
                  <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                    Expenses
                  </div>
                  <div className="text-base sm:text-lg font-extrabold text-rose-600 dark:text-rose-400 font-mono mt-0.5 truncate">
                    -{formatCurrency(periodExpense)}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {periodExpenseTx.length}{' '}
                    {periodExpenseTx.length === 1 ? 'entry' : 'entries'}
                    {periodDays > 1 && periodExpense > 0
                      ? ` · ${formatCurrency(avgDailyExpense)}/d`
                      : ''}
                  </div>
                </div>

                <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 min-w-0">
                  <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                    Income
                  </div>
                  <div className="text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-mono mt-0.5 truncate">
                    +{formatCurrency(periodIncome)}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {periodIncomeTx.length}{' '}
                    {periodIncomeTx.length === 1 ? 'deposit' : 'deposits'}
                  </div>
                </div>

                <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 min-w-0">
                  <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                    Net Flow
                  </div>
                  <div
                    className={`text-base sm:text-lg font-extrabold font-mono mt-0.5 truncate ${
                      netCashFlow >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {netCashFlow >= 0 ? '+' : ''}
                    {formatCurrency(netCashFlow)}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {periodIncome > 0
                      ? `${Math.round((netCashFlow / periodIncome) * 100)}% retained`
                      : 'In minus out'}
                  </div>
                </div>

                <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 min-w-0">
                  <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                    Top Category
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                    {topCategory ? topCategory.name : '—'}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {topCategory ? formatCurrency(topCategory.amount) : 'No expenses'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Minimal Slide Pagination Dots */}
        <div className="relative pb-3.5 flex items-center justify-center gap-1.5">
          <button
            type="button"
            aria-label="Show featured balance"
            onClick={(e) => {
              e.stopPropagation();
              setActiveSlide(0);
            }}
            className={`h-1.5 rounded-full transition-all cursor-pointer ${
              activeSlide === 0
                ? 'w-5 bg-accent'
                : 'w-1.5 bg-slate-300 dark:bg-white/20 hover:bg-slate-400'
            }`}
          />
          <button
            type="button"
            aria-label="Show period summary"
            onClick={(e) => {
              e.stopPropagation();
              setActiveSlide(1);
            }}
            className={`h-1.5 rounded-full transition-all cursor-pointer ${
              activeSlide === 1
                ? 'w-5 bg-accent'
                : 'w-1.5 bg-slate-300 dark:bg-white/20 hover:bg-slate-400'
            }`}
          />
        </div>
      </div>

      {/* Compact Upcoming Deposit Strip (only shown when scheduled deposits exist) */}
      {upcomingSalaries.length > 0 && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 overflow-hidden">
          <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center gap-1.5">
                <span>Next Deposit</span>
                <span className="font-mono">
                  {formatCurrency(upcomingSalaries[0].item.amount)}
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 text-[10px] text-slate-700 dark:text-slate-200 border border-emerald-200/70 dark:border-white/10">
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
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300/85 mt-0.5 truncate">
                {upcomingSalaries[0].item.name} ·{' '}
                {new Intl.DateTimeFormat('en-US', {
                  month: 'short',
                  day: 'numeric',
                }).format(upcomingSalaries[0].dueDate)}{' '}
                (
                {upcomingSalaries[0].daysUntil === 1
                  ? 'tomorrow'
                  : `in ${upcomingSalaries[0].daysUntil}d`}
                )
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {upcomingSalaries.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowAllUpcoming((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white/80 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-900 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-500/30 transition cursor-pointer"
                >
                  <span>
                    {showAllUpcoming ? 'Hide' : `+${upcomingSalaries.length - 1} more`}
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
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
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
                  className="px-3.5 py-2.5 sm:px-4 flex items-center justify-between gap-2 text-xs"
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
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.item.accountName} ·{' '}
                        {new Intl.DateTimeFormat('en-US', {
                          month: 'short',
                          day: 'numeric',
                        }).format(entry.dueDate)}{' '}
                        ({entry.daysUntil === 1 ? 'tomorrow' : `in ${entry.daysUntil}d`})
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onCreditUpcomingSalary(entry.item)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-100 dark:bg-emerald-500/20 hover:bg-emerald-200 dark:hover:bg-emerald-500/30 text-emerald-800 dark:text-emerald-200 transition cursor-pointer"
                    >
                      Credit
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
    </section>
  );
};
