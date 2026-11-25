/*
 * From Uiverse.io by dexter-st - https://uiverse.io/dexter-st/young-newt-20
 * MIT License, Copyright (c) dexter-st
 */

import React from 'react';
import { cn } from '@/lib/utils';
import './glow-button.css';

interface GlowButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  activeLabel?: string;
  hue?: number; // HSL hue in degrees (e.g. 155 emerald, 210 blue, 265 violet)
  showSparkle?: boolean;
  size?: 'md' | 'sm';
  wrapperClassName?: string;
}

export const GlowButton: React.FC<GlowButtonProps> = ({
  label,
  activeLabel,
  hue,
  showSparkle = false,
  size = 'md',
  className,
  wrapperClassName,
  style,
  type = 'button',
  ...props
}) => {
  const secondText = activeLabel || label;
  const longestText = secondText.length >= label.length ? secondText : label;

  const customStyle: React.CSSProperties = {
    ...(hue !== undefined
      ? ({ '--uiv-highlight-hue': `${hue}deg` } as React.CSSProperties)
      : {}),
    ...style,
  };

  const renderLetters = (text: string) =>
    Array.from(text).map((char, idx) => (
      <span
        key={`${char}-${idx}`}
        className="uiv-glow-btn-letter"
        style={{ animationDelay: `${(idx * 0.07).toFixed(2)}s` }}
      >
        {char === ' ' ? '\u00A0' : char}
      </span>
    ));

  return (
    <div className={cn('uiv-glow-btn-wrapper', wrapperClassName)}>
      <button
        type={type}
        className={cn(
          'uiv-glow-btn',
          size === 'sm' && 'uiv-glow-btn--sm',
          className
        )}
        style={customStyle}
        {...props}
      >
        {showSparkle && (
          <svg
            className="uiv-glow-btn-svg"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"
            />
          </svg>
        )}

        <div className="uiv-glow-btn-txt-wrapper">
          <span className="uiv-glow-btn-spacer" aria-hidden="true">
            {longestText}
          </span>
          <div className="uiv-glow-btn-txt-1">{renderLetters(label)}</div>
          <div className="uiv-glow-btn-txt-2" aria-hidden="true">
            {renderLetters(secondText)}
          </div>
        </div>
      </button>
    </div>
  );
};
