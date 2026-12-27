import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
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
import { JointAccountSection } from './components/JointAccountSection';
import { GmailSyncSection } from './components/GmailSyncSection';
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
import { FeaturesAssessmentPage } from './components/FeaturesAssessmentPage';
import { AppUpdateModal } from './components/AppUpdateModal';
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
  JointMember,
  JointWorkspace,
  JointPairRequest,
  GmailConnection,
  GmailProcessedEmail,
} from './types';
import {
  disconnectGmailAccount,
  fetchGmailState,
  markGmailEmailStatus,
  requestGmailAuthUrl,
  triggerGmailSync,
  updateGmailPreferences,
} from './lib/gmailSync';
import {
  supabase,
  isSupabaseConfigured,
  signOut,
  signInWithGoogle,
  handleNativeOAuthCallbackUrl,
} from './lib/supabase';
import {
  checkForOtaUpdate,
  downloadAndApplyOtaUpdate,
  getCurrentBundleVersion,
  getOtaUpdatePreference,
  isNativeApp,
  OtaManifest,
  OtaUpdatePreference,
  setOtaUpdatePreference,
} from './lib/otaUpdater';
import {
  initializeMobileNotifications,
  checkAndTriggerDailySpendAlert,
} from './lib/mobileNotifications';
import { resolveBankOption, DEFAULT_BANK_IDS, PH_BANKS } from './lib/phBanks';
import { formatCurrency } from './lib/formatters';
import {
  formatCrossWorkspaceTransferNotes,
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
  Users,
  Send,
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
    workspaceId: a.workspace_id || null,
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

function mapDbTransaction(t: any): Transaction {
  return {
    id: t.id,
    userId: t.user_id,
    workspaceId: t.workspace_id || null,
    actorName: t.actor_name || null,
    accountName: t.account_name,
    amount: parseFloat(t.amount) || 0,
    intent: resolveTransactionIntent(t.intent, t.category),
    category: t.category || 'General',
    notes: t.notes || '',
    rawMessage: t.raw_message || undefined,
    createdAt: t.created_at,
  };
}

function mapDbPairRequest(r: any): JointPairRequest {
  return {
    id: r.id,
    requesterId: r.requester_id,
    requesterEmail: r.requester_email,
    requesterName: r.requester_name,
    recipientId: r.recipient_id || null,
    recipientEmail: r.recipient_email,
    recipientName: r.recipient_name || null,
    workspaceId: r.workspace_id || null,
    workspaceName: r.workspace_name || 'Joint Account',
    status: r.status || 'pending',
    createdAt: r.created_at,
    respondedAt: r.responded_at || null,
  };
}

function mapDbRecurring(r: any): RecurringItem {
  return {
    id: r.id,
    userId: r.user_id,
    workspaceId: r.workspace_id || null,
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

const TAB_ORDER: AppTabId[] = ['overview', 'schedules', 'profile'];

const TAB_PANEL_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction * 24,
    scale: 0.99,
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -20,
    scale: 0.99,
  }),
};

const DEFAULT_APK_FALLBACK_URL =
  'https://github.com/lordgallego/FinTrack/releases/download/android-latest/GastoTaka.apk';

function isValidUuid(value?: string | null): value is string {
  return Boolean(
    value &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

function isFeaturesPathname(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/features';
}

export function App() {
  const [isFeaturesRoute, setIsFeaturesRoute] = useState<boolean>(() => isFeaturesPathname());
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
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);

  const handleTabChange = useCallback(
    (nextTab: AppTabId, options?: { scrollToTop?: boolean }) => {
      setActiveTab((prevTab) => {
        if (prevTab === nextTab) return prevTab;
        const prevIdx = TAB_ORDER.indexOf(prevTab);
        const nextIdx = TAB_ORDER.indexOf(nextTab);
        setTabDirection(nextIdx >= prevIdx ? 1 : -1);
        return nextTab;
      });
      if (options?.scrollToTop !== false) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  // Modal states
  const [isSalaryCalcOpen, setIsSalaryCalcOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [transferModalState, setTransferModalState] = useState<{
    isOpen: boolean;
    mode: 'internal' | 'cross';
    crossJointId: string | null;
  }>({ isOpen: false, mode: 'internal', crossJointId: null });
  const [addModalPreset, setAddModalPreset] = useState<{
    intent: TransactionIntent;
    category?: string;
    openScanner?: boolean;
  }>({ intent: 'expense', openScanner: false });
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [isTelegramModalOpen, setIsTelegramModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  // Joint Account / Pairing Workspace states
  const [jointWorkspaces, setJointWorkspaces] = useState<JointWorkspace[]>([]);
  const [pairRequests, setPairRequests] = useState<JointPairRequest[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [jointSchemaMissing, setJointSchemaMissing] = useState(false);
  const [personalAccountsCache, setPersonalAccountsCache] = useState<Account[]>([]);
  const [jointAccountsByWorkspace, setJointAccountsByWorkspace] = useState<
    Record<string, Account[]>
  >({});

  // Gmail OAuth Bill & Receipt Auto-Tracker states
  const [gmailConnection, setGmailConnection] = useState<GmailConnection | null>(null);
  const [gmailProcessedEmails, setGmailProcessedEmails] = useState<GmailProcessedEmail[]>([]);
  const [gmailSchemaMissing, setGmailSchemaMissing] = useState(false);
  const [isGmailConnecting, setIsGmailConnecting] = useState(false);
  const [isGmailSyncing, setIsGmailSyncing] = useState(false);
  const gmailLastAutoSyncRef = useRef<number>(0);
  const gmailWebCallbackRef = useRef<boolean>(false);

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

  // Native Android (Capacitor) self-hosted OTA update state — completely inert on web
  const nativeAndroid = useMemo(() => isNativeApp(), []);
  const [appBundleVersion, setAppBundleVersion] = useState<string>('1.0.0');
  const [otaPreference, setOtaPreference] = useState<OtaUpdatePreference>(() =>
    getOtaUpdatePreference()
  );
  const [otaManifest, setOtaManifest] = useState<OtaManifest | null>(null);
  const [otaRequiresNativeApk, setOtaRequiresNativeApk] = useState(false);
  const [isOtaModalOpen, setIsOtaModalOpen] = useState(false);
  const [isOtaChecking, setIsOtaChecking] = useState(false);
  const [isOtaInstalling, setIsOtaInstalling] = useState(false);
  const [otaDownloadPercent, setOtaDownloadPercent] = useState(0);
  const [otaError, setOtaError] = useState<string | null>(null);
  const otaDismissedVersionRef = useRef<string | null>(null);
  const otaLastCheckTsRef = useRef<number>(0);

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

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  // Apply light/dark class & theme palette immediately (+ Android status bar tint when native)
  useEffect(() => {
    applyThemeToDocument(themeMode, themePalette);
    if (nativeAndroid) {
      import('@capacitor/status-bar')
        .then(({ StatusBar, Style }) => {
          StatusBar.setStyle({
            style: themeMode === 'dark' ? Style.Dark : Style.Light,
          }).catch(() => {});
          StatusBar.setBackgroundColor({
            color: themeMode === 'dark' ? '#030712' : '#f8fafc',
          }).catch(() => {});
        })
        .catch(() => {});
    }
  }, [themeMode, themePalette, nativeAndroid]);

  // Self-hosted OTA update check (strictly native Android only — zero network calls on web!)
  const runOtaCheck = useCallback(
    async (manualTrigger = false) => {
      if (!nativeAndroid) return;

      const now = Date.now();
      if (!manualTrigger && now - otaLastCheckTsRef.current < 15 * 60 * 1000) {
        return;
      }

      const pref = getOtaUpdatePreference();
      if (!manualTrigger && pref === 'manual') {
        return;
      }

      otaLastCheckTsRef.current = now;
      if (manualTrigger) setIsOtaChecking(true);

      try {
        const result = await checkForOtaUpdate();
        setAppBundleVersion(result.currentVersion);

        if (!result.available || !result.manifest) {
          if (manualTrigger) {
            showToast(
              result.error
                ? result.error
                : `You're up to date (v${result.currentVersion}).`
            );
          }
          return;
        }

        const remote = result.manifest;

        if (!manualTrigger && pref === 'auto' && !result.requiresNativeApk) {
          if (otaDismissedVersionRef.current === remote.version) return;
          otaDismissedVersionRef.current = remote.version;
          try {
            await downloadAndApplyOtaUpdate(remote, { applyMode: 'next' });
            showToast(
              `Update v${remote.version} downloaded — applies on next relaunch.`
            );
          } catch {
            // Silent retry on next foreground check if mobile signal dropped
            otaDismissedVersionRef.current = null;
          }
          return;
        }

        if (!manualTrigger && otaDismissedVersionRef.current === remote.version) {
          return;
        }

        setOtaManifest(remote);
        setOtaRequiresNativeApk(Boolean(result.requiresNativeApk));
        setOtaError(null);
        setOtaDownloadPercent(0);
        setIsOtaModalOpen(true);
      } finally {
        if (manualTrigger) setIsOtaChecking(false);
      }
    },
    [nativeAndroid, showToast]
  );

  const handleDownloadApkFallback = useCallback(async () => {
    const targetApkUrl = otaManifest?.apkUrl || DEFAULT_APK_FALLBACK_URL;
    try {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url: targetApkUrl });
    } catch {
      window.open(targetApkUrl, '_blank', 'noopener,noreferrer');
    }
    setIsOtaModalOpen(false);
  }, [otaManifest]);

  const handleOtaInstallNow = async (rememberChoice: boolean) => {
    if (!otaManifest || isOtaInstalling) return;
    if (rememberChoice && !otaRequiresNativeApk) {
      setOtaUpdatePreference('auto');
      setOtaPreference('auto');
    }

    if (otaRequiresNativeApk) {
      await handleDownloadApkFallback();
      return;
    }

    setIsOtaInstalling(true);
    setOtaError(null);
    setOtaDownloadPercent(5);

    try {
      await downloadAndApplyOtaUpdate(otaManifest, {
        applyMode: 'immediate',
        onProgress: (pct) => setOtaDownloadPercent(pct),
      });
    } catch (err: any) {
      setIsOtaInstalling(false);
      setOtaError(
        err?.message || 'Download failed. Check your connection and try again.'
      );
    }
  };

  const handleOtaLater = (rememberChoice: boolean) => {
    if (isOtaInstalling) return;
    if (otaManifest) {
      otaDismissedVersionRef.current = otaManifest.version;
    }
    if (rememberChoice) {
      setOtaUpdatePreference('manual');
      setOtaPreference('manual');
      showToast('Update preference saved. Check anytime in Profile → App Updates.');
    }
    setIsOtaModalOpen(false);
  };

  const handleChangeOtaPreference = (nextPref: OtaUpdatePreference) => {
    setOtaUpdatePreference(nextPref);
    setOtaPreference(nextPref);
    const label =
      nextPref === 'auto'
        ? 'Auto-install enabled'
        : nextPref === 'manual'
        ? 'Manual updates only (no login prompts)'
        : 'Prompt enabled (Ask me)';
    showToast(label);
  };

  // Native Android startup: read bundle version, schedule mobile-only notifications, & run initial OTA check
  useEffect(() => {
    if (!nativeAndroid) return;

    getCurrentBundleVersion()
      .then((ver) => setAppBundleVersion(ver))
      .catch(() => {});

    initializeMobileNotifications().catch(() => {});

    const startupTimer = window.setTimeout(() => {
      runOtaCheck(false);
    }, 1800);

    return () => {
      window.clearTimeout(startupTimer);
    };
  }, [nativeAndroid, runOtaCheck]);

  // Native Android listeners: deep-link Google OAuth callback, foreground OTA check, & back button
  useEffect(() => {
    if (!nativeAndroid) return;

    let urlHandle: { remove: () => Promise<void> } | null = null;
    let stateHandle: { remove: () => Promise<void> } | null = null;
    let backHandle: { remove: () => Promise<void> } | null = null;

    import('@capacitor/app')
      .then(async ({ App: CapApp }) => {
        urlHandle = await CapApp.addListener('appUrlOpen', async ({ url }) => {
          const res = await handleNativeOAuthCallbackUrl(url);
          if (res.handled && res.gmailCallback) {
            if (res.gmailCallback.ok) {
              showToast('Gmail connected! Syncing recent receipts & bills...');
              handleTabChange('profile');
              if (loadedUserIdRef.current) {
                const state = await fetchGmailState(loadedUserIdRef.current);
                setGmailConnection(state.connection);
                setGmailProcessedEmails(state.emails);
                setGmailSchemaMissing(state.schemaMissing);
                await handleSyncGmailNow();
              }
            } else if (res.gmailCallback.error) {
              showToast(res.gmailCallback.error);
            }
            return;
          }
          if (res.handled && res.error) {
            showToast(res.error);
          }
        });

        stateHandle = await CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) {
            runOtaCheck(false);
          }
        });

        backHandle = await CapApp.addListener('backButton', () => {
          if (isOtaModalOpen && !isOtaInstalling) {
            setIsOtaModalOpen(false);
            return;
          }
          if (isAddModalOpen) {
            setIsAddModalOpen(false);
            return;
          }
          if (transferModalState.isOpen) {
            setTransferModalState((prev) => ({ ...prev, isOpen: false }));
            return;
          }
          if (isSalaryCalcOpen) {
            setIsSalaryCalcOpen(false);
            return;
          }
          if (isAddAccountOpen) {
            setIsAddAccountOpen(false);
            return;
          }
          if (editingAccount) {
            setEditingAccount(null);
            return;
          }
          if (isRecurringModalOpen) {
            setIsRecurringModalOpen(false);
            setEditingRecurring(null);
            return;
          }
          if (isDueModalOpen) {
            setIsDueModalOpen(false);
            return;
          }
          if (isTelegramModalOpen) {
            setIsTelegramModalOpen(false);
            return;
          }
          if (confirmDialog) {
            setConfirmDialog(null);
            return;
          }
          if (activeTab !== 'overview') {
            handleTabChange('overview');
            return;
          }
          CapApp.minimizeApp().catch(() => {});
        });
      })
      .catch(() => {});

    return () => {
      urlHandle?.remove().catch(() => {});
      stateHandle?.remove().catch(() => {});
      backHandle?.remove().catch(() => {});
    };
  }, [
    nativeAndroid,
    runOtaCheck,
    showToast,
    isOtaModalOpen,
    isOtaInstalling,
    isAddModalOpen,
    transferModalState.isOpen,
    isSalaryCalcOpen,
    isAddAccountOpen,
    editingAccount,
    isRecurringModalOpen,
    isDueModalOpen,
    isTelegramModalOpen,
    confirmDialog,
    activeTab,
    handleTabChange,
  ]);

  // Keep direct-URL /features route in sync with browser history navigation
  useEffect(() => {
    const handlePopState = () => setIsFeaturesRoute(isFeaturesPathname());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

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

  const syncAccountCacheForWorkspace = useCallback(
    (wsId: string | null, updater: (prev: Account[]) => Account[]) => {
      if (wsId === null) {
        setPersonalAccountsCache((prev) => updater(prev));
      } else {
        setJointAccountsByWorkspace((prev) => ({
          ...prev,
          [wsId]: updater(prev[wsId] || []),
        }));
      }
    },
    []
  );

  const loadJointMetadata = useCallback(
    async (userId: string): Promise<JointWorkspace[]> => {
      if (!isSupabaseConfigured || !supabase) return [];
      const client = supabase;

      const { data: myMemberships, error: memErr } = await client
        .from('joint_workspace_members')
        .select('workspace_id')
        .eq('user_id', userId);

      if (memErr) {
        if (isMissingSchemaError(memErr)) {
          setJointSchemaMissing(true);
        }
        setJointWorkspaces([]);
        setPairRequests([]);
        return [];
      }

      setJointSchemaMissing(false);
      const wsIds = Array.from(
        new Set((myMemberships || []).map((m: any) => m.workspace_id).filter(Boolean))
      ) as string[];

      let builtWorkspaces: JointWorkspace[] = [];

      if (wsIds.length > 0) {
        const [{ data: wsRows }, { data: allMemberRows }] = await Promise.all([
          client
            .from('joint_workspaces')
            .select('*')
            .in('id', wsIds)
            .order('created_at', { ascending: true }),
          client
            .from('joint_workspace_members')
            .select('workspace_id, user_id, joined_at')
            .in('workspace_id', wsIds),
        ]);

        const allMemberIds = Array.from(
          new Set((allMemberRows || []).map((m: any) => m.user_id).filter(Boolean))
        ) as string[];

        const profileMap = new Map<
          string,
          { full_name?: string; email?: string; avatar_url?: string | null }
        >();

        if (allMemberIds.length > 0) {
          const { data: profRows } = await client
            .from('profiles')
            .select('id, full_name, email, avatar_url')
            .in('id', allMemberIds);
          (profRows || []).forEach((p: any) => profileMap.set(p.id, p));
        }

        builtWorkspaces = (wsRows || []).map((ws: any) => {
          const members: JointMember[] = (allMemberRows || [])
            .filter((m: any) => m.workspace_id === ws.id)
            .map((m: any) => {
              const p = profileMap.get(m.user_id);
              return {
                userId: m.user_id,
                fullName: p?.full_name || p?.email?.split('@')[0] || 'Partner',
                email: p?.email || '',
                avatarUrl: p?.avatar_url || null,
                joinedAt: m.joined_at,
              };
            });

          return {
            id: ws.id,
            name: ws.name || 'Joint Account',
            createdBy: ws.created_by || null,
            createdAt: ws.created_at,
            members,
          };
        });
      }

      setJointWorkspaces(builtWorkspaces);

      // Fetch incoming & outgoing pairing requests (UUID-guarded filter)
      if (isValidUuid(userId)) {
        const { data: reqRows } = await client
          .from('joint_pair_requests')
          .select('*')
          .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
          .eq('status', 'pending')
          .order('created_at', { ascending: false });

        setPairRequests((reqRows || []).map(mapDbPairRequest));
      } else {
        setPairRequests([]);
      }

      return builtWorkspaces;
    },
    []
  );

  const loadAllWorkspaceAccountSummaries = useCallback(
    async (userId: string, workspaces: JointWorkspace[]) => {
      if (!isSupabaseConfigured || !supabase) return;
      const client = supabase;

      const personalRes = await client
        .from('accounts')
        .select('*')
        .eq('user_id', userId)
        .is('workspace_id', null)
        .order('created_at', { ascending: true });

      if (!personalRes.error && personalRes.data) {
        setPersonalAccountsCache(personalRes.data.map(mapDbAccount));
      } else if (personalRes.error && isMissingSchemaError(personalRes.error)) {
        const legacyRes = await client
          .from('accounts')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: true });
        if (legacyRes.data) {
          setPersonalAccountsCache(legacyRes.data.map(mapDbAccount));
        }
      }

      if (workspaces.length > 0) {
        const wsIds = workspaces.map((w) => w.id);
        const { data: jointAccRows } = await client
          .from('accounts')
          .select('*')
          .in('workspace_id', wsIds)
          .order('created_at', { ascending: true });

        const grouped: Record<string, Account[]> = {};
        wsIds.forEach((id) => {
          grouped[id] = [];
        });
        (jointAccRows || []).forEach((row: any) => {
          const mapped = mapDbAccount(row);
          if (row.workspace_id) {
            if (!grouped[row.workspace_id]) grouped[row.workspace_id] = [];
            grouped[row.workspace_id].push(mapped);
          }
        });
        setJointAccountsByWorkspace(grouped);
      } else {
        setJointAccountsByWorkspace({});
      }
    },
    []
  );

  const loadWorkspaceData = useCallback(
    async (userId: string, workspaceId: string | null) => {
      if (!isSupabaseConfigured || !supabase) return;
      const client = supabase;

      const ensureDefaultAccounts = async (): Promise<Account[]> => {
        const defaultDefs = DEFAULT_BANK_IDS.map((id) => PH_BANKS.find((b) => b.id === id)!);

        const fullRows = defaultDefs.map((b) => ({
          user_id: userId,
          ...(workspaceId !== null ? { workspace_id: workspaceId } : {}),
          name: b.name,
          bank_id: b.id,
          account_type: b.category,
          balance: 0,
          currency: 'PHP',
          color: b.color,
          is_default: true,
        }));

        const { error: insertErr } = await client.from('accounts').insert(fullRows);

        if (insertErr && isMissingSchemaError(insertErr)) {
          setSchemaNotice(
            'Run supabase/schema.sql in your Supabase SQL Editor, then click Retry Sync.'
          );
          if (workspaceId === null) {
            const basicRows = defaultDefs.map((b) => ({
              user_id: userId,
              name: b.name,
              balance: 0,
              currency: 'PHP',
            }));
            await client.from('accounts').insert(basicRows);
          }
        }

        let fetchedRes =
          workspaceId === null
            ? await client
                .from('accounts')
                .select('*')
                .eq('user_id', userId)
                .is('workspace_id', null)
                .order('created_at', { ascending: true })
            : await client
                .from('accounts')
                .select('*')
                .eq('workspace_id', workspaceId)
                .order('created_at', { ascending: true });

        if (fetchedRes.error && workspaceId === null && isMissingSchemaError(fetchedRes.error)) {
          fetchedRes = await client
            .from('accounts')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: true });
        }

        if (fetchedRes.data && fetchedRes.data.length > 0) {
          return fetchedRes.data.map(mapDbAccount);
        }

        return defaultDefs.map((b) => ({
          id: `local-${workspaceId || 'personal'}-${b.id}`,
          workspaceId,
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

      // 1. Fetch Accounts for this workspace
      let accRes =
        workspaceId === null
          ? await client
              .from('accounts')
              .select('*')
              .eq('user_id', userId)
              .is('workspace_id', null)
              .order('created_at', { ascending: true })
          : await client
              .from('accounts')
              .select('*')
              .eq('workspace_id', workspaceId)
              .order('created_at', { ascending: true });

      let useLegacyNoWorkspaceCol = false;
      if (accRes.error && workspaceId === null && isMissingSchemaError(accRes.error)) {
        useLegacyNoWorkspaceCol = true;
        accRes = await client
          .from('accounts')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: true });
      }

      let resolvedAccounts: Account[] = [];
      if (accRes.data && accRes.data.length > 0) {
        resolvedAccounts = accRes.data.map(mapDbAccount);
      } else {
        resolvedAccounts = await ensureDefaultAccounts();
      }
      setAccounts(resolvedAccounts);
      syncAccountCacheForWorkspace(workspaceId, () => resolvedAccounts);

      // 2. Fetch Transactions for this workspace
      let txRes =
        workspaceId === null
          ? useLegacyNoWorkspaceCol
            ? await client
                .from('transactions')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
            : await client
                .from('transactions')
                .select('*')
                .eq('user_id', userId)
                .is('workspace_id', null)
                .order('created_at', { ascending: false })
          : await client
              .from('transactions')
              .select('*')
              .eq('workspace_id', workspaceId)
              .order('created_at', { ascending: false });

      if (txRes.error && workspaceId === null && isMissingSchemaError(txRes.error)) {
        txRes = await client
          .from('transactions')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });
      }

      setTransactions((txRes.data || []).map(mapDbTransaction));

      // 3. Fetch Recurring Bills & Salary Schedules for this workspace
      let recRes =
        workspaceId === null
          ? useLegacyNoWorkspaceCol
            ? await client
                .from('recurring_items')
                .select('*')
                .eq('user_id', userId)
                .order('due_day', { ascending: true })
            : await client
                .from('recurring_items')
                .select('*')
                .eq('user_id', userId)
                .is('workspace_id', null)
                .order('due_day', { ascending: true })
          : await client
              .from('recurring_items')
              .select('*')
              .eq('workspace_id', workspaceId)
              .order('due_day', { ascending: true });

      if (recRes.error && workspaceId === null && isMissingSchemaError(recRes.error)) {
        recRes = await client
          .from('recurring_items')
          .select('*')
          .eq('user_id', userId)
          .order('due_day', { ascending: true });
      }

      if (recRes.error) {
        if (isMissingSchemaError(recRes.error) && workspaceId === null) {
          setSchemaNotice(
            'Run supabase/schema.sql in your Supabase SQL Editor, then click Retry Sync.'
          );
        }
        setRecurringItems(
          workspaceId === null ? loadLocalRecurringFallback(userId) : []
        );
      } else {
        setRecurringItems((recRes.data || []).map(mapDbRecurring));
      }
    },
    [syncAccountCacheForWorkspace]
  );

  const loadUserData = useCallback(
    async (userId: string, userMeta: any, email: string, force = false) => {
      if (!isSupabaseConfigured || !supabase) return;
      if (!force && loadingUserRef.current === userId) return;
      loadingUserRef.current = userId;
      const client = supabase;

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
        const resolvedFullName =
          profile?.full_name || userMeta?.full_name || email?.split('@')[0] || 'User';

        if (profile?.theme_mode === 'light' || profile?.theme_mode === 'dark') {
          setThemeMode(profile.theme_mode);
        }
        if (
          profile?.theme_palette &&
          THEME_PALETTES.some((p) => p.id === profile.theme_palette)
        ) {
          setThemePalette(profile.theme_palette as ThemePalette);
        }

        // Keep profile email synced so partner pairing lookups match cleanly
        if (email && (!profile || !profile.email)) {
          await client
            .from('profiles')
            .upsert(
              {
                id: userId,
                email: email.toLowerCase(),
                full_name: resolvedFullName,
                avatar_url: safeAvatar,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'id' }
            )
            .then(() => {}, () => {});
        }

        setUser({
          id: userId,
          email: email || '',
          fullName: resolvedFullName,
          avatarUrl: safeAvatar,
          telegramChatId: profile?.telegram_chat_id || null,
          themeMode: profile?.theme_mode || themeMode,
          themePalette: profile?.theme_palette || themePalette,
        });

        // 2. Load Joint Workspaces & Pair Requests
        const workspaces = await loadJointMetadata(userId);

        // Restore last viewed workspace if still valid
        let initialWorkspaceId: string | null = null;
        try {
          const savedWs = localStorage.getItem(`fintrack_active_workspace_${userId}`);
          if (savedWs && workspaces.some((w) => w.id === savedWs)) {
            initialWorkspaceId = savedWs;
          }
        } catch {
          // Ignore storage errors
        }
        setActiveWorkspaceId(initialWorkspaceId);

        // 3. Load active workspace data + cache account cards across all workspaces for cross-transfers + Gmail state
        const [, , gmailState] = await Promise.all([
          loadWorkspaceData(userId, initialWorkspaceId),
          loadAllWorkspaceAccountSummaries(userId, workspaces),
          fetchGmailState(userId),
        ]);
        setGmailConnection(gmailState.connection);
        setGmailProcessedEmails(gmailState.emails);
        setGmailSchemaMissing(gmailState.schemaMissing);
      } catch (err) {
        console.error('Error fetching user data:', err);
      } finally {
        loadedUserIdRef.current = userId;
        setIsLoadingAuth(false);
        loadingUserRef.current = null;
      }
    },
    [loadJointMetadata, loadWorkspaceData, loadAllWorkspaceAccountSummaries]
  );

  // Switch between Personal Account (null) and any Joint Account (workspaceId)
  const handleSwitchWorkspace = useCallback(
    async (nextWorkspaceId: string | null) => {
      if (!user) return;
      if (nextWorkspaceId === activeWorkspaceId) return;

      setActiveWorkspaceId(nextWorkspaceId);
      setIsSwapMode(false);
      setSelectedSwapId(null);
      setSnoozedKeys([]);
      lastAutoPromptKeyRef.current = '';

      try {
        if (nextWorkspaceId) {
          localStorage.setItem(`fintrack_active_workspace_${user.id}`, nextWorkspaceId);
        } else {
          localStorage.removeItem(`fintrack_active_workspace_${user.id}`);
        }
      } catch {
        // Ignore storage errors
      }

      await loadWorkspaceData(user.id, nextWorkspaceId);

      const wsName = nextWorkspaceId
        ? jointWorkspaces.find((w) => w.id === nextWorkspaceId)?.name || 'Joint Account'
        : 'Personal Account';
      showToast(`Switched to ${wsName}.`);
    },
    [user, activeWorkspaceId, loadWorkspaceData, jointWorkspaces]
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
        const prevUid = loadedUserIdRef.current;
        loadedUserIdRef.current = null;
        setUser(null);
        setAccounts([]);
        setTransactions([]);
        setRecurringItems([]);
        setGmailConnection(null);
        setGmailProcessedEmails([]);
        setGmailSchemaMissing(false);
        try {
          localStorage.removeItem('fintrack_user');
          localStorage.removeItem('fintrack_payroll_prefs_v2');
          if (prevUid) {
            localStorage.removeItem(`fintrack_recurring_${prevUid}`);
            localStorage.removeItem(`fintrack_active_workspace_${prevUid}`);
          }
        } catch {
          // Ignore storage errors
        }
        setIsLoadingAuth(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadUserData]);

  // Workspace-scoped Realtime sync (Personal OR live partner sync in Joint Account!)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !user?.id) return;
    const uid = user.id;
    if (!isValidUuid(uid) || (activeWorkspaceId && !isValidUuid(activeWorkspaceId))) {
      return;
    }
    const client = supabase;
    const wsFilter = activeWorkspaceId
      ? `workspace_id=eq.${activeWorkspaceId}`
      : `user_id=eq.${uid}`;

    const matchesActiveWorkspace = (row: any) => {
      if (!row) return false;
      if (activeWorkspaceId) {
        return row.workspace_id === activeWorkspaceId;
      }
      return row.user_id === uid && !row.workspace_id;
    };

    const channel = client
      .channel(`workspace-sync-${uid}-${activeWorkspaceId || 'personal'}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'transactions',
          filter: wsFilter,
        },
        (payload: any) => {
          const newRow = payload.new;
          if (!matchesActiveWorkspace(newRow)) return;
          const mapped = mapDbTransaction(newRow);
          setTransactions((prev) => {
            if (prev.some((t) => t.id === mapped.id)) return prev;
            return [mapped, ...prev].sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          });
          if (newRow.raw_message) {
            showToast(`New ${newRow.intent} of ₱${newRow.amount} from Telegram.`);
          } else if (activeWorkspaceId && newRow.user_id !== uid) {
            showToast(
              `${newRow.actor_name || 'Partner'} logged ₱${Number(newRow.amount).toLocaleString()} on ${newRow.account_name}.`
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'transactions',
        },
        (payload: any) => {
          const oldId = payload.old?.id;
          if (!oldId) return;
          setTransactions((prev) => prev.filter((t) => t.id !== oldId));
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'accounts',
          filter: wsFilter,
        },
        (payload: any) => {
          if (payload.eventType === 'DELETE') {
            const oldId = payload.old?.id;
            if (!oldId) return;
            setAccounts((prev) => prev.filter((a) => a.id !== oldId));
            syncAccountCacheForWorkspace(activeWorkspaceId, (prev) =>
              prev.filter((a) => a.id !== oldId)
            );
            return;
          }
          const row = payload.new;
          if (!matchesActiveWorkspace(row)) return;
          const mapped = mapDbAccount(row);
          setAccounts((prev) => {
            const exists = prev.some((a) => a.id === mapped.id);
            return exists
              ? prev.map((a) => (a.id === mapped.id ? { ...a, balance: mapped.balance } : a))
              : [...prev, mapped];
          });
          syncAccountCacheForWorkspace(activeWorkspaceId, (prev) => {
            const exists = prev.some((a) => a.id === mapped.id);
            return exists
              ? prev.map((a) => (a.id === mapped.id ? { ...a, balance: mapped.balance } : a))
              : [...prev, mapped];
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recurring_items',
          filter: wsFilter,
        },
        (payload: any) => {
          if (payload.eventType === 'DELETE') {
            const oldId = payload.old?.id;
            if (!oldId) return;
            setRecurringItems((prev) => prev.filter((r) => r.id !== oldId));
            return;
          }
          const row = payload.new;
          if (!matchesActiveWorkspace(row)) return;
          const mapped = mapDbRecurring(row);
          setRecurringItems((prev) => {
            const exists = prev.some((r) => r.id === mapped.id);
            return exists ? prev.map((r) => (r.id === mapped.id ? mapped : r)) : [...prev, mapped];
          });
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [user?.id, activeWorkspaceId, syncAccountCacheForWorkspace]);

  // Realtime sync for Joint Pair Requests & Joint Workspace Membership changes
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !user?.id || jointSchemaMissing) return;
    const client = supabase;
    const uid = user.id;

    const refreshJoint = async () => {
      const nextWorkspaces = await loadJointMetadata(uid);
      await loadAllWorkspaceAccountSummaries(uid, nextWorkspaces);
      if (activeWorkspaceId && !nextWorkspaces.some((w) => w.id === activeWorkspaceId)) {
        setActiveWorkspaceId(null);
        await loadWorkspaceData(uid, null);
        showToast('Returned to Personal Account.');
      }
    };

    const metaChannel = client
      .channel(`joint-meta-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'joint_pair_requests' },
        (payload: any) => {
          const row = payload.new || payload.old;
          if (row && (row.recipient_id === uid || row.requester_id === uid)) {
            refreshJoint();
            if (payload.eventType === 'INSERT' && row.recipient_id === uid && row.status === 'pending') {
              showToast(`New Joint Account pairing request from ${row.requester_name}!`);
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'joint_workspace_members' },
        () => {
          refreshJoint();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'joint_workspaces' },
        () => {
          refreshJoint();
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(metaChannel);
    };
  }, [
    user?.id,
    jointSchemaMissing,
    activeWorkspaceId,
    loadJointMetadata,
    loadAllWorkspaceAccountSummaries,
    loadWorkspaceData,
  ]);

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

  // Load persisted interchangeable card layout per user & workspace (defaults to Cash in Hero position)
  useEffect(() => {
    if (!user?.id) {
      setCardLayout(null);
      setIsSwapMode(false);
      setSelectedSwapId(null);
      return;
    }
    const wsKey = activeWorkspaceId || 'personal';
    try {
      const raw =
        localStorage.getItem(`fintrack_card_layout_v1_${user.id}_${wsKey}`) ||
        (wsKey === 'personal'
          ? localStorage.getItem(`fintrack_card_layout_v1_${user.id}`)
          : null);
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
  }, [user?.id, activeWorkspaceId]);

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
        const wsKey = activeWorkspaceId || 'personal';
        try {
          localStorage.setItem(
            `fintrack_card_layout_v1_${user.id}_${wsKey}`,
            JSON.stringify(next)
          );
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [user?.id, activeWorkspaceId]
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
          email: user.email.toLowerCase(),
          full_name: updates.fullName,
          avatar_url: finalAvatarUrl,
          theme_mode: updates.themeMode,
          theme_palette: updates.themePalette,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (profErr && isMissingSchemaError(profErr)) {
        // Fallback if email/theme_mode/theme_palette columns haven't been migrated yet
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

  // Handler: Add New Account Card (Personal or Joint Workspace)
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
      workspaceId: activeWorkspaceId,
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
          ...(activeWorkspaceId !== null ? { workspace_id: activeWorkspaceId } : {}),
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
        if (isMissingSchemaError(error) && activeWorkspaceId === null) {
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
            const added = { ...optimisticAccount, id: retry.data.id };
            setAccounts((prev) => [...prev, added]);
            syncAccountCacheForWorkspace(activeWorkspaceId, (prev) => [...prev, added]);
            showToast(`Added ${data.name}.`);
            return;
          }
        }
        throw new Error(error.message || 'Could not add account card.');
      }

      if (inserted) {
        const mapped = mapDbAccount(inserted);
        setAccounts((prev) => [...prev, mapped]);
        syncAccountCacheForWorkspace(activeWorkspaceId, (prev) => [...prev, mapped]);
        showToast(`Added ${data.name}.`);
        return;
      }
    }

    setAccounts((prev) => [...prev, optimisticAccount]);
    syncAccountCacheForWorkspace(activeWorkspaceId, (prev) => [...prev, optimisticAccount]);
    showToast(`Added ${data.name}.`);
  };

  // Handler: Delete Account Card (equal access for partners in Joint Account)
  const handleDeleteAccount = (account: Account) => {
    setConfirmDialog({
      title: `Remove "${account.name}"?`,
      message:
        'This card will be removed from your accounts list. Past transactions will remain in your activity history.',
      confirmLabel: 'Remove Card',
      variant: 'danger',
      onConfirm: async () => {
        setAccounts((prev) => prev.filter((a) => a.id !== account.id));
        syncAccountCacheForWorkspace(activeWorkspaceId, (prev) =>
          prev.filter((a) => a.id !== account.id)
        );
        if (isSupabaseConfigured && supabase && user && !account.id.startsWith('local-')) {
          const query = supabase.from('accounts').delete().eq('id', account.id);
          if (activeWorkspaceId) {
            await query.eq('workspace_id', activeWorkspaceId);
          } else {
            await query.eq('user_id', user.id);
          }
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
      let txInsert = await supabase
        .from('transactions')
        .insert({
          user_id: user.id,
          ...(activeWorkspaceId !== null ? { workspace_id: activeWorkspaceId } : {}),
          actor_name: user.fullName,
          account_name: data.accountName,
          amount: data.amount,
          intent: data.intent,
          category: data.category,
          notes: finalNotes,
          created_at: createdAt,
        })
        .select('*')
        .single();

      if (txInsert.error && isMissingSchemaError(txInsert.error) && activeWorkspaceId === null) {
        txInsert = await supabase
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
      }

      if (txInsert.data) {
        createdId = txInsert.data.id;
        createdAt = txInsert.data.created_at;
      }

      if (targetAcc && !targetAcc.id.startsWith('local-')) {
        const updateQuery = supabase
          .from('accounts')
          .update({ balance: nextBalance })
          .eq('id', targetAcc.id);
        if (activeWorkspaceId) {
          await updateQuery.eq('workspace_id', activeWorkspaceId);
        } else {
          await updateQuery.eq('user_id', user.id);
        }
      }
    }

    const newTx: Transaction = {
      id: createdId,
      userId: user?.id,
      workspaceId: activeWorkspaceId,
      actorName: user?.fullName || null,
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

    const nowIso = new Date().toISOString();
    setAccounts((prev) =>
      prev.map((acc) =>
        acc.name === data.accountName
          ? { ...acc, balance: nextBalance, updatedAt: nowIso }
          : acc
      )
    );
    syncAccountCacheForWorkspace(activeWorkspaceId, (prev) =>
      prev.map((acc) =>
        acc.name === data.accountName
          ? { ...acc, balance: nextBalance, updatedAt: nowIso }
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

    // Mobile-only Budget Alert: fire once per day per account ONLY if total spent today exceeds ₱5,000
    // (covers manual expenses, scanned receipts, and paid recurring bills checked off today)
    if (nativeAndroid && data.intent === 'expense') {
      const todayKey = toCycleKey(startOfLocalDay());
      const txDateKey = toCycleKey(new Date(createdAt));
      if (txDateKey === todayKey) {
        const priorTodaySpent = transactions
          .filter(
            (t) =>
              t.id !== createdId &&
              t.intent === 'expense' &&
              t.accountName === data.accountName &&
              toCycleKey(new Date(t.createdAt)) === todayKey
          )
          .reduce((sum, t) => sum + t.amount, 0);
        const todayTotalSpent = Math.round((priorTodaySpent + data.amount) * 100) / 100;
        checkAndTriggerDailySpendAlert({
          accountName: data.accountName,
          todayTotalSpent,
          workspaceKey: activeWorkspaceId || 'personal',
          dateKey: todayKey,
        }).catch(() => {});
      }
    }
  };

  // Handler: Transfer Funds (Within same workspace OR Cross-Workspace Personal ↔ Joint!)
  const handleTransferFunds = async (payload: TransferPayload) => {
    const getList = (wsId: string | null): Account[] => {
      if (wsId === activeWorkspaceId) return accounts;
      if (wsId === null) return personalAccountsCache;
      return jointAccountsByWorkspace[wsId] || [];
    };

    const getWsLabel = (wsId: string | null): string => {
      if (wsId === null) return 'Personal';
      return jointWorkspaces.find((w) => w.id === wsId)?.name || 'Joint Account';
    };

    const fromAcc = getList(payload.fromWorkspaceId).find((a) => a.id === payload.fromAccountId);
    const toAcc = getList(payload.toWorkspaceId).find((a) => a.id === payload.toAccountId);
    const isCrossWorkspace = payload.fromWorkspaceId !== payload.toWorkspaceId;

    if (!fromAcc || !toAcc || (!isCrossWorkspace && fromAcc.id === toAcc.id)) {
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

    const insertTransferRow = async (params: {
      workspaceId: string | null;
      accountName: string;
      amount: number;
      notes: string;
    }): Promise<Transaction> => {
      let rowId = `tx-trf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      let rowCreatedAt = createdAt;

      if (isSupabaseConfigured && supabase && user) {
        const basePayload: Record<string, any> = {
          user_id: user.id,
          account_name: params.accountName,
          amount: params.amount,
          category: 'Transfer',
          notes: params.notes,
          created_at: createdAt,
          ...(params.workspaceId !== null ? { workspace_id: params.workspaceId } : {}),
          actor_name: user.fullName,
        };

        let res = await supabase
          .from('transactions')
          .insert({ ...basePayload, intent: 'transfer' })
          .select('*')
          .single();

        if (res.error) {
          // Graceful fallback for older DB constraint or missing actor_name/workspace_id on Personal
          const fallbackPayload: Record<string, any> = {
            user_id: user.id,
            account_name: params.accountName,
            amount: params.amount,
            intent: 'edit_balance',
            category: 'Transfer',
            notes: params.notes,
            created_at: createdAt,
            ...(params.workspaceId !== null ? { workspace_id: params.workspaceId } : {}),
          };
          res = await supabase.from('transactions').insert(fallbackPayload).select('*').single();
        }

        if (res.data) {
          rowId = res.data.id;
          rowCreatedAt = res.data.created_at;
        }
      }

      return {
        id: rowId,
        userId: user?.id,
        workspaceId: params.workspaceId,
        actorName: user?.fullName || null,
        accountName: params.accountName,
        amount: params.amount,
        intent: 'transfer',
        category: 'Transfer',
        notes: params.notes,
        createdAt: rowCreatedAt,
      };
    };

    const updateAccountBalanceDb = async (
      acc: Account,
      wsId: string | null,
      nextBal: number
    ) => {
      if (!isSupabaseConfigured || !supabase || !user || acc.id.startsWith('local-')) return;
      const q = supabase.from('accounts').update({ balance: nextBal }).eq('id', acc.id);
      if (wsId) {
        await q.eq('workspace_id', wsId);
      } else {
        await q.eq('user_id', user.id);
      }
    };

    const visibleAddedEntries: Transaction[] = [];

    if (!isCrossWorkspace) {
      // Internal transfer within a single workspace (Personal or Joint)
      const transferNotes = formatTransferNotes(fromAcc.name, toAcc.name, payload.notes);
      const tx = await insertTransferRow({
        workspaceId: payload.fromWorkspaceId,
        accountName: fromAcc.name,
        amount: cleanAmount,
        notes: transferNotes,
      });
      if (payload.fromWorkspaceId === activeWorkspaceId) {
        visibleAddedEntries.push(tx);
      }
    } else {
      // Cross-workspace transfer: Personal ↔ Joint Account!
      // Privacy-preserving notes: inside Joint Account, show "Logan (Personal)" without exposing private card names
      const actorLabel = user?.fullName || 'Partner';
      const fromWsLabel = getWsLabel(payload.fromWorkspaceId);
      const toWsLabel = getWsLabel(payload.toWorkspaceId);

      const sourceNotes = formatCrossWorkspaceTransferNotes({
        perspective: 'source',
        fromLabel: fromAcc.name,
        toLabel:
          payload.toWorkspaceId !== null
            ? `${toWsLabel} (${toAcc.name})`
            : `${actorLabel} (Personal)`,
        userNote: payload.notes,
      });

      const destNotes = formatCrossWorkspaceTransferNotes({
        perspective: 'destination',
        fromLabel:
          payload.fromWorkspaceId !== null
            ? `${fromWsLabel} (${fromAcc.name})`
            : `${actorLabel} (Personal)`,
        toLabel: toAcc.name,
        userNote: payload.notes,
      });

      const [sourceTx, destTx] = await Promise.all([
        insertTransferRow({
          workspaceId: payload.fromWorkspaceId,
          accountName: fromAcc.name,
          amount: cleanAmount,
          notes: sourceNotes,
        }),
        insertTransferRow({
          workspaceId: payload.toWorkspaceId,
          accountName: toAcc.name,
          amount: cleanAmount,
          notes: destNotes,
        }),
      ]);

      if (payload.fromWorkspaceId === activeWorkspaceId) visibleAddedEntries.push(sourceTx);
      if (payload.toWorkspaceId === activeWorkspaceId) visibleAddedEntries.push(destTx);
    }

    // Optional transfer fee logged as a real expense on the source account
    if (cleanFee > 0) {
      const feeNotes = isCrossWorkspace
        ? `Transfer fee: ${getWsLabel(payload.fromWorkspaceId)} → ${getWsLabel(payload.toWorkspaceId)}`
        : `Transfer fee: ${fromAcc.name} → ${toAcc.name}`;
      let feeId = `tx-fee-${Date.now() + 1}`;
      let feeCreatedAt = createdAt;

      if (isSupabaseConfigured && supabase && user) {
        let feeRes = await supabase
          .from('transactions')
          .insert({
            user_id: user.id,
            ...(payload.fromWorkspaceId !== null
              ? { workspace_id: payload.fromWorkspaceId }
              : {}),
            actor_name: user.fullName,
            account_name: fromAcc.name,
            amount: cleanFee,
            intent: 'expense',
            category: 'Bank & Transfer Fees',
            notes: feeNotes,
            created_at: createdAt,
          })
          .select('*')
          .single();

        if (
          feeRes.error &&
          isMissingSchemaError(feeRes.error) &&
          payload.fromWorkspaceId === null
        ) {
          feeRes = await supabase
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
        }

        if (feeRes.data) {
          feeId = feeRes.data.id;
          feeCreatedAt = feeRes.data.created_at;
        }
      }

      if (payload.fromWorkspaceId === activeWorkspaceId) {
        visibleAddedEntries.push({
          id: feeId,
          userId: user?.id,
          workspaceId: payload.fromWorkspaceId,
          actorName: user?.fullName || null,
          accountName: fromAcc.name,
          amount: cleanFee,
          intent: 'expense',
          category: 'Bank & Transfer Fees',
          notes: feeNotes,
          createdAt: feeCreatedAt,
        });

        if (nativeAndroid) {
          const todayKey = toCycleKey(startOfLocalDay());
          const feeDateKey = toCycleKey(new Date(feeCreatedAt));
          if (feeDateKey === todayKey) {
            const priorTodaySpent = transactions
              .filter(
                (t) =>
                  t.id !== feeId &&
                  t.intent === 'expense' &&
                  t.accountName === fromAcc.name &&
                  toCycleKey(new Date(t.createdAt)) === todayKey
              )
              .reduce((sum, t) => sum + t.amount, 0);
            const todayTotalSpent = Math.round((priorTodaySpent + cleanFee) * 100) / 100;
            checkAndTriggerDailySpendAlert({
              accountName: fromAcc.name,
              todayTotalSpent,
              workspaceKey: activeWorkspaceId || 'personal',
              dateKey: todayKey,
            }).catch(() => {});
          }
        }
      }
    }

    await Promise.all([
      updateAccountBalanceDb(fromAcc, payload.fromWorkspaceId, nextFromBalance),
      updateAccountBalanceDb(toAcc, payload.toWorkspaceId, nextToBalance),
    ]);

    if (visibleAddedEntries.length > 0) {
      const addedIds = new Set(visibleAddedEntries.map((e) => e.id));
      setTransactions((prev) =>
        [...visibleAddedEntries, ...prev.filter((t) => !addedIds.has(t.id))].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
      );
    }

    const nowIso = new Date().toISOString();
    // Update caches for both source & destination workspaces
    syncAccountCacheForWorkspace(payload.fromWorkspaceId, (prev) =>
      prev.map((acc) =>
        acc.id === fromAcc.id ? { ...acc, balance: nextFromBalance, updatedAt: nowIso } : acc
      )
    );
    syncAccountCacheForWorkspace(payload.toWorkspaceId, (prev) =>
      prev.map((acc) =>
        acc.id === toAcc.id ? { ...acc, balance: nextToBalance, updatedAt: nowIso } : acc
      )
    );

    // Update visible active accounts array
    setAccounts((prev) =>
      prev.map((acc) => {
        if (payload.fromWorkspaceId === activeWorkspaceId && acc.id === fromAcc.id) {
          return { ...acc, balance: nextFromBalance, updatedAt: nowIso };
        }
        if (payload.toWorkspaceId === activeWorkspaceId && acc.id === toAcc.id) {
          return { ...acc, balance: nextToBalance, updatedAt: nowIso };
        }
        return acc;
      })
    );

    const routeSummary = isCrossWorkspace
      ? `${getWsLabel(payload.fromWorkspaceId)} (${fromAcc.name}) → ${getWsLabel(
          payload.toWorkspaceId
        )} (${toAcc.name})`
      : `${fromAcc.name} → ${toAcc.name}`;

    showToast(
      cleanFee > 0
        ? `Transferred ${formatCurrency(cleanAmount)}: ${routeSummary} (+${formatCurrency(cleanFee)} fee).`
        : `Transferred ${formatCurrency(cleanAmount)}: ${routeSummary}.`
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

  // Handler: Delete Transaction & Revert Balance (equal access in Joint Account; handles internal & cross-workspace transfers!)
  const handleDeleteTransaction = (id: string) => {
    const target = transactions.find((t) => t.id === id);
    if (!target) return;

    const deleteTxDb = async () => {
      if (!isSupabaseConfigured || !supabase || !user) return;
      const q = supabase.from('transactions').delete().eq('id', id);
      if (activeWorkspaceId) {
        await q.eq('workspace_id', activeWorkspaceId);
      } else {
        await q.eq('user_id', user.id);
      }
    };

    const updateAccDb = async (acc: Account, nextBal: number) => {
      if (!isSupabaseConfigured || !supabase || !user || acc.id.startsWith('local-')) return;
      const q = supabase.from('accounts').update({ balance: nextBal }).eq('id', acc.id);
      if (activeWorkspaceId) {
        await q.eq('workspace_id', activeWorkspaceId);
      } else {
        await q.eq('user_id', user.id);
      }
    };

    if (target.intent === 'transfer') {
      const info = parseTransferInfo(target);

      if (info.isCrossWorkspace) {
        const localAcc = accounts.find((a) => a.name === target.accountName);
        const revertedBal = localAcc
          ? Math.round(
              (info.direction === 'out'
                ? localAcc.balance + target.amount
                : localAcc.balance - target.amount) * 100
            ) / 100
          : null;

        setConfirmDialog({
          title: 'Delete Transfer Record?',
          message: `Remove this cross-account transfer (${formatCurrency(target.amount)})?${
            localAcc && revertedBal !== null
              ? ` ${localAcc.name} in this workspace will update from ${formatCurrency(
                  localAcc.balance
                )} to ${formatCurrency(
                  revertedBal
                )}. (If you also want to reverse the other workspace's side, delete its matching entry there.)`
              : ''
          }`,
          confirmLabel: 'Delete Entry',
          variant: 'danger',
          onConfirm: async () => {
            setTransactions((prev) => prev.filter((t) => t.id !== id));
            const nowIso = new Date().toISOString();
            if (localAcc && revertedBal !== null) {
              setAccounts((prev) =>
                prev.map((acc) =>
                  acc.id === localAcc.id
                    ? { ...acc, balance: revertedBal, updatedAt: nowIso }
                    : acc
                )
              );
              syncAccountCacheForWorkspace(activeWorkspaceId, (prev) =>
                prev.map((acc) =>
                  acc.id === localAcc.id
                    ? { ...acc, balance: revertedBal, updatedAt: nowIso }
                    : acc
                )
              );
            }
            await deleteTxDb();
            if (localAcc && revertedBal !== null) {
              await updateAccDb(localAcc, revertedBal);
            }
            showToast('Transfer entry removed and balance updated.');
          },
        });
        return;
      }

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
          const applyRevert = (prev: Account[]) =>
            prev.map((acc) => {
              if (fromAcc && acc.id === fromAcc.id && revertedFrom !== null) {
                return { ...acc, balance: revertedFrom, updatedAt: nowIso };
              }
              if (toAcc && acc.id === toAcc.id && revertedTo !== null) {
                return { ...acc, balance: revertedTo, updatedAt: nowIso };
              }
              return acc;
            });

          setAccounts(applyRevert);
          syncAccountCacheForWorkspace(activeWorkspaceId, applyRevert);

          await deleteTxDb();
          if (fromAcc && revertedFrom !== null) await updateAccDb(fromAcc, revertedFrom);
          if (toAcc && revertedTo !== null) await updateAccDb(toAcc, revertedTo);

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
          const nowIso = new Date().toISOString();
          const applyBal = (prev: Account[]) =>
            prev.map((acc) =>
              acc.id === matchingAcc.id
                ? { ...acc, balance: nextBalance, updatedAt: nowIso }
                : acc
            );
          setAccounts(applyBal);
          syncAccountCacheForWorkspace(activeWorkspaceId, applyBal);
        }

        await deleteTxDb();
        if (matchingAcc && nextBalance !== null) {
          await updateAccDb(matchingAcc, nextBalance);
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

    const dbPayload: Record<string, any> = {
      user_id: user.id,
      ...(activeWorkspaceId !== null ? { workspace_id: activeWorkspaceId } : {}),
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
          ? activeWorkspaceId
            ? await supabase
                .from('recurring_items')
                .update(dbPayload)
                .eq('id', payload.id)
                .eq('workspace_id', activeWorkspaceId)
                .select('*')
                .single()
            : await supabase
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
          const delQuery = supabase.from('recurring_items').delete().eq('id', item.id);
          if (activeWorkspaceId) {
            await delQuery.eq('workspace_id', activeWorkspaceId);
          } else {
            await delQuery.eq('user_id', user.id);
          }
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
      const updQuery = supabase
        .from('recurring_items')
        .update({
          paid_cycles: nextPaid,
          skipped_cycles: nextSkipped,
          completed_occurrences: nextCompleted,
        })
        .eq('id', item.id);
      if (activeWorkspaceId) {
        await updQuery.eq('workspace_id', activeWorkspaceId);
      } else {
        await updQuery.eq('user_id', user.id);
      }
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

  // Joint Account Pairing & Management Handlers
  const handleSendPairRequest = async (params: {
    partnerEmail: string;
    workspaceName?: string;
    workspaceId?: string | null;
  }) => {
    if (!isSupabaseConfigured || !supabase || !user) {
      throw new Error('Supabase must be configured to pair accounts.');
    }

    const { data, error } = await supabase.rpc('send_joint_pair_request', {
      p_partner_email: params.partnerEmail,
      p_workspace_name: params.workspaceName || 'Joint Account',
      p_workspace_id: params.workspaceId || null,
    });

    if (error) {
      if (isMissingSchemaError(error)) {
        setJointSchemaMissing(true);
        throw new Error(
          'Run the updated supabase/schema.sql in Supabase SQL Editor first to enable pairing.'
        );
      }
      throw new Error(error.message || 'Could not send pairing request.');
    }

    await loadJointMetadata(user.id);
    const recipient = data?.recipient_name || params.partnerEmail;
    showToast(`Pairing request sent to ${recipient}.`);
  };

  const handleRespondPairRequest = async (request: JointPairRequest, accept: boolean) => {
    if (!isSupabaseConfigured || !supabase || !user) return;
    const { data, error } = await supabase.rpc('respond_joint_pair_request', {
      p_request_id: request.id,
      p_accept: accept,
    });

    if (error) {
      throw new Error(error.message || 'Could not update pairing request.');
    }

    const workspaces = await loadJointMetadata(user.id);
    await loadAllWorkspaceAccountSummaries(user.id, workspaces);

    if (accept) {
      showToast(
        `Paired with ${request.requesterName}! "Swap Account" is now ready in the navbar & Profile.`
      );
      if (data?.workspace_id) {
        // Keep current workspace or allow immediate swap; caches are now synced
      }
    } else {
      showToast(`Declined pairing request from ${request.requesterName}.`);
    }
  };

  const handleCancelPairRequest = async (request: JointPairRequest) => {
    if (!isSupabaseConfigured || !supabase || !user) return;
    const { error } = await supabase.rpc('cancel_joint_pair_request', {
      p_request_id: request.id,
    });
    if (error) {
      showToast(error.message || 'Could not cancel request.');
      return;
    }
    await loadJointMetadata(user.id);
    showToast('Pairing request cancelled.');
  };

  const handleRenameWorkspace = async (workspaceId: string, nextName: string) => {
    if (!isSupabaseConfigured || !supabase || !user) return;
    const { error } = await supabase.rpc('rename_joint_workspace', {
      p_workspace_id: workspaceId,
      p_name: nextName,
    });
    if (error) {
      throw new Error(error.message || 'Could not rename joint account.');
    }
    setJointWorkspaces((prev) =>
      prev.map((w) => (w.id === workspaceId ? { ...w, name: nextName } : w))
    );
    showToast(`Renamed joint account to "${nextName}".`);
  };

  const handleOptOutWorkspace = (ws: JointWorkspace) => {
    if (!user) return;
    const partner = ws.members.find((m) => m.userId !== user.id);

    setConfirmDialog({
      title: `Stop Pairing & Opt Out of "${ws.name}"?`,
      message: partner
        ? `You will leave "${ws.name}" and return to your Personal Account. ${partner.fullName} will keep full access to "${ws.name}" and all its cards, transactions, and bills — just without a pair.`
        : `You are the only remaining member of "${ws.name}". Opting out will also remove this empty joint account.`,
      confirmCheckboxLabel: partner
        ? `I confirm I want to opt out of "${ws.name}" while ${partner.fullName} keeps solo access.`
        : `I confirm I want to leave and remove "${ws.name}".`,
      confirmLabel: 'Confirm Opt Out',
      variant: 'warning',
      onConfirm: async () => {
        if (!isSupabaseConfigured || !supabase) return;
        const { error } = await supabase.rpc('opt_out_joint_workspace', {
          p_workspace_id: ws.id,
        });
        if (error) {
          showToast(error.message || 'Could not opt out of joint account.');
          return;
        }
        const nextWorkspaces = await loadJointMetadata(user.id);
        await loadAllWorkspaceAccountSummaries(user.id, nextWorkspaces);
        if (activeWorkspaceId === ws.id) {
          setActiveWorkspaceId(null);
          try {
            localStorage.removeItem(`fintrack_active_workspace_${user.id}`);
          } catch {
            // ignore
          }
          await loadWorkspaceData(user.id, null);
        }
        showToast(`Opted out of "${ws.name}".`);
      },
    });
  };

  const handleDeleteWorkspace = (ws: JointWorkspace) => {
    if (!user) return;
    const partner = ws.members.find((m) => m.userId !== user.id);

    setConfirmDialog({
      title: `Delete "${ws.name}" Permanently?`,
      message: partner
        ? `This will permanently delete "${ws.name}" — including ALL shared cards, balances, transactions, and recurring bills — for BOTH you and ${partner.fullName}. Neither partner will retain access. This cannot be undone.`
        : `This will permanently delete "${ws.name}" along with all its cards, transactions, and recurring schedules. Your Personal Account will not be affected.`,
      confirmTextRequired: 'DELETE',
      confirmLabel: 'Delete Permanently',
      variant: 'danger',
      onConfirm: async () => {
        if (!isSupabaseConfigured || !supabase) return;
        const { error } = await supabase.rpc('delete_joint_workspace', {
          p_workspace_id: ws.id,
        });
        if (error) {
          showToast(error.message || 'Could not delete joint account.');
          return;
        }
        const nextWorkspaces = await loadJointMetadata(user.id);
        await loadAllWorkspaceAccountSummaries(user.id, nextWorkspaces);
        if (activeWorkspaceId === ws.id) {
          setActiveWorkspaceId(null);
          try {
            localStorage.removeItem(`fintrack_active_workspace_${user.id}`);
          } catch {
            // ignore
          }
          await loadWorkspaceData(user.id, null);
        }
        showToast(`Permanently deleted "${ws.name}".`);
      },
    });
  };

  const handleSignOut = async () => {
    const prevUid = user?.id || loadedUserIdRef.current;
    await signOut();
    loadedUserIdRef.current = null;
    setUser(null);
    setAccounts([]);
    setTransactions([]);
    setRecurringItems([]);
    setJointWorkspaces([]);
    setPairRequests([]);
    setActiveWorkspaceId(null);
    setPersonalAccountsCache([]);
    setJointAccountsByWorkspace({});
    setJointSchemaMissing(false);
    setGmailConnection(null);
    setGmailProcessedEmails([]);
    setGmailSchemaMissing(false);
    setSnoozedKeys([]);
    setSchemaNotice(null);
    lastAutoPromptKeyRef.current = '';
    try {
      localStorage.removeItem('fintrack_user');
      localStorage.removeItem('fintrack_payroll_prefs_v2');
      if (prevUid) {
        localStorage.removeItem(`fintrack_recurring_${prevUid}`);
        localStorage.removeItem(`fintrack_active_workspace_${prevUid}`);
      }
    } catch {
      // Ignore storage errors
    }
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

  const activeWorkspace = useMemo(
    () =>
      activeWorkspaceId
        ? jointWorkspaces.find((w) => w.id === activeWorkspaceId) || null
        : null,
    [activeWorkspaceId, jointWorkspaces]
  );

  const incomingPairRequestCount = useMemo(
    () =>
      user
        ? pairRequests.filter((r) => r.status === 'pending' && r.recipientId === user.id).length
        : 0,
    [pairRequests, user]
  );

  const activePartner = useMemo(
    () =>
      activeWorkspace && user
        ? activeWorkspace.members.find((m) => m.userId !== user.id) || null
        : null,
    [activeWorkspace, user]
  );

  const openTransferModal = (
    mode: 'internal' | 'cross' = 'internal',
    crossJointId: string | null = null
  ) => {
    setTransferModalState({ isOpen: true, mode, crossJointId });
  };

  const openAddEntryModal = (
    intent: TransactionIntent = 'expense',
    category?: string,
    openScanner = false
  ) => {
    setAddModalPreset({ intent, category, openScanner });
    setIsAddModalOpen(true);
  };

  const modalPendingQueue = focusedOccurrence
    ? [focusedOccurrence]
    : activeUnSnoozedPending.length > 0
    ? activeUnSnoozedPending
    : allPendingOccurrences;

  // Gmail OAuth Bill & Receipt Auto-Tracker handlers
  const handleSyncGmailNow = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!user || isGmailSyncing) return;
      setIsGmailSyncing(true);
      try {
        const summary = await triggerGmailSync({
          rescanIgnored: !options?.silent,
        });
        const gmailState = await fetchGmailState(user.id);
        setGmailConnection(gmailState.connection);
        setGmailProcessedEmails(gmailState.emails);
        setGmailSchemaMissing(gmailState.schemaMissing);

        if (
          summary.autoAppliedReceipts > 0 ||
          summary.autoCreatedBills > 0 ||
          summary.matchedExistingBills > 0
        ) {
          await loadWorkspaceData(user.id, activeWorkspaceId);
          await loadAllWorkspaceAccountSummaries(user.id, jointWorkspaces);
        }

        if (!options?.silent) {
          const parts: string[] = [];
          if (summary.autoAppliedReceipts > 0) {
            parts.push(`${summary.autoAppliedReceipts} receipt(s) logged`);
          }
          if (summary.autoCreatedBills > 0) {
            parts.push(`${summary.autoCreatedBills} bill(s) added`);
          }
          if (summary.matchedExistingBills > 0) {
            parts.push(`${summary.matchedExistingBills} bill(s) matched`);
          }
          if (summary.pendingReview > 0) {
            parts.push(`${summary.pendingReview} waiting for review`);
          }
          showToast(
            parts.length > 0
              ? `Gmail synced: ${parts.join(', ')}.`
              : `Gmail synced — no new receipts or bills (${summary.scanned} checked).`
          );
        } else if (
          summary.autoAppliedReceipts > 0 ||
          summary.autoCreatedBills > 0 ||
          summary.pendingReview > 0
        ) {
          showToast(
            `Gmail updated: ${summary.autoAppliedReceipts} receipt(s), ${summary.autoCreatedBills} bill(s), ${summary.pendingReview} to review.`
          );
        }
      } catch (err: any) {
        if (!options?.silent) {
          showToast(err?.message || 'Gmail sync failed.');
        }
        if (user) {
          const gmailState = await fetchGmailState(user.id).catch(() => null);
          if (gmailState) {
            setGmailConnection(gmailState.connection);
            setGmailProcessedEmails(gmailState.emails);
          }
        }
      } finally {
        setIsGmailSyncing(false);
      }
    },
    [
      user,
      isGmailSyncing,
      activeWorkspaceId,
      jointWorkspaces,
      loadWorkspaceData,
      loadAllWorkspaceAccountSummaries,
      showToast,
    ]
  );

  const handleConnectGmail = async () => {
    if (!user || isGmailConnecting) return;
    setIsGmailConnecting(true);
    try {
      const url = await requestGmailAuthUrl({
        workspaceId: activeWorkspaceId,
      });
      if (nativeAndroid) {
        const { Browser } = await import('@capacitor/browser');
        await Browser.open({ url, presentationStyle: 'popover' });
      } else {
        window.location.assign(url);
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not start Gmail connection.');
    } finally {
      setIsGmailConnecting(false);
    }
  };

  const handleDisconnectGmail = () => {
    if (!user || !gmailConnection) return;
    setConfirmDialog({
      title: 'Disconnect Gmail?',
      message: `Stop scanning ${gmailConnection.gmailAddress} for receipts and bills? Your already-logged transactions and scheduled bills will stay intact.`,
      confirmLabel: 'Disconnect',
      variant: 'danger',
      onConfirm: async () => {
        await disconnectGmailAccount();
        setGmailConnection(null);
        showToast('Gmail disconnected.');
      },
    });
  };

  const handleUpdateGmailPreferences = async (
    patch: Partial<{
      syncEnabled: boolean;
      autoApplyReceipts: boolean;
      autoCreateBills: boolean;
      defaultAccountName: string | null;
      targetWorkspaceId: string | null;
    }>
  ) => {
    if (!user) return;
    try {
      const updated = await updateGmailPreferences(user.id, patch);
      if (updated) setGmailConnection(updated);
      showToast('Gmail preferences saved.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update Gmail preferences.');
    }
  };

  const handleApproveGmailEmail = async (
    email: GmailProcessedEmail,
    accountName: string
  ) => {
    if (!user || !email.amount) return;
    try {
      if (email.kind === 'bill') {
        const effectiveDate =
          email.dueDate || email.emailDate || toCycleKey(startOfLocalDay());
        const dueDayPart = Number(effectiveDate.split('-')[2]) || 1;
        await handleSaveRecurring({
          name: email.merchant || email.subject.slice(0, 48) || 'Gmail Bill',
          kind: 'expense',
          amount: email.amount,
          accountName,
          category: email.category || 'Utilities & Bills',
          recurrence: 'monthly',
          dueDay: Math.min(31, Math.max(1, dueDayPart)),
          startDate: effectiveDate,
          durationType: 'ongoing',
          paidCycles: [],
          notes: `Added from Gmail: ${email.subject.slice(0, 120)}`,
          isActive: true,
        });
      } else {
        await handleAddTransaction({
          accountName,
          amount: email.amount,
          intent: 'expense',
          category: email.category || 'Other',
          notes: `${email.merchant} (Gmail receipt)`,
          entryDate: email.emailDate || undefined,
        });
      }

      await markGmailEmailStatus(user.id, email.id, 'applied');
      setGmailProcessedEmails((prev) =>
        prev.map((row) => (row.id === email.id ? { ...row, status: 'applied' } : row))
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not apply Gmail item.');
    }
  };

  const handleDismissGmailEmail = async (email: GmailProcessedEmail) => {
    if (!user) return;
    try {
      await markGmailEmailStatus(user.id, email.id, 'dismissed');
      setGmailProcessedEmails((prev) =>
        prev.map((row) =>
          row.id === email.id ? { ...row, status: 'dismissed' } : row
        )
      );
      showToast('Dismissed Gmail item.');
    } catch (err: any) {
      showToast(err?.message || 'Could not dismiss item.');
    }
  };

  // Handle web redirect callback (?gmail_connected=1 or ?gmail_error=...)
  useEffect(() => {
    if (!user || gmailWebCallbackRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('gmail_connected');
    const gmailErr = params.get('gmail_error');
    if (!connected && !gmailErr) return;

    gmailWebCallbackRef.current = true;
    params.delete('gmail_connected');
    params.delete('gmail_error');
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    if (gmailErr) {
      showToast(`Gmail error: ${gmailErr}`);
      return;
    }

    if (connected === '1') {
      handleTabChange('profile');
      showToast('Gmail connected! Syncing recent receipts & bills...');
      fetchGmailState(user.id)
        .then((state) => {
          setGmailConnection(state.connection);
          setGmailProcessedEmails(state.emails);
          setGmailSchemaMissing(state.schemaMissing);
          return handleSyncGmailNow();
        })
        .catch(() => {});
    }
  }, [user, handleTabChange, handleSyncGmailNow, showToast]);

  // Background auto-sync (throttled to max once every 15 minutes)
  useEffect(() => {
    if (!user || !gmailConnection?.syncEnabled || gmailSchemaMissing) return;
    const now = Date.now();
    const lastSyncTs = gmailConnection.lastSyncedAt
      ? new Date(gmailConnection.lastSyncedAt).getTime()
      : 0;
    const throttleMs = 15 * 60 * 1000;
    if (now - gmailLastAutoSyncRef.current < throttleMs) return;
    if (lastSyncTs && now - lastSyncTs < throttleMs) {
      gmailLastAutoSyncRef.current = now;
      return;
    }

    gmailLastAutoSyncRef.current = now;
    const timer = window.setTimeout(() => {
      handleSyncGmailNow({ silent: true });
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [
    user,
    gmailConnection?.syncEnabled,
    gmailConnection?.lastSyncedAt,
    gmailSchemaMissing,
    handleSyncGmailNow,
  ]);

  if (isFeaturesRoute) {
    return (
      <FeaturesAssessmentPage
        themeMode={themeMode}
        onToggleThemeMode={handleToggleThemeMode}
        onExitToApp={() => {
          window.history.pushState({}, '', '/');
          setIsFeaturesRoute(false);
        }}
      />
    );
  }

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center">
        <CubeLoader label="Loading GastoTaka..." />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        {authView === 'signup' ? (
          <SignUpPage
            themeMode={themeMode}
            onToggleThemeMode={handleToggleThemeMode}
            onSwitchToLogin={() => setAuthView('login')}
          />
        ) : (
          <LoginPage
            themeMode={themeMode}
            onToggleThemeMode={handleToggleThemeMode}
            onLogin={signInWithGoogle}
            onSwitchToSignUp={() => setAuthView('signup')}
          />
        )}
        {nativeAndroid && (
          <AppUpdateModal
            isOpen={isOtaModalOpen}
            currentVersion={appBundleVersion}
            manifest={otaManifest}
            requiresNativeApk={otaRequiresNativeApk}
            isInstalling={isOtaInstalling}
            downloadPercent={otaDownloadPercent}
            errorMessage={otaError}
            onInstallNow={handleOtaInstallNow}
            onDownloadApkFallback={handleDownloadApkFallback}
            onLater={handleOtaLater}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col antialiased transition-colors duration-200">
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
        jointWorkspaces={jointWorkspaces}
        activeWorkspaceId={activeWorkspaceId}
        incomingPairRequestCount={incomingPairRequestCount}
        onSwitchWorkspace={handleSwitchWorkspace}
        onToggleThemeMode={handleToggleThemeMode}
        onOpenProfileTab={() => handleTabChange('profile')}
        onOpenDueReview={() => {
          setFocusedOccurrence(null);
          setSnoozedKeys([]);
          setIsDueModalOpen(true);
        }}
      />

      {/* Main Content with bottom breathing room for floating tab dock + PWA safe area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-7 pb-[calc(6.5rem+env(safe-area-inset-bottom))] space-y-6 sm:space-y-8">
        {/* Active Joint Account Banner — clear visual context when managing shared finances */}
        {activeWorkspace && (
          <div className="px-4 py-3 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-indigo-950 dark:text-indigo-100 truncate">
                  {activeWorkspace.name}
                </div>
                <div className="text-[11px] text-indigo-700 dark:text-indigo-300 truncate">
                  {activePartner
                    ? `Paired with ${activePartner.fullName} · Equal access to all cards, bills & activity`
                    : 'Solo access (unpaired) · You can re-pair anytime in Profile'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openTransferModal('cross', activeWorkspace.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-slate-800 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-400/30 transition cursor-pointer"
              >
                <Send className="w-3 h-3" />
                <span>Personal ↔ Joint</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchWorkspace(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Personal</span>
              </button>
            </div>
          </div>
        )}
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

        <MotionConfig reducedMotion="user">
          <AnimatePresence mode="wait" custom={tabDirection} initial={false}>
            {/* TAB 1: Overview (Featured Card / Cash / Total Balance, Interchangeable Cards, Analytics) */}
            {activeTab === 'overview' && (
              <motion.div
                key="overview"
                custom={tabDirection}
                variants={TAB_PANEL_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-6 sm:space-y-8"
              >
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
              onOpenReceiptScanner={() => openAddEntryModal('expense', undefined, true)}
              onOpenTransferModal={() => openTransferModal('internal')}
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

            {/* Recent Activity Preview (Last 3 Entries) */}
            <TransactionList
              transactions={transactions}
              accounts={sortedAccounts}
              isJointWorkspace={activeWorkspaceId !== null}
              onDeleteTransaction={handleDeleteTransaction}
              limit={3}
              onViewAll={() => {
                handleTabChange('profile', { scrollToTop: false });
                window.setTimeout(() => {
                  document
                    .getElementById('full-recent-activity')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 260);
              }}
            />

            {/* Spending by Category & Outflow per Account */}
            <AnalyticsSection transactions={transactions} accounts={sortedAccounts} />
              </motion.div>
            )}

            {/* TAB 2: Bills & Salary Schedule */}
            {activeTab === 'schedules' && (
              <motion.div
                key="schedules"
                custom={tabDirection}
                variants={TAB_PANEL_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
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
              </motion.div>
            )}

            {/* TAB 3: Profile, Joint Account Pairing & Recent Activity */}
            {activeTab === 'profile' && (
              <motion.div
                key="profile"
                custom={tabDirection}
                variants={TAB_PANEL_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-6 sm:space-y-8"
              >
            <ProfilePanel
              user={user}
              themeMode={themeMode}
              themePalette={themePalette}
              hasJointAccount={jointWorkspaces.length > 0}
              isViewingJoint={activeWorkspaceId !== null}
              onSwapAccount={() => {
                if (activeWorkspaceId) {
                  handleSwitchWorkspace(null);
                } else if (jointWorkspaces[0]) {
                  handleSwitchWorkspace(jointWorkspaces[0].id);
                }
              }}
              onChangeThemeMode={(m) => setThemeMode(m)}
              onChangeThemePalette={(p) => setThemePalette(p)}
              onOpenTelegramModal={() => setIsTelegramModalOpen(true)}
              onSignOut={handleSignOut}
              isNativeAndroid={nativeAndroid}
              appBundleVersion={appBundleVersion}
              otaPreference={otaPreference}
              isCheckingUpdate={isOtaChecking}
              onChangeOtaPreference={handleChangeOtaPreference}
              onCheckForUpdates={() => runOtaCheck(true)}
              onSaveProfile={handleSaveProfile}
            />

            <JointAccountSection
              user={user}
              jointWorkspaces={jointWorkspaces}
              activeWorkspaceId={activeWorkspaceId}
              pairRequests={pairRequests}
              schemaNotice={jointSchemaMissing}
              onRetrySync={() =>
                loadUserData(
                  user.id,
                  { full_name: user.fullName, avatar_url: user.avatarUrl },
                  user.email,
                  true
                )
              }
              onSendPairRequest={handleSendPairRequest}
              onRespondPairRequest={handleRespondPairRequest}
              onCancelPairRequest={handleCancelPairRequest}
              onSwitchWorkspace={handleSwitchWorkspace}
              onOpenCrossTransfer={(wsId) => openTransferModal('cross', wsId)}
              onRenameWorkspace={handleRenameWorkspace}
              onOptOutWorkspace={handleOptOutWorkspace}
              onDeleteWorkspace={handleDeleteWorkspace}
            />

            <GmailSyncSection
              connection={gmailConnection}
              processedEmails={gmailProcessedEmails}
              accounts={sortedAccounts}
              jointWorkspaces={jointWorkspaces}
              schemaMissing={gmailSchemaMissing}
              isConnecting={isGmailConnecting}
              isSyncing={isGmailSyncing}
              onConnect={handleConnectGmail}
              onSyncNow={() => handleSyncGmailNow()}
              onDisconnect={handleDisconnectGmail}
              onUpdatePreferences={handleUpdateGmailPreferences}
              onApproveEmail={handleApproveGmailEmail}
              onDismissEmail={handleDismissGmailEmail}
              onRetrySchemaCheck={async () => {
                if (!user) return;
                const state = await fetchGmailState(user.id);
                setGmailConnection(state.connection);
                setGmailProcessedEmails(state.emails);
                setGmailSchemaMissing(state.schemaMissing);
                if (!state.schemaMissing) {
                  showToast('Gmail tables detected!');
                }
              }}
            />

            <TransactionList
              id="full-recent-activity"
              transactions={transactions}
              accounts={sortedAccounts}
              isJointWorkspace={activeWorkspaceId !== null}
              onDeleteTransaction={handleDeleteTransaction}
            />
              </motion.div>
            )}
          </AnimatePresence>
        </MotionConfig>
      </main>

      {/* Floating Bottom Tab Navigation (Uiverse Glass Dock) */}
      <FloatingTabs
        activeTab={activeTab}
        onChangeTab={(tab) => handleTabChange(tab)}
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
        initialOpenScanner={addModalPreset.openScanner}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddTransaction}
        onScheduleFutureIncome={handleScheduleFutureIncome}
        onOpenSalaryCalculator={() => setIsSalaryCalcOpen(true)}
        onScanError={(msg) => showToast(msg)}
      />

      <TransferModal
        isOpen={transferModalState.isOpen}
        accounts={sortedAccounts}
        activeWorkspaceId={activeWorkspaceId}
        personalAccounts={
          activeWorkspaceId === null ? sortedAccounts : personalAccountsCache
        }
        jointWorkspaces={jointWorkspaces}
        jointAccountsByWorkspace={jointAccountsByWorkspace}
        initialFromAccount={featuredAccount?.name}
        initialMode={transferModalState.mode}
        initialCrossJointId={transferModalState.crossJointId}
        onClose={() =>
          setTransferModalState((prev) => ({ ...prev, isOpen: false }))
        }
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

      {nativeAndroid && (
        <AppUpdateModal
          isOpen={isOtaModalOpen}
          currentVersion={appBundleVersion}
          manifest={otaManifest}
          requiresNativeApk={otaRequiresNativeApk}
          isInstalling={isOtaInstalling}
          downloadPercent={otaDownloadPercent}
          errorMessage={otaError}
          onInstallNow={handleOtaInstallNow}
          onDownloadApkFallback={handleDownloadApkFallback}
          onLater={handleOtaLater}
        />
      )}
    </div>
  );
}

export default App;
