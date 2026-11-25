import React, { useState } from 'react';
import {
  CalendarClock,
  Plus,
  BellRing,
  Check,
  Edit3,
  Trash2,
  Banknote,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { Account, PendingOccurrence, RecurringItem, RecurringKind } from '../types';
import { BankLogo } from './BankLogo';
import { formatCurrency } from '../lib/formatters';
import {
  describeDueSchedule,
  describeDuration,
  formatRecurringAmount,
  getCycleDisplayStatus,
  getDueOccurrencesForItem,
  startOfLocalDay,
} from '../lib/recurringEngine';

interface RecurringBillsSectionProps {
  recurringItems: RecurringItem[];
  accounts: Account[];
  pendingOccurrences: PendingOccurrence[];
  onAddNew: (kind: RecurringKind) => void;
  onEditItem: (item: RecurringItem) => void;
  onDeleteItem: (item: RecurringItem) => void;
  onOpenDueReview: () => void;
  onQuickConfirmItem: (item: RecurringItem) => void;
  onUndoPaidCycle: (item: RecurringItem, cycleKey: string) => void;
  onLogSalaryNow: () => void;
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
  onUndoPaidCycle,
  onLogSalaryNow,
}) => {
  const [activeTab, setActiveTab] = useState<RecurringKind>('expense');
  const today = startOfLocalDay();

  const expenseItems = recurringItems.filter((i) => i.kind === 'expense');
  const incomeItems = recurringItems.filter((i) => i.kind === 'income');
  const visibleItems = activeTab === 'expense' ? expenseItems : incomeItems;

  // Compute monthly recurring totals for summary strip
  const calcMonthlyWeight = (item: RecurringItem) => {
    const base = item.amountMax && item.amountMax > item.amount
      ? (item.amount + item.amountMax) / 2
      : item.amount;
    if (item.recurrence === 'semi_monthly') return base * 2;
    if (item.recurrence === 'weekly') return base * 4;
    if (item.recurrence === 'quarterly') return base / 3;
    if (item.recurrence === 'yearly') return base / 12;
    return base;
  };

  const monthlyBillsTotal = expenseItems
    .filter((i) => getCycleDisplayStatus(i, today).state !== 'completed')
    .reduce((sum, i) => sum + calcMonthlyWeight(i), 0);

  const monthlySalaryTotal = incomeItems
    .filter((i) => getCycleDisplayStatus(i, today).state !== 'completed')
    .reduce((sum, i) => sum + calcMonthlyWeight(i), 0);

  const paidBillsCount = expenseItems.filter(
    (i) => getCycleDisplayStatus(i, today).state === 'paid'
  ).length;

  const findAccountBankId = (accName: string) =>
    accounts.find((a) => a.name === accName)?.bankId || accName;

  const renderStatusPill = (state: ReturnType<typeof getCycleDisplayStatus>['state'], label: string) => {
    switch (state) {
      case 'paid':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            {label}
          </span>
        );
      case 'overdue':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse">
            {label}
          </span>
        );
      case 'due_today':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
            {label}
          </span>
        );
      case 'completed':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-700/60 text-slate-300 border border-white/10">
            {label}
          </span>
        );
      case 'skipped':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-800 text-slate-400 border border-white/10">
            {label}
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/20">
            {label}
          </span>
        );
    }
  };

  return (
    <section className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 glass-panel shadow-2xl space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/15 text-cyan-400 shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Recurring Bills &amp; Salary Schedule
              </h2>
              {pendingOccurrences.length > 0 && (
                <button
                  onClick={onOpenDueReview}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 animate-bounce" />
                  <span>
                    {pendingOccurrences.length}{' '}
                    {pendingOccurrences.length === 1 ? 'Due Confirmation' : 'Due Confirmations'}
                  </span>
                </button>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Track due dates, payment cards, durations, and paydays — automatic check-ins pop up when a due date passes
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onLogSalaryNow}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition cursor-pointer"
          >
            <Banknote className="w-4 h-4" />
            <span>Log Salary Now</span>
          </button>

          <button
            onClick={() => onAddNew(activeTab)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-cyan-400 hover:bg-cyan-300 text-slate-950 transition shadow-md shadow-cyan-500/20 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>{activeTab === 'income' ? 'Add Salary Schedule' : 'Add Recurring Bill'}</span>
          </button>
        </div>
      </div>

      {/* Mini Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-white/5 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
              Est. Monthly Bills
            </div>
            <div className="text-lg font-extrabold font-mono text-rose-300 mt-0.5">
              {formatCurrency(monthlyBillsTotal)}
            </div>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            {paidBillsCount}/{expenseItems.length} paid
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-white/5 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
              Scheduled Monthly Salary
            </div>
            <div className="text-lg font-extrabold font-mono text-emerald-300 mt-0.5">
              {formatCurrency(monthlySalaryTotal)}
            </div>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            {incomeItems.length} {incomeItems.length === 1 ? 'source' : 'sources'}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-white/5 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
              Pending Confirmations
            </div>
            <div
              className={`text-lg font-extrabold font-mono mt-0.5 ${
                pendingOccurrences.length > 0 ? 'text-amber-300' : 'text-slate-300'
              }`}
            >
              {pendingOccurrences.length}
            </div>
          </div>
          {pendingOccurrences.length > 0 ? (
            <button
              onClick={onOpenDueReview}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 transition cursor-pointer"
            >
              Confirm Now
            </button>
          ) : (
            <span className="text-[11px] font-semibold text-emerald-400">All caught up</span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-white/10 pb-3">
        <button
          onClick={() => setActiveTab('expense')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'expense'
              ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Recurring Bills ({expenseItems.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('income')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'income'
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Banknote className="w-3.5 h-3.5" />
          <span>Salary Schedules ({incomeItems.length})</span>
        </button>
      </div>

      {/* Table matching the user's Bill | Amount | Account | Remarks (Checkbox) | Date Due | Duration layout */}
      {visibleItems.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-white/10 bg-slate-950/40 space-y-3">
          <Sparkles className="w-7 h-7 text-cyan-400/70 mx-auto" />
          <div>
            <p className="text-sm font-semibold text-slate-200">
              {activeTab === 'income'
                ? 'No salary schedule added yet'
                : 'No recurring bills tracked yet'}
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
              {activeTab === 'income'
                ? 'Schedule your regular paydays (e.g. 5th & 20th to Landbank) or use "Log Salary Now" whenever your salary arrives.'
                : 'Add bills like Netflix, Wifi, Billease, or Home Utilities with their due day, charged bank card, and duration. FinTrack will prompt you to confirm payment once the due date passes.'}
            </p>
          </div>
          <button
            onClick={() => onAddNew(activeTab)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/15 text-white border border-white/10 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{activeTab === 'income' ? 'Add First Salary Schedule' : 'Add First Bill'}</span>
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                <th className="py-3 px-3">{activeTab === 'income' ? 'Income Source' : 'Bill'}</th>
                <th className="py-3 px-3">Amount</th>
                <th className="py-3 px-3">{activeTab === 'income' ? 'Deposit Card' : 'Charged Card'}</th>
                <th className="py-3 px-3 text-center">Remarks / Paid</th>
                <th className="py-3 px-3">Date Due</th>
                <th className="py-3 px-3">Duration</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm">
              {visibleItems.map((item) => {
                const status = getCycleDisplayStatus(item, today);
                const isPaid = status.state === 'paid' || status.state === 'completed';
                const hasDuePending = getDueOccurrencesForItem(item, today).length > 0;

                return (
                  <tr
                    key={item.id}
                    className={`group hover:bg-white/[0.03] transition ${
                      hasDuePending ? 'bg-amber-500/[0.04]' : ''
                    }`}
                  >
                    {/* Bill / Income Name */}
                    <td className="py-3.5 px-3">
                      <div className="font-bold text-white">{item.name}</div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span>{item.category}</span>
                        {item.notes && (
                          <>
                            <span>•</span>
                            <span className="truncate max-w-[160px]">{item.notes}</span>
                          </>
                        )}
                      </div>
                    </td>

                    {/* Amount */}
                    <td className="py-3.5 px-3 font-mono font-bold text-slate-100 whitespace-nowrap">
                      {formatRecurringAmount(item)}
                    </td>

                    {/* Charged / Deposit Account Card with actual bank logo */}
                    <td className="py-3.5 px-3">
                      <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-950/70 border border-white/10">
                        <BankLogo bankIdOrName={findAccountBankId(item.accountName)} size="xs" />
                        <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">
                          {item.accountName}
                        </span>
                      </div>
                    </td>

                    {/* Remarks / Paid Checkbox */}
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
                        title={
                          status.state === 'paid'
                            ? 'Marked as paid for this cycle (click to undo)'
                            : status.state === 'completed'
                            ? 'All installments completed'
                            : 'Click to confirm payment & update balance'
                        }
                        className={`w-6 h-6 rounded-lg border mx-auto flex items-center justify-center transition cursor-pointer ${
                          isPaid
                            ? 'bg-emerald-500 border-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20'
                            : hasDuePending
                            ? 'bg-amber-500/15 border-amber-400/70 hover:bg-amber-500/30 text-transparent'
                            : 'bg-slate-800/80 border-slate-600 hover:border-emerald-400 text-transparent'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </button>
                    </td>

                    {/* Date Due + Live Status Pill */}
                    <td className="py-3.5 px-3">
                      <div className="text-xs font-semibold text-slate-200 whitespace-nowrap">
                        {describeDueSchedule(item)}
                      </div>
                      <div className="mt-1">{renderStatusPill(status.state, status.label)}</div>
                    </td>

                    {/* Duration Pill (green pill inspired by screenshot!) */}
                    <td className="py-3.5 px-3">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 whitespace-nowrap">
                        {describeDuration(item)}
                      </span>
                    </td>

                    {/* Edit / Delete Actions */}
                    <td className="py-3.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          title="Edit schedule"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item)}
                          title="Delete schedule"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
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
      )}
    </section>
  );
};
