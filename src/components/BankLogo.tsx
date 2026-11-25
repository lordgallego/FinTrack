import React, { useState, useEffect } from 'react';
import { Banknote, Landmark } from 'lucide-react';
import { resolveBankOption } from '../lib/phBanks';

interface BankLogoProps {
  bankIdOrName?: string | null;
  accountName?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeClasses = {
  xs: 'w-5 h-5 rounded-md text-[9px]',
  sm: 'w-8 h-8 rounded-lg text-[10px]',
  md: 'w-11 h-11 rounded-xl text-xs',
  lg: 'w-12 h-12 rounded-2xl text-xs',
};

export const BankLogo: React.FC<BankLogoProps> = ({
  bankIdOrName,
  accountName,
  size = 'md',
  className = '',
}) => {
  const bank = resolveBankOption(bankIdOrName, accountName);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [bank.logoPath]);

  const sizeClass = sizeClasses[size];

  if (bank.id === 'cash') {
    return (
      <div
        className={`${sizeClass} shrink-0 flex items-center justify-center bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm ring-1 ring-black/10 dark:ring-white/20 ${className}`}
      >
        <Banknote className={size === 'xs' ? 'w-3 h-3' : size === 'sm' ? 'w-4 h-4' : 'w-6 h-6'} />
      </div>
    );
  }

  if (bank.logoPath && bank.id !== 'custom' && !imgFailed) {
    return (
      <div
        className={`${sizeClass} shrink-0 overflow-hidden bg-white shadow-sm ring-1 ring-black/10 dark:ring-white/15 flex items-center justify-center ${className}`}
      >
        <img
          src={bank.logoPath}
          alt={`${bank.name} logo`}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 flex items-center justify-center font-extrabold text-white shadow-sm ring-1 ring-black/10 dark:ring-white/20 ${className}`}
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
