import React from 'react';
import {
  Send,
  LogOut,
  CheckCircle2,
  BellRing,
  Sun,
  Moon,
} from 'lucide-react';
import { UserProfile } from '@/types';
import { ThemeMode, isSafeAvatarUrl } from '@/lib/themes';

interface NavbarProps {
  user: UserProfile;
  themeMode: ThemeMode;
  pendingDueCount: number;
  onToggleThemeMode: () => void;
  onOpenProfileModal: () => void;
  onOpenDueReview: () => void;
  onOpenTelegramModal: () => void;
  onSignOut: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  themeMode,
  pendingDueCount,
  onToggleThemeMode,
  onOpenProfileModal,
  onOpenDueReview,
  onOpenTelegramModal,
  onSignOut,
}) => {
  const safeAvatar = isSafeAvatarUrl(user.avatarUrl) ? user.avatarUrl : null;
  const initials = (user.fullName || user.email || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-white/10 glass-panel">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        {/* Clean Brand Logo */}
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo.png"
            alt="FinTrack"
            className="w-9 h-9 rounded-xl object-contain shadow-sm ring-1 ring-slate-200 dark:ring-white/15 bg-slate-900 shrink-0"
          />
          <span className="font-extrabold text-lg tracking-tight text-slate-900 dark:text-white">
            FinTrack
          </span>
        </div>

        {/* Utility Controls & Profile */}
        <div className="flex items-center gap-2">
          {/* Due Bills Alert Button */}
          {pendingDueCount > 0 && (
            <button
              type="button"
              onClick={onOpenDueReview}
              title="Review due bills"
              className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-100 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-500/25 transition cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5 animate-pulse" />
              <span className="hidden sm:inline">Due ({pendingDueCount})</span>
              <span className="sm:hidden">{pendingDueCount}</span>
            </button>
          )}

          {/* Light / Dark Mode Quick Toggle */}
          <button
            type="button"
            onClick={onToggleThemeMode}
            title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 transition cursor-pointer"
          >
            {themeMode === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          {/* Telegram Button */}
          <button
            type="button"
            onClick={onOpenTelegramModal}
            title="Telegram sync"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
              user?.telegramChatId
                ? 'bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-500/20'
                : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-sky-400/50'
            }`}
          >
            <Send className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
            <span className="hidden md:inline">Telegram</span>
            {user?.telegramChatId && (
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400 hidden md:inline" />
            )}
          </button>

          {/* Clickable Profile & Theme Trigger */}
          <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={onOpenProfileModal}
              title="Profile & Themes"
              className="flex items-center gap-2 p-1 pr-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer"
            >
              {safeAvatar ? (
                <img
                  src={safeAvatar}
                  alt={user.fullName}
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-accent/35 bg-slate-200 dark:bg-slate-800"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-accent/15 text-accent font-bold text-xs flex items-center justify-center ring-2 ring-accent/30">
                  {initials}
                </div>
              )}
              <div className="hidden md:block text-left">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[125px]">
                  {user.fullName}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[125px]">
                  Profile &amp; Theme
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              title="Sign Out"
              className="p-1.5 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
