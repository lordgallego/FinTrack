import React, { useEffect, useState, useRef } from 'react';
import { formatCurrency } from '@/lib/formatters';
import './rolling-balance.css';

interface RollingBalanceProps {
  value: number;
  className?: string;
}

// Two full 0-9 cycles so initial entrance can roll smoothly through digits into place
const REEL_DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

interface DigitReelProps {
  digit: number;
  columnIndex: number;
  ready: boolean;
  isInitialRoll: boolean;
}

const DigitReel: React.FC<DigitReelProps> = ({
  digit,
  columnIndex,
  ready,
  isInitialRoll,
}) => {
  // Before first paint completes, hold at index 0; then roll into second cycle (10 + digit)
  const targetIndex = ready ? 10 + digit : 0;
  const durationMs = isInitialRoll ? 980 : 560;
  const delayMs = isInitialRoll ? columnIndex * 45 : columnIndex * 18;

  return (
    <span className="rolling-digit-slot" aria-hidden="true">
      <span
        className="rolling-digit-reel"
        style={{
          transform: `translate3d(0, -${targetIndex * 1.15}em, 0)`,
          transition: ready
            ? `transform ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms`
            : 'none',
        }}
      >
        {REEL_DIGITS.map((num, idx) => (
          <span key={idx} className="rolling-digit-cell">
            {num}
          </span>
        ))}
      </span>
    </span>
  );
};

export const RollingBalance: React.FC<RollingBalanceProps> = ({ value, className = '' }) => {
  const formatted = formatCurrency(value);
  const [ready, setReady] = useState(false);
  const [isInitialRoll, setIsInitialRoll] = useState(true);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    // Double RAF guarantees initial translateY(0) frame paints before rolling to target digits
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setReady(true);
      });
    });

    // After entrance roll completes, switch to snappier transitions for live balance updates
    timerRef.current = window.setTimeout(() => {
      setIsInitialRoll(false);
    }, 1450);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const chars = Array.from(formatted);
  let digitCounter = 0;

  return (
    <span className={`rolling-balance ${className}`} aria-label={formatted}>
      {chars.map((char, idx) => {
        // Right-anchored key keeps existing digit columns mounted when total crosses 10^n
        const rightAnchor = chars.length - 1 - idx;
        if (char >= '0' && char <= '9') {
          const colIdx = digitCounter++;
          return (
            <DigitReel
              key={`digit-r-${rightAnchor}`}
              digit={Number(char)}
              columnIndex={colIdx}
              ready={ready}
              isInitialRoll={isInitialRoll}
            />
          );
        }
        return (
          <span
            key={`char-r-${rightAnchor}-${char}`}
            className="rolling-static-char"
            aria-hidden="true"
          >
            {char}
          </span>
        );
      })}
    </span>
  );
};
