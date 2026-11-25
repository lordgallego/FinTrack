import React, { useState } from 'react';
import { ArrowUpDown, Layers } from 'lucide-react';
import { Account, TOTAL_BALANCE_CARD_ID } from '@/types';
import { formatCurrency } from '@/lib/formatters';
import { GradientCard } from '@/components/ui/gradient-card';

interface TotalBalanceCardProps {
  totalBalance: number;
  accounts: Account[];
  onMoveToHero: () => void;
  isSwapMode?: boolean;
  isSelectedForSwap?: boolean;
  onSelectForSwap?: () => void;
  onDragSwap?: (draggedCardId: string, targetCardId: string) => void;
}

export const TotalBalanceCard: React.FC<TotalBalanceCardProps> = ({
  totalBalance,
  accounts,
  onMoveToHero,
  isSwapMode = false,
  isSelectedForSwap = false,
  onSelectForSwap,
  onDragSwap,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);

  const summaryNames =
    accounts.length > 0
      ? accounts
          .slice(0, 4)
          .map((a) => a.name)
          .join(', ') + (accounts.length > 4 ? ` +${accounts.length - 4}` : '')
      : 'No accounts yet';

  return (
    <div
      draggable={!isSwapMode}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', TOTAL_BALANCE_CARD_ID);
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
        if (draggedId && draggedId !== TOTAL_BALANCE_CARD_ID) {
          onDragSwap?.(draggedId, TOTAL_BALANCE_CARD_ID);
        }
      }}
      onClick={() => {
        if (isSwapMode) {
          onSelectForSwap?.();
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
        gradient="purple"
        badgeText={`All Accounts • ${accounts.length} ${accounts.length === 1 ? 'Card' : 'Cards'}`}
        badgeColor="#6366f1"
        title="Total Balance"
        description={summaryNames}
        ctaText={
          isSwapMode
            ? isSelectedForSwap
              ? 'Tap another card to swap'
              : 'Tap to swap'
            : 'Move to Top'
        }
        onCtaClick={() => {
          if (isSwapMode) {
            onSelectForSwap?.();
          } else {
            onMoveToHero();
          }
        }}
        className="min-h-[192px] sm:min-h-[220px] group"
        titlePrefix={
          <div className="w-8 h-8 rounded-xl bg-indigo-500/15 dark:bg-indigo-400/20 border border-indigo-400/30 flex items-center justify-center shrink-0 text-indigo-700 dark:text-indigo-200">
            <Layers className="w-4 h-4" />
          </div>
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
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveToHero();
              }}
              title="Swap Total Balance to top position"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-accent hover:bg-white/75 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          )
        }
        highlightValue={
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-300/75 font-semibold">
              Combined Net Worth
            </div>
            <div className="text-2xl font-black tracking-tight text-slate-900 dark:text-white font-mono mt-0.5 truncate">
              {formatCurrency(totalBalance)}
            </div>
          </div>
        }
      />
    </div>
  );
};
