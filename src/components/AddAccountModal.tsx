import React, { useState, useMemo } from 'react';
import { X, ChevronDown, Search, Check, CreditCard, Wifi, AlertCircle } from 'lucide-react';
import { PH_BANKS, PHBankOption } from '../lib/phBanks';
import { BankLogo } from './BankLogo';
import { formatCurrency } from '../lib/formatters';

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingAccountNames: string[];
  onAddAccount: (data: {
    name: string;
    bankId: string;
    accountType: string;
    balance: number;
    color: string;
    last4?: string;
  }) => Promise<void> | void;
}

const ACCOUNT_TYPES = [
  'Savings Account',
  'Payroll Account',
  'E-Wallet',
  'Digital Bank',
  'Checking Account',
  'Credit Card',
  'On-Hand Cash',
];

export const AddAccountModal: React.FC<AddAccountModalProps> = ({
  isOpen,
  onClose,
  existingAccountNames,
  onAddAccount,
}) => {
  const defaultSuggested = useMemo(() => {
    const lowerExisting = new Set(existingAccountNames.map((n) => n.trim().toLowerCase()));
    const maribank = PH_BANKS.find((b) => b.id === 'maribank');
    if (maribank && !lowerExisting.has('maribank')) return maribank;
    return PH_BANKS.find((b) => !lowerExisting.has(b.name.toLowerCase())) || PH_BANKS[0];
  }, [existingAccountNames]);

  const [selectedBank, setSelectedBank] = useState<PHBankOption>(defaultSuggested);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [nickname, setNickname] = useState(defaultSuggested.name);
  const [accountType, setAccountType] = useState(
    defaultSuggested.category === 'Digital Bank' ? 'Digital Bank' : 'Savings Account'
  );
  const [balance, setBalance] = useState('');
  const [last4, setLast4] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    setSelectedBank(defaultSuggested);
    setNickname(defaultSuggested.id === 'custom' ? '' : defaultSuggested.name);
    setAccountType(
      defaultSuggested.category === 'E-Wallet'
        ? 'E-Wallet'
        : defaultSuggested.category === 'Digital Bank'
        ? 'Digital Bank'
        : defaultSuggested.category === 'Cash'
        ? 'On-Hand Cash'
        : 'Savings Account'
    );
    setError(null);
  }, [isOpen, defaultSuggested]);

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    if (!q) return PH_BANKS;
    return PH_BANKS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.fullName.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
    );
  }, [bankSearch]);

  if (!isOpen) return null;

  const handleSelectBank = (bank: PHBankOption) => {
    setSelectedBank(bank);
    setNickname(bank.id === 'custom' ? '' : bank.name);
    if (bank.category === 'E-Wallet') setAccountType('E-Wallet');
    else if (bank.category === 'Digital Bank') setAccountType('Digital Bank');
    else if (bank.category === 'Cash') setAccountType('On-Hand Cash');
    else setAccountType('Savings Account');
    setIsDropdownOpen(false);
    setBankSearch('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = nickname.trim();
    if (!trimmedName) {
      setError('Please enter a card or account name.');
      return;
    }

    const exists = existingAccountNames.some(
      (n) => n.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (exists) {
      setError(`You already have a card named "${trimmedName}". Add a label like "${trimmedName} Savings" or "${trimmedName} Payroll".`);
      return;
    }

    const parsedBalance = balance.trim() === '' ? 0 : parseFloat(balance);
    if (isNaN(parsedBalance)) {
      setError('Please enter a valid starting balance.');
      return;
    }

    const cleanLast4 = last4.replace(/\D/g, '').slice(0, 4);

    setIsSubmitting(true);
    try {
      await onAddAccount({
        name: trimmedName,
        bankId: selectedBank.id,
        accountType,
        balance: Math.round(parsedBalance * 100) / 100,
        color: selectedBank.color,
        last4: cleanLast4 || undefined,
      });

      // Reset form
      setBalance('');
      setLast4('');
      setError(null);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not add account card. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewBalance = parseFloat(balance);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-slate-900 p-6 shadow-2xl glass-panel relative my-auto">
        <button
          onClick={onClose}
          className="absolute right-5 top-5 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-1">
          <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Add Account Card</h2>
            <p className="text-xs text-slate-400">
              Choose from 20 Philippine banks &amp; e-wallets or add a custom card
            </p>
          </div>
        </div>

        {/* Live Card Preview */}
        <div
          className={`mt-5 mb-5 p-4 rounded-2xl border ${selectedBank.borderColor} bg-gradient-to-br ${selectedBank.accentGradient} relative overflow-hidden shadow-lg`}
        >
          <div
            className="absolute -top-10 -right-10 w-28 h-28 rounded-full blur-2xl opacity-25 pointer-events-none"
            style={{ backgroundColor: selectedBank.color }}
          />
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <BankLogo bankIdOrName={selectedBank.id} size="md" />
              <div>
                <div className="text-sm font-bold text-white">
                  {nickname.trim() || selectedBank.name}
                </div>
                <div className="text-[11px] text-slate-300/80">{accountType}</div>
              </div>
            </div>
            <div className="text-right">
              <div className="flex items-center justify-end gap-1.5 text-[11px] font-mono text-slate-300/80">
                <Wifi className="w-3 h-3 rotate-90" />
                <span>{last4 ? `•••• ${last4.replace(/\D/g, '').slice(0, 4)}` : selectedBank.shortCode}</span>
              </div>
              <div className="text-lg font-black font-mono text-white mt-0.5">
                {formatCurrency(isNaN(previewBalance) ? 0 : previewBalance)}
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Rich PH Bank Dropdown */}
          <div className="relative">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Select Bank / E-Wallet (Philippines)
            </label>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 hover:border-emerald-500/40 text-left flex items-center justify-between gap-3 transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <BankLogo bankIdOrName={selectedBank.id} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {selectedBank.name}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {selectedBank.fullName} • {selectedBank.category}
                  </div>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                  isDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isDropdownOpen && (
              <div className="absolute z-30 mt-2 w-full rounded-2xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden">
                {/* Search inside dropdown */}
                <div className="p-2.5 border-b border-white/10 bg-slate-950/60">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoFocus
                      placeholder="Search BDO, BPI, Maya, GoTyme, UnionBank..."
                      value={bankSearch}
                      onChange={(e) => setBankSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-800 border border-white/10 text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500/50"
                    />
                  </div>
                </div>

                {/* Bank list */}
                <div className="max-h-60 overflow-y-auto divide-y divide-white/5">
                  {filteredBanks.map((bank) => {
                    const isSelected = bank.id === selectedBank.id;
                    return (
                      <button
                        key={bank.id}
                        type="button"
                        onClick={() => handleSelectBank(bank)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-500/15 text-white'
                            : 'hover:bg-white/5 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <BankLogo bankIdOrName={bank.id} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {bank.name}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {bank.fullName}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-white/5 text-slate-300 border border-white/10">
                            {bank.category}
                          </span>
                          {isSelected && <Check className="w-4 h-4 text-emerald-400" />}
                        </div>
                      </button>
                    );
                  })}
                  {filteredBanks.length === 0 && (
                    <div className="py-6 text-center text-xs text-slate-400">
                      No matching bank found. Select &quot;Other Bank&quot; to add a custom account.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Account Nickname + Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Card / Account Label
              </label>
              <input
                type="text"
                required
                placeholder="e.g. BPI Payroll, GoTyme"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Account Type
              </label>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-sm text-slate-200 focus:outline-none focus:border-emerald-500/50"
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Starting Balance + Last 4 Digits */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Starting Balance (PHP ₱)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                  ₱
                </span>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white font-mono text-sm font-bold placeholder-slate-500 focus:outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Last 4 Digits <span className="text-slate-500 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                placeholder="e.g. 4821"
                value={last4}
                onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-white/10 text-white font-mono text-sm placeholder-slate-500 focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-3 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 transition shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              {isSubmitting ? 'Adding Card...' : 'Add Account Card'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
