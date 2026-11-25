export interface PHBankOption {
  id: string;
  name: string;
  fullName: string;
  shortCode: string;
  category: 'Cash' | 'Government Bank' | 'Universal Bank' | 'Digital Bank' | 'E-Wallet' | 'Thrift Bank' | 'Custom';
  color: string;
  accentGradient: string;
  borderColor: string;
  logoPath?: string;
  isDefault?: boolean;
}

export const PH_BANKS: PHBankOption[] = [
  {
    id: 'cash',
    name: 'Cash',
    fullName: 'Physical Cash & Wallet',
    shortCode: 'PHP',
    category: 'Cash',
    color: '#059669',
    accentGradient: 'from-emerald-950/70 via-slate-900 to-slate-950',
    borderColor: 'border-emerald-500/35 hover:border-emerald-400/70',
    isDefault: true,
  },
  {
    id: 'landbank',
    name: 'Landbank',
    fullName: 'Land Bank of the Philippines',
    shortCode: 'LBP',
    category: 'Government Bank',
    color: '#15803d',
    accentGradient: 'from-green-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-green-500/35 hover:border-green-400/70',
    logoPath: '/banks/landbank.png',
    isDefault: true,
  },
  {
    id: 'gcash',
    name: 'GCash',
    fullName: 'GCash Mobile Wallet',
    shortCode: 'GC',
    category: 'E-Wallet',
    color: '#007dfe',
    accentGradient: 'from-blue-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-blue-500/35 hover:border-blue-400/70',
    logoPath: '/banks/gcash.png',
    isDefault: true,
  },
  {
    id: 'maya',
    name: 'Maya',
    fullName: 'Maya Bank & Wallet',
    shortCode: 'MAYA',
    category: 'Digital Bank',
    color: '#00b875',
    accentGradient: 'from-teal-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-teal-500/35 hover:border-teal-400/70',
    logoPath: '/banks/maya.png',
  },
  {
    id: 'bdo',
    name: 'BDO',
    fullName: 'BDO Unibank',
    shortCode: 'BDO',
    category: 'Universal Bank',
    color: '#0038a8',
    accentGradient: 'from-indigo-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-indigo-500/35 hover:border-indigo-400/70',
    logoPath: '/banks/bdo.png',
  },
  {
    id: 'bpi',
    name: 'BPI',
    fullName: 'Bank of the Philippine Islands',
    shortCode: 'BPI',
    category: 'Universal Bank',
    color: '#b11116',
    accentGradient: 'from-rose-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-rose-500/35 hover:border-rose-400/70',
    logoPath: '/banks/bpi.png',
  },
  {
    id: 'metrobank',
    name: 'Metrobank',
    fullName: 'Metropolitan Bank & Trust Co.',
    shortCode: 'MBTC',
    category: 'Universal Bank',
    color: '#0046ad',
    accentGradient: 'from-sky-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-sky-500/35 hover:border-sky-400/70',
    logoPath: '/banks/metrobank.png',
  },
  {
    id: 'unionbank',
    name: 'UnionBank',
    fullName: 'UnionBank of the Philippines',
    shortCode: 'UBP',
    category: 'Universal Bank',
    color: '#ea580c',
    accentGradient: 'from-orange-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-orange-500/35 hover:border-orange-400/70',
    logoPath: '/banks/unionbank.png',
  },
  {
    id: 'rcbc',
    name: 'RCBC',
    fullName: 'Rizal Commercial Banking Corp.',
    shortCode: 'RCBC',
    category: 'Universal Bank',
    color: '#005eb8',
    accentGradient: 'from-blue-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-blue-500/35 hover:border-blue-400/70',
    logoPath: '/banks/rcbc.png',
  },
  {
    id: 'securitybank',
    name: 'Security Bank',
    fullName: 'Security Bank Corporation',
    shortCode: 'SBC',
    category: 'Universal Bank',
    color: '#0284c7',
    accentGradient: 'from-sky-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-sky-500/35 hover:border-sky-400/70',
    logoPath: '/banks/securitybank.png',
  },
  {
    id: 'chinabank',
    name: 'Chinabank',
    fullName: 'China Banking Corporation',
    shortCode: 'CBC',
    category: 'Universal Bank',
    color: '#c8102e',
    accentGradient: 'from-red-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-red-500/35 hover:border-red-400/70',
    logoPath: '/banks/chinabank.png',
  },
  {
    id: 'pnb',
    name: 'PNB',
    fullName: 'Philippine National Bank',
    shortCode: 'PNB',
    category: 'Universal Bank',
    color: '#1e3a8a',
    accentGradient: 'from-indigo-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-indigo-500/35 hover:border-indigo-400/70',
    logoPath: '/banks/pnb.png',
  },
  {
    id: 'eastwest',
    name: 'EastWest',
    fullName: 'EastWest Bank',
    shortCode: 'EWB',
    category: 'Universal Bank',
    color: '#7c3aed',
    accentGradient: 'from-purple-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-purple-500/35 hover:border-purple-400/70',
    logoPath: '/banks/eastwest.png',
  },
  {
    id: 'gotyme',
    name: 'GoTyme',
    fullName: 'GoTyme Bank',
    shortCode: 'GTB',
    category: 'Digital Bank',
    color: '#06b6d4',
    accentGradient: 'from-cyan-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-cyan-500/35 hover:border-cyan-400/70',
    logoPath: '/banks/gotyme.png',
  },
  {
    id: 'maribank',
    name: 'MariBank',
    fullName: 'MariBank PH (SeaBank)',
    shortCode: 'MB',
    category: 'Digital Bank',
    color: '#f97316',
    accentGradient: 'from-amber-950/70 via-slate-900 to-slate-950',
    borderColor: 'border-orange-500/35 hover:border-orange-400/70',
    logoPath: '/banks/maribank.png',
  },
  {
    id: 'cimb',
    name: 'CIMB Bank',
    fullName: 'CIMB Bank Philippines',
    shortCode: 'CIMB',
    category: 'Digital Bank',
    color: '#dc2626',
    accentGradient: 'from-red-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-red-500/35 hover:border-red-400/70',
    logoPath: '/banks/cimb.png',
  },
  {
    id: 'tonik',
    name: 'Tonik',
    fullName: 'Tonik Digital Bank',
    shortCode: 'TNK',
    category: 'Digital Bank',
    color: '#8b5cf6',
    accentGradient: 'from-violet-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-violet-500/35 hover:border-violet-400/70',
    logoPath: '/banks/tonik.png',
  },
  {
    id: 'ownbank',
    name: 'OwnBank',
    fullName: 'OwnBank Philippines',
    shortCode: 'OWN',
    category: 'Digital Bank',
    color: '#2563eb',
    accentGradient: 'from-blue-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-blue-500/35 hover:border-blue-400/70',
    logoPath: '/banks/ownbank.png',
  },
  {
    id: 'psbank',
    name: 'PSBank',
    fullName: 'Philippine Savings Bank',
    shortCode: 'PSB',
    category: 'Thrift Bank',
    color: '#1d4ed8',
    accentGradient: 'from-blue-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-blue-500/35 hover:border-blue-400/70',
    logoPath: '/banks/psbank.png',
  },
  {
    id: 'coinsph',
    name: 'Coins.ph',
    fullName: 'Coins.ph E-Wallet',
    shortCode: 'COIN',
    category: 'E-Wallet',
    color: '#3b82f6',
    accentGradient: 'from-sky-950/75 via-slate-900 to-slate-950',
    borderColor: 'border-sky-500/35 hover:border-sky-400/70',
    logoPath: '/banks/coinsph.png',
  },
  {
    id: 'custom',
    name: 'Other Bank',
    fullName: 'Custom Bank or E-Wallet',
    shortCode: 'BANK',
    category: 'Custom',
    color: '#6366f1',
    accentGradient: 'from-slate-800/80 via-slate-900 to-slate-950',
    borderColor: 'border-slate-500/35 hover:border-slate-400/70',
  },
];

export const DEFAULT_BANK_IDS = ['cash', 'landbank', 'gcash'] as const;

export function resolveBankOption(bankIdOrName?: string | null): PHBankOption {
  if (!bankIdOrName) {
    return PH_BANKS[PH_BANKS.length - 1];
  }
  const normalized = bankIdOrName.trim().toLowerCase();

  // Direct id match
  const byId = PH_BANKS.find((b) => b.id === normalized);
  if (byId) return byId;

  // Direct or partial name match
  const byName = PH_BANKS.find(
    (b) =>
      b.name.toLowerCase() === normalized ||
      b.fullName.toLowerCase() === normalized ||
      normalized.includes(b.id) ||
      normalized.includes(b.name.toLowerCase())
  );
  if (byName) return byName;

  // Common aliases
  if (normalized.includes('seabank')) return PH_BANKS.find((b) => b.id === 'maribank')!;
  if (normalized.includes('paymaya')) return PH_BANKS.find((b) => b.id === 'maya')!;
  if (normalized.includes('cbc')) return PH_BANKS.find((b) => b.id === 'chinabank')!;

  return PH_BANKS[PH_BANKS.length - 1];
}
