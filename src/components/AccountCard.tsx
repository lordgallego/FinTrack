import React from 'react';
import { Edit3, Trash2, Wifi } from 'lucide-react';
import { Account } from '../types';
import { formatCurrency } from '../lib/formatters';
import { resolveBankOption } from '../lib/phBanks';
import { BankLogo } from './BankLogo';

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
  const bank = resolveBankOption(account.bankId || account.name);
  const isCash = bank.id === 'cash';

  return (
    <div
      className={`relative p-5 rounded-2xl border ${bank.borderColor} bg-gradient-to-br ${bank.accentGradient} glass-panel glass-panel-hover flex flex-col justify-between overflow-hidden shadow-xl min-h-[210px] group`}
    >
      {/* Ambient Brand Glow */}
      <div
        className="absolute -top-14 -right-14 w-36 h-36 rounded-full blur-3xl opacity-20 pointer-events-none"
        style={{ backgroundColor: account.color || bank.color }}
      />
      <div
        className="absolute -bottom-16 -left-10 w-32 h-32 rounded-full blur-3xl opacity-10 pointer-events-none"
        style={{ backgroundColor: account.color || bank.color }}
      />

      {/* Top Row: Bank Logo + Name + Actions */}
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-2 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <BankLogo bankIdOrName={account.bankId || account.name} size="md" />
            <div className="min-w-0">
              <h3 className="font-bold text-base text-white tracking-tight truncate">
                {account.name}
              </h3>
              <p className="text-[11px] text-slate-400 font-medium truncate">
                {account.accountType || bank.category}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => onEditBalance(account)}
              title="Calibrate / Edit Balance"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            {onDeleteAccount && !account.isDefault && (
              <button
                onClick={() => onDeleteAccount(account)}
                title="Remove Account Card"
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition opacity-0 group-hover:opacity-100 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Card Chip & Number Row */}
        <div className="flex items-center justify-between mb-3">
          {!isCash ? (
            <div className="flex items-center gap-2">
              {/* Subtle metallic EMV chip */}
              <div className="w-7 h-5 rounded-md bg-gradient-to-br from-amber-200/80 via-amber-400/60 to-amber-600/60 border border-amber-200/40 relative overflow-hidden opacity-85">
                <div className="absolute inset-x-0 top-1/2 h-px bg-amber-950/35" />
                <div className="absolute inset-y-0 left-1/3 w-px bg-amber-950/35" />
                <div className="absolute inset-y-0 right-1/3 w-px bg-amber-950/35" />
              </div>
              <Wifi className="w-3.5 h-3.5 text-slate-400/70 rotate-90" />
            </div>
          ) : (
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
              Wallet
            </span>
          )}

          {account.last4 ? (
            <span className="font-mono text-xs tracking-widest text-slate-300/80">
              •••• {account.last4}
            </span>
          ) : (
            <span className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
              {bank.shortCode} • PHP
            </span>
          )}
        </div>

        {/* Current Balance */}
        <div className="mt-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
            Available Balance
          </div>
          <div className="text-2xl font-black tracking-tight text-white font-mono mt-0.5 truncate">
            {formatCurrency(account.balance)}
          </div>
        </div>
      </div>

      {/* Footer stats */}
      <div className="relative z-10 mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-400">Spent</span>
          {upcomingBillsCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/25">
              {upcomingBillsCount} {upcomingBillsCount === 1 ? 'bill' : 'bills'}
            </span>
          )}
        </div>
        <span className="font-mono font-semibold text-slate-300">
          {monthlyExpense > 0 ? `-${formatCurrency(monthlyExpense)}` : '₱0.00'}
        </span>
      </div>
    </div>
  );
};
