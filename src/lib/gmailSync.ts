import {
  GmailConnection,
  GmailEmailStatus,
  GmailProcessedEmail,
  GmailSyncSummary,
} from '../types';
import { isNativeApp } from './otaUpdater';
import { isSupabaseConfigured, supabase } from './supabase';

function getApiBaseUrl(): string {
  if (isNativeApp()) {
    const configured = (import.meta.env.VITE_SITE_URL || 'https://gastotaka.vercel.app')
      .trim()
      .replace(/\/+$/, '');
    return /^https?:\/\//i.test(configured) ? configured : 'https://gastotaka.vercel.app';
  }
  return '';
}

function isMissingGmailSchemaError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find the table')
  );
}

async function getAccessToken(): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Please sign in again to manage Gmail auto-tracking.');
  }
  return token;
}

async function apiPost<T>(path: string, body: Record<string, any> = {}): Promise<T> {
  const token = await getAccessToken();
  const resp = await fetch(`${getApiBaseUrl()}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(payload?.error || `Request failed (HTTP ${resp.status}).`);
    (err as any).status = resp.status;
    (err as any).schemaMissing = Boolean(payload?.schemaMissing);
    throw err;
  }
  return payload as T;
}

function mapConnection(row: any): GmailConnection {
  return {
    userId: row.user_id,
    gmailAddress: row.gmail_address,
    syncEnabled: row.sync_enabled !== false,
    autoApplyReceipts: row.auto_apply_receipts !== false,
    autoCreateBills: row.auto_create_bills !== false,
    defaultAccountName: row.default_account_name || null,
    targetWorkspaceId: row.target_workspace_id || null,
    lastSyncedAt: row.last_synced_at || null,
    lastError: row.last_error || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProcessedEmail(row: any): GmailProcessedEmail {
  return {
    id: row.id,
    userId: row.user_id,
    gmailMessageId: row.gmail_message_id,
    kind: row.kind || 'ignored',
    status: row.status || 'dismissed',
    sender: row.sender || '',
    subject: row.subject || '',
    merchant: row.merchant || 'Unknown',
    amount: row.amount != null ? Number(row.amount) : null,
    category: row.category || null,
    paymentMethod: row.payment_method || null,
    emailDate: row.email_date || null,
    dueDate: row.due_date || null,
    matchedRecurringId: row.matched_recurring_id || null,
    createdTransactionId: row.created_transaction_id || null,
    createdRecurringId: row.created_recurring_id || null,
    rawSnippet: row.raw_snippet || '',
    createdAt: row.created_at,
  };
}

export interface GmailStateResult {
  connection: GmailConnection | null;
  emails: GmailProcessedEmail[];
  schemaMissing: boolean;
}

export async function fetchGmailState(userId: string): Promise<GmailStateResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { connection: null, emails: [], schemaMissing: false };
  }

  const [connRes, emailsRes] = await Promise.all([
    supabase
      .from('gmail_connections')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('gmail_processed_emails')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(45),
  ]);

  if (
    (connRes.error && isMissingGmailSchemaError(connRes.error)) ||
    (emailsRes.error && isMissingGmailSchemaError(emailsRes.error))
  ) {
    return { connection: null, emails: [], schemaMissing: true };
  }

  return {
    connection: connRes.data ? mapConnection(connRes.data) : null,
    emails: (emailsRes.data || []).map(mapProcessedEmail),
    schemaMissing: false,
  };
}

export async function requestGmailAuthUrl(options?: {
  workspaceId?: string | null;
}): Promise<string> {
  const res = await apiPost<{ url: string }>('/api/gmail/auth-url', {
    platform: isNativeApp() ? 'android' : 'web',
    workspaceId: options?.workspaceId ?? null,
  });
  if (!res?.url) {
    throw new Error('Server did not return a Google authorization URL.');
  }
  return res.url;
}

export async function triggerGmailSync(options?: {
  rescanIgnored?: boolean;
}): Promise<GmailSyncSummary> {
  const res = await apiPost<{ ok: true; summary: GmailSyncSummary }>('/api/gmail/sync', {
    rescanIgnored: Boolean(options?.rescanIgnored),
  });
  return res.summary;
}

export async function disconnectGmailAccount(): Promise<void> {
  await apiPost<{ ok: true }>('/api/gmail/disconnect', {});
}

export async function updateGmailPreferences(
  userId: string,
  patch: Partial<{
    syncEnabled: boolean;
    autoApplyReceipts: boolean;
    autoCreateBills: boolean;
    defaultAccountName: string | null;
    targetWorkspaceId: string | null;
  }>
): Promise<GmailConnection | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const dbPatch: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.syncEnabled !== undefined) dbPatch.sync_enabled = patch.syncEnabled;
  if (patch.autoApplyReceipts !== undefined) {
    dbPatch.auto_apply_receipts = patch.autoApplyReceipts;
  }
  if (patch.autoCreateBills !== undefined) {
    dbPatch.auto_create_bills = patch.autoCreateBills;
  }
  if (patch.defaultAccountName !== undefined) {
    dbPatch.default_account_name = patch.defaultAccountName;
  }
  if (patch.targetWorkspaceId !== undefined) {
    dbPatch.target_workspace_id = patch.targetWorkspaceId;
  }

  const { data, error } = await supabase
    .from('gmail_connections')
    .update(dbPatch)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return data ? mapConnection(data) : null;
}

export async function markGmailEmailStatus(
  userId: string,
  emailId: string,
  status: GmailEmailStatus,
  refs?: {
    createdTransactionId?: string | null;
    createdRecurringId?: string | null;
    matchedRecurringId?: string | null;
  }
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  const patch: Record<string, any> = { status };
  if (refs?.createdTransactionId !== undefined) {
    patch.created_transaction_id = refs.createdTransactionId;
  }
  if (refs?.createdRecurringId !== undefined) {
    patch.created_recurring_id = refs.createdRecurringId;
  }
  if (refs?.matchedRecurringId !== undefined) {
    patch.matched_recurring_id = refs.matchedRecurringId;
  }

  const { error } = await supabase
    .from('gmail_processed_emails')
    .update(patch)
    .eq('id', emailId)
    .eq('user_id', userId);

  if (error) throw error;
}
