import React, { useState } from 'react';
import { Banknote, Landmark } from 'lucide-react';
import { resolveBankOption } from '../lib/phBanks';

interface BankLogoProps {
  bankIdOrName?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeClasses = {
  xs: 'w-5 h-5 rounded-md text-[9px]',
  sm: 'w-7 h-7 rounded-lg text-[10px]',
  md: 'w-11 h-11 rounded-xl text-xs',
  lg: 'w-12 h-12 rounded-2xl text-xs',
};

export const BankLogo: React.FC<BankLogoProps> = ({
  bankIdOrName,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const bank = resolveBankOption(bankIdOrName);
  const sizeClass = sizeClasses[size];

  if (bank.id === 'cash') {
    return (
      <div
        className={`${sizeClass} shrink-0 flex items-center justify-center bg-gradient-to-br from-emerald-500 to-teal-600 text-slate-950 shadow-md ring-1 ring-white/20 ${className}`}
      >
        <Banknote className={size === 'xs' ? 'w-3 h-3' : size === 'sm' ? 'w-4 h-4' : 'w-6 h-6'} />
      </div>
    );
  }

  if (bank.logoPath && !imgFailed) {
    return (
      <div
        className={`${sizeClass} shrink-0 overflow-hidden bg-white shadow-md ring-1 ring-white/15 flex items-center justify-center ${className}`}
      >
        <img
          src={bank.logoPath}
          alt={`${bank.name} logo`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 flex items-center justify-center font-extrabold text-white shadow-md ring-1 ring-white/20 ${className}`}
      style={{ backgroundColor: bank.color }}
    >
      {bank.id === 'custom' ? (
        <Landmark className={size === 'xs' ? 'w-3 h-3' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
      ) : (
        <span>{bank.shortCode.slice(0, 4)}</span>
      )}
    </div>
  );
};
