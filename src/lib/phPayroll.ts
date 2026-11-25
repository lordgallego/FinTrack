export type EmploymentSector = 'cos' | 'private' | 'government';
export type PayFrequency = 'semi_monthly' | 'monthly';
export type DeductionSplit = 'equal' | 'first_cutoff' | 'second_cutoff';
export type WorkDayBasis =
  | '4day_10hr_17_6'
  | '4day_10hr_16'
  | '4day_10hr_22'
  | '22_days'
  | '261_days'
  | '26_days'
  | '313_days'
  | 'custom_days';

export type CosTaxPreset = 'exempt_0' | 'ewt_5' | 'ewt5_pt3_8' | 'ewt10_pt3_13' | 'custom';

export interface PayrollInput {
  monthlyBasicSalary: number;
  nonTaxableAllowance: number;
  otherMonthlyDeductions: number;
  sector: EmploymentSector;
  cosTaxPreset: CosTaxPreset;
  cosCustomTaxRate: number; // percentage e.g. 5 for 5%
  payFrequency: PayFrequency;
  deductionSplit: DeductionSplit;
  workDayBasis: WorkDayBasis;
  customWorkingDays: number;
  hoursPerDay: number;
  lateMinutesCutoff1: number;
  lateMinutesCutoff2: number;
  absentDaysCutoff1: number;
  absentDaysCutoff2: number;
  includeSSSOrGSIS: boolean;
  includePhilHealth: boolean;
  includePagIbig: boolean;
  includeWithholdingTax: boolean;
}

export interface LateRateBreakdown {
  dailyRate: number;
  hourlyRate: number;
  perMinuteRate: number;
  workingDaysUsed: number;
  hoursPerDayUsed: number;
  basisLabel: string;
}

export interface CutoffBreakdown {
  grossPay: number;
  lateMinutes: number;
  lateDeduction: number;
  absentDays: number;
  absentDeduction: number;
  sssOrGsis: number;
  philHealth: number;
  pagIbig: number;
  totalMandatory: number;
  taxableIncome: number;
  withholdingTax: number;
  otherDeductions: number;
  nonTaxableAllowance: number;
  netPay: number;
}

export interface PayrollResult {
  lateRates: LateRateBreakdown;
  sssMsc: number;
  cosTaxRatePct: number;
  cosTaxLabel: string;
  monthly: {
    grossPay: number;
    lateMinutes: number;
    lateDeduction: number;
    absentDays: number;
    absentDeduction: number;
    sssOrGsis: number;
    sssRegular: number;
    sssMpf: number;
    philHealth: number;
    pagIbig: number;
    totalMandatory: number;
    taxableIncome: number;
    withholdingTax: number;
    otherDeductions: number;
    nonTaxableAllowance: number;
    netPay: number;
  };
  cutoff1: CutoffBreakdown;
  cutoff2: CutoffBreakdown;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function getCosTaxRate(preset: CosTaxPreset, customRate: number): {
  pct: number;
  label: string;
} {
  switch (preset) {
    case 'exempt_0':
      return { pct: 0, label: '0% (Exempt / Sworn Decl. ≤ ₱250k)' };
    case 'ewt_5':
      return { pct: 5, label: '5% EWT (Sworn Decl. — 8% Option)' };
    case 'ewt5_pt3_8':
      return { pct: 8, label: '8% (5% EWT + 3% Percentage Tax)' };
    case 'ewt10_pt3_13':
      return { pct: 13, label: '13% (10% EWT + 3% PT — No Sworn Decl.)' };
    case 'custom': {
      const clamped = Math.min(50, Math.max(0, customRate || 0));
      return { pct: clamped, label: `Custom Tax (${clamped}%)` };
    }
  }
}

export function computeSSS(monthlyBasic: number): {
  msc: number;
  employeeTotal: number;
  regularEmployee: number;
  mpfEmployee: number;
} {
  if (monthlyBasic <= 0) {
    return { msc: 0, employeeTotal: 0, regularEmployee: 0, mpfEmployee: 0 };
  }
  const rawStep = Math.round(monthlyBasic / 500) * 500;
  const msc = Math.min(35000, Math.max(5000, rawStep));
  const regularMsc = Math.min(20000, msc);
  const mpfMsc = Math.max(0, msc - 20000);
  const regularEmployee = round2(regularMsc * 0.05);
  const mpfEmployee = round2(mpfMsc * 0.05);
  return {
    msc,
    regularEmployee,
    mpfEmployee,
    employeeTotal: round2(regularEmployee + mpfEmployee),
  };
}

export function computeGSIS(monthlyBasic: number): number {
  if (monthlyBasic <= 0) return 0;
  return round2(monthlyBasic * 0.09);
}

export function computePhilHealth(monthlyBasic: number): number {
  if (monthlyBasic <= 0) return 0;
  const clamped = Math.min(100000, Math.max(10000, monthlyBasic));
  return round2(clamped * 0.025);
}

export function computePagIbig(monthlyBasic: number): number {
  if (monthlyBasic <= 0) return 0;
  if (monthlyBasic <= 1500) return round2(monthlyBasic * 0.01);
  return round2(Math.min(10000, monthlyBasic) * 0.02);
}

export function computeBIRMonthlyTax(taxableMonthly: number): number {
  if (taxableMonthly <= 20833) return 0;
  if (taxableMonthly <= 33332) return round2((taxableMonthly - 20833) * 0.15);
  if (taxableMonthly <= 66666) return round2(1875 + (taxableMonthly - 33333) * 0.2);
  if (taxableMonthly <= 166666) return round2(8541.8 + (taxableMonthly - 66667) * 0.25);
  if (taxableMonthly <= 666666) return round2(33541.8 + (taxableMonthly - 166667) * 0.3);
  return round2(183541.8 + (taxableMonthly - 666667) * 0.35);
}

export function computeBIRSemiMonthlyTax(taxableSemiMonthly: number): number {
  if (taxableSemiMonthly <= 10417) return 0;
  if (taxableSemiMonthly <= 16666) return round2((taxableSemiMonthly - 10417) * 0.15);
  if (taxableSemiMonthly <= 33332) return round2(937.5 + (taxableSemiMonthly - 16667) * 0.2);
  if (taxableSemiMonthly <= 83332) return round2(4270.7 + (taxableSemiMonthly - 33333) * 0.25);
  if (taxableSemiMonthly <= 333332) return round2(16770.7 + (taxableSemiMonthly - 83333) * 0.3);
  return round2(91770.7 + (taxableSemiMonthly - 333333) * 0.35);
}

/**
 * Computes Daily, Hourly, and Per-Minute tardiness deduction rates,
 * including 4-day × 10-hour compressed workweek formulas.
 */
export function computeLateRates(
  monthlyBasic: number,
  workDayBasis: WorkDayBasis = '4day_10hr_17_6',
  hoursPerDay = 10,
  customWorkingDays = 17
): LateRateBreakdown {
  const safeHours = Math.max(1, hoursPerDay || 10);
  let dailyRate = 0;
  let workingDaysUsed = 17.6;
  let basisLabel = '4-day × 10h (17.6 days / 176 hrs)';

  switch (workDayBasis) {
    case '4day_10hr_17_6':
      workingDaysUsed = 17.6;
      dailyRate = monthlyBasic / 17.6;
      basisLabel = '4-day × 10h (17.6 days / 176 hrs)';
      break;
    case '4day_10hr_16':
      workingDaysUsed = 16;
      dailyRate = monthlyBasic / 16;
      basisLabel = '4-day × 10h (16 days / 160 hrs)';
      break;
    case '4day_10hr_22':
      workingDaysUsed = 22;
      dailyRate = monthlyBasic / 22;
      basisLabel = 'CSC 22-day factor × 10h';
      break;
    case '261_days':
      workingDaysUsed = 261 / 12;
      dailyRate = (monthlyBasic * 12) / 261;
      basisLabel = '261 days / yr (DOLE 5-day)';
      break;
    case '26_days':
      workingDaysUsed = 26;
      dailyRate = monthlyBasic / 26;
      basisLabel = '26 working days / mo';
      break;
    case '313_days':
      workingDaysUsed = 313 / 12;
      dailyRate = (monthlyBasic * 12) / 313;
      basisLabel = '313 days / yr (DOLE 6-day)';
      break;
    case 'custom_days': {
      const days = Math.max(1, customWorkingDays || 17);
      workingDaysUsed = days;
      dailyRate = monthlyBasic / days;
      basisLabel = `${days} working days × ${safeHours}h`;
      break;
    }
    case '22_days':
    default:
      workingDaysUsed = 22;
      dailyRate = monthlyBasic / 22;
      basisLabel = '22 working days / mo';
      break;
  }

  const hourlyRate = dailyRate / safeHours;
  const perMinuteRate = hourlyRate / 60;

  return {
    dailyRate,
    hourlyRate,
    perMinuteRate,
    workingDaysUsed,
    hoursPerDayUsed: safeHours,
    basisLabel,
  };
}

export function computePHPayroll(input: PayrollInput): PayrollResult {
  const basic = Math.max(0, input.monthlyBasicSalary || 0);
  const allowance = Math.max(0, input.nonTaxableAllowance || 0);
  const otherDed = Math.max(0, input.otherMonthlyDeductions || 0);
  const late1 = Math.max(0, Math.floor(input.lateMinutesCutoff1 || 0));
  const late2 =
    input.payFrequency === 'semi_monthly'
      ? Math.max(0, Math.floor(input.lateMinutesCutoff2 || 0))
      : 0;
  const absent1 = Math.max(0, input.absentDaysCutoff1 || 0);
  const absent2 =
    input.payFrequency === 'semi_monthly' ? Math.max(0, input.absentDaysCutoff2 || 0) : 0;

  const lateRates = computeLateRates(
    basic,
    input.workDayBasis,
    input.hoursPerDay,
    input.customWorkingDays
  );

  const isCos = input.sector === 'cos';
  const cosTax = getCosTaxRate(input.cosTaxPreset, input.cosCustomTaxRate);

  const sss = computeSSS(basic);
  const monthlySssOrGsis =
    isCos || !input.includeSSSOrGSIS
      ? 0
      : input.sector === 'government'
      ? computeGSIS(basic)
      : sss.employeeTotal;
  const monthlyPhilHealth =
    isCos || !input.includePhilHealth ? 0 : computePhilHealth(basic);
  const monthlyPagIbig =
    isCos || !input.includePagIbig ? 0 : computePagIbig(basic);

  const getSplitFactors = (): [number, number] => {
    if (input.payFrequency === 'monthly') return [1, 0];
    if (input.deductionSplit === 'first_cutoff') return [1, 0];
    if (input.deductionSplit === 'second_cutoff') return [0, 1];
    return [0.5, 0.5];
  };

  const [f1, f2] = getSplitFactors();

  const buildCutoff = (
    gross: number,
    lateMins: number,
    absentDays: number,
    dedFactor: number,
    allowShare: number,
    otherShare: number,
    isSemiMonthly: boolean
  ): CutoffBreakdown => {
    const lateDed = round2(lateMins * lateRates.perMinuteRate);
    const absentDed = round2(absentDays * lateRates.dailyRate);
    const sssOrGsis = round2(monthlySssOrGsis * dedFactor);
    const philHealth = round2(monthlyPhilHealth * dedFactor);
    const pagIbig = round2(monthlyPagIbig * dedFactor);
    const totalMandatory = round2(sssOrGsis + philHealth + pagIbig);
    const taxableIncome = Math.max(0, round2(gross - lateDed - absentDed - totalMandatory));

    let withholdingTax = 0;
    if (input.includeWithholdingTax) {
      if (isCos) {
        withholdingTax = round2(taxableIncome * (cosTax.pct / 100));
      } else {
        withholdingTax = isSemiMonthly
          ? computeBIRSemiMonthlyTax(taxableIncome)
          : computeBIRMonthlyTax(taxableIncome);
      }
    }

    const netPay = round2(
      Math.max(
        0,
        gross - lateDed - absentDed - totalMandatory - withholdingTax - otherShare + allowShare
      )
    );

    return {
      grossPay: round2(gross),
      lateMinutes: lateMins,
      lateDeduction: lateDed,
      absentDays,
      absentDeduction: absentDed,
      sssOrGsis,
      philHealth,
      pagIbig,
      totalMandatory,
      taxableIncome,
      withholdingTax,
      otherDeductions: round2(otherShare),
      nonTaxableAllowance: round2(allowShare),
      netPay,
    };
  };

  if (input.payFrequency === 'monthly') {
    const c1 = buildCutoff(basic, late1, absent1, 1, allowance, otherDed, false);
    const emptyCutoff: CutoffBreakdown = {
      grossPay: 0,
      lateMinutes: 0,
      lateDeduction: 0,
      absentDays: 0,
      absentDeduction: 0,
      sssOrGsis: 0,
      philHealth: 0,
      pagIbig: 0,
      totalMandatory: 0,
      taxableIncome: 0,
      withholdingTax: 0,
      otherDeductions: 0,
      nonTaxableAllowance: 0,
      netPay: 0,
    };

    return {
      lateRates,
      sssMsc: input.sector === 'private' ? sss.msc : 0,
      cosTaxRatePct: isCos ? cosTax.pct : 0,
      cosTaxLabel: isCos ? cosTax.label : '',
      monthly: {
        grossPay: c1.grossPay,
        lateMinutes: c1.lateMinutes,
        lateDeduction: c1.lateDeduction,
        absentDays: c1.absentDays,
        absentDeduction: c1.absentDeduction,
        sssOrGsis: c1.sssOrGsis,
        sssRegular: input.sector === 'private' && input.includeSSSOrGSIS ? sss.regularEmployee : 0,
        sssMpf: input.sector === 'private' && input.includeSSSOrGSIS ? sss.mpfEmployee : 0,
        philHealth: c1.philHealth,
        pagIbig: c1.pagIbig,
        totalMandatory: c1.totalMandatory,
        taxableIncome: c1.taxableIncome,
        withholdingTax: c1.withholdingTax,
        otherDeductions: c1.otherDeductions,
        nonTaxableAllowance: c1.nonTaxableAllowance,
        netPay: c1.netPay,
      },
      cutoff1: c1,
      cutoff2: emptyCutoff,
    };
  }

  const halfBasic = basic / 2;
  const halfAllowance = allowance / 2;
  const halfOther = otherDed / 2;

  const cutoff1 = buildCutoff(halfBasic, late1, absent1, f1, halfAllowance, halfOther, true);
  const cutoff2 = buildCutoff(halfBasic, late2, absent2, f2, halfAllowance, halfOther, true);

  return {
    lateRates,
    sssMsc: input.sector === 'private' ? sss.msc : 0,
    cosTaxRatePct: isCos ? cosTax.pct : 0,
    cosTaxLabel: isCos ? cosTax.label : '',
    monthly: {
      grossPay: round2(cutoff1.grossPay + cutoff2.grossPay),
      lateMinutes: cutoff1.lateMinutes + cutoff2.lateMinutes,
      lateDeduction: round2(cutoff1.lateDeduction + cutoff2.lateDeduction),
      absentDays: cutoff1.absentDays + cutoff2.absentDays,
      absentDeduction: round2(cutoff1.absentDeduction + cutoff2.absentDeduction),
      sssOrGsis: round2(cutoff1.sssOrGsis + cutoff2.sssOrGsis),
      sssRegular: input.sector === 'private' && input.includeSSSOrGSIS ? sss.regularEmployee : 0,
      sssMpf: input.sector === 'private' && input.includeSSSOrGSIS ? sss.mpfEmployee : 0,
      philHealth: round2(cutoff1.philHealth + cutoff2.philHealth),
      pagIbig: round2(cutoff1.pagIbig + cutoff2.pagIbig),
      totalMandatory: round2(cutoff1.totalMandatory + cutoff2.totalMandatory),
      taxableIncome: round2(cutoff1.taxableIncome + cutoff2.taxableIncome),
      withholdingTax: round2(cutoff1.withholdingTax + cutoff2.withholdingTax),
      otherDeductions: round2(cutoff1.otherDeductions + cutoff2.otherDeductions),
      nonTaxableAllowance: round2(cutoff1.nonTaxableAllowance + cutoff2.nonTaxableAllowance),
      netPay: round2(cutoff1.netPay + cutoff2.netPay),
    },
    cutoff1,
    cutoff2,
  };
}
