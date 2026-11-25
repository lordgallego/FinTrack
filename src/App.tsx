import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { TotalNetWorth } from './components/TotalNetWorth';
import { AccountCard } from './components/AccountCard';
import { TotalBalanceCard } from './components/TotalBalanceCard';
import { AnalyticsSection } from './components/AnalyticsSection';
import { TransactionList } from './components/TransactionList';
import { AddTransactionModal, ScheduledIncomeInput } from './components/AddTransactionModal';
import { TransferModal, TransferPayload } from './components/TransferModal';
import { EditBalanceModal } from './components/EditBalanceModal';
import { TelegramConnectModal } from './components/TelegramConnectModal';
import { AddAccountModal } from './components/AddAccountModal';
import { RecurringBillsSection } from './components/RecurringBillsSection';
import { AddRecurringModal } from './components/AddRecurringModal';
import { DueConfirmationModal } from './components/DueConfirmationModal';
import { ProfilePanel } from './components/ProfilePanel';
import { ConfirmDialog, ConfirmDialogState } from './components/ConfirmDialog';
import {
  SalaryCalculatorModal,
  PayrollSchedulePayload,
} from './components/SalaryCalculatorModal';
import { FloatingTabs, AppTabId } from './components/ui/FloatingTabs';
import { ActionButton } from './components/ui/ActionButton';
import { CubeLoader } from './components/ui/CubeLoader';
import { BankLogo } from './components/BankLogo';
import { LoginPage } from './components/LoginPage';
import { SignUpPage } from './components/SignUpPage';
import {
  Account,
  Transaction,
  UserProfile,
  AccountName,
  TransactionIntent,
  TOTAL_BALANCE_CARD_ID,
  RecurringItem,
  RecurringKind,
  PendingOccurrence,
} from './types';
import { supabase, isSupabaseConfigured, signOut, signInWithGoogle } from './lib/supabase';
import { resolveBankOption, DEFAULT_BANK_IDS, PH_BANKS } from './lib/phBanks';
import { formatCurrency } from './lib/formatters';
import {
  formatTransferNotes,
  parseTransferInfo,
  resolveTransactionIntent,
} from './lib/transfers';
import {
  ThemeMode,
  ThemePalette,
  THEME_PALETTES,
  applyThemeToDocument,
  getStoredThemeMode,
  getStoredThemePalette,
  isSafeAvatarUrl,
} from './lib/themes';
import {
  formatOrdinal,
  getAllPendingOccurrences,
  getCycleDisplayStatus,
  startOfLocalDay,
  toCycleKey,
} from './lib/recurringEngine';
import {
  Plus,
  ChevronDown,
  Edit3,
  Trash2,
  ArrowLeftRight,
  ArrowUpDown,
  Layers,
} from 'lucide-react';

interface CardLayoutState {
  heroId: string;
  order: string[];
}

function isCashAccount(a: Account): boolean {
  return a.bankId === 'cash' || a.name.trim().toLowerCase() === 'cash';
}

function buildDefaultCardLayout(accs: Account[]): CardLayoutState {
  const cashAcc = accs.find(isCashAccount);
  const others = accs
    .filter((a) => !cashAcc || a.id !== cashAcc.id)
    .sort((a, b) => {
      if (b.balance !== a.balance) return b.balance - a.balance;
      return a.name.localeCompare(b.name);
    });

  if (cashAcc) {
    return {
      heroId: cashAcc.id,
      order: [TOTAL_BALANCE_CARD_ID, ...others.map((a) => a.id)],
    };
  }

  return {
    heroId: TOTAL_BALANCE_CARD_ID,
    order: others.map((a) => a.id),
  };
}

function reconcileCardLayout(
  saved: CardLayoutState | null,
  accs: Account[]
): CardLayoutState {
  const defaultLayout = buildDefaultCardLayout(accs);
  if (!saved) return defaultLayout;

  const validIds = new Set<string>([TOTAL_BALANCE_CARD_ID, ...accs.map((a) => a.id)]);
  const heroId = validIds.has(saved.heroId) ? saved.heroId : defaultLayout.heroId;

  const seen = new Set<string>([heroId]);
  const order: string[] = [];

  for (const id of saved.order) {
    if (validIds.has(id) && !seen.has(id)) {
      seen.add(id);
      order.push(id);
    }
  }

  // Ensure Total Balance and all newly added accounts are always represented
  const allDefaultOrder = [defaultLayout.heroId, ...defaultLayout.order];
  for (const id of allDefaultOrder) {
    if (validIds.has(id) && !seen.has(id)) {
      seen.add(id);
      if (id === TOTAL_BALANCE_CARD_ID) {
        order.unshift(id);
      } else {
        order.push(id);
      }
    }
  }

  return { heroId, order };
}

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
  // Always pass both bank_id and account name so legacy rows with bank_id='custom' resolve their real PH bank logo!
  const bank = resolveBankOption(a.bank_id, a.name);
  const isDefault =
    typeof a.is_default === 'boolean'
      ? a.is_default
      : DEFAULT_BANK_IDS.includes(bank.id as (typeof DEFAULT_BANK_IDS)[number]);

  const resolvedAccountType =
    !a.account_type || a.account_type === 'Bank' ? bank.category : a.account_type;

  return {
    id: a.id,
    name: a.name,
    bankId: bank.id,
    accountType: resolvedAccountType,
    balance: parseFloat(a.balance) || 0,
    currency: a.currency || 'PHP',
    color: bank.id !== 'custom' ? bank.color : a.color || bank.color,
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

  // Theme states (Light/Dark + 6 Color Palettes)
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getStoredThemeMode());
  const [themePalette, setThemePalette] = useState<ThemePalette>(() => getStoredThemePalette());

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<AppTabId>('overview');

  // Modal states
  const [isSalaryCalcOpen, setIsSalaryCalcOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [addModalPreset, setAddModalPreset] = useState<{
    intent: TransactionIntent;
    category?: string;
  }>({ intent: 'expense' });
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [isTelegramModalOpen, setIsTelegramModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  // Interchangeable card layout state (Hero slot + ordered grid cards)
  const [cardLayout, setCardLayout] = useState<CardLayoutState | null>(null);
  const [isSwapMode, setIsSwapMode] = useState(false);
  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);

  // Recurring modal & due confirmation popup states
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [recurringModalKind, setRecurringModalKind] = useState<RecurringKind>('expense');
  const [editingRecurring, setEditingRecurring] = useState<RecurringItem | null>(null);
  const [isDueModalOpen, setIsDueModalOpen] = useState(false);
  const [focusedOccurrence, setFocusedOccurrence] = useState<PendingOccurrence | null>(null);
  const [snoozedKeys, setSnoozedKeys] = useState<string[]>([]);
  const lastAutoPromptKeyRef = useRef<string>('');
  const loadingUserRef = useRef<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);
  const overflowDropdownRef = useRef<HTMLDivElement | null>(null);

  // In-app confirmation dialog state (replaces browser window.confirm)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [isConfirmProcessing, setIsConfirmProcessing] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const runConfirmDialog = async () => {
    if (!confirmDialog) return;
    setIsConfirmProcessing(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setIsConfirmProcessing(false);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Apply light/dark class & theme palette immediately
  useEffect(() => {
    applyThemeToDocument(themeMode, themePalette);
  }, [themeMode, themePalette]);

  // Quick toggle light/dark mode and persist to Supabase profile if signed in
  const handleToggleThemeMode = async () => {
    const nextMode: ThemeMode = themeMode === 'dark' ? 'light' : 'dark';
    setThemeMode(nextMode);
    if (user && isSupabaseConfigured && supabase) {
      await supabase
        .from('profiles')
        .update({ theme_mode: nextMode })
        .eq('id', user.id);
    }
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

        if (upsertErr && isMissingSchemaError(upsertErr)) {
          setSchemaNotice(
            'Run supabase/schema.sql in your Supabase SQL Editor, then click Retry Sync.'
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

        // 1. Fetch Profile (including saved avatar & theme preferences)
        const { data: profile } = await client
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();

        const rawAvatar = profile?.avatar_url || userMeta?.avatar_url || null;
        const safeAvatar = isSafeAvatarUrl(rawAvatar) ? rawAvatar : null;

        if (profile?.theme_mode === 'light' || profile?.theme_mode === 'dark') {
          setThemeMode(profile.theme_mode);
        }
        if (
          profile?.theme_palette &&
          THEME_PALETTES.some((p) => p.id === profile.theme_palette)
        ) {
          setThemePalette(profile.theme_palette as ThemePalette);
        }

        setUser({
          id: userId,
          email: email || '',
          fullName: profile?.full_name || userMeta?.full_name || email?.split('@')[0] || 'User',
          avatarUrl: safeAvatar,
          telegramChatId: profile?.telegram_chat_id || null,
          themeMode: profile?.theme_mode || themeMode,
          themePalette: profile?.theme_palette || themePalette,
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
            intent: resolveTransactionIntent(t.intent, t.category),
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
          if (isMissingSchemaError(recurringErr)) {
            setSchemaNotice(
              'Run supabase/schema.sql in your Supabase SQL Editor, then click Retry Sync.'
            );
          }
          setRecurringItems(loadLocalRecurringFallback(userId));
        } else if (dbRecurring) {
          setRecurringItems(dbRecurring.map(mapDbRecurring));
        }
      } catch (err) {
        console.error('Error fetching user data:', err);
      } finally {
        loadedUserIdRef.current = userId;
        setIsLoadingAuth(false);
        loadingUserRef.current = null;
      }
    },
    []
  );

  // Listen to Supabase Auth State changes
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
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
      if (session?.user) {
        // Supabase fires SIGNED_IN when refocusing a browser tab — skip reloading if the same user is already loaded
        if (loadedUserIdRef.current === session.user.id) return;
        loadUserData(session.user.id, session.user.user_metadata, session.user.email || '', true);
        if (event === 'SIGNED_IN') {
          showToast('Signed in.');
        }
      } else {
        loadedUserIdRef.current = null;
        setUser(null);
        setAccounts([]);
        setTransactions([]);
        setRecurringItems([]);
        setIsLoadingAuth(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadUserData]);

  // User-scoped Realtime subscription (strictly filtered to current authenticated user.id!)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !user?.id) return;
    const client = supabase;
    const uid = user.id;

    const channel = client
      .channel(`user-sync-${uid}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'transactions',
          filter: `user_id=eq.${uid}`,
        },
        (payload: any) => {
          const newRow = payload.new;
          if (!newRow || newRow.user_id !== uid) return;
          setTransactions((prev) => {
            if (prev.some((t) => t.id === newRow.id)) return prev;
            return [
              {
                id: newRow.id,
                userId: newRow.user_id,
                accountName: newRow.account_name,
                amount: parseFloat(newRow.amount) || 0,
                intent: resolveTransactionIntent(newRow.intent, newRow.category),
                category: newRow.category || 'General',
                notes: newRow.notes || '',
                rawMessage: newRow.raw_message,
                createdAt: newRow.created_at,
              },
              ...prev,
            ];
          });
          if (newRow.raw_message) {
            showToast(`New ${newRow.intent} of ₱${newRow.amount} from Telegram.`);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'accounts',
          filter: `user_id=eq.${uid}`,
        },
        (payload: any) => {
          const updated = payload.new;
          if (!updated || updated.user_id !== uid) return;
          setAccounts((prev) =>
            prev.map((acc) =>
              acc.id === updated.id || acc.name === updated.name
                ? { ...acc, balance: parseFloat(updated.balance) || 0 }
                : acc
            )
          );
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [user?.id]);

  // Account ordering for selectors/analytics (Cash first, then largest balance)
  const sortedAccounts = useMemo(() => {
    return [...accounts].sort((a, b) => {
      const aIsCash = isCashAccount(a);
      const bIsCash = isCashAccount(b);
      if (aIsCash && !bIsCash) return -1;
      if (!aIsCash && bIsCash) return 1;
      if (b.balance !== a.balance) return b.balance - a.balance;
      return a.name.localeCompare(b.name);
    });
  }, [accounts]);

  // Load persisted interchangeable card layout per user (defaults to Cash in Hero position)
  useEffect(() => {
    if (!user?.id) {
      setCardLayout(null);
      setIsSwapMode(false);
      setSelectedSwapId(null);
      return;
    }
    try {
      const raw = localStorage.getItem(`fintrack_card_layout_v1_${user.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CardLayoutState;
        if (parsed && typeof parsed.heroId === 'string' && Array.isArray(parsed.order)) {
          setCardLayout(parsed);
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }
    setCardLayout(null);
  }, [user?.id]);

  const effectiveCardLayout = useMemo(
    () => reconcileCardLayout(cardLayout, accounts),
    [cardLayout, accounts]
  );

  const featuredAccount = useMemo(
    () =>
      effectiveCardLayout.heroId === TOTAL_BALANCE_CARD_ID
        ? null
        : accounts.find((a) => a.id === effectiveCardLayout.heroId) || null,
    [effectiveCardLayout.heroId, accounts]
  );

  const visibleGridCardIds = useMemo(
    () => effectiveCardLayout.order.slice(0, 4),
    [effectiveCardLayout.order]
  );
  const overflowGridCardIds = useMemo(
    () => effectiveCardLayout.order.slice(4),
    [effectiveCardLayout.order]
  );
  const overflowTotalBalance = useMemo(
    () =>
      overflowGridCardIds.reduce((sum, id) => {
        if (id === TOTAL_BALANCE_CARD_ID) return sum;
        const acc = accounts.find((a) => a.id === id);
        return sum + (acc ? acc.balance : 0);
      }, 0),
    [overflowGridCardIds, accounts]
  );

  const getCardLabel = useCallback(
    (cardId: string) => {
      if (cardId === TOTAL_BALANCE_CARD_ID) return 'Total Balance';
      return accounts.find((a) => a.id === cardId)?.name || 'Card';
    },
    [accounts]
  );

  const persistCardLayout = useCallback(
    (next: CardLayoutState) => {
      setCardLayout(next);
      if (user?.id) {
        try {
          localStorage.setItem(`fintrack_card_layout_v1_${user.id}`, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [user?.id]
  );

  const handleSwapCards = useCallback(
    (idA: string, idB: string) => {
      if (!idA || !idB || idA === idB) return;
      const current = reconcileCardLayout(cardLayout, accounts);
      let nextHeroId = current.heroId;
      const nextOrder = [...current.order];

      if (idA === current.heroId) {
        const idxB = nextOrder.indexOf(idB);
        if (idxB === -1) return;
        nextHeroId = idB;
        nextOrder[idxB] = idA;
      } else if (idB === current.heroId) {
        const idxA = nextOrder.indexOf(idA);
        if (idxA === -1) return;
        nextHeroId = idA;
        nextOrder[idxA] = idB;
      } else {
        const idxA = nextOrder.indexOf(idA);
        const idxB = nextOrder.indexOf(idB);
        if (idxA === -1 || idxB === -1) return;
        [nextOrder[idxA], nextOrder[idxB]] = [nextOrder[idxB], nextOrder[idxA]];
      }

      persistCardLayout({ heroId: nextHeroId, order: nextOrder });
      showToast(`Swapped ${getCardLabel(idA)} with ${getCardLabel(idB)}.`);
    },
    [cardLayout, accounts, persistCardLayout, getCardLabel]
  );

  const handleSwapHeroWith = useCallback(
    (targetCardId: string) => {
      if (targetCardId === effectiveCardLayout.heroId) return;
      handleSwapCards(effectiveCardLayout.heroId, targetCardId);
      setSelectedSwapId(null);
      setIsSwapMode(false);
    },
    [effectiveCardLayout.heroId, handleSwapCards]
  );

  const handleSelectCardInSwapMode = useCallback(
    (cardId: string) => {
      if (!isSwapMode) return;
      if (!selectedSwapId) {
        setSelectedSwapId(cardId);
        return;
      }
      if (selectedSwapId === cardId) {
        setSelectedSwapId(null);
        return;
      }
      handleSwapCards(selectedSwapId, cardId);
      setSelectedSwapId(null);
    },
    [isSwapMode, selectedSwapId, handleSwapCards]
  );

  // Due-today or overdue unconfirmed occurrences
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

  // Handler: Save Profile (Display Name, Avatar Upload/Removal, Light/Dark Mode, Theme Palette)
  const handleSaveProfile = async (updates: {
    fullName: string;
    avatarBlob?: Blob | null;
    avatarDataUrl?: string | null;
    removeAvatar?: boolean;
    themeMode: ThemeMode;
    themePalette: ThemePalette;
  }) => {
    if (!user) return;
    let finalAvatarUrl: string | null = user.avatarUrl || null;

    if (updates.removeAvatar) {
      finalAvatarUrl = null;
      if (isSupabaseConfigured && supabase) {
        await supabase.storage
          .from('avatars')
          .remove([`${user.id}/avatar.jpg`])
          .catch(() => {});
      }
    } else if (updates.avatarBlob || updates.avatarDataUrl) {
      let uploadedPublicUrl: string | null = null;
      if (isSupabaseConfigured && supabase && updates.avatarBlob) {
        const storagePath = `${user.id}/avatar.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from('avatars')
          .upload(storagePath, updates.avatarBlob, {
            upsert: true,
            contentType: 'image/jpeg',
            cacheControl: '3600',
          });

        if (!uploadErr) {
          const { data: urlData } = supabase.storage
            .from('avatars')
            .getPublicUrl(storagePath);
          if (urlData?.publicUrl) {
            uploadedPublicUrl = `${urlData.publicUrl}?t=${Date.now()}`;
          }
        }
      }

      const candidate = uploadedPublicUrl || updates.avatarDataUrl || null;
      if (candidate && isSafeAvatarUrl(candidate)) {
        finalAvatarUrl = candidate;
      }
    }

    setThemeMode(updates.themeMode);
    setThemePalette(updates.themePalette);

    if (isSupabaseConfigured && supabase) {
      const { error: profErr } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          full_name: updates.fullName,
          avatar_url: finalAvatarUrl,
          theme_mode: updates.themeMode,
          theme_palette: updates.themePalette,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (profErr && isMissingSchemaError(profErr)) {
        // Fallback if theme_mode/theme_palette columns haven't been migrated yet
        await supabase.from('profiles').upsert(
          {
            id: user.id,
            full_name: updates.fullName,
            avatar_url: finalAvatarUrl,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      }

      // Keep auth display name in sync (never store large data URIs in JWT metadata)
      await supabase.auth.updateUser({
        data: {
          full_name: updates.fullName,
          ...(finalAvatarUrl && finalAvatarUrl.startsWith('https://')
            ? { avatar_url: finalAvatarUrl }
            : {}),
        },
      });
    }

    setUser((prev) =>
      prev
        ? {
            ...prev,
            fullName: updates.fullName,
            avatarUrl: finalAvatarUrl,
            themeMode: updates.themeMode,
            themePalette: updates.themePalette,
          }
        : prev
    );
    showToast('Profile updated.');
  };

  // Handler: Add New Account Card
  const handleAddAccount = async (data: {
    name: string;
    bankId: string;
    accountType: string;
    balance: number;
    color: string;
    last4?: string;
  }) => {
    if (!user) return;
    const bank = resolveBankOption(data.bankId, data.name);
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
        if (error.code === '23505') {
          throw new Error(`An account named "${data.name}" already exists.`);
        }
        if (isMissingSchemaError(error)) {
          setSchemaNotice(
            'Run supabase/schema.sql in your Supabase SQL Editor, then click Retry Sync.'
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
            setAccounts((prev) => [...prev, { ...optimisticAccount, id: retry.data.id }]);
            showToast(`Added ${data.name}.`);
            return;
          }
        }
        throw new Error(error.message || 'Could not add account card.');
      }

      if (inserted) {
        setAccounts((prev) => [...prev, mapDbAccount(inserted)]);
        showToast(`Added ${data.name}.`);
        return;
      }
    }

    setAccounts((prev) => [...prev, optimisticAccount]);
    showToast(`Added ${data.name}.`);
  };

  // Handler: Delete Account Card (uses in-app confirmation modal)
  const handleDeleteAccount = (account: Account) => {
    setConfirmDialog({
      title: `Remove "${account.name}"?`,
      message:
        'This card will be removed from your accounts list. Past transactions will remain in your activity history.',
      confirmLabel: 'Remove Card',
      variant: 'danger',
      onConfirm: async () => {
        setAccounts((prev) => prev.filter((a) => a.id !== account.id));
        if (isSupabaseConfigured && supabase && user && !account.id.startsWith('local-')) {
          await supabase.from('accounts').delete().eq('id', account.id).eq('user_id', user.id);
        }
        showToast(`Removed ${account.name}.`);
      },
    });
  };

  // Helper: extract previous balance stored inside an edit_balance note (if present)
  const extractPreviousBalanceFromNote = (notes: string): number | null => {
    if (!notes) return null;
    // Matches "₱1,200.00 → ₱5,000.00" or "(was ₱1,200.00)"
    const arrowMatch = notes.match(/₱\s*(-?[\d,]+(?:\.\d+)?)\s*(?:→|->)/);
    if (arrowMatch) {
      const parsed = parseFloat(arrowMatch[1].replace(/,/g, ''));
      if (Number.isFinite(parsed)) return parsed;
    }
    const wasMatch = notes.match(/\(was\s*₱\s*(-?[\d,]+(?:\.\d+)?)\)/i);
    if (wasMatch) {
      const parsed = parseFloat(wasMatch[1].replace(/,/g, ''));
      if (Number.isFinite(parsed)) return parsed;
    }
    return null;
  };

  // Helper: compute what an account's balance becomes after deleting a transaction
  const computeRevertedAccountBalance = (
    target: Transaction,
    matchingAcc: Account,
    allTransactions: Transaction[]
  ): number => {
    let reverted = matchingAcc.balance;

    if (target.intent === 'expense') {
      reverted = matchingAcc.balance + target.amount;
    } else if (target.intent === 'income') {
      reverted = matchingAcc.balance - target.amount;
    } else if (target.intent === 'edit_balance') {
      const prevBal = extractPreviousBalanceFromNote(target.notes);
      if (prevBal !== null) {
        // Undo the exact delta introduced by this balance adjustment
        const delta = target.amount - prevBal;
        reverted = matchingAcc.balance - delta;
      } else {
        // Legacy adjustment without recorded previous balance: replay remaining account history
        const remaining = allTransactions
          .filter((t) => {
            if (t.id === target.id) return false;
            if (t.accountName === target.accountName) return true;
            if (t.intent === 'transfer') {
              const info = parseTransferInfo(t);
              return info.toAccount === target.accountName;
            }
            return false;
          })
          .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

        let reconstructed = 0;
        for (const tx of remaining) {
          if (tx.intent === 'edit_balance') reconstructed = tx.amount;
          else if (tx.intent === 'income') reconstructed += tx.amount;
          else if (tx.intent === 'expense') reconstructed -= tx.amount;
          else if (tx.intent === 'transfer') {
            const info = parseTransferInfo(tx);
            if (info.fromAccount === target.accountName) reconstructed -= tx.amount;
            if (info.toAccount === target.accountName) reconstructed += tx.amount;
          }
        }
        reverted = reconstructed;
      }
    }

    return Math.round(reverted * 100) / 100;
  };

  // Handler: Add Transaction & Update Account Balance
  const handleAddTransaction = async (data: {
    accountName: AccountName;
    amount: number;
    intent: TransactionIntent;
    category: string;
    notes: string;
    entryDate?: string;
  }) => {
    const targetAcc = accounts.find((a) => a.name === data.accountName);
    const previousBalance = targetAcc ? targetAcc.balance : 0;
    let nextBalance = previousBalance;

    if (data.intent === 'expense') {
      nextBalance -= data.amount;
    } else if (data.intent === 'income') {
      nextBalance += data.amount;
    } else if (data.intent === 'edit_balance') {
      nextBalance = data.amount;
    }
    nextBalance = Math.round(nextBalance * 100) / 100;

    // For edit_balance entries, preserve previous balance in notes so deleting cleanly reverts it
    let finalNotes = data.notes;
    if (data.intent === 'edit_balance' && extractPreviousBalanceFromNote(finalNotes) === null) {
      const trimmed = finalNotes.trim();
      finalNotes = trimmed
        ? `${trimmed} (was ${formatCurrency(previousBalance)})`
        : `Adjusted ${data.accountName}: ${formatCurrency(previousBalance)} → ${formatCurrency(nextBalance)}`;
    }

    let createdId = `tx-${Date.now()}`;
    let createdAt = new Date().toISOString();
    if (data.entryDate) {
      const [y, m, d] = data.entryDate.split('-').map(Number);
      if (y && m && d) {
        createdAt = new Date(y, m - 1, d, 12, 0, 0).toISOString();
      }
    }

    if (isSupabaseConfigured && supabase && user) {
      const { data: insertedTx } = await supabase
        .from('transactions')
        .insert({
          user_id: user.id,
          account_name: data.accountName,
          amount: data.amount,
          intent: data.intent,
          category: data.category,
          notes: finalNotes,
          created_at: createdAt,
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
      notes: finalNotes,
      createdAt,
    };

    setTransactions((prev) =>
      [newTx, ...prev.filter((t) => t.id !== createdId)].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
    );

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
    showToast(`${actionWord} ₱${data.amount.toLocaleString()} on ${data.accountName}.`);
  };

  // Handler: Transfer Funds Between Two Accounts
  const handleTransferFunds = async (payload: TransferPayload) => {
    const fromAcc = accounts.find((a) => a.name === payload.fromAccountName);
    const toAcc = accounts.find((a) => a.name === payload.toAccountName);
    if (!fromAcc || !toAcc || fromAcc.id === toAcc.id) {
      throw new Error('Select two different accounts to transfer funds.');
    }

    const cleanAmount = Math.round(payload.amount * 100) / 100;
    const cleanFee = Math.round(Math.max(0, payload.fee) * 100) / 100;
    const nextFromBalance = Math.round((fromAcc.balance - cleanAmount - cleanFee) * 100) / 100;
    const nextToBalance = Math.round((toAcc.balance + cleanAmount) * 100) / 100;

    let createdAt = new Date().toISOString();
    if (payload.entryDate) {
      const [y, m, d] = payload.entryDate.split('-').map(Number);
      if (y && m && d) {
        createdAt = new Date(y, m - 1, d, 12, 0, 0).toISOString();
      }
    }

    const transferNotes = formatTransferNotes(fromAcc.name, toAcc.name, payload.notes);
    let transferTxId = `tx-trf-${Date.now()}`;
    let transferCreatedAt = createdAt;
    let feeTx: Transaction | null = null;

    if (isSupabaseConfigured && supabase && user) {
      // Try native intent='transfer' first; gracefully fall back to edit_balance + category='Transfer'
      // if the live DB check constraint hasn't been migrated yet (hydrates back as 'transfer' seamlessly!)
      let insertedRow: any = null;
      const primaryInsert = await supabase
        .from('transactions')
        .insert({
          user_id: user.id,
          account_name: fromAcc.name,
          amount: cleanAmount,
          intent: 'transfer',
          category: 'Transfer',
          notes: transferNotes,
          created_at: createdAt,
        })
        .select('*')
        .single();

      if (!primaryInsert.error && primaryInsert.data) {
        insertedRow = primaryInsert.data;
      } else {
        const fallbackInsert = await supabase
          .from('transactions')
          .insert({
            user_id: user.id,
            account_name: fromAcc.name,
            amount: cleanAmount,
            intent: 'edit_balance',
            category: 'Transfer',
            notes: transferNotes,
            created_at: createdAt,
          })
          .select('*')
          .single();

        if (!fallbackInsert.error && fallbackInsert.data) {
          insertedRow = fallbackInsert.data;
        }
      }

      if (insertedRow) {
        transferTxId = insertedRow.id;
        transferCreatedAt = insertedRow.created_at;
      }

      // Optional transfer fee logged as a real expense on the source account
      if (cleanFee > 0) {
        const feeNotes = `Transfer fee: ${fromAcc.name} → ${toAcc.name}`;
        let feeId = `tx-fee-${Date.now() + 1}`;
        let feeCreatedAt = createdAt;

        const { data: insertedFee } = await supabase
          .from('transactions')
          .insert({
            user_id: user.id,
            account_name: fromAcc.name,
            amount: cleanFee,
            intent: 'expense',
            category: 'Bank & Transfer Fees',
            notes: feeNotes,
            created_at: createdAt,
          })
          .select('*')
          .single();

        if (insertedFee) {
          feeId = insertedFee.id;
          feeCreatedAt = insertedFee.created_at;
        }

        feeTx = {
          id: feeId,
          userId: user.id,
          accountName: fromAcc.name,
          amount: cleanFee,
          intent: 'expense',
          category: 'Bank & Transfer Fees',
          notes: feeNotes,
          createdAt: feeCreatedAt,
        };
      }

      if (!fromAcc.id.startsWith('local-')) {
        await supabase
          .from('accounts')
          .update({ balance: nextFromBalance })
          .eq('id', fromAcc.id)
          .eq('user_id', user.id);
      }
      if (!toAcc.id.startsWith('local-')) {
        await supabase
          .from('accounts')
          .update({ balance: nextToBalance })
          .eq('id', toAcc.id)
          .eq('user_id', user.id);
      }
    } else if (cleanFee > 0) {
      feeTx = {
        id: `tx-fee-${Date.now() + 1}`,
        userId: user?.id,
        accountName: fromAcc.name,
        amount: cleanFee,
        intent: 'expense',
        category: 'Bank & Transfer Fees',
        notes: `Transfer fee: ${fromAcc.name} → ${toAcc.name}`,
        createdAt,
      };
    }

    const transferTx: Transaction = {
      id: transferTxId,
      userId: user?.id,
      accountName: fromAcc.name,
      amount: cleanAmount,
      intent: 'transfer',
      category: 'Transfer',
      notes: transferNotes,
      createdAt: transferCreatedAt,
    };

    const addedEntries = feeTx ? [transferTx, feeTx] : [transferTx];
    const addedIds = new Set(addedEntries.map((e) => e.id));

    setTransactions((prev) =>
      [...addedEntries, ...prev.filter((t) => !addedIds.has(t.id))].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
    );

    const nowIso = new Date().toISOString();
    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id === fromAcc.id) {
          return { ...acc, balance: nextFromBalance, updatedAt: nowIso };
        }
        if (acc.id === toAcc.id) {
          return { ...acc, balance: nextToBalance, updatedAt: nowIso };
        }
        return acc;
      })
    );

    showToast(
      cleanFee > 0
        ? `Transferred ${formatCurrency(cleanAmount)} from ${fromAcc.name} → ${toAcc.name} (+${formatCurrency(cleanFee)} fee).`
        : `Transferred ${formatCurrency(cleanAmount)} from ${fromAcc.name} → ${toAcc.name}.`
    );
  };

  // Handler: Schedule a future salary deposit (e.g. logged 1 week before payday)
  const handleScheduleFutureIncome = async (data: ScheduledIncomeInput) => {
    const [, , dayPart] = data.depositDate.split('-').map(Number);
    const dueDay = Math.min(31, Math.max(1, dayPart || 1));

    await handleSaveRecurring({
      name: data.name,
      kind: 'income',
      amount: data.amount,
      amountMax: null,
      accountName: data.accountName,
      category: data.category || 'Salary',
      recurrence: data.repeatMonthly ? 'monthly' : 'one_time',
      dueDay,
      secondDueDay: null,
      startDate: data.depositDate,
      durationType: data.repeatMonthly ? 'ongoing' : 'fixed_count',
      totalOccurrences: data.repeatMonthly ? null : 1,
      endDate: null,
      paidCycles: [],
      notes: data.notes,
      isActive: true,
    });

    const formatted = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
    }).format(new Date(`${data.depositDate}T12:00:00`));
    showToast(
      `Scheduled ₱${data.amount.toLocaleString()} to ${data.accountName} for ${formatted}.`
    );
  };

  // Handler: Schedule computed net salary deposits from Payroll Calculator
  const handleSchedulePayroll = async (payload: PayrollSchedulePayload) => {
    const today = startOfLocalDay();
    const firstOfMonthStr = toCycleKey(new Date(today.getFullYear(), today.getMonth(), 1));

    if (payload.mode === 'next_cutoff_only') {
      const [, , d] = payload.nextDepositDate.split('-').map(Number);
      await handleSaveRecurring({
        name: payload.nextDepositLabel,
        kind: 'income',
        amount: payload.cutoff1Net,
        amountMax: null,
        accountName: payload.accountName,
        category: 'Salary',
        recurrence: 'one_time',
        dueDay: Math.min(31, Math.max(1, d || 1)),
        secondDueDay: null,
        startDate: payload.nextDepositDate,
        durationType: 'fixed_count',
        totalOccurrences: 1,
        endDate: null,
        paidCycles: [],
        notes: payload.summaryNote,
        isActive: true,
      });
      showToast(
        `Scheduled next deposit (${formatCurrency(payload.cutoff1Net)}) to ${payload.accountName}.`
      );
      return;
    }

    if (payload.payFrequency === 'monthly') {
      await handleSaveRecurring({
        name: 'Monthly Salary (Net)',
        kind: 'income',
        amount: payload.monthlyNet,
        amountMax: null,
        accountName: payload.accountName,
        category: 'Salary',
        recurrence: 'monthly',
        dueDay: payload.day1,
        secondDueDay: null,
        startDate: firstOfMonthStr,
        durationType: 'ongoing',
        totalOccurrences: null,
        endDate: null,
        paidCycles: [],
        notes: payload.summaryNote,
        isActive: true,
      });
      showToast(`Scheduled monthly net salary to ${payload.accountName}.`);
      return;
    }

    // Semi-monthly: if both cutoffs have the same net pay, create 1 semi-monthly entry;
    // otherwise create 2 separate monthly entries so each cutoff reflects its exact deposit amount!
    if (Math.abs(payload.cutoff1Net - payload.cutoff2Net) < 0.01) {
      await handleSaveRecurring({
        name: 'Bi-Monthly Salary (Net)',
        kind: 'income',
        amount: payload.cutoff1Net,
        amountMax: null,
        accountName: payload.accountName,
        category: 'Salary',
        recurrence: 'semi_monthly',
        dueDay: payload.day1,
        secondDueDay: payload.day2,
        startDate: firstOfMonthStr,
        durationType: 'ongoing',
        totalOccurrences: null,
        endDate: null,
        paidCycles: [],
        notes: payload.summaryNote,
        isActive: true,
      });
    } else {
      await handleSaveRecurring({
        name: `Salary (${formatOrdinal(payload.day1)} Cutoff)`,
        kind: 'income',
        amount: payload.cutoff1Net,
        amountMax: null,
        accountName: payload.accountName,
        category: 'Salary',
        recurrence: 'monthly',
        dueDay: payload.day1,
        secondDueDay: null,
        startDate: firstOfMonthStr,
        durationType: 'ongoing',
        totalOccurrences: null,
        endDate: null,
        paidCycles: [],
        notes: payload.summaryNote,
        isActive: true,
      });
      await handleSaveRecurring({
        name: `Salary (${formatOrdinal(payload.day2)} Cutoff)`,
        kind: 'income',
        amount: payload.cutoff2Net,
        amountMax: null,
        accountName: payload.accountName,
        category: 'Salary',
        recurrence: 'monthly',
        dueDay: payload.day2,
        secondDueDay: null,
        startDate: firstOfMonthStr,
        durationType: 'ongoing',
        totalOccurrences: null,
        endDate: null,
        paidCycles: [],
        notes: payload.summaryNote,
        isActive: true,
      });
    }
    showToast(`Scheduled bi-monthly net salary deposits to ${payload.accountName}.`);
  };

  // Handler: Direct Balance Edit
  const handleSaveBalance = async (accountId: string, newBalance: number) => {
    const rounded = Math.round(newBalance * 100) / 100;
    const target = accounts.find((a) => a.id === accountId);
    if (!target) return;

    await handleAddTransaction({
      accountName: target.name,
      amount: rounded,
      intent: 'edit_balance',
      category: 'Balance Adjustment',
      notes: `Adjusted ${target.name}: ${formatCurrency(target.balance)} → ${formatCurrency(rounded)}`,
    });
  };

  // Handler: Delete Transaction & Revert Balance (handles expense, income, transfer, AND edit_balance!)
  const handleDeleteTransaction = (id: string) => {
    const target = transactions.find((t) => t.id === id);
    if (!target) return;

    if (target.intent === 'transfer') {
      const info = parseTransferInfo(target);
      const fromAcc = accounts.find((a) => a.name === info.fromAccount);
      const toAcc = info.toAccount ? accounts.find((a) => a.name === info.toAccount) : undefined;
      const revertedFrom = fromAcc ? Math.round((fromAcc.balance + target.amount) * 100) / 100 : null;
      const revertedTo = toAcc ? Math.round((toAcc.balance - target.amount) * 100) / 100 : null;

      const revertSummaryParts: string[] = [];
      if (fromAcc && revertedFrom !== null) {
        revertSummaryParts.push(
          `${fromAcc.name}: ${formatCurrency(fromAcc.balance)} → ${formatCurrency(revertedFrom)}`
        );
      }
      if (toAcc && revertedTo !== null) {
        revertSummaryParts.push(
          `${toAcc.name}: ${formatCurrency(toAcc.balance)} → ${formatCurrency(revertedTo)}`
        );
      }

      setConfirmDialog({
        title: 'Reverse Transfer?',
        message: `Delete transfer of ${formatCurrency(target.amount)} (${
          info.fromAccount
        }${info.toAccount ? ` → ${info.toAccount}` : ''})?${
          revertSummaryParts.length > 0 ? ` ${revertSummaryParts.join(' · ')}.` : ''
        }`,
        confirmLabel: 'Delete & Reverse',
        variant: 'danger',
        onConfirm: async () => {
          setTransactions((prev) => prev.filter((t) => t.id !== id));

          const nowIso = new Date().toISOString();
          setAccounts((prev) =>
            prev.map((acc) => {
              if (fromAcc && acc.id === fromAcc.id && revertedFrom !== null) {
                return { ...acc, balance: revertedFrom, updatedAt: nowIso };
              }
              if (toAcc && acc.id === toAcc.id && revertedTo !== null) {
                return { ...acc, balance: revertedTo, updatedAt: nowIso };
              }
              return acc;
            })
          );

          if (isSupabaseConfigured && supabase && user) {
            await supabase.from('transactions').delete().eq('id', id).eq('user_id', user.id);
            if (fromAcc && revertedFrom !== null && !fromAcc.id.startsWith('local-')) {
              await supabase
                .from('accounts')
                .update({ balance: revertedFrom })
                .eq('id', fromAcc.id)
                .eq('user_id', user.id);
            }
            if (toAcc && revertedTo !== null && !toAcc.id.startsWith('local-')) {
              await supabase
                .from('accounts')
                .update({ balance: revertedTo })
                .eq('id', toAcc.id)
                .eq('user_id', user.id);
            }
          }

          showToast('Transfer reversed and balances updated.');
        },
      });
      return;
    }

    const matchingAcc = accounts.find((a) => a.name === target.accountName);
    const previewReverted = matchingAcc
      ? computeRevertedAccountBalance(target, matchingAcc, transactions)
      : null;

    const revertNote =
      matchingAcc && previewReverted !== null
        ? ` ${target.accountName} balance will update from ${formatCurrency(
            matchingAcc.balance
          )} to ${formatCurrency(previewReverted)}.`
        : '';

    setConfirmDialog({
      title: 'Delete Entry?',
      message: `Remove "${target.notes || target.category}" (${formatCurrency(
        target.amount
      )}) from ${target.accountName}?${revertNote}`,
      confirmLabel: 'Delete Entry',
      variant: 'danger',
      onConfirm: async () => {
        const nextBalance = matchingAcc
          ? computeRevertedAccountBalance(target, matchingAcc, transactions)
          : null;

        setTransactions((prev) => prev.filter((t) => t.id !== id));

        if (matchingAcc && nextBalance !== null) {
          setAccounts((prev) =>
            prev.map((acc) =>
              acc.id === matchingAcc.id
                ? { ...acc, balance: nextBalance, updatedAt: new Date().toISOString() }
                : acc
            )
          );
        }

        if (isSupabaseConfigured && supabase && user) {
          await supabase.from('transactions').delete().eq('id', id).eq('user_id', user.id);
          if (matchingAcc && nextBalance !== null && !matchingAcc.id.startsWith('local-')) {
            await supabase
              .from('accounts')
              .update({ balance: nextBalance })
              .eq('id', matchingAcc.id)
              .eq('user_id', user.id);
          }
        }

        showToast('Entry deleted and balance updated.');
      },
    });
  };

  // Handler: Save Recurring Bill or Salary Schedule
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
        if (isMissingSchemaError(res.error)) {
          setSchemaNotice(
            'Run supabase/schema.sql in your Supabase SQL Editor, then click Retry Sync.'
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

    showToast(payload.id ? `Updated ${payload.name}.` : `Saved ${payload.name}.`);
  };

  // Handler: Delete Recurring Schedule (uses in-app confirmation modal)
  const handleDeleteRecurring = (item: RecurringItem) => {
    if (!user) return;
    setConfirmDialog({
      title: `Delete "${item.name}"?`,
      message: `This will remove the ${item.kind === 'income' ? 'scheduled salary' : 'recurring bill'} from your schedule. Previously recorded transactions won't be deleted.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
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
      },
    });
  };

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
        ? `${item.name} (Payday ${cycleKey})`
        : `${item.name} (Due ${cycleKey})`,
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
        ? `Credited ${item.name} (+₱${actualAmount.toLocaleString()}) to ${accountName}.`
        : `Marked ${item.name} (-₱${actualAmount.toLocaleString()}) paid via ${accountName}.`
    );
  };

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

    showToast(`Skipped ${item.name} for ${cycleKey}.`);
  };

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

  const handleUndoPaidCycle = (item: RecurringItem, cycleKey: string) => {
    setConfirmDialog({
      title: `Unmark "${item.name}"?`,
      message: `Unmark this ${item.kind === 'income' ? 'deposit' : 'bill'} as completed for ${cycleKey}? If you also want to reverse the balance change, delete the matching transaction in Recent Activity.`,
      confirmLabel: 'Unmark',
      variant: 'warning',
      onConfirm: async () => {
        await updateRecurringCycles(item, {
          paidCycles: item.paidCycles.filter((c) => c !== cycleKey),
          completedOccurrences: Math.max(0, item.completedOccurrences - 1),
        });
        showToast(`Unmarked ${item.name}.`);
      },
    });
  };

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
    showToast('Telegram Chat ID saved.');
  };

  const handleSignOut = async () => {
    await signOut();
    loadedUserIdRef.current = null;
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

  // Totals
  const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0);
  const totalIncome = transactions
    .filter((t) => t.intent === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.intent === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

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
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center">
        <CubeLoader label="Loading FinTrack..." />
      </div>
    );
  }

  if (!user) {
    if (authView === 'signup') {
      return (
        <SignUpPage
          themeMode={themeMode}
          onToggleThemeMode={handleToggleThemeMode}
          onSwitchToLogin={() => setAuthView('login')}
        />
      );
    }
    return (
      <LoginPage
        themeMode={themeMode}
        onToggleThemeMode={handleToggleThemeMode}
        onLogin={signInWithGoogle}
        onSwitchToSignUp={() => setAuthView('signup')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col antialiased transition-colors duration-200">
      {/* Toast positioned cleanly above the floating tab bar */}
      {toastMessage && (
        <div className="fixed bottom-24 right-6 z-50 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-semibold text-xs shadow-2xl border border-white/10 dark:border-slate-200 animate-in slide-in-from-bottom duration-200">
          {toastMessage}
        </div>
      )}

      {/* Top Navigation */}
      <Navbar
        user={user}
        themeMode={themeMode}
        pendingDueCount={allPendingOccurrences.length}
        onToggleThemeMode={handleToggleThemeMode}
        onOpenProfileTab={() => {
          setActiveTab('profile');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenDueReview={() => {
          setFocusedOccurrence(null);
          setSnoozedKeys([]);
          setIsDueModalOpen(true);
        }}
      />

      {/* Main Content with bottom breathing room for floating tab dock + PWA safe area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-7 pb-[calc(6.5rem+env(safe-area-inset-bottom))] space-y-6 sm:space-y-8">
        {schemaNotice && (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
            <span>{schemaNotice}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  loadUserData(
                    user.id,
                    { full_name: user.fullName, avatar_url: user.avatarUrl },
                    user.email,
                    true
                  )
                }
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 text-amber-900 dark:text-amber-200 transition cursor-pointer"
              >
                Retry Sync
              </button>
              <button
                type="button"
                onClick={() => setSchemaNotice(null)}
                className="text-[11px] font-bold text-amber-700 dark:text-amber-300/80 hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: Overview (Featured Card / Cash / Total Balance, Interchangeable Cards, Analytics) */}
        {activeTab === 'overview' && (
          <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-200">
            <TotalNetWorth
              totalBalance={totalBalance}
              featuredAccount={featuredAccount}
              featuredMonthlyExpense={
                featuredAccount ? accountExpenses[featuredAccount.name] || 0 : 0
              }
              featuredUpcomingBillsCount={
                featuredAccount ? accountBillsCount[featuredAccount.name] || 0 : 0
              }
              accounts={sortedAccounts}
              transactions={transactions}
              recurringItems={recurringItems}
              onOpenSalaryModal={() => openAddEntryModal('income', 'Salary')}
              onOpenSalaryCalculator={() => setIsSalaryCalcOpen(true)}
              onOpenAddModal={() => openAddEntryModal('expense')}
              onOpenTransferModal={() => setIsTransferModalOpen(true)}
              onEditFeaturedAccount={(acc) => setEditingAccount(acc)}
              onSwapHeroWith={handleSwapHeroWith}
              isSwapMode={isSwapMode}
              isHeroSelectedForSwap={
                isSwapMode && selectedSwapId === effectiveCardLayout.heroId
              }
              onSelectHeroForSwap={() =>
                handleSelectCardInSwapMode(effectiveCardLayout.heroId)
              }
              onCreditUpcomingSalary={handleQuickConfirmItem}
              onDeleteUpcomingSalary={handleDeleteRecurring}
            />

            {/* Interchangeable Cards: Horizontal swipe carousel on mobile, 2/4-col grid on desktop */}
            <section className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Cards &amp; Accounts ({visibleGridCardIds.length}
                    {effectiveCardLayout.order.length > visibleGridCardIds.length
                      ? ` of ${effectiveCardLayout.order.length}`
                      : ''}
                    )
                  </h2>
                  <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Drag cards or tap Swap to interchange Total Balance, Cash, and any account
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSwapMode((prev) => !prev);
                      setSelectedSwapId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold border transition cursor-pointer shadow-sm ${
                      isSwapMode
                        ? 'bg-accent text-accent-fg border-accent'
                        : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/15'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>{isSwapMode ? 'Done' : 'Swap'}</span>
                  </button>

                  {overflowGridCardIds.length > 0 && (
                    <div className="relative" ref={overflowDropdownRef}>
                      <button
                        type="button"
                        onClick={() => setIsOverflowOpen((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-white/15 transition cursor-pointer shadow-sm"
                      >
                        <span>
                          <span className="sm:hidden">+{overflowGridCardIds.length} More</span>
                          <span className="hidden sm:inline">
                            Other Cards (+{overflowGridCardIds.length}) ·{' '}
                            <span className="font-mono text-accent">
                              {formatCurrency(overflowTotalBalance)}
                            </span>
                          </span>
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                            isOverflowOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isOverflowOpen && (
                        <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-sm sm:w-96 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl z-30 overflow-hidden animate-in fade-in duration-150">
                          <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between">
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white">
                                More Cards
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                Tap swap icon to move any card to the top
                              </div>
                            </div>
                            <span className="font-mono text-xs font-bold text-accent">
                              {formatCurrency(overflowTotalBalance)}
                            </span>
                          </div>

                          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
                            {overflowGridCardIds.map((cardId) => {
                              if (cardId === TOTAL_BALANCE_CARD_ID) {
                                return (
                                  <div
                                    key={cardId}
                                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition"
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="w-8 h-8 rounded-xl bg-indigo-500/15 flex items-center justify-center text-indigo-600 dark:text-indigo-300 shrink-0">
                                        <Layers className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                          Total Balance
                                        </div>
                                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                          All {accounts.length} accounts
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                                        {formatCurrency(totalBalance)}
                                      </div>
                                      <button
                                        type="button"
                                        title="Move Total Balance to top"
                                        onClick={() => {
                                          setIsOverflowOpen(false);
                                          handleSwapHeroWith(TOTAL_BALANCE_CARD_ID);
                                        }}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-accent hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                      >
                                        <ArrowUpDown className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              }

                              const acc = accounts.find((a) => a.id === cardId);
                              if (!acc) return null;

                              return (
                                <div
                                  key={acc.id}
                                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <BankLogo
                                      bankIdOrName={acc.bankId}
                                      accountName={acc.name}
                                      size="sm"
                                    />
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                                        <span>{acc.name}</span>
                                        {acc.last4 && (
                                          <span className="font-mono text-[10px] text-slate-400">
                                            ••{acc.last4}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                        {acc.accountType}
                                        {(accountExpenses[acc.name] || 0) > 0 &&
                                          ` · Spent -${formatCurrency(accountExpenses[acc.name])}`}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                                      {formatCurrency(acc.balance)}
                                    </div>
                                    <button
                                      type="button"
                                      title={`Move ${acc.name} to top`}
                                      onClick={() => {
                                        setIsOverflowOpen(false);
                                        handleSwapHeroWith(acc.id);
                                      }}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-accent hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                    >
                                      <ArrowUpDown className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Edit Balance"
                                      onClick={() => {
                                        setIsOverflowOpen(false);
                                        setEditingAccount(acc);
                                      }}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    {!acc.isDefault && (
                                      <button
                                        type="button"
                                        title="Remove Card"
                                        onClick={() => handleDeleteAccount(acc)}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <ActionButton
                    size="sm"
                    icon="card"
                    label="Add Card"
                    mobileLabel="Add"
                    onClick={() => setIsAddAccountOpen(true)}
                  />
                </div>
              </div>

              {isSwapMode && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-accent/10 border border-accent/30 flex items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-100 animate-in fade-in duration-150">
                  <span>
                    {selectedSwapId ? (
                      <>
                        Selected <strong>{getCardLabel(selectedSwapId)}</strong> — tap any other
                        card (or the top balance card) to swap positions.
                      </>
                    ) : (
                      'Tap any two cards (including the top card) to interchange their positions.'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSwapMode(false);
                      setSelectedSwapId(null);
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-accent text-accent-fg shrink-0 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              )}

              <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 -mx-4 px-4 pb-2 no-scrollbar sm:mx-0 sm:px-0 sm:pb-0 sm:overflow-visible sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
                {visibleGridCardIds.map((cardId) => {
                  if (cardId === TOTAL_BALANCE_CARD_ID) {
                    return (
                      <div
                        key={cardId}
                        className="w-[82vw] max-w-[300px] shrink-0 snap-center sm:w-auto sm:max-w-none"
                      >
                        <TotalBalanceCard
                          totalBalance={totalBalance}
                          accounts={sortedAccounts}
                          onMoveToHero={() => handleSwapHeroWith(TOTAL_BALANCE_CARD_ID)}
                          isSwapMode={isSwapMode}
                          isSelectedForSwap={selectedSwapId === TOTAL_BALANCE_CARD_ID}
                          onSelectForSwap={() =>
                            handleSelectCardInSwapMode(TOTAL_BALANCE_CARD_ID)
                          }
                          onDragSwap={handleSwapCards}
                        />
                      </div>
                    );
                  }

                  const acc = accounts.find((a) => a.id === cardId);
                  if (!acc) return null;

                  return (
                    <div
                      key={acc.id}
                      className="w-[82vw] max-w-[300px] shrink-0 snap-center sm:w-auto sm:max-w-none"
                    >
                      <AccountCard
                        account={acc}
                        monthlyExpense={accountExpenses[acc.name] || 0}
                        upcomingBillsCount={accountBillsCount[acc.name] || 0}
                        onEditBalance={(a) => setEditingAccount(a)}
                        onDeleteAccount={handleDeleteAccount}
                        onMoveToHero={(a) => handleSwapHeroWith(a.id)}
                        isSwapMode={isSwapMode}
                        isSelectedForSwap={selectedSwapId === acc.id}
                        onSelectForSwap={handleSelectCardInSwapMode}
                        onDragSwap={handleSwapCards}
                      />
                    </div>
                  );
                })}

                {visibleGridCardIds.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setIsAddAccountOpen(true)}
                    className="w-[82vw] max-w-[300px] shrink-0 snap-center sm:w-auto sm:max-w-none min-h-[192px] sm:min-h-[220px] p-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-white/15 hover:border-accent bg-white/60 dark:bg-slate-900/40 hover:bg-accent/[0.05] flex flex-col items-center justify-center gap-2.5 text-slate-500 dark:text-slate-400 hover:text-accent transition-all group cursor-pointer"
                  >
                    <Plus className="w-6 h-6" />
                    <div className="text-center">
                      <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        Add Account Card
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Add another bank or e-wallet
                      </div>
                    </div>
                  </button>
                )}
              </div>
            </section>

            {/* Spending by Category & Outflow per Account */}
            <AnalyticsSection transactions={transactions} accounts={sortedAccounts} />
          </div>
        )}

        {/* TAB 2: Bills & Salary Schedule */}
        {activeTab === 'schedules' && (
          <div className="animate-in fade-in duration-200">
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
              onQuickConfirmOccurrence={(occ) => {
                setFocusedOccurrence(occ);
                setIsDueModalOpen(true);
              }}
              onUndoPaidCycle={handleUndoPaidCycle}
              onLogSalaryNow={() => openAddEntryModal('income', 'Salary')}
              onOpenSalaryCalculator={() => setIsSalaryCalcOpen(true)}
            />
          </div>
        )}

        {/* TAB 3: Profile & Recent Activity */}
        {activeTab === 'profile' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            <ProfilePanel
              user={user}
              themeMode={themeMode}
              themePalette={themePalette}
              onChangeThemeMode={(m) => setThemeMode(m)}
              onChangeThemePalette={(p) => setThemePalette(p)}
              onOpenTelegramModal={() => setIsTelegramModalOpen(true)}
              onSignOut={handleSignOut}
              onSaveProfile={handleSaveProfile}
            />

            <TransactionList
              transactions={transactions}
              accounts={sortedAccounts}
              onDeleteTransaction={handleDeleteTransaction}
            />
          </div>
        )}
      </main>

      {/* Floating Bottom Tab Navigation (Uiverse Glass Dock) */}
      <FloatingTabs
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        dueCount={allPendingOccurrences.length}
      />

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
        onScheduleFutureIncome={handleScheduleFutureIncome}
        onOpenSalaryCalculator={() => setIsSalaryCalcOpen(true)}
      />

      <TransferModal
        isOpen={isTransferModalOpen}
        accounts={sortedAccounts}
        initialFromAccount={featuredAccount?.name}
        onClose={() => setIsTransferModalOpen(false)}
        onTransfer={handleTransferFunds}
      />

      <SalaryCalculatorModal
        isOpen={isSalaryCalcOpen}
        accounts={sortedAccounts}
        onClose={() => setIsSalaryCalcOpen(false)}
        onSchedulePayroll={handleSchedulePayroll}
      />

      <ConfirmDialog
        dialog={confirmDialog}
        isProcessing={isConfirmProcessing}
        onClose={() => setConfirmDialog(null)}
        onConfirm={runConfirmDialog}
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
