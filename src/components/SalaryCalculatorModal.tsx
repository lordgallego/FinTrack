import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  X,
  Calculator,
  Clock,
  CalendarCheck2,
  Building2,
  Landmark,
  Info,
  Sparkles,
} from 'lucide-react';
import { Account } from '@/types';
import { BankLogo } from './BankLogo';
import { formatCurrency } from '@/lib/formatters';
import { formatOrdinal, startOfLocalDay, toCycleKey } from '@/lib/recurringEngine';
import {
  computePHPayroll,
  DeductionSplit,
  EmploymentSector,
  PayFrequency,
  WorkDayBasis,
} from '@/lib/phPayroll';

export interface PayrollSchedulePayload {
  mode: 'recurring' | 'next_cutoff_only';
  accountName: string;
  payFrequency: PayFrequency;
  day1: number;
  day2: number;
  cutoff1Net: number;
  cutoff2Net: number;
  monthlyNet: number;
  monthlyBasic: number;
  lateMinutes: number;
  lateDeduction: number;
  nextDepositDate: string; // YYYY-MM-DD (used for next_cutoff_only)
  nextDepositLabel: string;
  summaryNote: string;
}

interface SalaryCalculatorModalProps {
  isOpen: boolean;
  accounts: Account[];
  onClose: () => void;
  onSchedulePayroll: (payload: PayrollSchedulePayload) => Promise<void> | void;
}

const STORAGE_KEY = 'fintrack_payroll_prefs_v1';

interface SavedPrefs {
  monthlyBasic: string;
  allowance: string;
  otherDed: string;
  sector: EmploymentSector;
  payFrequency: PayFrequency;
  deductionSplit: DeductionSplit;
  workDayBasis: WorkDayBasis;
  hoursPerDay: string;
  day1: number;
  day2: number;
  includeSSSOrGSIS: boolean;
  includePhilHealth: boolean;
  includePagIbig: boolean;
  includeWithholdingTax: boolean;
}

function loadPrefs(): Partial<SavedPrefs> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<SavedPrefs>) : {};
  } catch {
    return {};
  }
}

function getNextDateForDays(days: number[]): { dateStr: string; matchedDay: number } {
  const today = startOfLocalDay();
  const sorted = [...days].sort((a, b) => a - b);

  for (const d of sorted) {
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const candidate = new Date(today.getFullYear(), today.getMonth(), Math.min(d, lastDay));
    if (candidate >= today) {
      return { dateStr: toCycleKey(candidate), matchedDay: d };
    }
  }

  const nextMonthLast = new Date(today.getFullYear(), today.getMonth() + 2, 0).getDate();
  const nextDate = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    Math.min(sorted[0], nextMonthLast)
  );
  return { dateStr: toCycleKey(nextDate), matchedDay: sorted[0] };
}

export const SalaryCalculatorModal: React.FC<SalaryCalculatorModalProps> = ({
  isOpen,
  accounts,
  onClose,
  onSchedulePayroll,
}) => {
  const saved = useMemo(() => loadPrefs(), []);

  const [monthlyBasic, setMonthlyBasic] = useState<string>(saved.monthlyBasic ?? '30703');
  const [allowance, setAllowance] = useState<string>(saved.allowance ?? '0');
  const [otherDed, setOtherDed] = useState<string>(saved.otherDed ?? '0');
  const [sector, setSector] = useState<EmploymentSector>(saved.sector ?? 'private');
  const [payFrequency, setPayFrequency] = useState<PayFrequency>(
    saved.payFrequency ?? 'semi_monthly'
  );
  const [deductionSplit, setDeductionSplit] = useState<DeductionSplit>(
    saved.deductionSplit ?? 'equal'
  );
  const [workDayBasis, setWorkDayBasis] = useState<WorkDayBasis>(
    saved.workDayBasis ?? '22_days'
  );
  const [hoursPerDay, setHoursPerDay] = useState<string>(saved.hoursPerDay ?? '8');
  const [day1, setDay1] = useState<number>(saved.day1 ?? 5);
  const [day2, setDay2] = useState<number>(saved.day2 ?? 20);
  const [lateMinutes1, setLateMinutes1] = useState<string>('0');
  const [lateMinutes2, setLateMinutes2] = useState<string>('0');
  const [includeSSSOrGSIS, setIncludeSSSOrGSIS] = useState<boolean>(
    saved.includeSSSOrGSIS ?? true
  );
  const [includePhilHealth, setIncludePhilHealth] = useState<boolean>(
    saved.includePhilHealth ?? true
  );
  const [includePagIbig, setIncludePagIbig] = useState<boolean>(saved.includePagIbig ?? true);
  const [includeWithholdingTax, setIncludeWithholdingTax] = useState<boolean>(
    saved.includeWithholdingTax ?? true
  );
  const [accountName, setAccountName] = useState<string>(
    accounts.find((a) => a.bankId === 'landbank')?.name || accounts[0]?.name || 'Landbank'
  );
  const [isSaving, setIsSaving] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    const preferred =
      accounts.find((a) => a.bankId === 'landbank')?.name || accounts[0]?.name || 'Landbank';
    if (!accounts.some((a) => a.name === accountName)) {
      setAccountName(preferred);
    }
  }, [isOpen, accounts, accountName]);

  // Persist payroll settings locally so user doesn't re-enter base salary every time
  useEffect(() => {
    try {
      const prefs: SavedPrefs = {
        monthlyBasic,
        allowance,
        otherDed,
        sector,
        payFrequency,
        deductionSplit,
        workDayBasis,
        hoursPerDay,
        day1,
        day2,
        includeSSSOrGSIS,
        includePhilHealth,
        includePagIbig,
        includeWithholdingTax,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    monthlyBasic,
    allowance,
    otherDed,
    sector,
    payFrequency,
    deductionSplit,
    workDayBasis,
    hoursPerDay,
    day1,
    day2,
    includeSSSOrGSIS,
    includePhilHealth,
    includePagIbig,
    includeWithholdingTax,
  ]);

  const parsedBasic = Math.max(0, parseFloat(monthlyBasic) || 0);
  const parsedAllowance = Math.max(0, parseFloat(allowance) || 0);
  const parsedOtherDed = Math.max(0, parseFloat(otherDed) || 0);
  const parsedHours = Math.max(1, parseFloat(hoursPerDay) || 8);
  const parsedLate1 = Math.max(0, parseInt(lateMinutes1, 10) || 0);
  const parsedLate2 = Math.max(0, parseInt(lateMinutes2, 10) || 0);

  const result = useMemo(
    () =>
      computePHPayroll({
        monthlyBasicSalary: parsedBasic,
        nonTaxableAllowance: parsedAllowance,
        otherMonthlyDeductions: parsedOtherDed,
        sector,
        payFrequency,
        deductionSplit,
        workDayBasis,
        hoursPerDay: parsedHours,
        lateMinutesCutoff1: parsedLate1,
        lateMinutesCutoff2: parsedLate2,
        includeSSSOrGSIS,
        includePhilHealth,
        includePagIbig,
        includeWithholdingTax,
      }),
    [
      parsedBasic,
      parsedAllowance,
      parsedOtherDed,
      sector,
      payFrequency,
      deductionSplit,
      workDayBasis,
      parsedHours,
      parsedLate1,
      parsedLate2,
      includeSSSOrGSIS,
      includePhilHealth,
      includePagIbig,
      includeWithholdingTax,
    ]
  );

  // Also compute clean baseline (0 late minutes) for recurring schedule saving
  const baselineResult = useMemo(
    () =>
      computePHPayroll({
        monthlyBasicSalary: parsedBasic,
        nonTaxableAllowance: parsedAllowance,
        otherMonthlyDeductions: parsedOtherDed,
        sector,
        payFrequency,
        deductionSplit,
        workDayBasis,
        hoursPerDay: parsedHours,
        lateMinutesCutoff1: 0,
        lateMinutesCutoff2: 0,
        includeSSSOrGSIS,
        includePhilHealth,
        includePagIbig,
        includeWithholdingTax,
      }),
    [
      parsedBasic,
      parsedAllowance,
      parsedOtherDed,
      sector,
      payFrequency,
      deductionSplit,
      workDayBasis,
      parsedHours,
      includeSSSOrGSIS,
      includePhilHealth,
      includePagIbig,
      includeWithholdingTax,
    ]
  );

  if (!isOpen) return null;

  const selectedAccount = accounts.find((a) => a.name === accountName);
  const sortedDays = payFrequency === 'semi_monthly' ? [day1, day2].sort((a, b) => a - b) : [day1];
  const nextCutoff = getNextDateForDays(sortedDays);
  const isNextCutoffFirst = nextCutoff.matchedDay === sortedDays[0];
  const nextCutoffBreakdown =
    payFrequency === 'monthly'
      ? result.cutoff1
      : isNextCutoffFirst
      ? result.cutoff1
      : result.cutoff2;

  const formattedNextDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${nextCutoff.dateStr}T12:00:00`));

  const handleSchedule = async (mode: 'recurring' | 'next_cutoff_only') => {
    if (parsedBasic <= 0) return;
    setIsSaving(true);
    try {
      const useResult = mode === 'recurring' ? baselineResult : result;
      const lateMins =
        mode === 'next_cutoff_only' ? nextCutoffBreakdown.lateMinutes : 0;
      const lateDed =
        mode === 'next_cutoff_only' ? nextCutoffBreakdown.lateDeduction : 0;

      const summaryNote =
        mode === 'next_cutoff_only'
          ? `Base ${formatCurrency(parsedBasic)}/mo${
              lateMins > 0 ? ` • Late ${lateMins}m (-${formatCurrency(lateDed)})` : ''
            }`
          : `Base ${formatCurrency(parsedBasic)}/mo (${
              sector === 'government' ? 'GSIS' : 'SSS'
            }, PhilHealth, Pag-IBIG, Tax)`;

      await onSchedulePayroll({
        mode,
        accountName,
        payFrequency,
        day1: sortedDays[0],
        day2: sortedDays[1] ?? sortedDays[0],
        cutoff1Net:
          mode === 'next_cutoff_only'
            ? nextCutoffBreakdown.netPay
            : useResult.cutoff1.netPay,
        cutoff2Net: useResult.cutoff2.netPay,
        monthlyNet: useResult.monthly.netPay,
        monthlyBasic: parsedBasic,
        lateMinutes: lateMins,
        lateDeduction: lateDed,
        nextDepositDate: nextCutoff.dateStr,
        nextDepositLabel: `Salary (${formattedNextDate})`,
        summaryNote,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-6 shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-5 pr-8">
          <div className="p-2.5 rounded-xl bg-accent/15 text-accent shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Salary &amp; Deduction Calculator
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Compute net bi-monthly deposits (SSS/GSIS, PhilHealth, Pag-IBIG, BIR TRAIN tax) and per-minute late deductions
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN: Inputs */}
          <div className="lg:col-span-7 space-y-4">
            {/* Employment Sector Toggle */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setSector('private')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  sector === 'private'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Private (SSS)</span>
              </button>
              <button
                type="button"
                onClick={() => setSector('government')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  sector === 'government'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>Government (GSIS)</span>
              </button>
            </div>

            {/* Monthly Base Salary + Deposit Account */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Monthly Base Salary (₱)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                    ₱
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={monthlyBasic}
                    onChange={(e) => setMonthlyBasic(e.target.value)}
                    placeholder="30703"
                    className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono text-base font-bold focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Deposit Account
                </label>
                <div className="flex items-center gap-2">
                  <BankLogo
                    bankIdOrName={selectedAccount?.bankId}
                    accountName={accountName}
                    size="sm"
                  />
                  <select
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-accent"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.name}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Pay Frequency, Paydays & Deduction Split */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Pay Schedule
                  </label>
                  <select
                    value={payFrequency}
                    onChange={(e) => setPayFrequency(e.target.value as PayFrequency)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="semi_monthly">Bi-Monthly (2x / month)</option>
                    <option value="monthly">Monthly (1x / month)</option>
                  </select>
                </div>

                {payFrequency === 'semi_monthly' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        1st Deposit
                      </label>
                      <select
                        value={day1}
                        onChange={(e) => setDay1(parseInt(e.target.value, 10))}
                        className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                      >
                        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                          <option key={d} value={d}>
                            {formatOrdinal(d)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        2nd Deposit
                      </label>
                      <select
                        value={day2}
                        onChange={(e) => setDay2(parseInt(e.target.value, 10))}
                        className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                      >
                        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                          <option key={d} value={d}>
                            {formatOrdinal(d)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Payday
                    </label>
                    <select
                      value={day1}
                      onChange={(e) => setDay1(parseInt(e.target.value, 10))}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                    >
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {formatOrdinal(d)} of the month
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {payFrequency === 'semi_monthly' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    How Your Employer Splits Statutory Deductions
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'equal', label: '50 / 50 Split' },
                      { id: 'first_cutoff', label: `On ${formatOrdinal(sortedDays[0])} Only` },
                      { id: 'second_cutoff', label: `On ${formatOrdinal(sortedDays[1])} Only` },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDeductionSplit(opt.id as DeductionSplit)}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          deductionSplit === opt.id
                            ? 'bg-accent/15 border-accent text-accent'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional Allowance & Other Deductions */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Non-Taxable Allowance / mo
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={allowance}
                    onChange={(e) => setAllowance(e.target.value)}
                    placeholder="e.g. 2000 PERA"
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Other Deductions / mo
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={otherDed}
                    onChange={(e) => setOtherDed(e.target.value)}
                    placeholder="Loans, HMO..."
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Statutory Checkboxes */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSSSOrGSIS}
                    onChange={(e) => setIncludeSSSOrGSIS(e.target.checked)}
                    className="rounded"
                  />
                  <span>{sector === 'government' ? 'GSIS (9%)' : 'SSS (5%)'}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePhilHealth}
                    onChange={(e) => setIncludePhilHealth(e.target.checked)}
                    className="rounded"
                  />
                  <span>PhilHealth (2.5%)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePagIbig}
                    onChange={(e) => setIncludePagIbig(e.target.checked)}
                    className="rounded"
                  />
                  <span>Pag-IBIG (₱200)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeWithholdingTax}
                    onChange={(e) => setIncludeWithholdingTax(e.target.checked)}
                    className="rounded"
                  />
                  <span>BIR Tax</span>
                </label>
              </div>
            </div>

            {/* Late / Tardiness Per-Minute Calculator */}
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-500/[0.07] border border-amber-200 dark:border-amber-500/25 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Late / Tardiness Deduction Calculator</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-extrabold bg-amber-200/80 dark:bg-amber-500/20 text-amber-950 dark:text-amber-200">
                  {formatCurrency(result.lateRates.perMinuteRate)} / min
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-200/70 dark:border-white/10">
                  <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                    Daily Rate
                  </div>
                  <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {formatCurrency(result.lateRates.dailyRate)}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-200/70 dark:border-white/10">
                  <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                    Hourly Rate
                  </div>
                  <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {formatCurrency(result.lateRates.hourlyRate)}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-200/70 dark:border-white/10">
                  <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                    Per Minute
                  </div>
                  <div className="font-mono text-xs font-extrabold text-amber-700 dark:text-amber-300 mt-0.5">
                    ₱{result.lateRates.perMinuteRate.toFixed(4)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                    Workday Divisor
                  </label>
                  <select
                    value={workDayBasis}
                    onChange={(e) => setWorkDayBasis(e.target.value as WorkDayBasis)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="22_days">22 working days / mo (Standard)</option>
                    <option value="261_days">261 days / yr (DOLE 5-day)</option>
                    <option value="26_days">26 working days / mo (6-day)</option>
                    <option value="313_days">313 days / yr (DOLE 6-day)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                    Hours / Day
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={hoursPerDay}
                    onChange={(e) => setHoursPerDay(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Minutes late per cutoff */}
              <div
                className={`grid gap-2.5 ${
                  payFrequency === 'semi_monthly' ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                <div>
                  <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                    {payFrequency === 'semi_monthly'
                      ? `Late Mins (${formatOrdinal(sortedDays[0])} cutoff)`
                      : 'Late Minutes (this month)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={lateMinutes1}
                    onChange={(e) => setLateMinutes1(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs font-mono font-bold text-slate-900 dark:text-white"
                  />
                  {result.cutoff1.lateDeduction > 0 && (
                    <div className="text-[11px] font-mono text-rose-600 dark:text-rose-400 mt-1">
                      -{formatCurrency(result.cutoff1.lateDeduction)} deducted
                    </div>
                  )}
                </div>

                {payFrequency === 'semi_monthly' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                      Late Mins ({formatOrdinal(sortedDays[1])} cutoff)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={lateMinutes2}
                      onChange={(e) => setLateMinutes2(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                    {result.cutoff2.lateDeduction > 0 && (
                      <div className="text-[11px] font-mono text-rose-600 dark:text-rose-400 mt-1">
                        -{formatCurrency(result.cutoff2.lateDeduction)} deducted
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Quick late simulation chips */}
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="text-amber-900/70 dark:text-amber-200/70 font-semibold">
                  Quick test (1st cutoff):
                </span>
                {[0, 10, 15, 30, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLateMinutes1(String(m))}
                    className="px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-amber-500 font-semibold cursor-pointer"
                  >
                    {m === 0 ? '0m' : `${m}m (-${formatCurrency(m * result.lateRates.perMinuteRate)})`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Live Payslip Summary & 1-Click Schedule */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-white/10 space-y-4">
              {/* Highlighted Expected Net Deposit */}
              <div>
                <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                  {payFrequency === 'semi_monthly'
                    ? 'Expected Net Deposit Per Payday'
                    : 'Expected Monthly Net Deposit'}
                </div>

                {payFrequency === 'semi_monthly' ? (
                  <div className="grid grid-cols-2 gap-2.5 mt-2">
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30">
                      <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {formatOrdinal(sortedDays[0])} Deposit
                      </div>
                      <div className="text-lg font-black font-mono text-emerald-800 dark:text-emerald-200 mt-0.5">
                        {formatCurrency(result.cutoff1.netPay)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30">
                      <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {formatOrdinal(sortedDays[1])} Deposit
                      </div>
                      <div className="text-lg font-black font-mono text-emerald-800 dark:text-emerald-200 mt-0.5">
                        {formatCurrency(result.cutoff2.netPay)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-3xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                    {formatCurrency(result.monthly.netPay)}
                  </div>
                )}
              </div>

              {/* Monthly Itemized Breakdown */}
              <div className="space-y-2 text-xs pt-3 border-t border-slate-200 dark:border-white/10">
                <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                  Monthly Breakdown
                </div>

                <div className="flex justify-between text-slate-700 dark:text-slate-200">
                  <span>Base Salary</span>
                  <span className="font-mono font-bold">
                    {formatCurrency(result.monthly.grossPay)}
                  </span>
                </div>

                {result.monthly.lateDeduction > 0 && (
                  <div className="flex justify-between text-rose-600 dark:text-rose-400">
                    <span>Late ({result.monthly.lateMinutes} mins)</span>
                    <span className="font-mono font-semibold">
                      -{formatCurrency(result.monthly.lateDeduction)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>
                    {sector === 'government'
                      ? 'GSIS (9%)'
                      : `SSS (MSC ${formatCurrency(result.sssMsc)})`}
                  </span>
                  <span className="font-mono text-rose-600 dark:text-rose-400">
                    -{formatCurrency(result.monthly.sssOrGsis)}
                  </span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>PhilHealth (2.5%)</span>
                  <span className="font-mono text-rose-600 dark:text-rose-400">
                    -{formatCurrency(result.monthly.philHealth)}
                  </span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Pag-IBIG</span>
                  <span className="font-mono text-rose-600 dark:text-rose-400">
                    -{formatCurrency(result.monthly.pagIbig)}
                  </span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>BIR Withholding Tax</span>
                  <span className="font-mono text-rose-600 dark:text-rose-400">
                    -{formatCurrency(result.monthly.withholdingTax)}
                  </span>
                </div>

                {result.monthly.otherDeductions > 0 && (
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Other Deductions</span>
                    <span className="font-mono text-rose-600 dark:text-rose-400">
                      -{formatCurrency(result.monthly.otherDeductions)}
                    </span>
                  </div>
                )}

                {result.monthly.nonTaxableAllowance > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <span>Non-Taxable Allowance</span>
                    <span className="font-mono font-semibold">
                      +{formatCurrency(result.monthly.nonTaxableAllowance)}
                    </span>
                  </div>
                )}

                <div className="pt-2.5 mt-2 border-t border-slate-200 dark:border-white/10 flex justify-between text-sm font-extrabold text-slate-900 dark:text-white">
                  <span>Total Monthly Net</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(result.monthly.netPay)}
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/5 flex items-start gap-2 text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-accent" />
                <span>
                  Uses 2025–2026 PH statutory rates (SSS 5% / GSIS 9%, PhilHealth 2.5%, Pag-IBIG ₱200 cap, BIR TRAIN tax). Tardiness reduces taxable pay before tax.
                </span>
              </div>
            </div>

            {/* 1-Click Save / Schedule Actions */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={isSaving || parsedBasic <= 0}
                onClick={() => handleSchedule('recurring')}
                className="w-full py-3 px-4 rounded-2xl text-xs font-bold bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg flex items-center justify-center gap-2 transition shadow-md cursor-pointer"
              >
                <CalendarCheck2 className="w-4 h-4" />
                <span>
                  {isSaving
                    ? 'Scheduling...'
                    : payFrequency === 'semi_monthly'
                    ? `Schedule ${formatOrdinal(sortedDays[0])} & ${formatOrdinal(
                        sortedDays[1]
                      )} Deposits to ${accountName}`
                    : `Schedule Monthly (${formatOrdinal(sortedDays[0])}) to ${accountName}`}
                </span>
              </button>

              <button
                type="button"
                disabled={isSaving || parsedBasic <= 0}
                onClick={() => handleSchedule('next_cutoff_only')}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 disabled:opacity-50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  Log Next Deposit Only ({formattedNextDate} •{' '}
                  {formatCurrency(nextCutoffBreakdown.netPay)})
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
