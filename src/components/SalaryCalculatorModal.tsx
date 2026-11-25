import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  X,
  Calculator,
  Clock,
  CalendarCheck2,
  Building2,
  Landmark,
  Briefcase,
  Info,
  Sparkles,
} from 'lucide-react';
import { Account } from '@/types';
import { BankLogo } from './BankLogo';
import { formatCurrency } from '@/lib/formatters';
import { formatOrdinal, startOfLocalDay, toCycleKey } from '@/lib/recurringEngine';
import {
  computePHPayroll,
  CosTaxPreset,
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
  nextDepositDate: string;
  nextDepositLabel: string;
  summaryNote: string;
}

interface SalaryCalculatorModalProps {
  isOpen: boolean;
  accounts: Account[];
  onClose: () => void;
  onSchedulePayroll: (payload: PayrollSchedulePayload) => Promise<void> | void;
}

const STORAGE_KEY = 'fintrack_payroll_prefs_v2';

interface SavedPrefs {
  monthlyBasic: string;
  allowance: string;
  otherDed: string;
  sector: EmploymentSector;
  cosTaxPreset: CosTaxPreset;
  cosCustomTaxRate: string;
  payFrequency: PayFrequency;
  deductionSplit: DeductionSplit;
  workDayBasis: WorkDayBasis;
  customWorkingDays: string;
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
  const [sector, setSector] = useState<EmploymentSector>(saved.sector ?? 'cos');
  const [cosTaxPreset, setCosTaxPreset] = useState<CosTaxPreset>(
    saved.cosTaxPreset ?? 'ewt_5'
  );
  const [cosCustomTaxRate, setCosCustomTaxRate] = useState<string>(
    saved.cosCustomTaxRate ?? '5'
  );
  const [payFrequency, setPayFrequency] = useState<PayFrequency>(
    saved.payFrequency ?? 'semi_monthly'
  );
  const [deductionSplit, setDeductionSplit] = useState<DeductionSplit>(
    saved.deductionSplit ?? 'equal'
  );
  const [workDayBasis, setWorkDayBasis] = useState<WorkDayBasis>(
    saved.workDayBasis ?? '4day_10hr_17_6'
  );
  const [customWorkingDays, setCustomWorkingDays] = useState<string>(
    saved.customWorkingDays ?? '17'
  );
  const [hoursPerDay, setHoursPerDay] = useState<string>(saved.hoursPerDay ?? '10');
  const [day1, setDay1] = useState<number>(saved.day1 ?? 5);
  const [day2, setDay2] = useState<number>(saved.day2 ?? 20);
  const [lateMinutes1, setLateMinutes1] = useState<string>('0');
  const [lateMinutes2, setLateMinutes2] = useState<string>('0');
  const [absentDays1, setAbsentDays1] = useState<string>('0');
  const [absentDays2, setAbsentDays2] = useState<string>('0');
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

  useEffect(() => {
    try {
      const prefs: SavedPrefs = {
        monthlyBasic,
        allowance,
        otherDed,
        sector,
        cosTaxPreset,
        cosCustomTaxRate,
        payFrequency,
        deductionSplit,
        workDayBasis,
        customWorkingDays,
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
      // Ignore storage errors
    }
  }, [
    monthlyBasic,
    allowance,
    otherDed,
    sector,
    cosTaxPreset,
    cosCustomTaxRate,
    payFrequency,
    deductionSplit,
    workDayBasis,
    customWorkingDays,
    hoursPerDay,
    day1,
    day2,
    includeSSSOrGSIS,
    includePhilHealth,
    includePagIbig,
    includeWithholdingTax,
  ]);

  const handleWorkDayBasisChange = (next: WorkDayBasis) => {
    setWorkDayBasis(next);
    if (next.startsWith('4day_10hr_')) {
      setHoursPerDay('10');
    } else if (next !== 'custom_days') {
      setHoursPerDay('8');
    }
  };

  const parsedBasic = Math.max(0, parseFloat(monthlyBasic) || 0);
  const parsedAllowance = Math.max(0, parseFloat(allowance) || 0);
  const parsedOtherDed = Math.max(0, parseFloat(otherDed) || 0);
  const parsedCosCustomTax = Math.max(0, parseFloat(cosCustomTaxRate) || 0);
  const parsedCustomDays = Math.max(1, parseFloat(customWorkingDays) || 17);
  const parsedHours = Math.max(1, parseFloat(hoursPerDay) || 10);
  const parsedLate1 = Math.max(0, parseInt(lateMinutes1, 10) || 0);
  const parsedLate2 = Math.max(0, parseInt(lateMinutes2, 10) || 0);
  const parsedAbsent1 = Math.max(0, parseFloat(absentDays1) || 0);
  const parsedAbsent2 = Math.max(0, parseFloat(absentDays2) || 0);

  const result = useMemo(
    () =>
      computePHPayroll({
        monthlyBasicSalary: parsedBasic,
        nonTaxableAllowance: parsedAllowance,
        otherMonthlyDeductions: parsedOtherDed,
        sector,
        cosTaxPreset,
        cosCustomTaxRate: parsedCosCustomTax,
        payFrequency,
        deductionSplit,
        workDayBasis,
        customWorkingDays: parsedCustomDays,
        hoursPerDay: parsedHours,
        lateMinutesCutoff1: parsedLate1,
        lateMinutesCutoff2: parsedLate2,
        absentDaysCutoff1: parsedAbsent1,
        absentDaysCutoff2: parsedAbsent2,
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
      cosTaxPreset,
      parsedCosCustomTax,
      payFrequency,
      deductionSplit,
      workDayBasis,
      parsedCustomDays,
      parsedHours,
      parsedLate1,
      parsedLate2,
      parsedAbsent1,
      parsedAbsent2,
      includeSSSOrGSIS,
      includePhilHealth,
      includePagIbig,
      includeWithholdingTax,
    ]
  );

  const baselineResult = useMemo(
    () =>
      computePHPayroll({
        monthlyBasicSalary: parsedBasic,
        nonTaxableAllowance: parsedAllowance,
        otherMonthlyDeductions: parsedOtherDed,
        sector,
        cosTaxPreset,
        cosCustomTaxRate: parsedCosCustomTax,
        payFrequency,
        deductionSplit,
        workDayBasis,
        customWorkingDays: parsedCustomDays,
        hoursPerDay: parsedHours,
        lateMinutesCutoff1: 0,
        lateMinutesCutoff2: 0,
        absentDaysCutoff1: 0,
        absentDaysCutoff2: 0,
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
      cosTaxPreset,
      parsedCosCustomTax,
      payFrequency,
      deductionSplit,
      workDayBasis,
      parsedCustomDays,
      parsedHours,
      includeSSSOrGSIS,
      includePhilHealth,
      includePagIbig,
      includeWithholdingTax,
    ]
  );

  if (!isOpen) return null;

  const isCos = sector === 'cos';
  const selectedAccount = accounts.find((a) => a.name === accountName);
  const sortedDays =
    payFrequency === 'semi_monthly' ? [day1, day2].sort((a, b) => a - b) : [day1];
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
      const lateMins = mode === 'next_cutoff_only' ? nextCutoffBreakdown.lateMinutes : 0;
      const lateDed = mode === 'next_cutoff_only' ? nextCutoffBreakdown.lateDeduction : 0;
      const absentD = mode === 'next_cutoff_only' ? nextCutoffBreakdown.absentDays : 0;

      const sectorTag = isCos
        ? `COS • ${includeWithholdingTax ? `${result.cosTaxRatePct}% tax` : 'No tax'}`
        : sector === 'government'
        ? 'GSIS, PhilHealth, Pag-IBIG, Tax'
        : 'SSS, PhilHealth, Pag-IBIG, Tax';

      const summaryNote =
        mode === 'next_cutoff_only'
          ? `Base ${formatCurrency(parsedBasic)}/mo (${sectorTag})${
              lateMins > 0 ? ` • Late ${lateMins}m (-${formatCurrency(lateDed)})` : ''
            }${absentD > 0 ? ` • Absent ${absentD}d` : ''}`
          : `Base ${formatCurrency(parsedBasic)}/mo (${sectorTag})`;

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
              Supports COS / JO (no benefits), Private (SSS), Government (GSIS), and 4-day × 10-hour schedules
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN: Inputs */}
          <div className="lg:col-span-7 space-y-4">
            {/* Employment Sector Toggle: COS / JO, Private, Government */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setSector('cos')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  sector === 'cos'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>COS / JO</span>
              </button>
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
                <span>Private</span>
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
                <span>Regular Gov</span>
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

            {/* Pay Schedule & Tax Settings */}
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

              {/* COS-specific Tax Rate Selector (NO benefits!) */}
              {isCos ? (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      COS / JO Withholding Tax Rate (No SSS / GSIS / PhilHealth / Pag-IBIG)
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeWithholdingTax}
                        onChange={(e) => setIncludeWithholdingTax(e.target.checked)}
                        className="rounded"
                      />
                      <span>Apply tax</span>
                    </label>
                  </div>

                  {includeWithholdingTax && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={cosTaxPreset}
                        onChange={(e) => setCosTaxPreset(e.target.value as CosTaxPreset)}
                        className={`${
                          cosTaxPreset === 'custom' ? 'sm:col-span-2' : 'sm:col-span-3'
                        } px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200`}
                      >
                        <option value="exempt_0">0% — Exempt (Sworn Decl. ≤ ₱250k/yr)</option>
                        <option value="ewt_5">5% — EWT Only (Sworn Decl. — 8% Option)</option>
                        <option value="ewt5_pt3_8">
                          8% — 5% EWT + 3% Percentage Tax (Sworn Decl. Graduated)
                        </option>
                        <option value="ewt10_pt3_13">
                          13% — 10% EWT + 3% Percentage Tax (No Sworn Decl.)
                        </option>
                        <option value="custom">Custom Tax Rate (%)</option>
                      </select>

                      {cosTaxPreset === 'custom' && (
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="50"
                            value={cosCustomTaxRate}
                            onChange={(e) => setCosCustomTaxRate(e.target.value)}
                            className="w-full pl-3 pr-7 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-mono font-bold text-slate-900 dark:text-white"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                            %
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {payFrequency === 'semi_monthly' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Statutory Deduction Split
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
                </>
              )}

              {/* Optional Allowance & Voluntary/Other Deductions */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {isCos ? 'Additional Allowance / mo' : 'Non-Taxable Allowance / mo'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={allowance}
                    onChange={(e) => setAllowance(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {isCos ? 'Voluntary / Other Ded. / mo' : 'Other Deductions / mo'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={otherDed}
                    onChange={(e) => setOtherDed(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Late / Tardiness & Absence Calculator (4-day × 10-hour ready!) */}
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-500/[0.07] border border-amber-200 dark:border-amber-500/25 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Late &amp; Absence Deduction ({result.lateRates.hoursPerDayUsed}h/day)</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-extrabold bg-amber-200/80 dark:bg-amber-500/20 text-amber-950 dark:text-amber-200">
                  {formatCurrency(result.lateRates.perMinuteRate)} / min
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-200/70 dark:border-white/10">
                  <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                    Daily ({result.lateRates.hoursPerDayUsed}h)
                  </div>
                  <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {formatCurrency(result.lateRates.dailyRate)}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-200/70 dark:border-white/10">
                  <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                    Hourly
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className={workDayBasis === 'custom_days' ? 'sm:col-span-1' : 'sm:col-span-2'}>
                  <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                    Workweek / Divisor
                  </label>
                  <select
                    value={workDayBasis}
                    onChange={(e) => handleWorkDayBasisChange(e.target.value as WorkDayBasis)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="4day_10hr_17_6">
                      4-day × 10h (17.6 days / 176 hrs/mo — 40h/wk)
                    </option>
                    <option value="4day_10hr_16">
                      4-day × 10h (16 days / 160 hrs/mo)
                    </option>
                    <option value="4day_10hr_22">
                      4-day × 10h (CSC 22-day factor)
                    </option>
                    <option value="22_days">5-day × 8h (22 days/mo)</option>
                    <option value="261_days">5-day × 8h (261 days/yr DOLE)</option>
                    <option value="26_days">6-day × 8h (26 days/mo)</option>
                    <option value="custom_days">Custom working days/mo</option>
                  </select>
                </div>

                {workDayBasis === 'custom_days' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                      Days / Mo
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      max="31"
                      value={customWorkingDays}
                      onChange={(e) => setCustomWorkingDays(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                )}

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

              {/* Minutes late & absent days per cutoff */}
              <div
                className={`grid gap-2.5 ${
                  payFrequency === 'semi_monthly' ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                      {payFrequency === 'semi_monthly'
                        ? `Late Mins (${formatOrdinal(sortedDays[0])})`
                        : 'Late Minutes'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={lateMinutes1}
                      onChange={(e) => setLateMinutes1(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                      {payFrequency === 'semi_monthly'
                        ? `Absent Days (${formatOrdinal(sortedDays[0])})`
                        : 'Absent Days'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={absentDays1}
                      onChange={(e) => setAbsentDays1(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  {(result.cutoff1.lateDeduction > 0 || result.cutoff1.absentDeduction > 0) && (
                    <div className="text-[11px] font-mono text-rose-600 dark:text-rose-400">
                      -{formatCurrency(result.cutoff1.lateDeduction + result.cutoff1.absentDeduction)}
                    </div>
                  )}
                </div>

                {payFrequency === 'semi_monthly' && (
                  <div className="space-y-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                        Late Mins ({formatOrdinal(sortedDays[1])})
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={lateMinutes2}
                        onChange={(e) => setLateMinutes2(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs font-mono font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 mb-1">
                        Absent Days ({formatOrdinal(sortedDays[1])})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={absentDays2}
                        onChange={(e) => setAbsentDays2(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-white/10 text-xs font-mono font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    {(result.cutoff2.lateDeduction > 0 || result.cutoff2.absentDeduction > 0) && (
                      <div className="text-[11px] font-mono text-rose-600 dark:text-rose-400">
                        -
                        {formatCurrency(
                          result.cutoff2.lateDeduction + result.cutoff2.absentDeduction
                        )}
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
                  Monthly Breakdown {isCos ? '(COS / No Benefits)' : ''}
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

                {result.monthly.absentDeduction > 0 && (
                  <div className="flex justify-between text-rose-600 dark:text-rose-400">
                    <span>Absences ({result.monthly.absentDays}d)</span>
                    <span className="font-mono font-semibold">
                      -{formatCurrency(result.monthly.absentDeduction)}
                    </span>
                  </div>
                )}

                {!isCos && (
                  <>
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
                  </>
                )}

                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>
                    {isCos
                      ? includeWithholdingTax
                        ? `COS Tax (${result.cosTaxRatePct}%)`
                        : 'COS Tax (Off)'
                      : 'BIR Withholding Tax'}
                  </span>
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
                    <span>Allowance</span>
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
                  {isCos
                    ? 'COS / JO workers have no employer-withheld SSS, GSIS, PhilHealth, or Pag-IBIG. Pick your agency tax rate (0%, 5% EWT, 8%, or 13%) and exact 4×10 workday divisor.'
                    : 'Uses 2025–2026 PH statutory rates (SSS 5% / GSIS 9%, PhilHealth 2.5%, Pag-IBIG ₱200 cap, BIR TRAIN tax).'}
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
