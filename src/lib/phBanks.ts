import type { GradientVariant } from '@/components/ui/gradient-card';

export interface PHBankOption {
  id: string;
  name: string;
  fullName: string;
  shortCode: string;
  category:
    | 'Cash'
    | 'Government Bank'
    | 'Universal Bank'
    | 'Digital Bank'
    | 'E-Wallet'
    | 'Thrift Bank'
    | 'Custom';
  color: string;
  gradient: GradientVariant;
  accentGradient: string;
  borderColor: string;
  logoPath: string;
  isDefault?: boolean;
}

export const PH_BANKS: PHBankOption[] = [
  {
    id: 'cash',
    name: 'Cash',
    fullName: 'Physical Cash & Wallet',
    shortCode: 'PHP',
    category: 'Cash',
    color: '#10b981',
    gradient: 'green',
    accentGradient: 'from-emerald-100 to-teal-200/50 dark:from-emerald-950/70 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-emerald-300/60 dark:border-emerald-500/35',
    logoPath: '/banks/cash.svg',
    isDefault: true,
  },
  {
    id: 'landbank',
    name: 'Landbank',
    fullName: 'Land Bank of the Philippines',
    shortCode: 'LBP',
    category: 'Government Bank',
    color: '#16a34a',
    gradient: 'green',
    accentGradient: 'from-green-100 to-emerald-200/50 dark:from-green-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-green-300/60 dark:border-green-500/35',
    logoPath: '/banks/landbank.jpg',
    isDefault: true,
  },
  {
    id: 'gcash',
    name: 'GCash',
    fullName: 'GCash Mobile Wallet',
    shortCode: 'GC',
    category: 'E-Wallet',
    color: '#007dfe',
    gradient: 'blue',
    accentGradient: 'from-blue-100 to-sky-200/50 dark:from-blue-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-blue-300/60 dark:border-blue-500/35',
    logoPath: '/banks/gcash.jpg',
    isDefault: true,
  },
  {
    id: 'maribank',
    name: 'MariBank',
    fullName: 'MariBank PH (SeaBank)',
    shortCode: 'MB',
    category: 'Digital Bank',
    color: '#f97316',
    gradient: 'orange',
    accentGradient: 'from-orange-100 to-amber-200/50 dark:from-amber-950/70 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-orange-300/60 dark:border-orange-500/35',
    logoPath: '/banks/maribank.jpg',
    isDefault: true,
  },
  {
    id: 'maya',
    name: 'Maya',
    fullName: 'Maya Bank & Wallet',
    shortCode: 'MAYA',
    category: 'Digital Bank',
    color: '#00b875',
    gradient: 'green',
    accentGradient: 'from-teal-100 to-emerald-200/50 dark:from-teal-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-teal-300/60 dark:border-teal-500/35',
    logoPath: '/banks/maya.jpg',
  },
  {
    id: 'gotyme',
    name: 'GoTyme',
    fullName: 'GoTyme Bank',
    shortCode: 'GTB',
    category: 'Digital Bank',
    color: '#06b6d4',
    gradient: 'cyan',
    accentGradient: 'from-cyan-100 to-teal-200/50 dark:from-cyan-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-cyan-300/60 dark:border-cyan-500/35',
    logoPath: '/banks/gotyme.jpg',
  },
  {
    id: 'bdo',
    name: 'BDO',
    fullName: 'BDO Unibank',
    shortCode: 'BDO',
    category: 'Universal Bank',
    color: '#2563eb',
    gradient: 'blue',
    accentGradient: 'from-indigo-100 to-blue-200/50 dark:from-indigo-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-indigo-300/60 dark:border-indigo-500/35',
    logoPath: '/banks/bdo.jpg',
  },
  {
    id: 'bpi',
    name: 'BPI',
    fullName: 'Bank of the Philippine Islands',
    shortCode: 'BPI',
    category: 'Universal Bank',
    color: '#e11d48',
    gradient: 'red',
    accentGradient: 'from-rose-100 to-red-200/50 dark:from-rose-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-rose-300/60 dark:border-rose-500/35',
    logoPath: '/banks/bpi.jpg',
  },
  {
    id: 'metrobank',
    name: 'Metrobank',
    fullName: 'Metropolitan Bank & Trust Co.',
    shortCode: 'MBTC',
    category: 'Universal Bank',
    color: '#0284c7',
    gradient: 'blue',
    accentGradient: 'from-sky-100 to-blue-200/50 dark:from-sky-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-sky-300/60 dark:border-sky-500/35',
    logoPath: '/banks/metrobank.jpg',
  },
  {
    id: 'unionbank',
    name: 'UnionBank',
    fullName: 'UnionBank of the Philippines',
    shortCode: 'UBP',
    category: 'Universal Bank',
    color: '#f97316',
    gradient: 'orange',
    accentGradient: 'from-orange-100 to-amber-200/50 dark:from-orange-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-orange-300/60 dark:border-orange-500/35',
    logoPath: '/banks/unionbank.jpg',
  },
  {
    id: 'rcbc',
    name: 'RCBC',
    fullName: 'Rizal Commercial Banking Corp.',
    shortCode: 'RCBC',
    category: 'Universal Bank',
    color: '#005eb8',
    gradient: 'blue',
    accentGradient: 'from-blue-100 to-indigo-200/50 dark:from-blue-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-blue-300/60 dark:border-blue-500/35',
    logoPath: '/banks/rcbc.jpg',
  },
  {
    id: 'securitybank',
    name: 'Security Bank',
    fullName: 'Security Bank Corporation',
    shortCode: 'SBC',
    category: 'Universal Bank',
    color: '#0ea5e9',
    gradient: 'blue',
    accentGradient: 'from-sky-100 to-cyan-200/50 dark:from-sky-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-sky-300/60 dark:border-sky-500/35',
    logoPath: '/banks/securitybank.jpg',
  },
  {
    id: 'chinabank',
    name: 'Chinabank',
    fullName: 'China Banking Corporation',
    shortCode: 'CBC',
    category: 'Universal Bank',
    color: '#ef4444',
    gradient: 'red',
    accentGradient: 'from-red-100 to-rose-200/50 dark:from-red-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-red-300/60 dark:border-red-500/35',
    logoPath: '/banks/chinabank.jpg',
  },
  {
    id: 'pnb',
    name: 'PNB',
    fullName: 'Philippine National Bank',
    shortCode: 'PNB',
    category: 'Universal Bank',
    color: '#3b82f6',
    gradient: 'blue',
    accentGradient: 'from-indigo-100 to-blue-200/50 dark:from-indigo-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-indigo-300/60 dark:border-indigo-500/35',
    logoPath: '/banks/pnb.jpg',
  },
  {
    id: 'eastwest',
    name: 'EastWest',
    fullName: 'EastWest Bank',
    shortCode: 'EWB',
    category: 'Universal Bank',
    color: '#8b5cf6',
    gradient: 'purple',
    accentGradient: 'from-purple-100 to-indigo-200/50 dark:from-purple-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-purple-300/60 dark:border-purple-500/35',
    logoPath: '/banks/eastwest.jpg',
  },
  {
    id: 'cimb',
    name: 'CIMB Bank',
    fullName: 'CIMB Bank Philippines',
    shortCode: 'CIMB',
    category: 'Digital Bank',
    color: '#dc2626',
    gradient: 'red',
    accentGradient: 'from-red-100 to-rose-200/50 dark:from-red-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-red-300/60 dark:border-red-500/35',
    logoPath: '/banks/cimb.jpg',
  },
  {
    id: 'tonik',
    name: 'Tonik',
    fullName: 'Tonik Digital Bank',
    shortCode: 'TNK',
    category: 'Digital Bank',
    color: '#a855f7',
    gradient: 'purple',
    accentGradient: 'from-violet-100 to-purple-200/50 dark:from-violet-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-violet-300/60 dark:border-violet-500/35',
    logoPath: '/banks/tonik.jpg',
  },
  {
    id: 'ownbank',
    name: 'OwnBank',
    fullName: 'OwnBank Philippines',
    shortCode: 'OWN',
    category: 'Digital Bank',
    color: '#3b82f6',
    gradient: 'blue',
    accentGradient: 'from-blue-100 to-sky-200/50 dark:from-blue-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-blue-300/60 dark:border-blue-500/35',
    logoPath: '/banks/ownbank.jpg',
  },
  {
    id: 'psbank',
    name: 'PSBank',
    fullName: 'Philippine Savings Bank',
    shortCode: 'PSB',
    category: 'Thrift Bank',
    color: '#2563eb',
    gradient: 'blue',
    accentGradient: 'from-blue-100 to-indigo-200/50 dark:from-blue-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-blue-300/60 dark:border-blue-500/35',
    logoPath: '/banks/psbank.jpg',
  },
  {
    id: 'coinsph',
    name: 'Coins.ph',
    fullName: 'Coins.ph E-Wallet',
    shortCode: 'COIN',
    category: 'E-Wallet',
    color: '#0ea5e9',
    gradient: 'cyan',
    accentGradient: 'from-sky-100 to-cyan-200/50 dark:from-sky-950/75 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-sky-300/60 dark:border-sky-500/35',
    logoPath: '/banks/coinsph.jpg',
  },
  {
    id: 'custom',
    name: 'Other Bank',
    fullName: 'Custom Bank or E-Wallet',
    shortCode: 'BANK',
    category: 'Custom',
    color: '#6366f1',
    gradient: 'gray',
    accentGradient: 'from-slate-100 to-slate-200/50 dark:from-slate-800/80 dark:via-slate-900 dark:to-slate-950',
    borderColor: 'border-slate-300/60 dark:border-slate-500/35',
    logoPath: '/banks/custom.svg',
  },
];

export const DEFAULT_BANK_IDS = ['cash', 'landbank', 'gcash', 'maribank'] as const;

function matchSingleBank(query?: string | null): PHBankOption | null {
  if (!query) return null;
  const normalized = query.trim().toLowerCase();
  if (!normalized || normalized === 'custom' || normalized === 'other' || normalized === 'other bank') {
    return null;
  }

  const byId = PH_BANKS.find((b) => b.id !== 'custom' && b.id === normalized);
  if (byId) return byId;

  if (normalized.includes('seabank') || normalized.includes('maribank')) {
    return PH_BANKS.find((b) => b.id === 'maribank') || null;
  }
  if (normalized.includes('paymaya') || normalized.includes('maya')) {
    return PH_BANKS.find((b) => b.id === 'maya') || null;
  }
  if (normalized.includes('cbc') || normalized.includes('china')) {
    return PH_BANKS.find((b) => b.id === 'chinabank') || null;
  }
  if (normalized.includes('land')) {
    return PH_BANKS.find((b) => b.id === 'landbank') || null;
  }
  if (normalized.includes('gcash')) {
    return PH_BANKS.find((b) => b.id === 'gcash') || null;
  }
  if (normalized.includes('gotyme')) {
    return PH_BANKS.find((b) => b.id === 'gotyme') || null;
  }
  if (normalized.includes('union')) {
    return PH_BANKS.find((b) => b.id === 'unionbank') || null;
  }
  if (normalized.includes('security')) {
    return PH_BANKS.find((b) => b.id === 'securitybank') || null;
  }
  if (normalized.includes('eastwest') || normalized.includes('east west')) {
    return PH_BANKS.find((b) => b.id === 'eastwest') || null;
  }
  if (normalized.includes('metro')) {
    return PH_BANKS.find((b) => b.id === 'metrobank') || null;
  }
  if (normalized.includes('coins')) {
    return PH_BANKS.find((b) => b.id === 'coinsph') || null;
  }

  const byName = PH_BANKS.find(
    (b) =>
      b.id !== 'custom' &&
      (b.name.toLowerCase() === normalized ||
        b.fullName.toLowerCase() === normalized ||
        normalized.includes(b.id) ||
        normalized.includes(b.name.toLowerCase()))
  );
  return byName || null;
}

/**
 * Resolves a bank option from either bankId or accountName.
 * Important: if bankId is 'custom' (e.g. legacy migrated DB rows), falls back to matching accountName!
 */
export function resolveBankOption(
  bankId?: string | null,
  accountName?: string | null
): PHBankOption {
  const fromId = matchSingleBank(bankId);
  if (fromId) return fromId;

  const fromName = matchSingleBank(accountName);
  if (fromName) return fromName;

  return PH_BANKS[PH_BANKS.length - 1];
}
