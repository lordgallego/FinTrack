import React from 'react';
import { Transaction, Account } from '@/types';
import { formatCurrency } from '@/lib/formatters';
import { resolveBankOption } from '@/lib/phBanks';
import { BankLogo } from './BankLogo';

interface AnalyticsSectionProps {
  transactions: Transaction[];
  accounts: Account[];
}

const categoryColors = [
  '#10b981',
  '#f59e0b',
  '#6366f1',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#f97316',
  '#64748b',
];

export const AnalyticsSection: React.FC<AnalyticsSectionProps> = ({
  transactions,
  accounts,
}) => {
  const expenseTx = transactions.filter((t) => t.intent === 'expense');
  const totalExpense = expenseTx.reduce((sum, t) => sum + t.amount, 0);

  const categoryTotals: Record<string, number> = {};
  expenseTx.forEach((tx) => {
    const cat = tx.category || 'Other';
    categoryTotals[cat] = (categoryTotals[cat] || 0) + tx.amount;
  });

  const sortedCategories = Object.entries(categoryTotals).sort(([, a], [, b]) => b - a);

  const accountExpenses: Record<string, number> = {};
  expenseTx.forEach((tx) => {
    accountExpenses[tx.accountName] = (accountExpenses[tx.accountName] || 0) + tx.amount;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
      {/* Category Breakdown */}
      <div className="p-4 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-sm dark:shadow-xl">
        <div className="flex items-center justify-between mb-4 sm:mb-5">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
              Spending by Category
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Breakdown of logged expenses
            </p>
          </div>
          <span className="text-[11px] sm:text-xs font-mono font-semibold text-slate-500 dark:text-slate-300 shrink-0">
            {sortedCategories.length}{' '}
            {sortedCategories.length === 1 ? 'category' : 'categories'}
          </span>
        </div>

        {sortedCategories.length === 0 ? (
          <div className="py-6 sm:py-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            No expenses logged yet.
          </div>
        ) : (
          <div className="space-y-3.5 sm:space-y-4">
            {sortedCategories.map(([category, amount], idx) => {
              const percentage = totalExpense > 0 ? (amount / totalExpense) * 100 : 0;
              const color = categoryColors[idx % categoryColors.length];

              return (
                <div key={category} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="truncate">{category}</span>
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-300 shrink-0">
                      {formatCurrency(amount)} ({percentage.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${percentage}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Account Spending Distribution */}
      <div className="p-4 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-sm dark:shadow-xl">
        <div className="mb-4 sm:mb-5">
          <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
            Outflow per Account
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            Spending across your accounts
          </p>
        </div>

        <div className="space-y-3.5 sm:space-y-4">
          {accounts.map((acc) => {
            const spent = accountExpenses[acc.name] || 0;
            const pct = totalExpense > 0 ? (spent / totalExpense) * 100 : 0;
            const bank = resolveBankOption(acc.bankId, acc.name);

            return (
              <div key={acc.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 min-w-0">
                    <BankLogo bankIdOrName={acc.bankId} accountName={acc.name} size="xs" />
                    <span className="truncate">{acc.name}</span>
                  </span>
                  <div className="flex items-center gap-1.5 font-mono text-slate-600 dark:text-slate-300 shrink-0">
                    <span>{formatCurrency(spent)}</span>
                    <span className="text-slate-400">({pct.toFixed(0)}%)</span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: bank.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
