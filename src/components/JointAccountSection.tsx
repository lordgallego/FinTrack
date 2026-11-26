import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Edit3,
  Mail,
  Plus,
  Send,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { JointPairRequest, JointWorkspace, UserProfile } from '@/types';
import { isSafeAvatarUrl } from '@/lib/themes';

interface JointAccountSectionProps {
  user: UserProfile;
  jointWorkspaces: JointWorkspace[];
  activeWorkspaceId: string | null;
  pairRequests: JointPairRequest[];
  schemaNotice?: boolean;
  onRetrySync?: () => void;
  onSendPairRequest: (params: {
    partnerEmail: string;
    workspaceName?: string;
    workspaceId?: string | null;
  }) => Promise<void>;
  onRespondPairRequest: (request: JointPairRequest, accept: boolean) => Promise<void>;
  onCancelPairRequest: (request: JointPairRequest) => Promise<void>;
  onSwitchWorkspace: (workspaceId: string | null) => void;
  onOpenCrossTransfer: (workspaceId: string) => void;
  onRenameWorkspace: (workspaceId: string, nextName: string) => Promise<void>;
  onOptOutWorkspace: (workspace: JointWorkspace) => void;
  onDeleteWorkspace: (workspace: JointWorkspace) => void;
}

function getInitials(nameOrEmail: string): string {
  return (nameOrEmail || 'P')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const JointAccountSection: React.FC<JointAccountSectionProps> = ({
  user,
  jointWorkspaces,
  activeWorkspaceId,
  pairRequests,
  schemaNotice = false,
  onRetrySync,
  onSendPairRequest,
  onRespondPairRequest,
  onCancelPairRequest,
  onSwitchWorkspace,
  onOpenCrossTransfer,
  onRenameWorkspace,
  onOptOutWorkspace,
  onDeleteWorkspace,
}) => {
  const [partnerEmail, setPartnerEmail] = useState('');
  const [workspaceName, setWorkspaceName] = useState('Joint Account');
  const [showNewForm, setShowNewForm] = useState(false);
  const [reinviteWorkspaceId, setReinviteWorkspaceId] = useState<string | null>(null);
  const [reinviteEmail, setReinviteEmail] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const incomingPending = pairRequests.filter(
    (r) => r.status === 'pending' && r.recipientId === user.id
  );
  const outgoingPending = pairRequests.filter(
    (r) => r.status === 'pending' && r.requesterId === user.id
  );

  const handleCreatePairRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedEmail = partnerEmail.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter your partner’s GastoTaka account email address.');
      return;
    }

    setIsSending(true);
    try {
      await onSendPairRequest({
        partnerEmail: trimmedEmail,
        workspaceName: workspaceName.trim() || 'Joint Account',
        workspaceId: null,
      });
      setPartnerEmail('');
      setWorkspaceName('Joint Account');
      setShowNewForm(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not send pairing request.');
    } finally {
      setIsSending(false);
    }
  };

  const handleReinviteSubmit = async (e: React.FormEvent, ws: JointWorkspace) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedEmail = reinviteEmail.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setBusyId(ws.id);
    try {
      await onSendPairRequest({
        partnerEmail: trimmedEmail,
        workspaceName: ws.name,
        workspaceId: ws.id,
      });
      setReinviteEmail('');
      setReinviteWorkspaceId(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not send pairing request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent, wsId: string) => {
    e.preventDefault();
    const clean = renameDraft.trim();
    if (!clean) return;
    setBusyId(wsId);
    setErrorMsg(null);
    try {
      await onRenameWorkspace(wsId, clean);
      setRenamingId(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not rename joint account.');
    } finally {
      setBusyId(null);
    }
  };

  const primaryJoint = jointWorkspaces[0] || null;
  const isInJoint = activeWorkspaceId !== null;

  return (
    <section className="p-4 sm:p-6 rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-sm dark:shadow-2xl space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Joint Account &amp; Partner Pairing
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pair with a spouse or partner by email to manage shared finances with equal access
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {primaryJoint && (
            <button
              type="button"
              onClick={() => onSwitchWorkspace(isInJoint ? null : primaryJoint.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{isInJoint ? 'Swap to Personal' : 'Swap Account'}</span>
            </button>
          )}

          {jointWorkspaces.length > 0 && !showNewForm && (
            <button
              type="button"
              onClick={() => {
                setShowNewForm(true);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 sm:py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Pair Another</span>
            </button>
          )}
        </div>
      </div>

      {schemaNotice && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
          <span>
            Run the updated <code className="font-mono font-bold">supabase/schema.sql</code> in
            your Supabase SQL Editor to enable Joint Account pairing, then click Retry.
          </span>
          {onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-200/70 dark:bg-amber-500/25 hover:bg-amber-200 dark:hover:bg-amber-500/35 text-amber-950 dark:text-amber-100 transition cursor-pointer"
            >
              Retry Sync
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 rounded-lg hover:bg-rose-500/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Incoming Pairing Requests */}
      {incomingPending.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-[11px] uppercase tracking-wider font-bold text-emerald-700 dark:text-emerald-300">
            Incoming Pairing {incomingPending.length === 1 ? 'Request' : 'Requests'} (
            {incomingPending.length})
          </div>
          <div className="space-y-2.5">
            {incomingPending.map((req) => (
              <div
                key={req.id}
                className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 font-extrabold text-xs flex items-center justify-center shrink-0">
                    {getInitials(req.requesterName || req.requesterEmail)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                      <span>{req.requesterName}</span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        ({req.requesterEmail})
                      </span>
                    </div>
                    <p className="text-xs text-emerald-800 dark:text-emerald-200/90 mt-0.5">
                      Invited you to pair on <strong>{req.workspaceName}</strong> with equal
                      access to manage shared finances.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={async () => {
                      setBusyId(req.id);
                      setErrorMsg(null);
                      try {
                        await onRespondPairRequest(req, false);
                      } catch (err: any) {
                        setErrorMsg(err?.message || 'Failed to decline request.');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 transition cursor-pointer disabled:opacity-50"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={async () => {
                      setBusyId(req.id);
                      setErrorMsg(null);
                      try {
                        await onRespondPairRequest(req, true);
                      } catch (err: any) {
                        setErrorMsg(err?.message || 'Failed to accept request.');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{busyId === req.id ? 'Pairing...' : 'Accept & Pair'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Joint Accounts */}
      {jointWorkspaces.length > 0 && (
        <div className="space-y-3">
          {jointWorkspaces.map((ws) => {
            const partner = ws.members.find((m) => m.userId !== user.id) || null;
            const isActive = activeWorkspaceId === ws.id;
            const isRenaming = renamingId === ws.id;
            const isReinviting = reinviteWorkspaceId === ws.id;
            const partnerAvatar =
              partner?.avatarUrl && isSafeAvatarUrl(partner.avatarUrl)
                ? partner.avatarUrl
                : null;

            return (
              <div
                key={ws.id}
                className={`p-4 rounded-2xl border transition space-y-3.5 ${
                  isActive
                    ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-300 dark:border-indigo-400/40'
                    : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200/80 dark:border-white/10'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => handleRenameSubmit(e, ws.id)}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          maxLength={60}
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-accent text-sm font-bold text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={busyId === ws.id}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-accent text-accent-fg cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                          {ws.name}
                        </h3>
                        <button
                          type="button"
                          title="Rename joint account"
                          onClick={() => {
                            setRenamingId(ws.id);
                            setRenameDraft(ws.name);
                          }}
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                            Active View
                          </span>
                        )}
                        {partner ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                            Paired
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                            Solo Access (Unpaired)
                          </span>
                        )}
                      </div>
                    )}

                    {/* Partner Info */}
                    {partner ? (
                      <div className="flex items-center gap-2.5 pt-0.5">
                        {partnerAvatar ? (
                          <img
                            src={partnerAvatar}
                            alt={partner.fullName}
                            className="w-7 h-7 rounded-full object-cover ring-2 ring-emerald-500/30"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] flex items-center justify-center ring-1 ring-emerald-500/30">
                            {getInitials(partner.fullName || partner.email)}
                          </div>
                        )}
                        <div className="text-xs text-slate-600 dark:text-slate-300 min-w-0">
                          Paired with{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {partner.fullName}
                          </strong>{' '}
                          <span className="text-slate-500 dark:text-slate-400">
                            ({partner.email})
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        You currently have solo access to this joint account. You can pair with a
                        partner again anytime, keep using it, or delete it.
                      </p>
                    )}
                  </div>

                  {/* Quick Switch + Cross Transfer */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSwitchWorkspace(isActive ? null : ws.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        isActive
                          ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-white/15 hover:border-accent'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-600 shadow-sm'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>{isActive ? 'Switch to Personal' : 'Swap to Joint'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenCrossTransfer(ws.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/15 transition cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 text-accent" />
                      <span>Transfer Funds</span>
                    </button>
                  </div>
                </div>

                {/* Re-pair inline form for an unpaired solo joint account */}
                {!partner && isReinviting && (
                  <form
                    onSubmit={(e) => handleReinviteSubmit(e, ws)}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="email"
                      required
                      value={reinviteEmail}
                      onChange={(e) => setReinviteEmail(e.target.value)}
                      placeholder="Partner's GastoTaka email address"
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={busyId === ws.id}
                        className="px-3.5 py-2 rounded-lg text-xs font-bold bg-accent hover:bg-accent-hover text-accent-fg transition cursor-pointer disabled:opacity-50"
                      >
                        {busyId === ws.id ? 'Sending...' : 'Send Request'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReinviteWorkspaceId(null);
                          setReinviteEmail('');
                        }}
                        className="px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {/* Flexible Controls: Re-pair (if solo), Opt Out / Stop Pairing, Delete */}
                <div className="pt-2.5 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {partner
                      ? 'Both partners have equal access to cards, bills, transfers & settings.'
                      : 'Solo joint workspace — your data remains safe until you opt out or delete.'}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {!partner && !isReinviting && (
                      <button
                        type="button"
                        onClick={() => {
                          setReinviteWorkspaceId(ws.id);
                          setReinviteEmail('');
                          setErrorMsg(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-accent/15 hover:bg-accent/25 text-accent border border-accent/25 transition cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Pair a Partner</span>
                      </button>
                    )}

                    {partner && (
                      <button
                        type="button"
                        onClick={() => onOptOutWorkspace(ws)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 transition cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>Stop Pairing (Opt Out)</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteWorkspace(ws)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/25 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Joint Account</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Send New Pairing Request Form (always visible if no joint account yet, or toggleable) */}
      {(jointWorkspaces.length === 0 || showNewForm) && (
        <form
          onSubmit={handleCreatePairRequest}
          className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5 text-accent" />
                <span>Send a Pairing Request</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Enter the email your partner uses for GastoTaka. Once they accept, you&apos;ll both
                get a shared Joint Account and a Swap Account toggle.
              </p>
            </div>
            {jointWorkspaces.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-5 relative">
              <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                value={partnerEmail}
                onChange={(e) => setPartnerEmail(e.target.value)}
                placeholder="partner@example.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-accent"
              />
            </div>

            <div className="sm:col-span-4">
              <input
                type="text"
                maxLength={60}
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                placeholder="Joint Account name"
                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-accent"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={isSending}
                className="w-full h-full min-h-[42px] px-4 py-2.5 rounded-xl text-xs font-bold bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg shadow-sm transition cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSending ? 'Sending...' : 'Send Request'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Outgoing Pending Requests */}
      {outgoingPending.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
            Sent Requests Waiting for Acceptance ({outgoingPending.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-white/5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/40 overflow-hidden">
            {outgoingPending.map((req) => (
              <div
                key={req.id}
                className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                    <span className="truncate">{req.recipientName || req.recipientEmail}</span>
                    <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 truncate">
                      ({req.recipientEmail})
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                      Pending
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Joint account: {req.workspaceName}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === req.id}
                  onClick={async () => {
                    setBusyId(req.id);
                    try {
                      await onCancelPairRequest(req);
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/20 transition cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
