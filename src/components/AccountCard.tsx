import React from 'react';
import { Trash2 } from 'lucide-react';
import { Account } from '@/types';
import { formatCurrency } from '@/lib/formatters';
import { resolveBankOption } from '@/lib/phBanks';
import { BankLogo } from '@/components/BankLogo';
import { GradientCard } from '@/components/ui/gradient-card';

interface AccountCardProps {
  account: Account;
  onEditBalance: (account: Account) => void;
  onDeleteAccount?: (account: Account) => void;
  monthlyExpense?: number;
  upcomingBillsCount?: number;
}

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  onEditBalance,
  onDeleteAccount,
  monthlyExpense = 0,
  upcomingBillsCount = 0,
}) => {
  const bank = resolveBankOption(account.bankId, account.name);

  const badgeLabel = account.last4
    ? `${account.accountType || bank.category} • •••• ${account.last4}`
    : account.accountType || bank.category;

  const spentSummary =
    monthlyExpense > 0
      ? `Spent: -${formatCurrency(monthlyExpense)}`
      : 'No expenses logged yet';

  return (
    <GradientCard
      gradient={bank.gradient}
      badgeText={badgeLabel}
      badgeColor={bank.id !== 'custom' ? bank.color : account.color || bank.color}
      title={account.name}
      description={spentSummary}
      ctaText="Adjust Balance"
      onCtaClick={() => onEditBalance(account)}
      imageUrl={bank.logoPath}
      className="min-h-[192px] sm:min-h-[220px] group"
      titlePrefix={
        <BankLogo bankIdOrName={account.bankId} accountName={account.name} size="sm" />
      }
      headerRight={
        onDeleteAccount && !account.isDefault ? (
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
        ) : null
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
  );
};
