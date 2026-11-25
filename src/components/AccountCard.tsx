import React from 'react';
import { Building2, Landmark, Smartphone, Wallet, Edit3, ArrowUpRight, TrendingUp } from 'lucide-react';
import { Account, AccountName } from '../types';
import { formatCurrency } from '../lib/formatters';

interface AccountCardProps {
  account: Account;
  onEditBalance: (account: Account) => void;
  monthlyExpense?: number;
}

const accountMeta: Record<AccountName, {
  label: string;
  gradient: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
  iconBg: string;
  type: string;
}> = {
  Landbank: {
    label: 'Landbank of the Philippines',
    gradient: 'from-emerald-950/60 via-slate-900 to-slate-950',
    badgeBg: 'bg-emerald-500/10',
    badgeText: 'text-emerald-400',
    borderColor: 'border-emerald-500/30 hover:border-emerald-500/60',
    iconBg: 'bg-emerald-500/20 text-emerald-400',
    type: 'Government Bank',
  },
  Maribank: {
    label: 'MariBank Philippines',
    gradient: 'from-amber-950/50 via-slate-900 to-slate-950',
    badgeBg: 'bg-orange-500/10',
    badgeText: 'text-orange-400',
    borderColor: 'border-orange-500/30 hover:border-orange-500/60',
    iconBg: 'bg-orange-500/20 text-orange-400',
    type: 'Digital Bank',
  },
  GoTyme: {
    label: 'GoTyme Bank',
    gradient: 'from-violet-950/50 via-slate-900 to-slate-950',
    badgeBg: 'bg-violet-500/10',
    badgeText: 'text-violet-400',
    borderColor: 'border-violet-500/30 hover:border-violet-500/60',
    iconBg: 'bg-violet-500/20 text-violet-400',
    type: 'Digital Bank & Card',
  },
  Cash: {
    label: 'Physical Cash & Wallet',
    gradient: 'from-teal-950/50 via-slate-900 to-slate-950',
    badgeBg: 'bg-teal-500/10',
    badgeText: 'text-teal-400',
    borderColor: 'border-teal-500/30 hover:border-teal-500/60',
    iconBg: 'bg-teal-500/20 text-teal-400',
    type: 'On-Hand Cash',
  },
};

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  onEditBalance,
  monthlyExpense = 0,
}) => {
  const meta = accountMeta[account.name] || accountMeta.Cash;

  const renderIcon = () => {
    switch (account.name) {
      case 'Landbank':
        return <Building2 className="w-5 h-5" />;
      case 'Maribank':
        return <Landmark className="w-5 h-5" />;
      case 'GoTyme':
        return <Smartphone className="w-5 h-5" />;
      case 'Cash':
      default:
        return <Wallet className="w-5 h-5" />;
    }
  };

  return (
    <div
      className={`relative p-5 rounded-2xl border ${meta.borderColor} bg-gradient-to-br ${meta.gradient} glass-panel glass-panel-hover flex flex-col justify-between overflow-hidden shadow-xl`}
    >
      {/* Decorative ambient glow */}
      <div
        className="absolute -top-12 -right-12 w-32 h-32 rounded-full blur-2xl opacity-15 pointer-events-none"
        style={{ backgroundColor: account.color }}
      />

      {/* Header */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${meta.iconBg}`}>
              {renderIcon()}
            </div>
            <div>
              <h3 className="font-bold text-base text-white tracking-tight flex items-center gap-1.5">
                {account.name}
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">
                {meta.type}
              </p>
            </div>
          </div>

          <button
            onClick={() => onEditBalance(account)}
            title="Edit Balance"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        </div>

        {/* Current Balance */}
        <div className="mt-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Current Balance
          </div>
          <div className="text-2xl font-black tracking-tight text-white font-mono mt-0.5">
            {formatCurrency(account.balance)}
          </div>
        </div>
      </div>

      {/* Footer stats */}
      <div className="mt-5 pt-3 border-t border-white/5 flex items-center justify-between text-xs">
        <span className="text-slate-400">Total Spent</span>
        <span className="font-mono font-medium text-slate-300">
          {monthlyExpense > 0 ? `-${formatCurrency(monthlyExpense)}` : '₱0.00'}
        </span>
      </div>
    </div>
  );
};

