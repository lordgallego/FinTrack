import React from 'react';
import { Wallet, Send, Plus, LogOut, CheckCircle2 } from 'lucide-react';
import { UserProfile } from '../types';
import { isSupabaseConfigured, signInWithGoogle, signOut } from '../lib/supabase';

interface NavbarProps {
  user: UserProfile;
  onOpenAddModal: () => void;
  onOpenTelegramModal: () => void;
  onSignOut: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  onOpenAddModal,
  onOpenTelegramModal,
  onSignOut,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 glass-panel">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        
        {/* Brand / Logo */}
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="FinTrack Logo"
            className="w-10 h-10 rounded-xl object-contain shadow-lg shadow-emerald-500/10 ring-1 ring-white/20 bg-slate-900"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                FinTrack
              </span>
              <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full uppercase tracking-wider">
                PH Accounts
              </span>
            </div>
            <p className="text-[11px] text-slate-400 -mt-0.5 hidden sm:block">
              Landbank • Maribank • GoTyme • Cash
            </p>
          </div>
        </div>

        {/* Action Buttons & Profile */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Telegram Status / Link Button */}
          <button
            onClick={onOpenTelegramModal}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              user?.telegramChatId
                ? 'bg-sky-500/10 border-sky-500/30 text-sky-400 hover:bg-sky-500/20'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-sky-500/40 hover:text-white'
            }`}
          >
            <Send className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">
              {user?.telegramChatId ? 'Telegram Connected' : 'Connect Telegram'}
            </span>
            {user?.telegramChatId && (
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 hidden sm:inline" />
            )}
          </button>

          {/* Quick Add Expense Button */}
          <button
            onClick={onOpenAddModal}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all shadow-md shadow-emerald-500/20 active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Add Entry</span>
          </button>

          {/* User Account / Profile */}
          <div className="flex items-center gap-2 pl-2 border-l border-white/10">
              <img
                src={user.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${user.fullName}`}
                alt={user.fullName}
                className="w-8 h-8 rounded-full ring-2 ring-emerald-500/30 bg-slate-800"
              />
              <div className="hidden md:block text-left">
                <div className="text-xs font-semibold text-slate-200 truncate max-w-[120px]">
                  {user.fullName}
                </div>
                <div className="text-[10px] text-slate-400 truncate max-w-[120px]">
                  {user.email}
                </div>
              </div>
              <button
                onClick={onSignOut}
                title="Sign Out"
                className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-white/5 rounded-lg transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

        </div>
      </div>
    </header>
  );
};

