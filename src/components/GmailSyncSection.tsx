import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Loader2,
  Mail,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Unlink,
  X,
} from 'lucide-react';
import {
  Account,
  GmailConnection,
  GmailProcessedEmail,
  JointWorkspace,
} from '@/types';
import { formatCurrency } from '@/lib/formatters';

interface GmailSyncSectionProps {
  connection: GmailConnection | null;
  processedEmails: GmailProcessedEmail[];
  accounts: Account[];
  jointWorkspaces: JointWorkspace[];
  schemaMissing?: boolean;
  isConnecting: boolean;
  isSyncing: boolean;
  onConnect: () => void;
  onSyncNow: () => void;
  onDisconnect: () => void;
  onUpdatePreferences: (
    patch: Partial<{
      syncEnabled: boolean;
      autoApplyReceipts: boolean;
      autoCreateBills: boolean;
      defaultAccountName: string | null;
      targetWorkspaceId: string | null;
    }>
  ) => Promise<void>;
  onApproveEmail: (email: GmailProcessedEmail, accountName: string) => Promise<void>;
  onDismissEmail: (email: GmailProcessedEmail) => Promise<void>;
  onRetrySchemaCheck?: () => void;
}

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Never synced yet';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'Never synced yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getStatusBadge(status: GmailProcessedEmail['status'], kind: GmailProcessedEmail['kind']) {
  if (status === 'matched_bill') {
    return {
      label: 'Matched Bill',
      cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
    };
  }
  if (status === 'applied') {
    return {
      label: kind === 'bill' ? 'Bill Created' : 'Logged',
      cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    };
  }
  if (status === 'pending_review') {
    return {
      label: 'Needs Review',
      cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
    };
  }
  return {
    label: 'Dismissed',
    cls: 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-300/40 dark:border-white/10',
  };
}

export const GmailSyncSection: React.FC<GmailSyncSectionProps> = ({
  connection,
  processedEmails,
  accounts,
  jointWorkspaces,
  schemaMissing = false,
  isConnecting,
  isSyncing,
  onConnect,
  onSyncNow,
  onDisconnect,
  onUpdatePreferences,
  onApproveEmail,
  onDismissEmail,
  onRetrySchemaCheck,
}) => {
  const [selectedAccounts, setSelectedAccounts] = useState<Record<string, string>>({});
  const [busyEmailId, setBusyEmailId] = useState<string | null>(null);
  const [savingPref, setSavingPref] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);

  const pendingEmails = useMemo(
    () =>
      processedEmails.filter(
        (e) => e.kind !== 'ignored' && e.status === 'pending_review'
      ),
    [processedEmails]
  );

  const recentEmails = useMemo(
    () =>
      processedEmails
        .filter((e) => e.kind !== 'ignored' && e.status !== 'pending_review')
        .slice(0, 8),
    [processedEmails]
  );

  const skippedEmails = useMemo(
    () => processedEmails.filter((e) => e.kind === 'ignored').slice(0, 10),
    [processedEmails]
  );

  const fallbackAccountName =
    connection?.defaultAccountName || accounts[0]?.name || '';

  const resolvePickerAccount = (email: GmailProcessedEmail): string => {
    if (selectedAccounts[email.id]) return selectedAccounts[email.id];
    if (email.paymentMethod) {
      const matched = accounts.find((a) =>
        a.name.toLowerCase().includes(email.paymentMethod!.toLowerCase())
      );
      if (matched) return matched.name;
    }
    return fallbackAccountName;
  };

  const handlePrefUpdate = async (
    patch: Partial<{
      syncEnabled: boolean;
      autoApplyReceipts: boolean;
      autoCreateBills: boolean;
      defaultAccountName: string | null;
      targetWorkspaceId: string | null;
    }>
  ) => {
    setSavingPref(true);
    try {
      await onUpdatePreferences(patch);
    } finally {
      setSavingPref(false);
    }
  };

  const handleApprove = async (email: GmailProcessedEmail) => {
    const chosenAccount = resolvePickerAccount(email);
    if (!chosenAccount) return;
    setBusyEmailId(email.id);
    try {
      await onApproveEmail(email, chosenAccount);
    } finally {
      setBusyEmailId(null);
    }
  };

  const handleDismiss = async (email: GmailProcessedEmail) => {
    setBusyEmailId(email.id);
    try {
      await onDismissEmail(email);
    } finally {
      setBusyEmailId(null);
    }
  };

  return (
    <section className="rounded-3xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 backdrop-blur-xl p-5 sm:p-6 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Gmail Bill &amp; Receipt Auto-Tracker
              </h3>
              {connection && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                  <CheckCircle2 className="w-3 h-3" />
                  Connected
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Reads e-receipts and billing statements via read-only Gmail access to match bills,
              create missing schedules, and deduct account balances automatically.
            </p>
          </div>
        </div>

        {connection && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-accent text-accent-fg shadow-sm hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
            >
              {isSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </button>
            <button
              type="button"
              onClick={onDisconnect}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/15 transition cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Disconnect</span>
            </button>
          </div>
        )}
      </div>

      {/* Schema migration notice */}
      {schemaMissing && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Run the updated <code className="font-mono font-bold">supabase/schema.sql</code> in
              your Supabase SQL Editor to enable Gmail auto-tracking tables.
            </span>
          </div>
          {onRetrySchemaCheck && (
            <button
              type="button"
              onClick={onRetrySchemaCheck}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-bold shrink-0 cursor-pointer"
            >
              Retry Check
            </button>
          )}
        </div>
      )}

      {/* Disconnected CTA */}
      {!connection ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-slate-950/40 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Read-only &amp; encrypted on the server
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              GastoTaka requests only <code className="font-mono">gmail.readonly</code> scope to
              check PH bank alerts, e-wallet receipts (GCash, Maya, MariBank, BDO, BPI), and
              utility/telco bills. It cannot send, edit, or delete emails, and tokens are stored
              encrypted with AES-256-GCM.
            </p>
          </div>
          <button
            type="button"
            onClick={onConnect}
            disabled={isConnecting || schemaMissing}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 transition shadow-sm cursor-pointer shrink-0"
          >
            {isConnecting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mail className="w-4 h-4" />
            )}
            {isConnecting ? 'Opening Google...' : 'Connect Gmail'}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Connection meta strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-white/10 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                {connection.gmailAddress}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              Last synced: <span className="font-semibold">{formatRelativeTime(connection.lastSyncedAt)}</span>
            </div>
          </div>

          {/* Last error banner */}
          {connection.lastError && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{connection.lastError}</span>
            </div>
          )}

          {/* Automation Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-2.5 p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-white/10">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Auto-deduct receipt expenses
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Immediately logs matched receipts &amp; reduces account balance.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={connection.autoApplyReceipts}
                  disabled={savingPref}
                  onChange={(e) =>
                    handlePrefUpdate({ autoApplyReceipts: e.target.checked })
                  }
                  className="w-4 h-4 accent-emerald-500 rounded cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer pt-2 border-t border-slate-200/70 dark:border-white/10">
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Auto-create missing bills
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Adds unmatched e-statements to Bills &amp; Salary Schedule.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={connection.autoCreateBills}
                  disabled={savingPref}
                  onChange={(e) =>
                    handlePrefUpdate({ autoCreateBills: e.target.checked })
                  }
                  className="w-4 h-4 accent-emerald-500 rounded cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer pt-2 border-t border-slate-200/70 dark:border-white/10">
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Auto-sync on app open
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Checks Gmail quietly in the background (max once per 15 min).
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={connection.syncEnabled}
                  disabled={savingPref}
                  onChange={(e) => handlePrefUpdate({ syncEnabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 rounded cursor-pointer shrink-0"
                />
              </label>
            </div>

            <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-white/10">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Default Fallback Account
                </label>
                <select
                  value={connection.defaultAccountName || ''}
                  disabled={savingPref}
                  onChange={(e) =>
                    handlePrefUpdate({
                      defaultAccountName: e.target.value || null,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-accent/40"
                >
                  <option value="">Always ask me if card is unclear</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.name}>
                      {acc.name} ({acc.accountType})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                  Used when an email doesn’t explicitly name a bank or e-wallet.
                </p>
              </div>

              {jointWorkspaces.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Target Workspace
                  </label>
                  <select
                    value={connection.targetWorkspaceId || ''}
                    disabled={savingPref}
                    onChange={(e) =>
                      handlePrefUpdate({
                        targetWorkspaceId: e.target.value || null,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-accent/40"
                  >
                    <option value="">Personal Account</option>
                    {jointWorkspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name} (Joint)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Pending Review Queue */}
          {pendingEmails.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Pending Review ({pendingEmails.length})
                </h4>
              </div>
              <div className="space-y-2">
                {pendingEmails.map((email) => {
                  const isBusy = busyEmailId === email.id;
                  const chosenAccount = resolvePickerAccount(email);
                  return (
                    <div
                      key={email.id}
                      className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-500/[0.06] border border-amber-200/80 dark:border-amber-500/25 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 border border-amber-300/60 dark:border-amber-500/30 text-amber-700 dark:text-amber-300">
                              {email.kind === 'bill' ? (
                                <CalendarClock className="w-3 h-3" />
                              ) : (
                                <Receipt className="w-3 h-3" />
                              )}
                              {email.kind === 'bill' ? 'New Bill' : 'Receipt'}
                            </span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {email.merchant}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                            {email.subject}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {email.category || 'Other'}
                            {email.dueDate
                              ? ` · Due ${email.dueDate}`
                              : email.emailDate
                              ? ` · ${email.emailDate}`
                              : ''}
                          </div>
                        </div>
                        <div className="font-mono text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                          {email.amount != null ? formatCurrency(email.amount) : '—'}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <select
                          value={chosenAccount}
                          disabled={isBusy}
                          onChange={(e) =>
                            setSelectedAccounts((prev) => ({
                              ...prev,
                              [email.id]: e.target.value,
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100 sm:max-w-[200px]"
                        >
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.name}>
                              {acc.name}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDismiss(email)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Dismiss
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || !chosenAccount}
                            onClick={() => handleApprove(email)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-60 transition cursor-pointer"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            {email.kind === 'bill' ? 'Add Bill' : 'Log Expense'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Recent Detected Gmail Activity */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recent Gmail Activity
            </h4>
            {recentEmails.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 py-3 px-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-950/30 border border-slate-200/60 dark:border-white/5">
                No processed receipt or bill emails yet. Tap <strong>Sync Now</strong> to scan
                the last 30 days.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/5 rounded-2xl border border-slate-200/70 dark:border-white/10 overflow-hidden bg-white/60 dark:bg-slate-950/30">
                {recentEmails.map((email) => {
                  const badge = getStatusBadge(email.status, email.kind);
                  return (
                    <div
                      key={email.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            {email.merchant}
                          </span>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {email.subject}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {email.amount != null ? formatCurrency(email.amount) : '—'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {email.dueDate ? `Due ${email.dueDate}` : email.emailDate || ''}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {/* Skipped Emails (helpful for checking why an email wasn't matched) */}
          {skippedEmails.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowSkipped((prev) => !prev)}
                className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
              >
                {showSkipped ? 'Hide' : 'Show'} skipped emails ({skippedEmails.length})
              </button>
              {showSkipped && (
                <div className="mt-2 divide-y divide-slate-100 dark:divide-white/5 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-slate-50/60 dark:bg-slate-950/30 overflow-hidden">
                  {skippedEmails.map((email) => (
                    <div key={email.id} className="px-3.5 py-2 text-[11px] space-y-0.5">
                      <div className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {email.subject || '(No subject)'}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        From: {email.sender || email.merchant}
                        {email.emailDate ? ` · ${email.emailDate}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
