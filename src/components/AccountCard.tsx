import React, { useState } from 'react';
import { ArrowUpDown, Trash2 } from 'lucide-react';
import { Account } from '@/types';
import { formatCurrency } from '@/lib/formatters';
import { resolveBankOption } from '@/lib/phBanks';
import { BankLogo } from '@/components/BankLogo';
import { GradientCard } from '@/components/ui/gradient-card';

interface AccountCardProps {
  account: Account;
  onEditBalance: (account: Account) => void;
  onDeleteAccount?: (account: Account) => void;
  onMoveToHero?: (account: Account) => void;
  isSwapMode?: boolean;
  isSelectedForSwap?: boolean;
  onSelectForSwap?: (cardId: string) => void;
  onDragSwap?: (draggedCardId: string, targetCardId: string) => void;
  monthlyExpense?: number;
  upcomingBillsCount?: number;
}

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  onEditBalance,
  onDeleteAccount,
  onMoveToHero,
  isSwapMode = false,
  isSelectedForSwap = false,
  onSelectForSwap,
  onDragSwap,
  monthlyExpense = 0,
  upcomingBillsCount = 0,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const bank = resolveBankOption(account.bankId, account.name);

  const badgeLabel = account.last4
    ? `${account.accountType || bank.category} • •••• ${account.last4}`
    : account.accountType || bank.category;

  const spentSummary =
    monthlyExpense > 0
      ? `Spent: -${formatCurrency(monthlyExpense)}`
      : 'No expenses logged yet';

  return (
    <div
      draggable={!isSwapMode}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', account.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const draggedId = e.dataTransfer.getData('text/plain');
        if (draggedId && draggedId !== account.id) {
          onDragSwap?.(draggedId, account.id);
        }
      }}
      onClick={() => {
        if (isSwapMode) {
          onSelectForSwap?.(account.id);
        }
      }}
      className={`h-full rounded-2xl transition ${
        isSwapMode ? 'cursor-pointer' : ''
      } ${
        isSelectedForSwap
          ? 'ring-2 ring-accent ring-offset-2 ring-offset-slate-50 dark:ring-offset-slate-950 scale-[1.01]'
          : isDragOver
          ? 'ring-2 ring-accent/80 scale-[1.01]'
          : isSwapMode
          ? 'ring-1 ring-accent/40 hover:ring-accent'
          : ''
      }`}
    >
      <GradientCard
        gradient={bank.gradient}
        badgeText={badgeLabel}
        badgeColor={bank.id !== 'custom' ? bank.color : account.color || bank.color}
        title={account.name}
        description={spentSummary}
        ctaText={
          isSwapMode
            ? isSelectedForSwap
              ? 'Tap another card to swap'
              : 'Tap to swap'
            : 'Adjust Balance'
        }
        onCtaClick={() => {
          if (isSwapMode) {
            onSelectForSwap?.(account.id);
          } else {
            onEditBalance(account);
          }
        }}
        imageUrl={bank.logoPath}
        className="min-h-[192px] sm:min-h-[220px] group"
        titlePrefix={
          <BankLogo bankIdOrName={account.bankId} accountName={account.name} size="sm" />
        }
        headerRight={
          isSwapMode ? (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                isSelectedForSwap
                  ? 'bg-accent text-accent-fg'
                  : 'bg-white/80 dark:bg-slate-900/75 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10'
              }`}
            >
              {isSelectedForSwap ? 'Selected' : 'Tap'}
            </span>
          ) : (
            <div className="flex items-center gap-0.5">
              {onMoveToHero && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveToHero(account);
                  }}
                  title={`Move ${account.name} to top position`}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-accent hover:bg-white/75 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                </button>
              )}
              {onDeleteAccount && !account.isDefault && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAccount(account);
                  }}
                  title="Remove Account Card"
                  className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-500/15 transition opacity-80 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )
        }
        highlightValue={
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-300/75 font-semibold">
              Balance
            </div>
            <div className="text-2xl font-black tracking-tight text-slate-900 dark:text-white font-mono mt-0.5 truncate">
              {formatCurrency(account.balance)}
            </div>
          </div>
        }
        metaFooter={
          upcomingBillsCount > 0 ? (
            <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/30">
              {upcomingBillsCount} recurring {upcomingBillsCount === 1 ? 'bill' : 'bills'}
            </span>
          ) : null
        }
      />
    </div>
  );
};
