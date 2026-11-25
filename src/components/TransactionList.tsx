import React, { useState, useMemo } from 'react';
import { Search, Trash2, ArrowUpRight, ArrowDownRight, RefreshCw, MessageSquare } from 'lucide-react';
import { Account, Transaction } from '../types';
import { formatCurrency, formatDate } from '../lib/formatters';
import { BankLogo } from './BankLogo';

interface TransactionListProps {
  transactions: Transaction[];
  accounts: Account[];
  onDeleteTransaction: (id: string) => void;
}

export const TransactionList: React.FC<TransactionListProps> = ({
  transactions,
  accounts,
  onDeleteTransaction,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAccount, setSelectedAccount] = useState<string>('all');
  const [selectedIntent, setSelectedIntent] = useState<string>('all');

  const accountFilterOptions = useMemo(() => {
    const names = new Set<string>(accounts.map((a) => a.name));
    transactions.forEach((t) => {
      if (t.accountName) names.add(t.accountName);
    });
    return Array.from(names);
  }, [accounts, transactions]);

  const filtered = transactions.filter((t) => {
    const matchesSearch =
      t.notes.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.accountName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.rawMessage && t.rawMessage.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesAccount = selectedAccount === 'all' || t.accountName === selectedAccount;
    const matchesIntent = selectedIntent === 'all' || t.intent === selectedIntent;

    return matchesSearch && matchesAccount && matchesIntent;
  });

  const getBankId = (accName: string) =>
    accounts.find((a) => a.name === accName)?.bankId || accName;

  return (
    <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 glass-panel shadow-2xl space-y-5">
      {/* Header & Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Recent Activity</h2>
          <p className="text-xs text-slate-400">
            Real-time feed from confirmed bills, salary deposits, Telegram bot, and manual entries
          </p>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search transactions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-800/80 border border-white/10 text-slate-100 placeholder-slate-400 focus:outline-none focus:border-emerald-500/50 w-44 sm:w-56 transition"
            />
          </div>

          {/* Dynamic Account Filter */}
          <select
            value={selectedAccount}
            onChange={(e) => setSelectedAccount(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl bg-slate-800/80 border border-white/10 text-slate-200 focus:outline-none focus:border-emerald-500/50"
          >
            <option value="all">All Accounts</option>
            {accountFilterOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          {/* Type Filter */}
          <select
            value={selectedIntent}
            onChange={(e) => setSelectedIntent(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl bg-slate-800/80 border border-white/10 text-slate-200 focus:outline-none focus:border-emerald-500/50"
          >
            <option value="all">All Types</option>
            <option value="expense">Expenses Only</option>
            <option value="income">Income Only</option>
            <option value="edit_balance">Balance Adjustments</option>
          </select>
        </div>
      </div>

      {/* Transaction Feed */}
      <div className="divide-y divide-white/5">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            No transactions found matching your filters.
          </div>
        ) : (
          filtered.map((t) => {
            const isExpense = t.intent === 'expense';
            const isIncome = t.intent === 'income';

            return (
              <div
                key={t.id}
                className="py-3.5 flex items-center justify-between gap-4 group hover:bg-white/[0.02] -mx-4 px-4 rounded-xl transition"
              >
                {/* Left: Icon & Details */}
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isExpense
                        ? 'bg-rose-500/10 text-rose-400 ring-1 ring-rose-500/20'
                        : isIncome
                        ? 'bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20'
                        : 'bg-sky-500/10 text-sky-400 ring-1 ring-sky-500/20'
                    }`}
                  >
                    {isExpense && <ArrowUpRight className="w-5 h-5" />}
                    {isIncome && <ArrowDownRight className="w-5 h-5" />}
                    {!isExpense && !isIncome && <RefreshCw className="w-4 h-4" />}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-white truncate">
                        {t.notes || t.category || 'Transaction'}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-white/5 text-slate-300 border border-white/10">
                        {t.category}
                      </span>
                      {t.rawMessage && (
                        <span
                          title={`Telegram Input: "${t.rawMessage}"`}
                          className="flex items-center gap-1 text-[10px] text-sky-400 bg-sky-500/10 px-1.5 py-0.5 rounded border border-sky-500/20"
                        >
                          <MessageSquare className="w-2.5 h-2.5" />
                          <span className="hidden sm:inline">via Telegram</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                        <BankLogo bankIdOrName={getBankId(t.accountName)} size="xs" />
                        <span>{t.accountName}</span>
                      </span>
                      <span>•</span>
                      <span>{formatDate(t.createdAt)}</span>
                    </div>
                  </div>
                </div>

                {/* Right: Amount & Actions */}
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div
                      className={`font-mono font-bold text-sm sm:text-base ${
                        isExpense
                          ? 'text-rose-400'
                          : isIncome
                          ? 'text-emerald-400'
                          : 'text-sky-400'
                      }`}
                    >
                      {isExpense && '-'}
                      {isIncome && '+'}
                      {formatCurrency(t.amount)}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
                      {t.intent}
                    </div>
                  </div>

                  {/* Delete Button */}
                  <button
                    onClick={() => onDeleteTransaction(t.id)}
                    title="Delete record"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition opacity-0 group-hover:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
