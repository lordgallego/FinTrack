import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { UserProfile } from '@/types';
import { ThemeMode, isSafeAvatarUrl } from '@/lib/themes';

interface NavbarProps {
  user: UserProfile;
  themeMode: ThemeMode;
  pendingDueCount: number;
  onToggleThemeMode: () => void;
  onOpenProfileTab: () => void;
  onOpenDueReview: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  themeMode,
  pendingDueCount,
  onToggleThemeMode,
  onOpenProfileTab,
  onOpenDueReview,
}) => {
  const safeAvatar = isSafeAvatarUrl(user.avatarUrl) ? user.avatarUrl : null;
  const initials = (user.fullName || user.email || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-white/10 glass-panel pt-[env(safe-area-inset-top)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
        {/* Clean Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo.png"
            alt="FinTrack"
            className="w-8 h-8 rounded-xl object-contain ring-1 ring-slate-200 dark:ring-white/15 bg-slate-900 shrink-0"
          />
          <span className="font-extrabold text-lg tracking-tight text-slate-900 dark:text-white">
            FinTrack
          </span>
        </div>

        {/* Minimal Right Controls */}
        <div className="flex items-center gap-2.5">
          {pendingDueCount > 0 && (
            <button
              type="button"
              onClick={onOpenDueReview}
              className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-500/25 transition cursor-pointer"
            >
              {pendingDueCount} Due
            </button>
          )}

          <button
            type="button"
            onClick={onToggleThemeMode}
            title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 transition cursor-pointer"
          >
            {themeMode === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenProfileTab}
            title="Profile & Activity"
            className="flex items-center gap-2 p-1 pr-2.5 rounded-full hover:bg-slate-100 dark:hover:bg-white/5 border border-transparent hover:border-slate-200 dark:hover:border-white/10 transition cursor-pointer"
          >
            {safeAvatar ? (
              <img
                src={safeAvatar}
                alt={user.fullName}
                className="w-8 h-8 rounded-full object-cover ring-2 ring-accent/30 bg-slate-200 dark:bg-slate-800"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-accent/15 text-accent font-bold text-xs flex items-center justify-center ring-2 ring-accent/25">
                {initials}
              </div>
            )}
            <span className="hidden sm:inline text-xs font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[130px]">
              {user.fullName}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
