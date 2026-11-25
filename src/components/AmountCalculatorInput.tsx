import React, { useState } from 'react';
import { Calculator, Delete, Check } from 'lucide-react';
import {
  evaluateExpressionPreview,
  evaluateMathExpression,
  formatCalcResult,
  hasMathOperator,
} from '@/lib/mathEval';
import { formatCurrency } from '@/lib/formatters';

interface AmountCalculatorInputProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  allowZero?: boolean;
  allowNegative?: boolean;
  defaultOpen?: boolean;
  id?: string;
}

const DISPLAY_OPERATORS = ['+', '-', '×', '÷'];

function getCurrentNumberSegment(expr: string): string {
  const parts = expr.split(/[+\-×÷*/()]/);
  return parts[parts.length - 1] || '';
}

export const AmountCalculatorInput: React.FC<AmountCalculatorInputProps> = ({
  value,
  onChange,
  placeholder = '0.00 or 120 + 85',
  required = false,
  autoFocus = false,
  allowZero = false,
  allowNegative = false,
  defaultOpen = false,
  id,
}) => {
  const [isCalcOpen, setIsCalcOpen] = useState(defaultOpen);

  const isExpression = hasMathOperator(value);
  const previewValue = evaluateExpressionPreview(value);
  const exactValue = evaluateMathExpression(value);
  const hasInvalidError =
    value.trim().length > 0 && previewValue === null && !/^[+\-×÷*/.\s]+$/.test(value.trim());

  const handleApplyCalculation = (closePad = false) => {
    const computed = exactValue ?? previewValue;
    if (computed !== null && Number.isFinite(computed)) {
      if (!allowNegative && computed < 0) return;
      onChange(formatCalcResult(computed));
    }
    if (closePad) {
      setIsCalcOpen(false);
    }
  };

  const appendDigit = (digit: string) => {
    if (digit === '.') {
      const seg = getCurrentNumberSegment(value).trim();
      if (seg.includes('.')) return;
      if (seg === '') {
        onChange(`${value}0.`);
        return;
      }
      onChange(`${value}.`);
      return;
    }

    if (digit === '00') {
      const seg = getCurrentNumberSegment(value).trim();
      if (seg === '' || seg === '0') {
        onChange(seg === '0' ? value : `${value}0`);
        return;
      }
    }

    onChange(`${value}${digit}`);
  };

  const appendOperator = (op: '+' | '-' | '×' | '÷') => {
    const trimmed = value.trimEnd();
    if (!trimmed) {
      if (op === '-' && allowNegative) {
        onChange('-');
      }
      return;
    }

    const lastChar = trimmed[trimmed.length - 1];
    if (DISPLAY_OPERATORS.includes(lastChar) || lastChar === '*' || lastChar === '/') {
      // Replace trailing operator cleanly
      const withoutTrailing = trimmed.replace(/\s*[+\-×÷*/]\s*$/, '');
      onChange(`${withoutTrailing} ${op} `);
      return;
    }

    if (lastChar === '.') {
      onChange(`${trimmed}0 ${op} `);
      return;
    }

    onChange(`${trimmed} ${op} `);
  };

  const handleBackspace = () => {
    if (!value) return;
    // Remove trailing " op " neatly as a single unit if user just tapped an operator
    if (/\s[+\-×÷*/]\s$/.test(value)) {
      onChange(value.slice(0, -3));
      return;
    }
    onChange(value.slice(0, -1));
  };

  const handleClear = () => {
    onChange('');
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Allow digits, decimal, commas, spaces, parentheses, and math operators
    const raw = e.target.value;
    if (/^[0-9.,+\-*/×÷xX()\s]*$/.test(raw)) {
      onChange(raw);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === '=') {
      e.preventDefault();
      handleApplyCalculation(false);
    }
  };

  const isPreviewUsable =
    previewValue !== null &&
    (allowNegative || previewValue >= 0) &&
    (allowZero || allowNegative || previewValue > 0);

  return (
    <div className="space-y-2">
      <div className="relative flex items-center">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm pointer-events-none">
          ₱
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required={required}
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={value}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          className="w-full pl-8 pr-24 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono text-lg font-bold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-accent/35 focus:border-accent transition"
        />
        <button
          type="button"
          onClick={() => setIsCalcOpen((prev) => !prev)}
          aria-expanded={isCalcOpen}
          title={isCalcOpen ? 'Hide calculator' : 'Open calculator'}
          className={`absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
            isCalcOpen
              ? 'bg-accent text-accent-fg border-accent shadow-sm'
              : 'bg-white dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-accent hover:text-accent'
          }`}
        >
          <Calculator className="w-3.5 h-3.5" />
          <span>Calc</span>
        </button>
      </div>

      {/* Live Expression Preview Bar (visible whenever user enters math like 120 + 85) */}
      {(isExpression || hasInvalidError) && (
        <div
          className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
            hasInvalidError
              ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-300'
              : 'bg-accent/10 border-accent/25 text-slate-800 dark:text-slate-100'
          }`}
        >
          {hasInvalidError ? (
            <span className="font-semibold">Check expression (e.g. 120 + 85.50)</span>
          ) : (
            <>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  Total:
                </span>
                <span className="font-mono font-extrabold text-sm text-accent truncate">
                  {previewValue !== null ? formatCurrency(previewValue) : '—'}
                </span>
              </div>
              {isPreviewUsable && (
                <button
                  type="button"
                  onClick={() => handleApplyCalculation(false)}
                  className="px-2.5 py-1 rounded-lg bg-accent hover:bg-accent-hover text-accent-fg text-[11px] font-bold transition cursor-pointer shrink-0"
                >
                  = Apply
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Collapsible Touch-Friendly Calculator Keypad */}
      {isCalcOpen && (
        <div className="p-2.5 rounded-2xl bg-slate-100/95 dark:bg-slate-950/90 border border-slate-200 dark:border-white/10 space-y-2 animate-in fade-in duration-150 select-none">
          {/* Quick hint / expression readout */}
          <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
            <span className="font-mono text-slate-500 dark:text-slate-400 truncate">
              {value.trim() || 'Tap numbers & + to sum expenses'}
            </span>
            <span className="font-mono font-extrabold text-slate-900 dark:text-white shrink-0">
              {previewValue !== null ? `= ${formatCurrency(previewValue)}` : '₱0.00'}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {/* Row 1 */}
            <button
              type="button"
              onClick={handleClear}
              className="h-11 rounded-xl font-bold text-sm bg-rose-100 dark:bg-rose-500/15 hover:bg-rose-200 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/25 active:scale-95 transition cursor-pointer"
            >
              C
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Backspace"
              className="h-11 rounded-xl font-bold text-sm bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300/60 dark:border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer"
            >
              <Delete className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => appendOperator('÷')}
              className="h-11 rounded-xl font-bold text-base bg-accent/15 hover:bg-accent/25 text-accent border border-accent/25 active:scale-95 transition cursor-pointer"
            >
              ÷
            </button>
            <button
              type="button"
              onClick={() => appendOperator('×')}
              className="h-11 rounded-xl font-bold text-base bg-accent/15 hover:bg-accent/25 text-accent border border-accent/25 active:scale-95 transition cursor-pointer"
            >
              ×
            </button>

            {/* Row 2 */}
            {['7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendDigit(d)}
                className="h-11 rounded-xl font-mono font-bold text-base bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/90 dark:border-white/10 shadow-sm active:scale-95 transition cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => appendOperator('-')}
              className="h-11 rounded-xl font-bold text-lg bg-accent/15 hover:bg-accent/25 text-accent border border-accent/25 active:scale-95 transition cursor-pointer"
            >
              −
            </button>

            {/* Row 3 */}
            {['4', '5', '6'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendDigit(d)}
                className="h-11 rounded-xl font-mono font-bold text-base bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/90 dark:border-white/10 shadow-sm active:scale-95 transition cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => appendOperator('+')}
              className="h-11 rounded-xl font-bold text-lg bg-accent/15 hover:bg-accent/25 text-accent border border-accent/25 active:scale-95 transition cursor-pointer"
            >
              +
            </button>

            {/* Row 4 */}
            {['1', '2', '3'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendDigit(d)}
                className="h-11 rounded-xl font-mono font-bold text-base bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/90 dark:border-white/10 shadow-sm active:scale-95 transition cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleApplyCalculation(false)}
              className="h-11 rounded-xl font-bold text-lg bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-950 shadow-sm active:scale-95 transition cursor-pointer"
            >
              =
            </button>

            {/* Row 5 */}
            <button
              type="button"
              onClick={() => appendDigit('0')}
              className="h-11 rounded-xl font-mono font-bold text-base bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/90 dark:border-white/10 shadow-sm active:scale-95 transition cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => appendDigit('00')}
              className="h-11 rounded-xl font-mono font-bold text-sm bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/90 dark:border-white/10 shadow-sm active:scale-95 transition cursor-pointer"
            >
              00
            </button>
            <button
              type="button"
              onClick={() => appendDigit('.')}
              className="h-11 rounded-xl font-mono font-bold text-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-200/90 dark:border-white/10 shadow-sm active:scale-95 transition cursor-pointer"
            >
              .
            </button>
            <button
              type="button"
              onClick={() => handleApplyCalculation(true)}
              className="h-11 rounded-xl font-bold text-xs bg-accent hover:bg-accent-hover text-accent-fg shadow-sm inline-flex items-center justify-center gap-1 active:scale-95 transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>Done</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
