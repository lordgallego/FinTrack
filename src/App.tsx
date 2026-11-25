import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { TotalNetWorth } from './components/TotalNetWorth';
import { AccountCard } from './components/AccountCard';
import { AnalyticsSection } from './components/AnalyticsSection';
import { TransactionList } from './components/TransactionList';
import { AddTransactionModal } from './components/AddTransactionModal';
import { EditBalanceModal } from './components/EditBalanceModal';
import { TelegramConnectModal } from './components/TelegramConnectModal';
import { LoginPage } from './components/LoginPage';
import { SignUpPage } from './components/SignUpPage';
import { Account, Transaction, UserProfile, AccountName, TransactionIntent } from './types';
import { supabase, isSupabaseConfigured, signOut, signInWithGoogle } from './lib/supabase';
import { Shield, CheckCircle2 } from 'lucide-react';

export function App() {
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authView, setAuthView] = useState<'login' | 'signup'>('login');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTelegramModalOpen, setIsTelegramModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Show temporary toast notification
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Listen to Supabase Auth State changes & sync database if configured
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsLoadingAuth(false);
      return;
    }
    const client = supabase;

    const loadUserData = async (userId: string, userMeta: any, email: string) => {
      try {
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

        // 2. Fetch Accounts
        const { data: dbAccounts } = await client
          .from('accounts')
          .select('*')
          .eq('user_id', userId);

        if (dbAccounts && dbAccounts.length > 0) {
          const mappedAccounts: Account[] = dbAccounts.map((a: any) => ({
            id: a.id,
            name: a.name as AccountName,
            balance: parseFloat(a.balance) || 0,
            currency: a.currency || 'PHP',
            color:
              a.name === 'Landbank'
                ? '#15803d'
                : a.name === 'Maribank'
                ? '#ea580c'
                : a.name === 'GoTyme'
                ? '#7c3aed'
                : '#059669',
            icon:
              a.name === 'Landbank'
                ? 'Building2'
                : a.name === 'Maribank'
                ? 'Landmark'
                : a.name === 'GoTyme'
                ? 'Smartphone'
                : 'Wallet',
            updatedAt: a.created_at,
          }));
          setAccounts(mappedAccounts);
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
            accountName: t.account_name as AccountName,
            amount: parseFloat(t.amount) || 0,
            intent: t.intent as TransactionIntent,
            category: t.category || 'General',
            notes: t.notes || '',
            rawMessage: t.raw_message || undefined,
            createdAt: t.created_at,
          }));
          setTransactions(mappedTx);
        }
      } catch (err) {
        console.error('Error fetching Supabase user data:', err);
      } finally {
        setIsLoadingAuth(false);
      }
    };

    client.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadUserData(session.user.id, session.user.user_metadata, session.user.email || '');
      } else {
        setUser(null);
        setAccounts([]);
        setTransactions([]);
        setIsLoadingAuth(false);
      }
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        loadUserData(session.user.id, session.user.user_metadata, session.user.email || '');
        if (event === 'SIGNED_IN') {
          showToast('Signed in successfully!');
        }
      } else {
        setUser(null);
        setAccounts([]);
        setTransactions([]);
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
            setTransactions((prev) => [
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
              ...prev.filter((t) => t.id !== newRow.id),
            ]);
            showToast(`New ${newRow.intent} of ₱${newRow.amount} received from Telegram!`);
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
                acc.name === updated.name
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
  }, []);

  // Handler: Add Transaction & Update Account Balance
  const handleAddTransaction = (data: {
    accountName: AccountName;
    amount: number;
    intent: TransactionIntent;
    category: string;
    notes: string;
  }) => {
    const newTx: Transaction = {
      id: `tx-${Date.now()}`,
      accountName: data.accountName,
      amount: data.amount,
      intent: data.intent,
      category: data.category,
      notes: data.notes,
      createdAt: new Date().toISOString(),
    };

    setTransactions((prev) => [newTx, ...prev]);

    // Update matching account balance
    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.name === data.accountName) {
          let updatedBalance = acc.balance;
          if (data.intent === 'expense') {
            updatedBalance = acc.balance - data.amount;
          } else if (data.intent === 'income') {
            updatedBalance = acc.balance + data.amount;
          } else if (data.intent === 'edit_balance') {
            updatedBalance = data.amount;
          }
          return {
            ...acc,
            balance: Math.round(updatedBalance * 100) / 100,
            updatedAt: new Date().toISOString(),
          };
        }
        return acc;
      })
    );

    showToast(`Logged ${data.intent} of ₱${data.amount.toLocaleString()} on ${data.accountName}!`);
  };

  // Handler: Direct Balance Edit from Card
  const handleSaveBalance = (accountId: string, newBalance: number) => {
    let accName: AccountName = 'Cash';

    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id === accountId) {
          accName = acc.name;
          return {
            ...acc,
            balance: Math.round(newBalance * 100) / 100,
            updatedAt: new Date().toISOString(),
          };
        }
        return acc;
      })
    );

    // Record an edit_balance transaction
    const adjustmentTx: Transaction = {
      id: `tx-${Date.now()}`,
      accountName: accName,
      amount: newBalance,
      intent: 'edit_balance',
      category: 'Balance Adjustment',
      notes: `Updated ${accName} balance manually to ₱${newBalance.toLocaleString()}`,
      createdAt: new Date().toISOString(),
    };
    setTransactions((prev) => [adjustmentTx, ...prev]);

    showToast(`Updated ${accName} balance to ₱${newBalance.toLocaleString()}!`);
  };

  // Handler: Delete Transaction & Revert Account Balance
  const handleDeleteTransaction = (id: string) => {
    const target = transactions.find((t) => t.id === id);
    if (!target) return;

    setTransactions((prev) => prev.filter((t) => t.id !== id));

    // Revert balance
    setAccounts((prev) =>
      prev.map((acc) => {
        if (acc.name === target.accountName) {
          let reverted = acc.balance;
          if (target.intent === 'expense') {
            reverted += target.amount;
          } else if (target.intent === 'income') {
            reverted -= target.amount;
          }
          return {
            ...acc,
            balance: Math.round(reverted * 100) / 100,
          };
        }
        return acc;
      })
    );

    showToast('Transaction deleted.');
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

  // Group expenses by account to pass into cards
  const accountExpenses: Record<string, number> = {};
  transactions
    .filter((t) => t.intent === 'expense')
    .forEach((t) => {
      accountExpenses[t.accountName] = (accountExpenses[t.accountName] || 0) + t.amount;
    });

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-white/10 p-3 shadow-2xl animate-pulse flex items-center justify-center">
          <img src="/logo.png" alt="FinTrack" className="w-full h-full object-contain" />
        </div>
        <p className="text-xs text-slate-400 mt-4 font-medium tracking-wide">Connecting to FinTrack Vault...</p>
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
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Top Navigation */}
      <Navbar
        user={user}
        onOpenAddModal={() => setIsAddModalOpen(true)}
        onOpenTelegramModal={() => setIsTelegramModalOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* Main Body Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Net Worth & High-level Stats Banner */}
        <TotalNetWorth
          totalBalance={totalBalance}
          totalIncome={totalIncome}
          totalExpense={totalExpense}
        />

        {/* 4 Accounts Grid: Landbank, Maribank, GoTyme, Cash */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
              Your Accounts & Balances
            </h2>
            <span className="text-xs text-slate-400">
              Click <span className="font-semibold text-slate-300">pencil</span> on any card to calibrate balance
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {accounts.map((acc) => (
              <AccountCard
                key={acc.id}
                account={acc}
                monthlyExpense={accountExpenses[acc.name] || 0}
                onEditBalance={(a) => setEditingAccount(a)}
              />
            ))}
          </div>
        </section>

        {/* Visual Analytics: Spending by Category & Outflow by Account */}
        <AnalyticsSection
          transactions={transactions}
          accounts={accounts}
        />

        {/* Transactions Table / Activity Feed */}
        <TransactionList
          transactions={transactions}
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
      <AddTransactionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddTransaction}
      />

      <EditBalanceModal
        account={editingAccount}
        onClose={() => setEditingAccount(null)}
        onSave={handleSaveBalance}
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

