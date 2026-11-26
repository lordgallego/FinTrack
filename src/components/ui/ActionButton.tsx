/*
 * From Uiverse.io by Peary74 - https://uiverse.io/Peary74/kind-cougar-54
 * MIT License, Copyright (c) Peary74 (Peary)
 */

import React from 'react';
import { cn } from '@/lib/utils';
import './action-button.css';

export type ActionButtonIcon = 'save' | 'add' | 'salary' | 'calculator' | 'card' | 'transfer' | 'scan';

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  mobileLabel?: string;
  icon?: ActionButtonIcon;
  size?: 'md' | 'sm';
}

const ICON_PATHS: Record<ActionButtonIcon, React.ReactNode> = {
  // Original cloud-save icon from Peary74/kind-cougar-54
  save: (
    <path d="M22,15.04C22,17.23 20.24,19 18.07,19H5.93C3.76,19 2,17.23 2,15.04C2,13.07 3.43,11.44 5.31,11.14C5.28,11 5.27,10.86 5.27,10.71C5.27,9.33 6.38,8.2 7.76,8.2C8.37,8.2 8.94,8.43 9.37,8.8C10.14,7.05 11.13,5.44 13.91,5.44C17.28,5.44 18.87,8.06 18.87,10.83C18.87,10.94 18.87,11.06 18.86,11.17C20.65,11.54 22,13.13 22,15.04Z" />
  ),
  add: (
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4 11h-3v3a1 1 0 1 1-2 0v-3H8a1 1 0 1 1 0-2h3V8a1 1 0 1 1 2 0v3h3a1 1 0 1 1 0 2z" />
  ),
  salary: (
    <path d="M20 6H4c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-8 9a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm6-2h-1v-2h1v2zM7 13H6v-2h1v2z" />
  ),
  calculator: (
    <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM7 6h10v3H7V6zm2 12H7v-2h2v2zm0-4H7v-2h2v2zm4 4h-2v-2h2v2zm0-4h-2v-2h2v2zm4 4h-2v-6h2v6z" />
  ),
  card: (
    <path d="M20 4H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z" />
  ),
  transfer: (
    <path d="M7 7h11.17l-2.58-2.59L17 3l5 5-5 5-1.41-1.41L18.17 9H7V7zm10 10H5.83l2.58 2.59L7 21l-5-5 5-5 1.41 1.41L5.83 15H17v2z" />
  ),
  scan: (
    <path d="M4 7V5a1 1 0 0 1 1-1h2a1 1 0 1 0 0-2H5a3 3 0 0 0-3 3v2a1 1 0 1 0 2 0zm15-5h-2a1 1 0 1 0 0 2h2a1 1 0 0 1 1 1v2a1 1 0 1 0 2 0V5a3 3 0 0 0-3-3zM7 20H5a1 1 0 0 1-1-1v-2a1 1 0 1 0-2 0v2a3 3 0 0 0 3 3h2a1 1 0 1 0 0-2zm14-4a1 1 0 0 0-1 1v2a1 1 0 0 1-1 1h-2a1 1 0 1 0 0 2h2a3 3 0 0 0 3-3v-2a1 1 0 0 0-1-1zm-2-5H5a1 1 0 1 0 0 2h14a1 1 0 1 0 0-2z" />
  ),
};

export const ActionButton: React.FC<ActionButtonProps> = ({
  label,
  mobileLabel,
  icon = 'save',
  size = 'md',
  className,
  style,
  type = 'button',
  ...props
}) => {
  // Smoothly center the sliding icon on hover proportionally to label length
  const slideEm = Math.min(2.35, Math.max(1.15, label.length * 0.23)).toFixed(2);

  return (
    <button
      type={type}
      className={cn(
        'uiv-peary-btn',
        size === 'sm' && 'uiv-peary-btn--sm',
        className
      )}
      style={
        {
          '--uiv-peary-slide': `${slideEm}em`,
          ...style,
        } as React.CSSProperties
      }
      {...props}
    >
      <div className="uiv-peary-svg-wrapper-1" aria-hidden="true">
        <div className="uiv-peary-svg-wrapper">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="24"
            height="24"
            className="uiv-peary-icon"
          >
            {ICON_PATHS[icon]}
          </svg>
        </div>
      </div>
      <span className="uiv-peary-label">
        {mobileLabel ? (
          <>
            <span className="sm:hidden">{mobileLabel}</span>
            <span className="hidden sm:inline">{label}</span>
          </>
        ) : (
          label
        )}
      </span>
    </button>
  );
};
