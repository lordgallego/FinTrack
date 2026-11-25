import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { TotalNetWorth } from './components/TotalNetWorth';
import { AccountCard } from './components/AccountCard';
import { AnalyticsSection } from './components/AnalyticsSection';
import { TransactionList } from './components/TransactionList';
import { AddTransactionModal } from './components/AddTransactionModal';
import { EditBalanceModal } from './components/EditBalanceModal';
import { TelegramConnectModal } from './components/TelegramConnectModal';
import { AddAccountModal } from './components/AddAccountModal';
import { RecurringBillsSection } from './components/RecurringBillsSection';
import { AddRecurringModal } from './components/AddRecurringModal';
import { DueConfirmationModal } from './components/DueConfirmationModal';
import { BankLogo } from './components/BankLogo';
import { LoginPage } from './components/LoginPage';
import { SignUpPage } from './components/SignUpPage';
import {
  Account,
  Transaction,
  UserProfile,
  AccountName,
  TransactionIntent,
  RecurringItem,
  RecurringKind,
  PendingOccurrence,
} from './types';
import { supabase, isSupabaseConfigured, signOut, signInWithGoogle } from './lib/supabase';
import { resolveBankOption, DEFAULT_BANK_IDS, PH_BANKS } from './lib/phBanks';
import { formatCurrency } from './lib/formatters';
import {
  getAllPendingOccurrences,
  getCycleDisplayStatus,
  startOfLocalDay,
  toCycleKey,
} from './lib/recurringEngine';
import {
  Shield,
  CheckCircle2,
  Plus,
  CreditCard,
  Database,
  ChevronDown,
  Edit3,
  Trash2,
  RefreshCw,
} from 'lucide-react';

function isMissingSchemaError(err: any): boolean {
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
    msg.includes('could not find the table') ||
    msg.includes('could not find the')
  );
}

function mapDbAccount(a: any): Account {
  const bank = resolveBankOption(a.bank_id || a.name);
  const isDefault =
    typeof a.is_default === 'boolean'
      ? a.is_default
      : DEFAULT_BANK_IDS.includes(bank.id as (typeof DEFAULT_BANK_IDS)[number]);

  return {
    id: a.id,
    name: a.name,
    bankId: a.bank_id || bank.id,
    accountType: a.account_type || bank.category,
    balance: parseFloat(a.balance) || 0,
    currency: a.currency || 'PHP',
    color: a.color || bank.color,
    icon: bank.id,
    last4: a.last4 || null,
    isDefault,
    updatedAt: a.created_at || new Date().toISOString(),
  };
}

function mapDbRecurring(r: any): RecurringItem {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    kind: (r.kind || 'expense') as RecurringKind,
    amount: parseFloat(r.amount) || 0,
    amountMax: r.amount_max != null ? parseFloat(r.amount_max) : null,
    accountName: r.account_name,
    category: r.category || 'Utilities & Bills',
    recurrence: r.recurrence || 'monthly',
    dueDay: Number(r.due_day) || 1,
    secondDueDay: r.second_due_day != null ? Number(r.second_due_day) : null,
    startDate: r.start_date || toCycleKey(startOfLocalDay()),
    durationType: r.duration_type || 'ongoing',
    totalOccurrences: r.total_occurrences != null ? Number(r.total_occurrences) : null,
    completedOccurrences: Number(r.completed_occurrences) || 0,
    endDate: r.end_date || null,
    paidCycles: Array.isArray(r.paid_cycles) ? r.paid_cycles : [],
    skippedCycles: Array.isArray(r.skipped_cycles) ? r.skipped_cycles : [],
    notes: r.notes || '',
    isActive: r.is_active !== false,
    createdAt: r.created_at || new Date().toISOString(),
  };
}

export function App() {
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authView, setAuthView] = useState<'login' | 'signup'>('login');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurringItems, setRecurringItems] = useState<RecurringItem[]>([]);
  const [schemaNotice, setSchemaNotice] = useState<string | null>(null);
  const [isOverflowOpen, setIsOverflowOpen] = useState(false);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalPreset, setAddModalPreset] = useState<{
    intent: TransactionIntent;
    category?: string;
  }>({ intent: 'expense' });
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [isTelegramModalOpen, setIsTelegramModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  // Recurring modal & due confirmation popup states
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [recurringModalKind, setRecurringModalKind] = useState<RecurringKind>('expense');
  const [editingRecurring, setEditingRecurring] = useState<RecurringItem | null>(null);
  const [isDueModalOpen, setIsDueModalOpen] = useState(false);
  const [focusedOccurrence, setFocusedOccurrence] = useState<PendingOccurrence | null>(null);
  const [snoozedKeys, setSnoozedKeys] = useState<string[]>([]);
  const lastAutoPromptKeyRef = useRef<string>('');
  const loadingUserRef = useRef<string | null>(null);
  const overflowDropdownRef = useRef<HTMLDivElement | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Close overflow accounts dropdown when clicking outside
  useEffect(() => {
    if (!isOverflowOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        overflowDropdownRef.current &&
        !overflowDropdownRef.current.contains(event.target as Node)
      ) {
        setIsOverflowOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOverflowOpen]);

  const localRecurringStorageKey = (uid: string) => `fintrack_recurring_${uid}`;

  const saveLocalRecurringFallback = (uid: string, items: RecurringItem[]) => {
    try {
      localStorage.setItem(localRecurringStorageKey(uid), JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  };

  const loadLocalRecurringFallback = (uid: string): RecurringItem[] => {
    try {
      const raw = localStorage.getItem(localRecurringStorageKey(uid));
      return raw ? (JSON.parse(raw) as RecurringItem[]) : [];
    } catch {
      return [];
    }
  };

  const loadUserData = useCallback(
    async (userId: string, userMeta: any, email: string, force = false) => {
      if (!isSupabaseConfigured || !supabase) return;
      if (!force && loadingUserRef.current === userId) return;
      loadingUserRef.current = userId;
      const client = supabase;

      const ensureDefaultAccounts = async (): Promise<Account[]> => {
        const defaultDefs = DEFAULT_BANK_IDS.map((id) => PH_BANKS.find((b) => b.id === id)!);

        const fullRows = defaultDefs.map((b) => ({
          user_id: userId,
          name: b.name,
          bank_id: b.id,
          account_type: b.category,
          balance: 0,
          currency: 'PHP',
          color: b.color,
          is_default: true,
        }));

        const { error: upsertErr } = await client
          .from('accounts')
          .upsert(fullRows, { onConflict: 'user_id,name', ignoreDuplicates: true });

        if (upsertErr) {
          console.warn('Default accounts full upsert error:', upsertErr);
          if (isMissingSchemaError(upsertErr)) {
            setSchemaNotice(
              `Supabase schema cache needs refresh (${upsertErr.code || 'schema'}). Run supabase/schema.sql in SQL Editor, then click Retry Sync.`
            );
            const basicRows = defaultDefs.map((b) => ({
              user_id: userId,
              name: b.name,
              balance: 0,
              currency: 'PHP',
            }));
            await client
              .from('accounts')
              .upsert(basicRows, { onConflict: 'user_id,name', ignoreDuplicates: true });
          }
        }

        const { data: fetched } = await client
          .from('accounts')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: true });

        if (fetched && fetched.length > 0) {
          return fetched.map(mapDbAccount);
        }

        return defaultDefs.map((b) => ({
          id: `local-${b.id}`,
          name: b.name,
          bankId: b.id,
          accountType: b.category,
          balance: 0,
          currency: 'PHP',
          color: b.color,
          icon: b.id,
          isDefault: true,
          updatedAt: new Date().toISOString(),
        }));
      };

      try {
        setSchemaNotice(null);

        // 1. Fetch Profile
        const { data: profile } = await client
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();

        setUser({
          id: userId,
          email: email || '',
          fullName: profile?.full_name || userMeta?.full_name || email?.split('@')[0] || 'User',
          avatarUrl: profile?.avatar_url || userMeta?.avatar_url,
          telegramChatId: profile?.telegram_chat_id || null,
        });

        // 2. Fetch Accounts (and seed Cash, Landbank, GCash, MariBank if empty)
        const { data: dbAccounts } = await client
          .from('accounts')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: true });

        if (dbAccounts && dbAccounts.length > 0) {
          setAccounts(dbAccounts.map(mapDbAccount));
        } else {
          const seeded = await ensureDefaultAccounts();
          setAccounts(seeded);
        }

        // 3. Fetch Transactions
        const { data: dbTx } = await client
          .from('transactions')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (dbTx) {
          const mappedTx: Transaction[] = dbTx.map((t: any) => ({
            id: t.id,
            userId: t.user_id,
            accountName: t.account_name,
            amount: parseFloat(t.amount) || 0,
            intent: t.intent as TransactionIntent,
            category: t.category || 'General',
            notes: t.notes || '',
            rawMessage: t.raw_message || undefined,
            createdAt: t.created_at,
          }));
          setTransactions(mappedTx);
        }

        // 4. Fetch Recurring Bills & Salary Schedules
        const { data: dbRecurring, error: recurringErr } = await client
          .from('recurring_items')
          .select('*')
          .eq('user_id', userId)
          .order('due_day', { ascending: true });

        if (recurringErr) {
          console.warn('recurring_items fetch error:', recurringErr);
          if (isMissingSchemaError(recurringErr)) {
            setSchemaNotice(
              `Supabase hasn't loaded recurring_items yet (${recurringErr.code || 'schema cache'}). Run the latest supabase/schema.sql (includes NOTIFY pgrst, 'reload schema') and click Retry Sync.`
            );
          }
          setRecurringItems(loadLocalRecurringFallback(userId));
        } else if (dbRecurring) {
          setRecurringItems(dbRecurring.map(mapDbRecurring));
        }
      } catch (err) {
        console.error('Error fetching Supabase user data:', err);
      } finally {
        setIsLoadingAuth(false);
        loadingUserRef.current = null;
      }
    },
    []
  );

  // Listen to Supabase Auth State changes & sync database
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsLoadingAuth(false);
      return;
    }
    const client = supabase;

    client.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadUserData(session.user.id, session.user.user_metadata, session.user.email || '');
      } else {
        setUser(null);
        setAccounts([]);
        setTransactions([]);
        setRecurringItems([]);
        setIsLoadingAuth(false);
      }
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return; // Handled by getSession above to prevent race condition
      if (session?.user) {
        loadUserData(session.user.id, session.user.user_metadata, session.user.email || '', true);
        if (event === 'SIGNED_IN') {
          showToast('Signed in successfully!');
        }
      } else {
        setUser(null);
        setAccounts([]);
        setTransactions([]);
        setRecurringItems([]);
        setIsLoadingAuth(false);
      }
    });

    // Realtime subscription for incoming Telegram expenses from Activepieces
    const channel = client
      .channel('schema-db-changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'transactions' },
        (payload: any) => {
          const newRow = payload.new;
          if (newRow) {
            setTransactions((prev) => {
              if (prev.some((t) => t.id === newRow.id)) return prev;
              return [
                {
                  id: newRow.id,
                  userId: newRow.user_id,
                  accountName: newRow.account_name,
                  amount: parseFloat(newRow.amount) || 0,
                  intent: newRow.intent,
                  category: newRow.category || 'General',
                  notes: newRow.notes || '',
                  rawMessage: newRow.raw_message,
                  createdAt: newRow.created_at,
                },
                ...prev,
              ];
            });
            if (newRow.raw_message) {
              showToast(`New ${newRow.intent} of ₱${newRow.amount} received from Telegram!`);
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'accounts' },
        (payload: any) => {
          const updated = payload.new;
          if (updated) {
            setAccounts((prev) =>
              prev.map((acc) =>
                acc.id === updated.id || acc.name === updated.name
                  ? { ...acc, balance: parseFloat(updated.balance) || 0 }
                  : acc
              )
            );
          }
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
      client.removeChannel(channel);
    };
  }, [loadUserData]);

  // Card ordering logic:
  // 1. Cash is ALWAYS first.
  // 2. Remaining accounts sorted by largest balance descending.
  // 3. Maximum of 4 cards displayed directly; any additional cards go into the Overflow dropdown.
  const sortedAccounts = useMemo(() => {
    return [...accounts].sort((a, b) => {
      const aIsCash = a.bankId === 'cash' || a.name.trim().toLowerCase() === 'cash';
      const bIsCash = b.bankId === 'cash' || b.name.trim().toLowerCase() === 'cash';
      if (aIsCash && !bIsCash) return -1;
      if (!aIsCash && bIsCash) return 1;
      if (b.balance !== a.balance) return b.balance - a.balance;
      return a.name.localeCompare(b.name);
    });
  }, [accounts]);

  const visibleAccounts = useMemo(() => sortedAccounts.slice(0, 4), [sortedAccounts]);
  const overflowAccounts = useMemo(() => sortedAccounts.slice(4), [sortedAccounts]);
  const overflowTotalBalance = useMemo(
    () => overflowAccounts.reduce((sum, acc) => sum + acc.balance, 0),
    [overflowAccounts]
  );

  // Compute all due-today or overdue unconfirmed bills & salaries
  const allPendingOccurrences = useMemo(
    () => getAllPendingOccurrences(recurringItems, startOfLocalDay()),
    [recurringItems]
  );

  const activeUnSnoozedPending = useMemo(
    () =>
      allPendingOccurrences.filter(
        (occ) => !snoozedKeys.includes(`${occ.item.id}::${occ.cycleKey}`)
      ),
    [allPendingOccurrences, snoozedKeys]
  );

  // Automatically pop up the Due Confirmation Modal when a due date has passed and hasn't been confirmed
  useEffect(() => {
    if (!user || isLoadingAuth || activeUnSnoozedPending.length === 0) return;
    const signature = activeUnSnoozedPending
      .map((p) => `${p.item.id}:${p.cycleKey}`)
      .join('|');
    if (signature && signature !== lastAutoPromptKeyRef.current) {
      lastAutoPromptKeyRef.current = signature;
      setFocusedOccurrence(null);
      setIsDueModalOpen(true);
    }
  }, [user, isLoadingAuth, activeUnSnoozedPending]);

  // Handler: Add New Account Card (Persisted to Supabase)
  const handleAddAccount = async (data: {
    name: string;
    bankId: string;
    accountType: string;
    balance: number;
    color: string;
    last4?: string;
  }) => {
    if (!user) return;
    const bank = resolveBankOption(data.bankId);
    const optimisticAccount: Account = {
      id: `acc-${Date.now()}`,
      name: data.name,
      bankId: bank.id,
      accountType: data.accountType,
      balance: data.balance,
      currency: 'PHP',
      color: data.color || bank.color,
      icon: bank.id,
      last4: data.last4 || null,
      isDefault: false,
      updatedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      const { data: inserted, error } = await supabase
        .from('accounts')
        .insert({
          user_id: user.id,
          name: data.name,
          bank_id: bank.id,
          account_type: data.accountType,
          balance: data.balance,
          currency: 'PHP',
          color: data.color || bank.color,
          last4: data.last4 || null,
          is_default: false,
        })
        .select('*')
        .single();

      if (error) {
        console.warn('Add account insert error:', error);
        if (error.code === '23505') {
          throw new Error(`An account named "${data.name}" already exists.`);
        }
        if (isMissingSchemaError(error)) {
          setSchemaNotice(
            `Accounts table needs the latest columns (${error.code || 'schema'}). Run supabase/schema.sql and click Retry Sync.`
          );
          const retry = await supabase
            .from('accounts')
            .insert({
              user_id: user.id,
              name: data.name,
              balance: data.balance,
              currency: 'PHP',
            })
            .select('*')
            .single();

          if (retry.data) {
            setAccounts((prev) => [
              ...prev,
              {
                ...optimisticAccount,
                id: retry.data.id,
              },
            ]);
            showToast(`Added ${data.name} account card!`);
            return;
          }
        }
        throw new Error(error.message || 'Could not add account card.');
      }

      if (inserted) {
        setAccounts((prev) => [...prev, mapDbAccount(inserted)]);
        showToast(`Added ${data.name} account card!`);
        return;
      }
    }

    setAccounts((prev) => [...prev, optimisticAccount]);
    showToast(`Added ${data.name} account card!`);
  };

  // Handler: Delete Account Card
  const handleDeleteAccount = async (account: Account) => {
    const confirmed = window.confirm(
      `Remove the "${account.name}" card from your accounts? Past transactions will remain in history.`
    );
    if (!confirmed) return;

    setAccounts((prev) => prev.filter((a) => a.id !== account.id));
    if (isSupabaseConfigured && supabase && user && !account.id.startsWith('local-')) {
      await supabase.from('accounts').delete().eq('id', account.id).eq('user_id', user.id);
    }
    showToast(`Removed ${account.name} card.`);
  };

  // Handler: Add Transaction & Update Account Balance (Persisted to Supabase)
  const handleAddTransaction = async (data: {
    accountName: AccountName;
    amount: number;
    intent: TransactionIntent;
    category: string;
    notes: string;
  }) => {
    const targetAcc = accounts.find((a) => a.name === data.accountName);
    let nextBalance = targetAcc ? targetAcc.balance : 0;

    if (data.intent === 'expense') {
      nextBalance -= data.amount;
    } else if (data.intent === 'income') {
      nextBalance += data.amount;
    } else if (data.intent === 'edit_balance') {
      nextBalance = data.amount;
    }
    nextBalance = Math.round(nextBalance * 100) / 100;

    let createdId = `tx-${Date.now()}`;
    let createdAt = new Date().toISOString();

    if (isSupabaseConfigured && supabase && user) {
      const { data: insertedTx } = await supabase
        .from('transactions')
        .insert({
          user_id: user.id,
          account_name: data.accountName,
          amount: data.amount,
          intent: data.intent,
          category: data.category,
          notes: data.notes,
        })
        .select('*')
        .single();

      if (insertedTx) {
        createdId = insertedTx.id;
        createdAt = insertedTx.created_at;
      }

      if (targetAcc && !targetAcc.id.startsWith('local-')) {
        await supabase
          .from('accounts')
          .update({ balance: nextBalance })
          .eq('id', targetAcc.id)
          .eq('user_id', user.id);
      }
    }

    const newTx: Transaction = {
      id: createdId,
      userId: user?.id,
      accountName: data.accountName,
      amount: data.amount,
      intent: data.intent,
      category: data.category,
      notes: data.notes,
      createdAt,
    };

    setTransactions((prev) => [newTx, ...prev.filter((t) => t.id !== createdId)]);

    setAccounts((prev) =>
      prev.map((acc) =>
        acc.name === data.accountName
          ? { ...acc, balance: nextBalance, updatedAt: new Date().toISOString() }
          : acc
      )
    );

    const actionWord =
      data.intent === 'income'
        ? 'Credited'
        : data.intent === 'edit_balance'
        ? 'Updated'
        : 'Logged';
    showToast(`${actionWord} ₱${data.amount.toLocaleString()} on ${data.accountName}!`);
  };

  // Handler: Direct Balance Edit from Card
  const handleSaveBalance = async (accountId: string, newBalance: number) => {
    const rounded = Math.round(newBalance * 100) / 100;
    const target = accounts.find((a) => a.id === accountId);
    if (!target) return;

    await handleAddTransaction({
      accountName: target.name,
      amount: rounded,
      intent: 'edit_balance',
      category: 'Balance Adjustment',
      notes: `Updated ${target.name} balance manually to ₱${rounded.toLocaleString()}`,
    });
  };

  // Handler: Delete Transaction & Revert Account Balance
  const handleDeleteTransaction = async (id: string) => {
    const target = transactions.find((t) => t.id === id);
    if (!target) return;

    setTransactions((prev) => prev.filter((t) => t.id !== id));

    const matchingAcc = accounts.find((a) => a.name === target.accountName);
    let revertedBalance = matchingAcc ? matchingAcc.balance : 0;

    if (matchingAcc) {
      if (target.intent === 'expense') revertedBalance += target.amount;
      else if (target.intent === 'income') revertedBalance -= target.amount;
      revertedBalance = Math.round(revertedBalance * 100) / 100;

      setAccounts((prev) =>
        prev.map((acc) =>
          acc.id === matchingAcc.id ? { ...acc, balance: revertedBalance } : acc
        )
      );
    }

    if (isSupabaseConfigured && supabase && user) {
      await supabase.from('transactions').delete().eq('id', id).eq('user_id', user.id);
      if (matchingAcc && !matchingAcc.id.startsWith('local-')) {
        await supabase
          .from('accounts')
          .update({ balance: revertedBalance })
          .eq('id', matchingAcc.id)
          .eq('user_id', user.id);
      }
    }

    showToast('Transaction deleted.');
  };

  // Handler: Save (Add / Edit) Recurring Bill or Salary Schedule
  const handleSaveRecurring = async (
    payload: Omit<
      RecurringItem,
      'id' | 'userId' | 'createdAt' | 'completedOccurrences' | 'skippedCycles'
    > & { id?: string }
  ) => {
    if (!user) return;
    const existing = payload.id
      ? recurringItems.find((r) => r.id === payload.id)
      : undefined;

    const dbPayload = {
      user_id: user.id,
      name: payload.name,
      kind: payload.kind,
      amount: payload.amount,
      amount_max: payload.amountMax ?? null,
      account_name: payload.accountName,
      category: payload.category,
      recurrence: payload.recurrence,
      due_day: payload.dueDay,
      second_due_day: payload.secondDueDay ?? null,
      start_date: payload.startDate,
      duration_type: payload.durationType,
      total_occurrences: payload.totalOccurrences ?? null,
      completed_occurrences: existing?.completedOccurrences ?? 0,
      end_date: payload.endDate ?? null,
      paid_cycles: payload.paidCycles,
      skipped_cycles: existing?.skippedCycles ?? [],
      notes: payload.notes || '',
      is_active: payload.isActive,
    };

    let savedItem: RecurringItem | null = null;
    let usedLocalFallback = false;

    if (isSupabaseConfigured && supabase) {
      const res =
        payload.id && !payload.id.startsWith('local-rec-')
          ? await supabase
              .from('recurring_items')
              .update(dbPayload)
              .eq('id', payload.id)
              .eq('user_id', user.id)
              .select('*')
              .single()
          : await supabase.from('recurring_items').insert(dbPayload).select('*').single();

      if (!res.error && res.data) {
        savedItem = mapDbRecurring(res.data);
        setSchemaNotice(null);
      } else if (res.error) {
        console.warn('recurring_items save error:', res.error);
        if (isMissingSchemaError(res.error)) {
          setSchemaNotice(
            `recurring_items table not ready (${res.error.code || 'schema'}). Run supabase/schema.sql and click Retry Sync.`
          );
          usedLocalFallback = true;
        } else {
          throw new Error(res.error.message);
        }
      }
    }

    if (!savedItem) {
      savedItem = {
        id: payload.id || `local-rec-${Date.now()}`,
        userId: user.id,
        name: payload.name,
        kind: payload.kind,
        amount: payload.amount,
        amountMax: payload.amountMax ?? null,
        accountName: payload.accountName,
        category: payload.category,
        recurrence: payload.recurrence,
        dueDay: payload.dueDay,
        secondDueDay: payload.secondDueDay ?? null,
        startDate: payload.startDate,
        durationType: payload.durationType,
        totalOccurrences: payload.totalOccurrences ?? null,
        completedOccurrences: existing?.completedOccurrences ?? 0,
        endDate: payload.endDate ?? null,
        paidCycles: payload.paidCycles,
        skippedCycles: existing?.skippedCycles ?? [],
        notes: payload.notes || '',
        isActive: payload.isActive,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
    }

    setRecurringItems((prev) => {
      const next = payload.id
        ? prev.map((r) => (r.id === payload.id ? savedItem! : r))
        : [...prev, savedItem!];
      if (usedLocalFallback) saveLocalRecurringFallback(user.id, next);
      return next;
    });

    showToast(
      payload.id
        ? `Updated ${payload.name} schedule.`
        : `Saved ${payload.name} (${payload.kind === 'income' ? 'Salary' : 'Bill'}) schedule!`
    );
  };

  // Handler: Delete Recurring Schedule
  const handleDeleteRecurring = async (item: RecurringItem) => {
    if (!user) return;
    const confirmed = window.confirm(`Delete recurring schedule "${item.name}"?`);
    if (!confirmed) return;

    setRecurringItems((prev) => {
      const next = prev.filter((r) => r.id !== item.id);
      if (schemaNotice) saveLocalRecurringFallback(user.id, next);
      return next;
    });

    if (isSupabaseConfigured && supabase && !item.id.startsWith('local-rec-')) {
      await supabase
        .from('recurring_items')
        .delete()
        .eq('id', item.id)
        .eq('user_id', user.id);
    }

    showToast(`Deleted "${item.name}".`);
  };

  // Helper: persist recurring item cycle arrays
  const updateRecurringCycles = async (
    item: RecurringItem,
    updates: {
      paidCycles?: string[];
      skippedCycles?: string[];
      completedOccurrences?: number;
    }
  ) => {
    if (!user) return;
    const nextPaid = updates.paidCycles ?? item.paidCycles;
    const nextSkipped = updates.skippedCycles ?? item.skippedCycles;
    const nextCompleted = updates.completedOccurrences ?? item.completedOccurrences;

    setRecurringItems((prev) => {
      const next = prev.map((r) =>
        r.id === item.id
          ? {
              ...r,
              paidCycles: nextPaid,
              skippedCycles: nextSkipped,
              completedOccurrences: nextCompleted,
            }
          : r
      );
      if (schemaNotice) saveLocalRecurringFallback(user.id, next);
      return next;
    });

    if (isSupabaseConfigured && supabase && !item.id.startsWith('local-rec-')) {
      await supabase
        .from('recurring_items')
        .update({
          paid_cycles: nextPaid,
          skipped_cycles: nextSkipped,
          completed_occurrences: nextCompleted,
        })
        .eq('id', item.id)
        .eq('user_id', user.id);
    }
  };

  // Handler: Confirm Due Bill / Salary Payment from Popup
  const handleConfirmOccurrence = async ({
    occurrence,
    actualAmount,
    accountName,
  }: {
    occurrence: PendingOccurrence;
    actualAmount: number;
    accountName: string;
  }) => {
    const { item, cycleKey } = occurrence;
    const isIncome = item.kind === 'income';

    await handleAddTransaction({
      accountName,
      amount: actualAmount,
      intent: isIncome ? 'income' : 'expense',
      category: item.category,
      notes: isIncome
        ? `${item.name} (Scheduled Payday: ${cycleKey})`
        : `${item.name} (Bill Due: ${cycleKey})`,
    });

    const nextPaid = item.paidCycles.includes(cycleKey)
      ? item.paidCycles
      : [...item.paidCycles, cycleKey];
    const nextCompleted = item.completedOccurrences + 1;

    await updateRecurringCycles(item, {
      paidCycles: nextPaid,
      completedOccurrences: nextCompleted,
    });

    if (focusedOccurrence) {
      setFocusedOccurrence(null);
      setIsDueModalOpen(false);
    } else if (activeUnSnoozedPending.length <= 1) {
      setIsDueModalOpen(false);
    }

    showToast(
      isIncome
        ? `Confirmed ${item.name} (+₱${actualAmount.toLocaleString()}) credited to ${accountName}!`
        : `Confirmed ${item.name} (-₱${actualAmount.toLocaleString()}) paid via ${accountName}!`
    );
  };

  // Handler: Skip cycle without touching balance
  const handleSkipOccurrence = async (occurrence: PendingOccurrence) => {
    const { item, cycleKey } = occurrence;
    const nextSkipped = item.skippedCycles.includes(cycleKey)
      ? item.skippedCycles
      : [...item.skippedCycles, cycleKey];

    await updateRecurringCycles(item, { skippedCycles: nextSkipped });

    if (focusedOccurrence) {
      setFocusedOccurrence(null);
      setIsDueModalOpen(false);
    } else if (activeUnSnoozedPending.length <= 1) {
      setIsDueModalOpen(false);
    }

    showToast(`Skipped ${item.name} for cycle ${cycleKey}.`);
  };

  // Handler: Remind Later (snooze for current session)
  const handleRemindLater = (occurrence: PendingOccurrence) => {
    const key = `${occurrence.item.id}::${occurrence.cycleKey}`;
    setSnoozedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    if (focusedOccurrence) {
      setFocusedOccurrence(null);
      setIsDueModalOpen(false);
    } else if (activeUnSnoozedPending.length <= 1) {
      setIsDueModalOpen(false);
    }
  };

  // Handler: Quick-click on the Remarks / Paid checkbox in the Bills table
  const handleQuickConfirmItem = (item: RecurringItem) => {
    const today = startOfLocalDay();
    const status = getCycleDisplayStatus(item, today);
    const dueDate = status.activeDueDate || today;
    const msPerDay = 1000 * 60 * 60 * 24;
    const diff = Math.max(
      0,
      Math.round(
        (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
          Date.UTC(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate())) /
          msPerDay
      )
    );

    setFocusedOccurrence({
      item,
      cycleKey: status.activeCycleKey,
      dueDate,
      daysPastDue: diff,
    });
    setIsDueModalOpen(true);
  };

  // Handler: Undo paid checkbox for current cycle
  const handleUndoPaidCycle = async (item: RecurringItem, cycleKey: string) => {
    const confirmed = window.confirm(
      `Unmark "${item.name}" as paid for cycle ${cycleKey}? (Note: delete the transaction in Recent Activity if you also want to reverse the balance.)`
    );
    if (!confirmed) return;

    await updateRecurringCycles(item, {
      paidCycles: item.paidCycles.filter((c) => c !== cycleKey),
      completedOccurrences: Math.max(0, item.completedOccurrences - 1),
    });
    showToast(`Unmarked ${item.name} for cycle ${cycleKey}.`);
  };

  // Handler: Update Telegram Chat ID
  const handleUpdateTelegramId = async (chatId: number) => {
    if (user) {
      setUser({ ...user, telegramChatId: chatId });
      if (isSupabaseConfigured && supabase) {
        await supabase
          .from('profiles')
          .update({ telegram_chat_id: chatId })
          .eq('id', user.id);
      }
    }
    showToast(`Linked Telegram Chat ID ${chatId}!`);
  };

  // Handler: Sign Out
  const handleSignOut = async () => {
    await signOut();
    setUser(null);
    setAccounts([]);
    setTransactions([]);
    setRecurringItems([]);
    setSnoozedKeys([]);
    setSchemaNotice(null);
    lastAutoPromptKeyRef.current = '';
    localStorage.removeItem('fintrack_user');
    showToast('Signed out.');
  };

  // Calculate Net Totals
  const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0);
  const totalIncome = transactions
    .filter((t) => t.intent === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.intent === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  // Group expenses & active recurring bills by account to pass into cards
  const accountExpenses: Record<string, number> = {};
  transactions
    .filter((t) => t.intent === 'expense')
    .forEach((t) => {
      accountExpenses[t.accountName] = (accountExpenses[t.accountName] || 0) + t.amount;
    });

  const accountBillsCount: Record<string, number> = {};
  recurringItems
    .filter((r) => r.kind === 'expense' && r.isActive)
    .forEach((r) => {
      accountBillsCount[r.accountName] = (accountBillsCount[r.accountName] || 0) + 1;
    });

  const openAddEntryModal = (intent: TransactionIntent = 'expense', category?: string) => {
    setAddModalPreset({ intent, category });
    setIsAddModalOpen(true);
  };

  const modalPendingQueue = focusedOccurrence
    ? [focusedOccurrence]
    : activeUnSnoozedPending.length > 0
    ? activeUnSnoozedPending
    : allPendingOccurrences;

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-white/10 p-3 shadow-2xl animate-pulse flex items-center justify-center">
          <img src="/logo.png" alt="FinTrack" className="w-full h-full object-contain" />
        </div>
        <p className="text-xs text-slate-400 mt-4 font-medium tracking-wide">
          Connecting to FinTrack Vault...
        </p>
      </div>
    );
  }

  if (!user) {
    if (authView === 'signup') {
      return <SignUpPage onSwitchToLogin={() => setAuthView('login')} />;
    }
    return (
      <LoginPage
        onLogin={signInWithGoogle}
        onSwitchToSignUp={() => setAuthView('signup')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col antialiased">
      {/* Toast message popup */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-xs shadow-2xl flex items-center gap-2 animate-in slide-in-from-bottom duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Top Navigation */}
      <Navbar
        user={user}
        pendingDueCount={allPendingOccurrences.length}
        onOpenDueReview={() => {
          setFocusedOccurrence(null);
          setSnoozedKeys([]);
          setIsDueModalOpen(true);
        }}
        onOpenSalaryModal={() => openAddEntryModal('income', 'Salary')}
        onOpenAddModal={() => openAddEntryModal('expense')}
        onOpenTelegramModal={() => setIsTelegramModalOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* Main Body Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Schema notice (only shown when a genuine missing-table/column error occurs) */}
        {schemaNotice && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Database className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{schemaNotice}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => loadUserData(user.id, { full_name: user.fullName, avatar_url: user.avatarUrl }, user.email, true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/30 transition cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry Sync</span>
              </button>
              <button
                type="button"
                onClick={() => setSchemaNotice(null)}
                className="text-[11px] font-bold text-amber-300/80 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Net Worth & High-level Stats Banner */}
        <TotalNetWorth
          totalBalance={totalBalance}
          totalIncome={totalIncome}
          totalExpense={totalExpense}
          accounts={sortedAccounts}
        />

        {/* Account Cards Grid: Cash always first, then Top 3 Largest Balances (Max 4 cards shown) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-400" />
                <span>
                  Top Account Cards ({visibleAccounts.length} of {sortedAccounts.length})
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Cash is always first, followed by your highest-balance accounts (up to 4 cards)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Overflow Dropdown when user has > 4 accounts */}
              {overflowAccounts.length > 0 && (
                <div className="relative" ref={overflowDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsOverflowOpen((prev) => !prev)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-slate-100 border border-white/15 hover:border-cyan-400/50 transition cursor-pointer shadow-md"
                  >
                    <span>
                      Other Accounts (+{overflowAccounts.length}) •{' '}
                      <span className="font-mono text-emerald-400">
                        {formatCurrency(overflowTotalBalance)}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${
                        isOverflowOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOverflowOpen && (
                    <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-white/15 bg-slate-900/95 backdrop-blur-xl shadow-2xl z-30 overflow-hidden animate-in fade-in duration-150">
                      <div className="px-4 py-3 border-b border-white/10 bg-slate-950/60 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-white">
                            Additional Account Balances
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Cards automatically promote to Top 4 when balance grows
                          </div>
                        </div>
                        <span className="font-mono text-xs font-bold text-emerald-400">
                          {formatCurrency(overflowTotalBalance)}
                        </span>
                      </div>

                      <div className="max-h-72 overflow-y-auto divide-y divide-white/5">
                        {overflowAccounts.map((acc) => (
                          <div
                            key={acc.id}
                            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <BankLogo bankIdOrName={acc.bankId || acc.name} size="sm" />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                                  <span>{acc.name}</span>
                                  {acc.last4 && (
                                    <span className="font-mono text-[10px] text-slate-400">
                                      ••{acc.last4}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {acc.accountType}
                                  {(accountExpenses[acc.name] || 0) > 0 &&
                                    ` • Spent -${formatCurrency(accountExpenses[acc.name])}`}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <div className="font-mono text-xs font-extrabold text-white">
                                  {formatCurrency(acc.balance)}
                                </div>
                              </div>
                              <button
                                type="button"
                                title="Edit Balance"
                                onClick={() => {
                                  setIsOverflowOpen(false);
                                  setEditingAccount(acc);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {!acc.isDefault && (
                                <button
                                  type="button"
                                  title="Remove Card"
                                  onClick={() => handleDeleteAccount(acc)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Add Account Card Button */}
              <button
                type="button"
                onClick={() => setIsAddAccountOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-emerald-500 hover:text-slate-950 text-white border border-white/15 hover:border-emerald-400 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add Account Card</span>
              </button>
            </div>
          </div>

          {/* Strictly max 4 cards displayed in the grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {visibleAccounts.map((acc) => (
              <AccountCard
                key={acc.id}
                account={acc}
                monthlyExpense={accountExpenses[acc.name] || 0}
                upcomingBillsCount={accountBillsCount[acc.name] || 0}
                onEditBalance={(a) => setEditingAccount(a)}
                onDeleteAccount={handleDeleteAccount}
              />
            ))}

            {/* Only show inline dashed Add Card tile when user has fewer than 4 cards */}
            {visibleAccounts.length < 4 && (
              <button
                type="button"
                onClick={() => setIsAddAccountOpen(true)}
                className="min-h-[220px] p-6 rounded-2xl border-2 border-dashed border-white/15 hover:border-emerald-400/60 bg-slate-900/40 hover:bg-emerald-500/[0.06] flex flex-col items-center justify-center gap-3 text-slate-400 hover:text-emerald-300 transition-all group cursor-pointer"
              >
                <div className="w-12 h-12 rounded-2xl bg-white/5 group-hover:bg-emerald-500/20 border border-white/10 group-hover:border-emerald-400/40 flex items-center justify-center transition">
                  <Plus className="w-6 h-6" />
                </div>
                <div className="text-center">
                  <div className="text-sm font-bold text-slate-200 group-hover:text-white">
                    Add Account Card
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    MariBank, BDO, BPI, Maya, GoTyme &amp; 15+ more
                  </div>
                </div>
              </button>
            )}
          </div>
        </section>

        {/* Recurring Bills & Salary Schedule Section */}
        <RecurringBillsSection
          recurringItems={recurringItems}
          accounts={sortedAccounts}
          pendingOccurrences={allPendingOccurrences}
          onAddNew={(kind) => {
            setEditingRecurring(null);
            setRecurringModalKind(kind);
            setIsRecurringModalOpen(true);
          }}
          onEditItem={(item) => {
            setEditingRecurring(item);
            setRecurringModalKind(item.kind);
            setIsRecurringModalOpen(true);
          }}
          onDeleteItem={handleDeleteRecurring}
          onOpenDueReview={() => {
            setFocusedOccurrence(null);
            setSnoozedKeys([]);
            setIsDueModalOpen(true);
          }}
          onQuickConfirmItem={handleQuickConfirmItem}
          onUndoPaidCycle={handleUndoPaidCycle}
          onLogSalaryNow={() => openAddEntryModal('income', 'Salary')}
        />

        {/* Visual Analytics: Spending by Category & Outflow by Account */}
        <AnalyticsSection transactions={transactions} accounts={sortedAccounts} />

        {/* Transactions Table / Activity Feed */}
        <TransactionList
          transactions={transactions}
          accounts={sortedAccounts}
          onDeleteTransaction={handleDeleteTransaction}
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-6 mt-12 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>Supabase Auth &amp; RLS Protected • Activepieces &amp; Telegram Enabled</span>
          </div>
          <div>FinTrack Philippines © 2026</div>
        </div>
      </footer>

      {/* Modals */}
      <AddAccountModal
        isOpen={isAddAccountOpen}
        onClose={() => setIsAddAccountOpen(false)}
        existingAccountNames={accounts.map((a) => a.name)}
        onAddAccount={handleAddAccount}
      />

      <AddTransactionModal
        isOpen={isAddModalOpen}
        accounts={sortedAccounts}
        initialIntent={addModalPreset.intent}
        initialCategory={addModalPreset.category}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddTransaction}
      />

      <EditBalanceModal
        account={editingAccount}
        onClose={() => setEditingAccount(null)}
        onSave={handleSaveBalance}
      />

      <AddRecurringModal
        isOpen={isRecurringModalOpen}
        initialKind={recurringModalKind}
        editingItem={editingRecurring}
        accounts={sortedAccounts}
        onClose={() => {
          setIsRecurringModalOpen(false);
          setEditingRecurring(null);
        }}
        onSave={handleSaveRecurring}
      />

      <DueConfirmationModal
        isOpen={isDueModalOpen}
        pendingItems={modalPendingQueue}
        accounts={sortedAccounts}
        onConfirm={handleConfirmOccurrence}
        onSkip={handleSkipOccurrence}
        onRemindLater={handleRemindLater}
        onCloseAll={() => {
          setFocusedOccurrence(null);
          setIsDueModalOpen(false);
        }}
      />

      <TelegramConnectModal
        isOpen={isTelegramModalOpen}
        onClose={() => setIsTelegramModalOpen(false)}
        user={user}
        onUpdateTelegramId={handleUpdateTelegramId}
      />
    </div>
  );
}

export default App;
