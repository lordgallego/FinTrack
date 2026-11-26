import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeftRight, Check, ChevronDown, Sun, Moon, User, Users } from 'lucide-react';
import { JointWorkspace, UserProfile } from '@/types';
import { ThemeMode, isSafeAvatarUrl } from '@/lib/themes';

interface NavbarProps {
  user: UserProfile;
  themeMode: ThemeMode;
  pendingDueCount: number;
  jointWorkspaces: JointWorkspace[];
  activeWorkspaceId: string | null;
  incomingPairRequestCount: number;
  onSwitchWorkspace: (workspaceId: string | null) => void;
  onToggleThemeMode: () => void;
  onOpenProfileTab: () => void;
  onOpenDueReview: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  themeMode,
  pendingDueCount,
  jointWorkspaces,
  activeWorkspaceId,
  incomingPairRequestCount,
  onSwitchWorkspace,
  onToggleThemeMode,
  onOpenProfileTab,
  onOpenDueReview,
}) => {
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isSwitcherOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setIsSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isSwitcherOpen]);

  const safeAvatar = isSafeAvatarUrl(user.avatarUrl) ? user.avatarUrl : null;
  const initials = (user.fullName || user.email || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const activeJoint = activeWorkspaceId
    ? jointWorkspaces.find((w) => w.id === activeWorkspaceId) || null
    : null;
  const hasMultipleJoints = jointWorkspaces.length > 1;

  const handleSwapClick = () => {
    if (hasMultipleJoints) {
      setIsSwitcherOpen((prev) => !prev);
      return;
    }
    if (jointWorkspaces.length === 1) {
      onSwitchWorkspace(activeJoint ? null : jointWorkspaces[0].id);
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-white/10 glass-panel pt-[env(safe-area-inset-top)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
        {/* Clean Brand + Active Joint Badge */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <img
            src="/gastotaka-logo.png"
            alt="GastoTaka Logo"
            className="w-8 h-8 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-white/15 shrink-0"
          />
          <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white truncate">
            GastoTaka
          </span>
          {activeJoint && (
            <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-400/30 truncate max-w-[160px]">
              <Users className="w-3 h-3 shrink-0" />
              <span className="truncate">{activeJoint.name}</span>
            </span>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Swap Account Button (visible once paired / member of a joint account) */}
          {jointWorkspaces.length > 0 && (
            <div className="relative" ref={switcherRef}>
              <button
                type="button"
                onClick={handleSwapClick}
                title={
                  activeJoint
                    ? `Currently viewing ${activeJoint.name} — click to swap account`
                    : 'Swap to Joint Account'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold border transition cursor-pointer ${
                  activeJoint
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-600 shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800/90 hover:border-indigo-400 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-white/15'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">{activeJoint ? 'Joint' : 'Swap'}</span>
                <span className="hidden sm:inline">
                  {activeJoint ? 'Swap Account (Joint)' : 'Swap Account'}
                </span>
                {hasMultipleJoints && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      isSwitcherOpen ? 'rotate-180' : ''
                    }`}
                  />
                )}
              </button>

              {hasMultipleJoints && isSwitcherOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 shadow-2xl z-50 overflow-hidden animate-in fade-in duration-150">
                  <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Switch Account Workspace
                  </div>
                  <div className="p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchWorkspace(null);
                        setIsSwitcherOpen(false);
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                        activeWorkspaceId === null
                          ? 'bg-accent/15 text-accent font-bold'
                          : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 font-semibold'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <User className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Personal Account</span>
                      </span>
                      {activeWorkspaceId === null && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>

                    {jointWorkspaces.map((ws) => {
                      const partner = ws.members.find((m) => m.userId !== user.id);
                      const selected = activeWorkspaceId === ws.id;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => {
                            onSwitchWorkspace(ws.id);
                            setIsSwitcherOpen(false);
                          }}
                          className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                            selected
                              ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold'
                              : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 font-semibold'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Users className="w-3.5 h-3.5 shrink-0 text-indigo-500" />
                            <span className="min-w-0">
                              <span className="block truncate">{ws.name}</span>
                              <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400 truncate">
                                {partner ? `with ${partner.fullName}` : 'Solo access'}
                              </span>
                            </span>
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Incoming Pairing Request Notification Pill */}
          {incomingPairRequestCount > 0 && (
            <button
              type="button"
              onClick={onOpenProfileTab}
              title="You have a pending Joint Account pairing request"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-200/70 transition cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {incomingPairRequestCount}{' '}
                <span className="hidden sm:inline">
                  {incomingPairRequestCount === 1 ? 'Invite' : 'Invites'}
                </span>
              </span>
            </button>
          )}

          {pendingDueCount > 0 && (
            <button
              type="button"
              onClick={onOpenDueReview}
              className="px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold bg-amber-100 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 text-amber-800 dark:text-amber-300 hover:bg-amber-200/70 dark:hover:bg-amber-500/25 transition cursor-pointer"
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
            className="flex items-center gap-2 p-1 pr-1.5 sm:pr-2.5 rounded-full hover:bg-slate-100 dark:hover:bg-white/5 border border-transparent hover:border-slate-200 dark:hover:border-white/10 transition cursor-pointer relative"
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
            {incomingPairRequestCount > 0 && (
              <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-950" />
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
