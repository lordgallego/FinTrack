export type EmploymentSector = 'private' | 'government';
export type PayFrequency = 'semi_monthly' | 'monthly';
export type DeductionSplit = 'equal' | 'first_cutoff' | 'second_cutoff';
export type WorkDayBasis = '22_days' | '261_days' | '26_days' | '313_days';

export interface PayrollInput {
  monthlyBasicSalary: number;
  nonTaxableAllowance: number; // e.g., de minimis or PERA (₱2,000 for gov)
  otherMonthlyDeductions: number; // e.g., HMO, company loan, Pag-IBIG MP2
  sector: EmploymentSector;
  payFrequency: PayFrequency;
  deductionSplit: DeductionSplit;
  workDayBasis: WorkDayBasis;
  hoursPerDay: number;
  lateMinutesCutoff1: number;
  lateMinutesCutoff2: number;
  includeSSSOrGSIS: boolean;
  includePhilHealth: boolean;
  includePagIbig: boolean;
  includeWithholdingTax: boolean;
}

export interface LateRateBreakdown {
  dailyRate: number;
  hourlyRate: number;
  perMinuteRate: number;
  basisLabel: string;
}

export interface CutoffBreakdown {
  grossPay: number;
  lateMinutes: number;
  lateDeduction: number;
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
  monthly: {
    grossPay: number;
    lateMinutes: number;
    lateDeduction: number;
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

/**
 * 2025-2026 SSS Contribution Schedule (RA 11199 final schedule):
 * - Total rate: 15% (Employee share: 5%, Employer share: 10%)
 * - MSC range: ₱5,000 minimum (≤ ₱5,249.99) to ₱35,000 maximum (≥ ₱34,750) in ₱500 steps
 * - Portion above ₱20,000 up to ₱35,000 goes to Mandatory Provident Fund (MPF)
 */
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

/**
 * GSIS Personal Share (Government Employees): 9% of monthly basic salary
 */
export function computeGSIS(monthlyBasic: number): number {
  if (monthlyBasic <= 0) return 0;
  return round2(monthlyBasic * 0.09);
}

/**
 * 2025-2026 PhilHealth Contribution (RA 11223):
 * - Total premium: 5% (Employee share: 2.5%, Employer share: 2.5%)
 * - Floor: ₱10,000 (₱250 employee share)
 * - Ceiling: ₱100,000 (₱2,500 employee share)
 */
export function computePhilHealth(monthlyBasic: number): number {
  if (monthlyBasic <= 0) return 0;
  const clamped = Math.min(100000, Math.max(10000, monthlyBasic));
  return round2(clamped * 0.025);
}

/**
 * 2025-2026 Pag-IBIG / HDMF Contribution (Circular No. 460):
 * - ≤ ₱1,500: 1% employee share
 * - > ₱1,500: 2% employee share capped at ₱10,000 MFS (max ₱200/month)
 */
export function computePagIbig(monthlyBasic: number): number {
  if (monthlyBasic <= 0) return 0;
  if (monthlyBasic <= 1500) return round2(monthlyBasic * 0.01);
  return round2(Math.min(10000, monthlyBasic) * 0.02);
}

/**
 * BIR TRAIN Law (RA 10963) Monthly Withholding Tax Table (2023–2026)
 */
export function computeBIRMonthlyTax(taxableMonthly: number): number {
  if (taxableMonthly <= 20833) return 0;
  if (taxableMonthly <= 33332) return round2((taxableMonthly - 20833) * 0.15);
  if (taxableMonthly <= 66666) return round2(1875 + (taxableMonthly - 33333) * 0.2);
  if (taxableMonthly <= 166666) return round2(8541.8 + (taxableMonthly - 66667) * 0.25);
  if (taxableMonthly <= 666666) return round2(33541.8 + (taxableMonthly - 166667) * 0.3);
  return round2(183541.8 + (taxableMonthly - 666667) * 0.35);
}

/**
 * BIR TRAIN Law (RA 10963) Semi-Monthly Withholding Tax Table (2023–2026)
 */
export function computeBIRSemiMonthlyTax(taxableSemiMonthly: number): number {
  if (taxableSemiMonthly <= 10417) return 0;
  if (taxableSemiMonthly <= 16666) return round2((taxableSemiMonthly - 10417) * 0.15);
  if (taxableSemiMonthly <= 33332) return round2(937.5 + (taxableSemiMonthly - 16667) * 0.2);
  if (taxableSemiMonthly <= 83332) return round2(4270.7 + (taxableSemiMonthly - 33333) * 0.25);
  if (taxableSemiMonthly <= 333332) return round2(16770.7 + (taxableSemiMonthly - 83333) * 0.3);
  return round2(91770.7 + (taxableSemiMonthly - 333333) * 0.35);
}

/**
 * Computes Daily, Hourly, and Per-Minute tardiness deduction rates based on DOLE / PH HR divisors.
 */
export function computeLateRates(
  monthlyBasic: number,
  workDayBasis: WorkDayBasis = '22_days',
  hoursPerDay = 8
): LateRateBreakdown {
  const safeHours = Math.max(1, hoursPerDay || 8);
  let dailyRate = 0;
  let basisLabel = '22 working days / mo';

  if (workDayBasis === '261_days') {
    dailyRate = (monthlyBasic * 12) / 261;
    basisLabel = '261 days / yr (DOLE 5-day)';
  } else if (workDayBasis === '26_days') {
    dailyRate = monthlyBasic / 26;
    basisLabel = '26 working days / mo';
  } else if (workDayBasis === '313_days') {
    dailyRate = (monthlyBasic * 12) / 313;
    basisLabel = '313 days / yr (DOLE 6-day)';
  } else {
    dailyRate = monthlyBasic / 22;
    basisLabel = '22 working days / mo';
  }

  const hourlyRate = dailyRate / safeHours;
  const perMinuteRate = hourlyRate / 60;

  return {
    dailyRate,
    hourlyRate,
    perMinuteRate,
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

  const lateRates = computeLateRates(basic, input.workDayBasis, input.hoursPerDay);

  const sss = computeSSS(basic);
  const monthlySssOrGsis = !input.includeSSSOrGSIS
    ? 0
    : input.sector === 'government'
    ? computeGSIS(basic)
    : sss.employeeTotal;
  const monthlyPhilHealth = input.includePhilHealth ? computePhilHealth(basic) : 0;
  const monthlyPagIbig = input.includePagIbig ? computePagIbig(basic) : 0;

  // Determine how mandatory deductions & other deductions split across cutoffs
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
    dedFactor: number,
    allowShare: number,
    otherShare: number,
    isSemiMonthly: boolean
  ): CutoffBreakdown => {
    const lateDed = round2(lateMins * lateRates.perMinuteRate);
    const sssOrGsis = round2(monthlySssOrGsis * dedFactor);
    const philHealth = round2(monthlyPhilHealth * dedFactor);
    const pagIbig = round2(monthlyPagIbig * dedFactor);
    const totalMandatory = round2(sssOrGsis + philHealth + pagIbig);
    const taxableIncome = Math.max(0, round2(gross - lateDed - totalMandatory));
    const withholdingTax = !input.includeWithholdingTax
      ? 0
      : isSemiMonthly
      ? computeBIRSemiMonthlyTax(taxableIncome)
      : computeBIRMonthlyTax(taxableIncome);
    const netPay = round2(
      Math.max(0, gross - lateDed - totalMandatory - withholdingTax - otherShare + allowShare)
    );

    return {
      grossPay: round2(gross),
      lateMinutes: lateMins,
      lateDeduction: lateDed,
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
    const c1 = buildCutoff(basic, late1, 1, allowance, otherDed, false);
    const emptyCutoff: CutoffBreakdown = {
      grossPay: 0,
      lateMinutes: 0,
      lateDeduction: 0,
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
      monthly: {
        grossPay: c1.grossPay,
        lateMinutes: c1.lateMinutes,
        lateDeduction: c1.lateDeduction,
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

  const cutoff1 = buildCutoff(halfBasic, late1, f1, halfAllowance, halfOther, true);
  const cutoff2 = buildCutoff(halfBasic, late2, f2, halfAllowance, halfOther, true);

  return {
    lateRates,
    sssMsc: input.sector === 'private' ? sss.msc : 0,
    monthly: {
      grossPay: round2(cutoff1.grossPay + cutoff2.grossPay),
      lateMinutes: cutoff1.lateMinutes + cutoff2.lateMinutes,
      lateDeduction: round2(cutoff1.lateDeduction + cutoff2.lateDeduction),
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
