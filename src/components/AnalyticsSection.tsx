import React from 'react';
import { PieChart, Layers, Tag } from 'lucide-react';
import { Transaction, Account } from '../types';
import { formatCurrency } from '../lib/formatters';

interface AnalyticsSectionProps {
  transactions: Transaction[];
  accounts: Account[];
}

const categoryColors = [
  '#10b981', // emerald
  '#f59e0b', // amber
  '#6366f1', // indigo
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#8b5cf6', // purple
  '#f97316', // orange
  '#64748b', // slate
];

export const AnalyticsSection: React.FC<AnalyticsSectionProps> = ({
  transactions,
  accounts,
}) => {
  const expenseTx = transactions.filter((t) => t.intent === 'expense');
  const totalExpense = expenseTx.reduce((sum, t) => sum + t.amount, 0);

  // Group by Category
  const categoryTotals: Record<string, number> = {};
  expenseTx.forEach((tx) => {
    const cat = tx.category || 'General / Other';
    categoryTotals[cat] = (categoryTotals[cat] || 0) + tx.amount;
  });

  const sortedCategories = Object.entries(categoryTotals).sort(
    ([, a], [, b]) => b - a
  );

  // Group by Account
  const accountExpenses: Record<string, number> = {};
  expenseTx.forEach((tx) => {
    accountExpenses[tx.accountName] = (accountExpenses[tx.accountName] || 0) + tx.amount;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Category Breakdown */}
      <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 glass-panel shadow-xl">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Spending by Category</h3>
              <p className="text-xs text-slate-400">Where your money went</p>
            </div>
          </div>
          <span className="text-xs font-mono font-semibold text-slate-300">
            {sortedCategories.length} Categories
          </span>
        </div>

        {sortedCategories.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            No expenses logged yet. Add one or send a message via Telegram!
          </div>
        ) : (
          <div className="space-y-4">
            {sortedCategories.map(([category, amount], idx) => {
              const percentage = totalExpense > 0 ? (amount / totalExpense) * 100 : 0;
              const color = categoryColors[idx % categoryColors.length];

              return (
                <div key={category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {category}
                    </span>
                    <span className="font-mono text-slate-300">
                      {formatCurrency(amount)} ({percentage.toFixed(1)}%)
                    </span>
                  </div>
                  {/* Progress bar */}
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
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
      <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 glass-panel shadow-xl">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-500/10 text-violet-400">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Outflow per Account</h3>
              <p className="text-xs text-slate-400">Expenses distributed across channels</p>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {accounts.map((acc) => {
            const spent = accountExpenses[acc.name] || 0;
            const pct = totalExpense > 0 ? (spent / totalExpense) * 100 : 0;

            return (
              <div key={acc.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200 flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: acc.color }}
                    />
                    {acc.name}
                  </span>
                  <div className="flex items-center gap-2 font-mono text-slate-300">
                    <span>{formatCurrency(spent)}</span>
                    <span className="text-slate-400">({pct.toFixed(1)}%)</span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: acc.color,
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

