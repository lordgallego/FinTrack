import { decryptSecret } from '../_lib/gmailCrypto.js';
import {
  GMAIL_FINANCE_SEARCH_QUERY,
  GmailPayloadPart,
  RecurringBillCandidate,
  decodeGmailMessageBody,
  findMatchingRecurringBill,
  matchAccountName,
  parseFinanceEmail,
} from '../_lib/gmailParser.js';
import {
  ApiRequest,
  ApiResponse,
  applyCors,
  isMissingTableError,
  parseJsonBody,
  refreshGoogleAccessToken,
  requireAuthenticatedUser,
} from '../_lib/gmailServer.js';

interface GmailHeader {
  name?: string;
  value?: string;
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  if (!Array.isArray(headers)) return '';
  const target = name.toLowerCase();
  const found = headers.find((h) => String(h.name || '').toLowerCase() === target);
  return String(found?.value || '').trim();
}

function extractDayOfMonth(isoDate: string | null | undefined): number {
  if (!isoDate) return new Date().getUTCDate();
  const parts = isoDate.split('-').map(Number);
  const d = parts[2];
  return d >= 1 && d <= 31 ? d : new Date().getUTCDate();
}

function buildTransactionTimestamp(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return new Date().toISOString();
  const [, y, m, d] = match;
  return new Date(`${y}-${m}-${d}T12:00:00.000Z`).toISOString();
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (applyCors(req, res, 'POST, OPTIONS')) return;

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const auth = await requireAuthenticatedUser(req, res);
  if (!auth) return;

  const { user, admin } = auth;

  try {
    // 1. Load Gmail connection & encrypted refresh token
    const [{ data: conn, error: connErr }, { data: tok, error: tokErr }] =
      await Promise.all([
        admin
          .from('gmail_connections')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle(),
        admin
          .from('gmail_tokens')
          .select('encrypted_refresh_token')
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);

    if (connErr && isMissingTableError(connErr)) {
      res.status(503).json({
        error: 'Gmail tables are not installed yet. Run supabase/schema.sql first.',
        schemaMissing: true,
      });
      return;
    }
    if (tokErr && isMissingTableError(tokErr)) {
      res.status(503).json({
        error: 'Gmail token table is not installed yet. Run supabase/schema.sql first.',
        schemaMissing: true,
      });
      return;
    }
    if (!conn || !tok?.encrypted_refresh_token) {
      res.status(404).json({ error: 'No Gmail account is connected yet.' });
      return;
    }

    // 2. Refresh Google access token
    let accessToken = '';
    try {
      const refreshToken = decryptSecret(String(tok.encrypted_refresh_token));
      accessToken = await refreshGoogleAccessToken(refreshToken);
    } catch (err: any) {
      const msg = err?.message || 'Unable to authenticate with Google Gmail.';
      await admin
        .from('gmail_connections')
        .update({ last_error: msg, updated_at: new Date().toISOString() })
        .eq('user_id', user.id);
      res.status(401).json({ error: msg });
      return;
    }

    // 3. Validate target workspace membership (fall back to personal if removed)
    let workspaceId: string | null = conn.target_workspace_id || null;
    if (workspaceId) {
      const { data: membership } = await admin
        .from('joint_workspace_members')
        .select('workspace_id')
        .eq('workspace_id', workspaceId)
        .eq('user_id', user.id)
        .maybeSingle();
      if (!membership) {
        workspaceId = null;
      }
    }

    // 4. Load accounts, profile name, and existing recurring bills for the target workspace
    const [accountsRes, recurringRes, profileRes] = await Promise.all([
      workspaceId
        ? admin.from('accounts').select('id, name, balance').eq('workspace_id', workspaceId)
        : admin
            .from('accounts')
            .select('id, name, balance')
            .eq('user_id', user.id)
            .is('workspace_id', null),
      workspaceId
        ? admin
            .from('recurring_items')
            .select('id, name, kind, amount, category, account_name, due_day, is_active')
            .eq('workspace_id', workspaceId)
        : admin
            .from('recurring_items')
            .select('id, name, kind, amount, category, account_name, due_day, is_active')
            .eq('user_id', user.id)
            .is('workspace_id', null),
      admin.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    ]);

    const actorName =
      profileRes.data?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'User';

    const accountRows = (accountsRes.data || []) as Array<{
      id: string;
      name: string;
      balance: number | string;
    }>;
    const accountNames = accountRows.map((a) => a.name);
    const accountByName = new Map<string, { id: string; balance: number }>();
    for (const acc of accountRows) {
      accountByName.set(acc.name, {
        id: acc.id,
        balance: Number(acc.balance) || 0,
      });
    }

    const recurringCandidates: RecurringBillCandidate[] = (recurringRes.data || []).map(
      (r: any) => ({
        id: r.id,
        name: r.name,
        kind: (r.kind || 'expense') as 'expense' | 'income',
        amount: Number(r.amount) || 0,
        category: r.category || 'Utilities & Bills',
        accountName: r.account_name,
        dueDay: Number(r.due_day) || 1,
        isActive: r.is_active !== false,
      })
    );

    const defaultAccountName =
      conn.default_account_name && accountNames.includes(conn.default_account_name)
        ? String(conn.default_account_name)
        : null;

    const reqBody = parseJsonBody(req);
    const rescanIgnored = Boolean(reqBody.rescanIgnored);

    // Per-user burst cooldown for background/non-forced syncs
    if (!rescanIgnored && conn.last_synced_at) {
      const lastMs = new Date(conn.last_synced_at).getTime();
      if (Number.isFinite(lastMs) && Date.now() - lastMs < 5000) {
        res.status(200).json({
          ok: true,
          summary: {
            scanned: 0,
            newlyRecorded: 0,
            autoAppliedReceipts: 0,
            autoCreatedBills: 0,
            matchedExistingBills: 0,
            pendingReview: 0,
            ignored: 0,
            lastSyncedAt: conn.last_synced_at,
          },
        });
        return;
      }
    }

    // 5. Query Gmail for up to 40 recent candidate messages
    const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
    listUrl.searchParams.set('maxResults', '40');
    listUrl.searchParams.set('q', GMAIL_FINANCE_SEARCH_QUERY);

    const listResp = await fetch(listUrl.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    });
    const listPayload: any = await listResp.json().catch(() => ({}));
    if (!listResp.ok) {
      const apiErr =
        listPayload?.error?.message || `Gmail API returned HTTP ${listResp.status}.`;
      await admin
        .from('gmail_connections')
        .update({ last_error: apiErr, updated_at: new Date().toISOString() })
        .eq('user_id', user.id);
      res.status(502).json({ error: apiErr });
      return;
    }

    const messageRefs: Array<{ id: string }> = Array.isArray(listPayload.messages)
      ? listPayload.messages.filter((m: any) => m?.id)
      : [];

    const summary = {
      scanned: messageRefs.length,
      newlyRecorded: 0,
      autoAppliedReceipts: 0,
      autoCreatedBills: 0,
      matchedExistingBills: 0,
      pendingReview: 0,
      ignored: 0,
      lastSyncedAt: new Date().toISOString(),
    };

    if (messageRefs.length > 0) {
      const candidateIds = messageRefs.map((m) => m.id);
      const { data: existingRows } = await admin
        .from('gmail_processed_emails')
        .select('id, gmail_message_id, kind')
        .eq('user_id', user.id)
        .in('gmail_message_id', candidateIds);

      const existingByMsgId = new Map<string, { id: string; kind: string }>();
      for (const row of existingRows || []) {
        existingByMsgId.set(String((row as any).gmail_message_id), {
          id: String((row as any).id),
          kind: String((row as any).kind || 'ignored'),
        });
      }

      const refsToProcess = messageRefs.filter((m) => {
        const existing = existingByMsgId.get(m.id);
        if (!existing) return true;
        // Manual Sync Now re-evaluates previously ignored emails after parser updates
        return rescanIgnored && existing.kind === 'ignored';
      });

      for (const ref of refsToProcess) {
        // Strictly validate Gmail message ID format before interpolating into API URL
        if (!/^[A-Za-z0-9_-]{4,64}$/.test(ref.id)) continue;

        const existingRow = existingByMsgId.get(ref.id);
        const msgResp = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
            ref.id
          )}?format=full`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(10000),
          }
        );
        if (!msgResp.ok) continue;

        const msgJson: any = await msgResp.json().catch(() => null);
        if (!msgJson) continue;

        const headers: GmailHeader[] = msgJson?.payload?.headers || [];
        const sender = getHeader(headers, 'From');
        const subject = getHeader(headers, 'Subject');
        const snippet = String(msgJson?.snippet || '');
        const internalDateMs = Number(msgJson?.internalDate) || Date.now();
        const bodyText = decodeGmailMessageBody(msgJson?.payload as GmailPayloadPart);

        const parsed = parseFinanceEmail({
          sender,
          subject,
          snippet,
          bodyText,
          internalDateMs,
        });

        // Skip re-updating unchanged ignored messages during rescan
        if (existingRow && parsed.kind === 'ignored') {
          summary.ignored += 1;
          continue;
        }

        const matchedBill =
          parsed.kind === 'bill' && parsed.amount
            ? findMatchingRecurringBill(parsed.merchant, subject, recurringCandidates)
            : null;

        const initialStatus: 'pending_review' | 'matched_bill' | 'dismissed' =
          parsed.kind === 'ignored' || !parsed.amount
            ? 'dismissed'
            : matchedBill
            ? 'matched_bill'
            : 'pending_review';

        const baseRecordPayload = {
          user_id: user.id,
          gmail_message_id: ref.id,
          kind: parsed.kind,
          status: initialStatus,
          sender: sender.slice(0, 200),
          subject: subject.slice(0, 240),
          merchant: parsed.merchant.slice(0, 120),
          amount: parsed.amount,
          category: parsed.category,
          payment_method: parsed.paymentMethod,
          email_date: parsed.emailDate,
          due_date: parsed.dueDate,
          matched_recurring_id: matchedBill ? matchedBill.id : null,
          created_transaction_id: null as string | null,
          created_recurring_id: null as string | null,
          raw_snippet: parsed.rawSnippet.slice(0, 240),
        };

        // Atomically claim (user_id, gmail_message_id) BEFORE creating transactions/bills
        // or mutating account balances to prevent duplicate side effects under concurrent syncs.
        let claimedId = '';
        if (existingRow) {
          const { data: claimedRows, error: claimErr } = await admin
            .from('gmail_processed_emails')
            .update(baseRecordPayload)
            .eq('id', existingRow.id)
            .eq('user_id', user.id)
            .eq('kind', 'ignored')
            .select('id');

          if (claimErr || !claimedRows || claimedRows.length === 0) {
            continue;
          }
          claimedId = String((claimedRows[0] as any).id);
        } else {
          const { data: claimed, error: claimErr } = await admin
            .from('gmail_processed_emails')
            .insert(baseRecordPayload)
            .select('id')
            .single();

          if (claimErr || !claimed) {
            continue;
          }
          claimedId = String((claimed as any).id);
        }

        summary.newlyRecorded += 1;

        if (parsed.kind === 'ignored' || !parsed.amount) {
          summary.ignored += 1;
          continue;
        }

        if (parsed.kind === 'bill') {
          if (matchedBill) {
            summary.matchedExistingBills += 1;
            continue;
          }

          const targetAccount = matchAccountName(
            parsed.paymentMethod,
            accountNames,
            defaultAccountName
          );
          if (conn.auto_create_bills && targetAccount) {
            const effectiveDate = parsed.dueDate || parsed.emailDate;
            const { data: newRec, error: recInsertErr } = await admin
              .from('recurring_items')
              .insert({
                user_id: user.id,
                ...(workspaceId ? { workspace_id: workspaceId } : {}),
                name: parsed.merchant || subject.slice(0, 48) || 'Auto Bill',
                kind: 'expense',
                amount: parsed.amount,
                account_name: targetAccount,
                category: parsed.category || 'Utilities & Bills',
                recurrence: 'monthly',
                due_day: extractDayOfMonth(effectiveDate),
                start_date: effectiveDate,
                duration_type: 'ongoing',
                completed_occurrences: 0,
                paid_cycles: [],
                skipped_cycles: [],
                notes: `Auto-detected from Gmail: ${subject.slice(0, 120)}`,
                is_active: true,
              })
              .select('id, name, kind, amount, category, account_name, due_day, is_active')
              .single();

            if (!recInsertErr && newRec) {
              await admin
                .from('gmail_processed_emails')
                .update({
                  status: 'applied',
                  created_recurring_id: newRec.id,
                })
                .eq('id', claimedId)
                .eq('user_id', user.id);
              summary.autoCreatedBills += 1;
              recurringCandidates.push({
                id: newRec.id,
                name: newRec.name,
                kind: 'expense',
                amount: Number(newRec.amount) || parsed.amount,
                category: newRec.category,
                accountName: newRec.account_name,
                dueDay: Number(newRec.due_day) || 1,
                isActive: true,
              });
              continue;
            }
          }
          summary.pendingReview += 1;
          continue;
        }

        if (parsed.kind === 'receipt') {
          const targetAccount = matchAccountName(
            parsed.paymentMethod,
            accountNames,
            defaultAccountName
          );

          if (conn.auto_apply_receipts && targetAccount && accountByName.has(targetAccount)) {
            const accEntry = accountByName.get(targetAccount)!;
            const nextBalance = Math.round((accEntry.balance - parsed.amount) * 100) / 100;

            const { data: newTx, error: txInsertErr } = await admin
              .from('transactions')
              .insert({
                user_id: user.id,
                ...(workspaceId ? { workspace_id: workspaceId } : {}),
                actor_name: actorName,
                account_name: targetAccount,
                amount: parsed.amount,
                intent: 'expense',
                category: parsed.category || 'Other',
                notes: `${parsed.merchant} (Gmail auto-receipt)`.slice(0, 200),
                raw_message: `gmail:${ref.id}`,
                created_at: buildTransactionTimestamp(parsed.emailDate),
              })
              .select('id')
              .single();

            if (!txInsertErr && newTx) {
              accEntry.balance = nextBalance;
              await Promise.all([
                admin
                  .from('accounts')
                  .update({ balance: nextBalance })
                  .eq('id', accEntry.id),
                admin
                  .from('gmail_processed_emails')
                  .update({
                    status: 'applied',
                    created_transaction_id: newTx.id,
                  })
                  .eq('id', claimedId)
                  .eq('user_id', user.id),
              ]);
              summary.autoAppliedReceipts += 1;
              continue;
            }
          }
          summary.pendingReview += 1;
        }
      }
    }

    await admin
      .from('gmail_connections')
      .update({
        last_synced_at: summary.lastSyncedAt,
        last_error: null,
        updated_at: summary.lastSyncedAt,
      })
      .eq('user_id', user.id);

    res.status(200).json({ ok: true, summary });
  } catch (err: any) {
    res.status(500).json({
      error: err?.message || 'Gmail sync failed unexpectedly.',
    });
  }
}
