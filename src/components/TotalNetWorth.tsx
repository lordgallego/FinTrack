import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Account } from '@/types';
import { formatCurrency } from '@/lib/formatters';

interface TotalNetWorthProps {
  totalBalance: number;
  totalIncome: number;
  totalExpense: number;
  accounts: Account[];
}

export const TotalNetWorth: React.FC<TotalNetWorthProps> = ({
  totalBalance,
  totalIncome,
  totalExpense,
  accounts,
}) => {
  const accountSummary =
    accounts.length > 0
      ? accounts
          .slice(0, 4)
          .map((a) => a.name)
          .join(', ') + (accounts.length > 4 ? ` +${accounts.length - 4} more` : '')
      : 'No accounts yet';

  return (
    <div className="p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-gradient-to-r dark:from-slate-900 dark:via-slate-900/90 dark:to-slate-950 shadow-sm dark:shadow-2xl relative overflow-hidden">
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-accent/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative grid grid-cols-1 md:grid-cols-4 gap-6 items-center">
        {/* Net Worth */}
        <div className="md:col-span-2 space-y-1">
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
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
            {accountSummary}
          </p>
        </div>

        {/* Total Income */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ArrowDownRight className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
              Inflow
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-white font-mono">
              +{formatCurrency(totalIncome)}
            </div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              Salary &amp; Income
            </div>
          </div>
        </div>

        {/* Total Expenses */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <ArrowUpRight className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
              Outflow
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-white font-mono">
              -{formatCurrency(totalExpense)}
            </div>
            <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
              Bills &amp; Expenses
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
