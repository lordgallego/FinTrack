import React, { useState, useMemo } from 'react';
import { ArrowRight, Search, Trash2 } from 'lucide-react';
import { Account, Transaction } from '@/types';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { parseTransferInfo } from '@/lib/transfers';
import { BankLogo } from './BankLogo';

interface TransactionListProps {
  transactions: Transaction[];
  accounts: Account[];
  isJointWorkspace?: boolean;
  onDeleteTransaction: (id: string) => void;
  limit?: number;
  onViewAll?: () => void;
  id?: string;
}

export const TransactionList: React.FC<TransactionListProps> = ({
  transactions,
  accounts,
  isJointWorkspace = false,
  onDeleteTransaction,
  limit,
  onViewAll,
  id,
}) => {
  const isCompact = typeof limit === 'number' && limit > 0;
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAccount, setSelectedAccount] = useState<string>('all');
  const [selectedIntent, setSelectedIntent] = useState<string>('all');

  const accountFilterOptions = useMemo(() => {
    const names = new Set<string>(accounts.map((a) => a.name));
    transactions.forEach((t) => {
      if (t.accountName) names.add(t.accountName);
      if (t.intent === 'transfer') {
        const info = parseTransferInfo(t);
        if (!info.isCrossWorkspace) {
          if (info.fromAccount) names.add(info.fromAccount);
          if (info.toAccount) names.add(info.toAccount);
        }
      }
    });
    return Array.from(names);
  }, [accounts, transactions]);

  const filtered = transactions.filter((t) => {
    const q = searchTerm.toLowerCase();
    const transferInfo = t.intent === 'transfer' ? parseTransferInfo(t) : null;

    const matchesSearch =
      t.notes.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.accountName.toLowerCase().includes(q) ||
      (t.actorName && t.actorName.toLowerCase().includes(q)) ||
      (transferInfo?.toAccount && transferInfo.toAccount.toLowerCase().includes(q)) ||
      (t.rawMessage && t.rawMessage.toLowerCase().includes(q));

    const matchesAccount =
      selectedAccount === 'all' ||
      t.accountName === selectedAccount ||
      (transferInfo !== null &&
        !transferInfo.isCrossWorkspace &&
        (transferInfo.fromAccount === selectedAccount ||
          transferInfo.toAccount === selectedAccount));

    const matchesIntent = selectedIntent === 'all' || t.intent === selectedIntent;

    return matchesSearch && matchesAccount && matchesIntent;
  });

  const displayed = isCompact ? transactions.slice(0, limit) : filtered;

  const getBankId = (accName: string) =>
    accounts.find((a) => a.name === accName)?.bankId || accName;

  return (
    <div
      id={id}
      className="p-4 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-sm dark:shadow-2xl space-y-4 sm:space-y-5 overflow-hidden"
    >
      <div
        className={
          isCompact
            ? 'flex items-center justify-between gap-3'
            : 'flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4'
        }
      >
        <div className="min-w-0">
          <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {isJointWorkspace ? 'Joint Activity' : 'Recent Activity'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isCompact
              ? transactions.length === 0
                ? 'Your latest logged entries will appear here'
                : `Last ${Math.min(limit, transactions.length)} of ${transactions.length} ${transactions.length === 1 ? 'entry' : 'entries'
                }`
              : 'Expenses, salary deposits, transfers, and balance adjustments'}
          </p>
        </div>

        {isCompact ? (
          onViewAll && transactions.length > 0 ? (
            <button
              type="button"
              onClick={onViewAll}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition cursor-pointer shrink-0"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : null
        ) : (
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-accent w-full sm:w-52 transition"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <select
                value={selectedAccount}
                onChange={(e) => setSelectedAccount(e.target.value)}
                className="px-2.5 sm:px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-accent"
              >
                <option value="all">All Accounts</option>
                {accountFilterOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={selectedIntent}
                onChange={(e) => setSelectedIntent(e.target.value)}
                className="px-2.5 sm:px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-accent"
              >
                <option value="all">All Types</option>
                <option value="expense">Expenses</option>
                <option value="income">Income</option>
                <option value="transfer">Transfers</option>
                <option value="edit_balance">Adjustments</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Minimal, Clean Feed — Bank Logo as the single visual anchor per row */}
      <div className="divide-y divide-slate-100 dark:divide-white/5">
        {displayed.length === 0 ? (
          <div className={isCompact ? 'py-7 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400' : 'py-12 text-center text-sm text-slate-500 dark:text-slate-400'}>
            No transactions yet.
          </div>
        ) : (
          displayed.map((t) => {
            const isExpense = t.intent === 'expense';
            const isIncome = t.intent === 'income';
            const isTransfer = t.intent === 'transfer';
            const transferInfo = isTransfer ? parseTransferInfo(t) : null;

            const headline = isTransfer
              ? transferInfo?.userNote ||
              (transferInfo?.direction === 'in'
                ? 'Transfer In'
                : transferInfo?.direction === 'out'
                  ? 'Transfer Out'
                  : 'Account Transfer')
              : t.notes || t.category || 'Transaction';

            return (
              <div
                key={t.id}
                className="py-3.5 flex items-center justify-between gap-4 group hover:bg-slate-50 dark:hover:bg-white/[0.02] -mx-4 px-4 rounded-xl transition"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <BankLogo
                    bankIdOrName={getBankId(t.accountName)}
                    accountName={t.accountName}
                    size="sm"
                  />

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {headline}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-md border ${isTransfer
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/25'
                            : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
                          }`}
                      >
                        {t.category}
                      </span>
                      {isJointWorkspace && t.actorName && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                          by {t.actorName}
                        </span>
                      )}
                      {t.rawMessage && (
                        <span
                          title={`Telegram: "${t.rawMessage}"`}
                          className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 px-1.5 py-0.5 rounded border border-sky-200 dark:border-sky-500/20"
                        >
                          Telegram
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {isTransfer && transferInfo?.toAccount ? (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                          <span>{transferInfo.fromAccount}</span>
                          <ArrowRight className="w-3 h-3 text-indigo-500 shrink-0" />
                          <span>{transferInfo.toAccount}</span>
                        </span>
                      ) : (
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {t.accountName}
                        </span>
                      )}
                      <span>·</span>
                      <span>{formatDate(t.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div
                      className={`font-mono font-bold text-sm sm:text-base ${isExpense
                          ? 'text-rose-600 dark:text-rose-400'
                          : isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isTransfer
                              ? transferInfo?.direction === 'in'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-indigo-600 dark:text-indigo-400'
                              : 'text-sky-600 dark:text-sky-400'
                        }`}
                    >
                      {isExpense && '-'}
                      {isIncome && '+'}
                      {isTransfer &&
                        (transferInfo?.direction === 'in'
                          ? '+'
                          : transferInfo?.direction === 'out'
                            ? '-'
                            : '⇄ ')}
                      {formatCurrency(t.amount)}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
                      {t.intent === 'edit_balance'
                        ? 'adjustment'
                        : isTransfer && transferInfo?.direction === 'in'
                          ? 'transfer in'
                          : isTransfer && transferInfo?.direction === 'out'
                            ? 'transfer out'
                            : t.intent}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteTransaction(t.id)}
                    title="Delete record"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition opacity-75 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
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
